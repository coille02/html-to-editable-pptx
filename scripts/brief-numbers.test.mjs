import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { reviewBrief, validateBrief } from '../skills/create-editable-presentations/scripts/brief-validation.mjs';

const fixture = file => readFileSync(new URL('../docs/quality/' + file, import.meta.url), 'utf8');
const meeting = fixture('meeting.txt');
const library = fixture('library.txt');
const lead = { kind: 'lead', label: '시범', title: '결과', value: '지표', caption: '현황', body: '요약' };
const brief = slide => ({ lang: 'ko', source: '메모', slides: [slide] });
const check = (sourceText, title) => validateBrief(brief({ ...lead, title }), { sourceText });

test('signed gains need explicit evidence and cannot contradict a change verb', () => {
  assert.doesNotThrow(() => check(meeting, '저장 용량 +11%'));
  assert.doesNotThrow(() => check('Storage grew by 11%.', 'Storage +11%'));
  for (const source of ['저장 용량 11%', '저장 용량 11% 줄었다.', '저장 용량 11%p 증가']) {
    assert.throws(() => check(source, '저장 용량 +11%'), /slide 1.title/);
  }
  assert.throws(() => check(meeting, '저장 용량 +11% 감소'), /slide 1.title/);
});

test('equivalent bounds pass, target shorthand prompts review, and observations cannot borrow a limit', () => {
  for (const value of ['≤0.2%', '<=0.2%', '0.2% 이하']) {
    assert.doesNotThrow(() => check(meeting, '누락률 목표 ' + value));
  }
  for (const value of ['누락률 목표 0.2%', '다음 목표는 0.2%입니다']) {
    assert.doesNotThrow(() => check(meeting, value));
    assert.match(reviewBrief(brief({ ...lead, title: value }), { sourceText: meeting }).join(), /slide 1.title.*이하/);
  }
  const action = { kind: 'actions', label: '계획', title: '시범', note: '검토',
    items: [['누락률 목표', '0.2%'], ['범위', '비결제']] };
  assert.doesNotThrow(() => validateBrief(brief(action), { sourceText: meeting }));
  assert.match(reviewBrief(brief(action), { sourceText: meeting }).join(), /slide 1.items\[0\]\[1\].*이하/);
  for (const wrong of ['실적 0.2%', '0.2%', '목표 <0.2%', '목표 ≥0.2%', '목표 0.2%p',
    '목표는 0.2%이며 실제로 0.2%를 달성했다', '목표 0.2% 달성', '목표는 미정. 실적 0.2%']) {
    assert.throws(() => check(meeting, wrong), /slide 1.title/, wrong);
  }
  assert.throws(() => check('오류율은 0.2% 이하', '목표는 0.2%'), /slide 1.title/);
});

test('an explicit quarter can inherit a single reporting year without inventing a period', () => {
  const draft = JSON.parse(fixture('library.brief.json'));
  draft.slides[1].rows[0] = ['지표', '2026년 2분기', '2026년 3분기'];
  assert.doesNotThrow(() => validateBrief(draft, { sourceText: library }));
  draft.slides[1].rows[1] = ['신청', '960명', '800명'];
  draft.slides[1].title = '관측값';
  assert.throws(() => validateBrief(draft, { sourceText: library }), /reversed/);
  assert.doesNotThrow(() => check(library + ' 집계 1760명', '2026년 2분기'));
  for (const wrong of ['2025년 2분기', '2026년 1분기', '2026년 4분기']) {
    assert.throws(() => check(library, wrong), /absent/);
  }
  for (const source of [library + ' 2025년 자료 제외.', '2026년 3분기 보고. 작년 2분기 현황.']) {
    assert.throws(() => check(source, '2026년 2분기'), /absent/);
  }
});

