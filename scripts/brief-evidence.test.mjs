import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewBrief, validateBrief } from '../skills/create-editable-presentations/scripts/brief-validation.mjs';

const lead = { kind: 'lead', label: '운영팀', title: '시범 결과', body: '검토 내용', value: '시범', caption: '대상' };
const brief = slide => ({ lang: 'ko', source: '회의 메모', slides: [slide] });
const verify = (sourceText, patch) => validateBrief(brief({ ...lead, ...patch }), { sourceText });
const pilot = '저장 용량은 11% 늘었다. 운영팀은 시범 연장을 제안했다. 다음 누락률 목표는 0.2% 이하이다.';

test('cost claims need spending evidence, even inside a row or a note', () => {
  const items = [['저장 공간', '저장 비용이 증가했습니다.'], ['도입', '추가 논의가 필요합니다.']];
  const deck = brief({ kind: 'actions', title: '시범', label: '결과', items, note: '비교' });
  assert.throws(() => validateBrief(deck, { sourceText: pilot }), /slide 1.items\[0\]\[1\].*cost/i);
  assert.throws(() => verify(pilot, { title: '저장 비용 증가' }), /title.*cost/i);
  assert.throws(() => verify('Storage increased.', { body: 'Storage costs increased.' }), /body.*cost/i);
  for (const body of ['보관 비용은 원문에 없습니다.', '저장 비용 증가 여부는 알 수 없습니다.', 'Cost increases are unknown.']) {
    assert.doesNotThrow(() => verify(pilot, { body }));
  }
  assert.doesNotThrow(() => verify('Storage costs rose.', { body: 'Storage costs increased.' }));
});

test('requested approvals and proposals do not establish a decision', () => {
  for (const title of ['시범 연장을 승인했습니다', '시범 연장이 확정됐습니다', '시범 연장을 승인하고 범위를 넓힙니다', '시행을 보류합니다']) {
    assert.throws(() => verify(pilot, { title }), /title.*decision/i);
  }
  for (const title of ['시범 연장 승인을 요청합니다', '시범 연장은 아직 확정되지 않았습니다', '시범 연장을 제안합니다']) {
    assert.doesNotThrow(() => verify(pilot, { title }));
  }
  assert.throws(() => verify('The extension was not approved.', { body: 'The extension was approved.' }), /body.*decision/i);
  assert.throws(() => verify('The extension is pending. The budget was approved.', { body: 'The extension was approved.' }), /body.*decision/i);
  assert.doesNotThrow(() => verify('The board approved the extension.', { body: 'The extension was approved.' }));
  assert.doesNotThrow(() => verify('예산 승인. 시범 연장이 확정됐다.', { body: '시범 연장을 확정했습니다.' }));
  const warnings = reviewBrief(brief({ ...lead, title: '시행을 보류하고 다시 논의해 주세요' }), { sourceText: '예산은 미정입니다.' });
  assert.ok(warnings.some(w => w.includes('slide 1.title')));
});

test('a stated target alone cannot be presented as an observed outcome', () => {
  assert.throws(() => verify(pilot, { title: '실적 0.2% 이하' }), /title.*target/i);
  assert.throws(() => verify(pilot, { value: '0.2% 이하', caption: '실제 누락률' }), /value.*target/i);
  assert.throws(() => verify('The target is 5%.', { body: 'Actual rate was 5%.' }), /body.*target/i);
  assert.doesNotThrow(() => verify(pilot, { body: '실제 누락률은 다음 목표 0.2% 이하에 도달하지 못했습니다.' }));
  assert.doesNotThrow(() => verify('Target 5%. Observed 5%.', { body: 'Actual rate was 5%.' }));
  const table = brief({ kind: 'table', title: '수치', label: '근거', rows: [['지표', '실적'], ['누락', '0.2% 이하'], ['저장', '11%']], note: '시범' });
  assert.throws(() => validateBrief(table, { sourceText: pilot }), /rows\[1\]\[1\].*target/i);
});

test('one clause can contain both an observation and a future goal', () => {
  for (const [source, actual, unsupported] of [
    ['현재 누락률은 0.3%이며 목표는 0.2% 이하이다.', '실제 누락률은 0.3%입니다.', '목표 0.2% 이하를 달성했습니다.'],
    ['Actual 4% and target 5%.', 'Actual 4%.', 'We achieved the target of 5%.'],
    ['The goal is to raise conversion from 21% to 25%.', 'Actual conversion was 21%.', 'Actual conversion was 25%.'],
  ]) {
    assert.doesNotThrow(() => verify(source, { body: actual }));
    assert.throws(() => verify(source, { body: unsupported }), /body.*target/);
  }
});

test('evidence must describe the same decision and spending subject', () => {
  for (const [source, claim] of [
    ['시범 연장은 제안되었습니다.', '시범 연장 제안이 승인되었습니다.'],
    ['The pilot extension is pending.', 'The proposed extension was approved.'],
    ['The board approved the budget. The pilot is pending.', 'The board approved the pilot.'],
    ['비용 정보는 없다.', '저장 비용 증가'],
    ['세금 지출은 줄었다. 저장 용량은 늘었다.', '저장 비용이 증가했습니다.'],
    ['Storage grew. No cost data is available.', 'Storage costs increased.'],
  ]) assert.throws(() => verify(source, { body: claim }), /body.*(?:cost|decision)/, claim);
  assert.doesNotThrow(() => verify('The plan was approved in May.', { title: 'The plan was approved.' }));
  assert.doesNotThrow(() => verify('Servers rose.', { body: 'Servers rose without any cost information.' }));
  assert.doesNotThrow(() => verify('시범 연장을 승인했다.', { title: '시범 연장을 승인했습니다.' }));
});

test('an item topic or a table row can identify the disputed claim', () => {
  const sourceText = pilot + ' 예산은 승인했습니다.';
  const base = { title: '요약', label: '안건', note: '회의' };
  for (const data of [
    { kind: 'metrics', items: [['저장 비용', '11%', '증가'], ['구분', '제안', '운영팀']] },
    { kind: 'table', rows: [['항목', '증감'], ['저장 비용', '11% 증가'], ['범위', '제안']] },
    { kind: 'table', rows: [['안건', '상태'], ['시범 연장', '승인'], ['예산', '승인']] },
    { kind: 'actions', items: [['시범 연장', '승인했습니다.'], ['예산', '승인했습니다.']] },
  ]) assert.throws(() => validateBrief(brief({ ...base, ...data }), { sourceText }), /(?:items|rows).*?(?:cost|decision)/);
});
