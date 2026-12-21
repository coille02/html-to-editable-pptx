import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { renderReference } from './reference-layouts.mjs';

const deck = (...slides) => ({lang: 'ko', source: '비결제 서비스 점검 결과', slides});
const opener = value => ({
  kind: 'lead', label: '서버 패치 사전 점검', title: '비결제 시범 연장 제안',
  body: '점검 대상과 완료 건수 기준', caption: '월별 사전 점검 완료율', value,
});

test('Measured overflow selects a wide cover with readable, complete observations and original caption', async () => {
  for (const value of ['10월 94%, 11월 97.5%', '188/200건 (94%)', '1,294/1,300건 (99.5%)',
    '10월 94% (188/200건), 11월 97.5% (234/240건)']) {
    const brief = deck(opener(value));
    const {html, plan} = await renderReference(brief);
    assert.equal(plan.slides[0].variant, 'wide');
    assert.equal(plan.slides[0].explicit, false);
    const lines = [...html.match(/<p class="value"[^>]*>(.*?)<\/p>/s)[1].matchAll(/<span [^>]*>([^<]+)<\/span>/g)];
    assert.equal(lines.map(m=>m[1]).join(' '), value);
    assert.equal(lines.length, 2);
    assert.ok(html.includes('월별 사전 점검 완료율'));
    assert.deepEqual(brief, deck(opener(value)));
  }
});

test('A short value keeps its original cover. Impossible or locked values fail visibly', async () => {
  const {plan} = await renderReference(deck(opener('4주')));
  assert.equal(plan.slides[0].layout, 'type-cover');
  assert.equal(plan.slides[0].variant, undefined);
  await assert.rejects(renderReference(deck({...opener('10월 94%, 11월 97.5%'), layout:'type-cover'})), /slide 1.*value/);
  await assert.rejects(renderReference(deck(opener('장문'.repeat(40)))), /slide 1.*value/);
});

test('Text-only briefs select a relevant reference using observed data and decision context', async () => {
  const table = {kind:'table', label:'월별 점검', title:'항목별 점검 내역',
    rows:[['지표','10월','11월'],['대상','200건','240건'],['점검 완료','188건','234건']], note:'비결제 서비스 기준'};
  const schedule = {...table, title:'점검 일정', rows:[['단계','10월','11월'],['조사','진행','종료'],['후속 점검','준비','진행']]};
  const decision = {kind:'actions', label:'운영안', title:'다음 시범 범위',
    items:[['비결제 범위','4주 연장 제안'],['결제 서비스','확대 보류 요청'],['담당자','선정 전']], note:'최종 승인 미정'};
  const observations = {...decision, title:'참여자의 응답', items:[['수도권','온라인 조사'],['지역','면담 조사']]};
  const {plan} = await renderReference(deck(table, schedule, decision, observations));
  assert.deepEqual(plan.slides.map(s=>s.layout), ['number-table','monthly-schedule','decision-split','evidence-pair']);
  assert.equal(plan.slides[0].referencePage, 2);
  assert.equal(plan.slides[2].referencePage, 8);
});

test('All named compositions link to their actual example and vary by topic for the same layout', async () => {
  const all = JSON.parse(await readFile(new URL('./fixtures/reference-layouts.json', import.meta.url), 'utf8'));
  const briefing = all.slides.find(slide => slide.layout === 'type-cover');
  const {plan} = await renderReference({...all, slides:[...all.slides, {...briefing, title:'당직자의 첫 점검'}]});
  const index = await readFile(new URL('../assets/pages.md', import.meta.url), 'utf8');
  for (const {layout,referencePage} of plan.slides) {
    const row = index.split('\n').find(line => line.startsWith('| [' + referencePage + ']('));
    assert.ok(row?.includes('`' + layout + '`'), layout + ' ' + referencePage);
  }
  assert.equal(plan.slides[0].referencePage, 5);
  assert.equal(plan.slides.at(-1).referencePage, 21);
});