test('coordinated comparison changes share the final verb only in the matched heading', () => {
  const slide = { ...JSON.parse(fixture('pilot.brief.json')).slides[1], compare: true,
    title: '수집 지연 p95는 25초, 누락률은 0.5%p 줄었습니다' };
  const run = override => validateBrief(brief({ ...slide, ...override }), { sourceText: meeting });
  assert.doesNotThrow(() => run({}));
  assert.throws(() => run({ note: slide.title }), /note/);
  const mixed = JSON.parse(fixture('library.brief.json')).slides[1];
  assert.throws(() => validateBrief(brief({ ...mixed, title: '신청은 160명, 참석률은 5%p 감소' }),
    { sourceText: library }), /slide 1.title/);
  for (const wrong of ['25초, 누락률은 0.5%p 증가', '25초, 누락률은 0.5%p', '25초. 누락률은 0.5%p 감소',
    '25초, 누락률은 0.5% 감소', '25초, 저장 용량은 11% 줄었습니다', '25초, 누락률은 0.6%p 감소']) {
    assert.throws(() => run({ title: wrong }), /slide 1.title/, wrong);
  }
});

for (const [language, source, valid, invalid] of [
  ['Korean', '수집 지연 p95는 42초에서 17초로 떨어졌습니다', '수집 지연 p95는 42초에서 17초로 줄었습니다',
    ['42초에서 17초로 늘었습니다', '17초에서 42초로 늘었습니다', '42초에서 17초로 커졌습니다', '지연이 17초로 늘었습니다', 'p95 지연이 17초로 늘었습니다']],
  ['English', 'Latency fell from 42s to 17s.', 'A decline from 42s to 17s was observed.',
    ['Latency rose from 42s to 17s.', 'An increase from 42s to 17s was observed.', 'Latency fell from 17s to 42s.', 'Latency rose from 17s to 42s.',
      'Latency rose steadily from 42s to 17s.', 'Latency 42s rose to 17s.']],
  ['negative levels', '수익률은 -5%에서 -3%로 커졌습니다', '-5%에서 -3%로 증가했습니다',
    ['-5%에서 -3%로 떨어졌습니다', '-5%에서 -3%로 축소됐습니다', '-3%에서 -5%로 줄었습니다']],
]) {
  test(language + ' transitions respect both order and direction', () => {
    assert.doesNotThrow(() => check(source, valid));
    for (const title of invalid) assert.throws(() => check(source, title), /direction|reversed/, title);
  });
}

test('a relative year cannot be silently replaced by the reporting year', () => {
  for (const label of ['지난해의', '작년의', '전년 동기인', '내년']) {
    assert.throws(() => check('2026년 3분기 실적. ' + label + ' 2분기 600명.', '2026년 2분기 600명'), /absent/);
  }
  assert.doesNotThrow(() => check('2026년 3분기 실적. 2분기 600명.', '2026년 2분기 600명'));
});

test('only an affirmative increase can license a positive shorthand', () => {
  for (const text of ['저장 용량은 11% 증가하지 않았다.', '저장 용량은 11% 늘지 않았다.',
    'Storage did not increase by 11%.', 'Storage did not grow by 11%.', '11% increase was not observed.']) {
    assert.throws(() => check(text, '+11%'), /absent/, text);
  }
  assert.doesNotThrow(() => check('저장 용량은 11% 증가했다.', '저장 용량 +11%'));
  assert.throws(() => check(meeting, '저장 용량 +11% 대폭 감소'), /slide 1.title/);
});

test('currency prefixes stay attached to levels when checking from/to changes', () => {
  for (const [a, b] of [['$42M', '$17M'], ['USD 42', 'USD 17'], ['€42', '€17'], ['-$17', '-$42']]) {
    const source = 'Revenue fell from ' + a + ' to ' + b + '.';
    assert.throws(() => check(source, source.replace('fell', 'rose')), /direction/);
    assert.doesNotThrow(() => check(source, source));
  }
});

test('Korean adverbs preserve endpoint direction and negation', () => {
  const source = '수익률은 -5%에서 -3%로 커졌다.';
  assert.throws(() => check(source, '-5%에서 -3%로 크게 떨어졌습니다.'), /direction/);
  assert.throws(() => check(source, '-3%로 대폭 하락했습니다.'), /direction/);
  assert.doesNotThrow(() => check(source, '-5%에서 -3%로 크게 올랐습니다.'));
  assert.doesNotThrow(() => check(source, '-5%에서 -3%로 하락하지 않았습니다.'));
});
