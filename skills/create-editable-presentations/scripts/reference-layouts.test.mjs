import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { referenceLayouts, renderReference } from './reference-layouts.mjs';

const read = name => readFile(new URL(name, import.meta.url), 'utf8');
const fixture = JSON.parse(await read('./fixtures/reference-layouts.json'));
const slide = layout => structuredClone(fixture.slides.find(s => s.layout === layout));
const deck = (...slides) => ({ lang: 'ko', source: '가상 연습 자료', slides });
const plain = layout => {
  const s = slide(layout);
  delete s.layout;
  return s;
};

test('Every indexed layout renders new text, with its own page and native objects', async () => {
  const pages = await read('../assets/pages.md');
  const names = new Set([...pages.matchAll(/\x60([a-z-]+)\x60\s*\|/g)].map(m => m[1]));
  assert.equal(names.size, 27);
  assert.deepEqual(new Set(Object.keys(referenceLayouts)), names);
  assert.deepEqual(new Set(fixture.slides.map(s => s.layout)), names);
  const input = structuredClone(fixture);
  const { html, plan } = await renderReference(input);
  assert.deepEqual(input, fixture);
  const pagesHtml = [...html.matchAll(/<section [\s\S]*?<\/section>/g)].map(m => m[0]);
  assert.equal(pagesHtml.length, fixture.slides.length);
  for (const [i, s] of fixture.slides.entries()) {
    assert.equal(plan.slides[i].page, i + 1);
    assert.equal(plan.slides[i].layout, s.layout);
    assert.ok(pagesHtml[i].includes('data-layout="' + s.layout + '"'));
    assert.ok(pagesHtml[i].includes('data-deck-id="s' + (i+1) + '-title"'));
    const normalize = v => v.replace(/<[^>]*>|\s+/g, '');
    const visible = normalize(pagesHtml[i]);
    for (const str of [s.label, s.title, s.source ?? fixture.source, s.value, s.body, s.caption,
      s.note, ...(s.items ?? s.rows ?? []).flat()].filter(Boolean)) {
      assert.ok(visible.includes(normalize(str)), s.layout + ' missing ' + str);
    }
    if (s.kind === 'table' && s.layout !== 'bar-comparison') {
      assert.match(pagesHtml[i], /<table [^>]*data-pptx-table-mode="native"/);
      assert.equal(pagesHtml[i].match(/<tr>/g).length, s.rows.length);
    }
  }
  assert.equal(html.match(/data-pptx-chart="/g).length, 2);
  assert.equal(html.match(/data-deck-native="chart"/g).length, 2);
  assert.doesNotMatch(html, /<script|<iframe|<img\s/i);
});

test('Automatic charts preserve observations and fall back to tables without changing source values', async () => {
  const observed = plain('bar-comparison');
  const counts = { ...plain('comparison-table'), title: '접수 경로별 건수', rows: [['경로','건수'],['온라인','9건'],['창구','5건']] };
  const signed = { ...counts, title: '순증감', rows: [['경로','건수'],['온라인','-3건'],['창구','+5건']] };
  const exact = { ...observed, title: '분모 동시 비교', rows: [...observed.rows,['확인 인원','24명','48명']] };
  const zero = { ...counts, title: '주말', rows: [['경로','건수'],['온라인','0건'],['창구','5건']] };
  const { html, plan } = await renderReference(deck(observed, counts, signed, exact, zero));
  assert.deepEqual(plan.slides.map(p => p.layout), ['bar-comparison','bar-comparison','number-table','number-table','number-table']);
  assert.equal(html.match(/data-pptx-chart="/g).length, 3);
  assert.match(html, />-3건</);
  assert.match(html, />0건</);
  assert.match(html, />\+9%p</);
  assert.match(html, />확인 인원</);
});

test('The brief remains plain data when text contains markup and punctuation', async () => {
  const s = { ...plain('type-cover'), title:'영업 운영 제안·접수 진행 중', label:'x" </p><script>alert(7)</script>',
    body:'상한선 ≤ 90%\nA & B', source:'팀 <자료>' };
  const {html} = await renderReference(deck(s));
  assert.doesNotMatch(html, /<script>|<자료>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /제안·접수/);
  assert.match(html, /A &amp; B/);
  assert.match(html, /팀 &lt;자료&gt;/);
});

test('Ineligible explicit choices fail at the corresponding slide without an implicit substitution', async () => {
  for (const bad of [
    { ...plain('type-cover'), layout: '__proto__' },
    { ...plain('type-cover'), layout: 'branch-path' },
    { ...plain('type-cover'), layout: null },
    { ...plain('grouped-register'), layout: 'decision-split' },
    { ...plain('grouped-register'), layout: 'evidence-pair' },
    { ...plain('decision-table'), layout: 'bar-comparison' },
    { ...plain('bar-comparison'), layout: 'monthly-schedule' }
  ]) {
    await assert.rejects(renderReference(deck(plain('checklist'), bad)), /slide 2\.layout/);
  }
  await assert.rejects(renderReference(deck({...slide('type-cover'),value:'장문'.repeat(30)})), /slide 1.*value/);
});

test('An approval request after a four-item register gets a distinct layout while preserving text order', async () => {
  const register = plain('grouped-register');
  const closing = { ...register, title: '사전 점검 승인 요청', items:[
    ['승인 요청','도서 반입'],['보류 요청','교재 반입'],['점검 기준','반입 시각'],['미정 사항','담당자']
  ] };
  const { html, plan } = await renderReference(deck(register, closing));
  assert.deepEqual(plan.slides.map(p => p.layout), ['grouped-register', 'editorial-index']);
  assert.ok(html.indexOf('도서 반입') < html.indexOf('교재 반입'));
});

test('automatic opening layouts follow the question and the kind of evidence, preserving native text', async () => {
  const cover={kind:'cover',label:'도서관 운영',title:'대출 절차'};
  const lead={kind:'lead',label:'운영 규칙',title:'반납 기한',body:'대출일부터 계산',value:'14일',caption:'기본 대출 기간'};
  const steps={kind:'steps',label:'처리 과정',title:'도서 대출',items:[
    ['방문','자료 확인','서가 검색'],['대출','대출증 제시','기한 안내'],['반납','반납대 이용','처리 확인']
  ],note:'도서관 이용 시간에 신청'};
  for (const [title,value,label,expected] of [
    ['대출 절차','14일','처리 과정',['type-cover','hero-stat','process']],
    ['언제 반납할까?','14일','처리 예시',['question-cover','detail-lead','process-track']],
    ['대출 절차','대출일 기준','실습',['concept-cover','concept-lead','ordered-flow']]
  ]) {
    const input=deck({...cover,title},{...lead,value},{...steps,label});
    const {plan,html}=await renderReference(input);
    assert.deepEqual(plan.slides.map(p=>p.composition),expected);
    assert.equal(plan.slides[2].bodyCandidates[0],expected[2]);
    assert.equal(plan.slides[2].bodyFallback,false);
    assert.match(html,/data-cover="yellow"/);
    for (const text of [title,value,label,...steps.items.flat()])
      assert.ok(html.includes('>'+text+'<'),text);
  }
  const fixed=deck({...cover,title:'대출 기한은?',layout:'type-cover'},{...lead,layout:'hero-stat'},
    {...steps,label:'실습 예시',layout:'ordered-flow'});
  const {plan}=await renderReference(fixed);
  assert.deepEqual(plan.slides.map(p=>p.composition),fixed.slides.map(s=>s.layout));
});
