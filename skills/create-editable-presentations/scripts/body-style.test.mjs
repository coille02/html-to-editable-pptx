import test from 'node:test';
import assert from 'node:assert/strict';
import {launchChromium} from './browser-options.mjs';
import {renderReference} from './reference-layouts.mjs';
import {compareRows} from './brief-validation.mjs';

const brief=(...slides)=>({lang:'ko',source:'운영 보고서',slides});
async function preview(t,theme,...slides) {
  const {html}=await renderReference(brief(...slides),{theme,art:'off'});
  const browser=await launchChromium();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  await page.setContent(html);
  return page;
}

test('only the calculated percentage-point change receives the accent in a charcoal performance table',async t=>{
  const rows=[['지표','3월','4월'],['대상','100건','120건'],['승인','80건','102건'],['승인율','80%','85%']];
  const s={kind:'table',title:'승인 현황',label:'실적',note:'접수 기준',compare:true,rows};
  const page=await preview(t,'charcoal',s,{...s,title:'월별 승인 현황',compare:false});
  const tables=await page.locator('table[data-deck-native="table"]').all();
  assert.equal(tables.length,2);
  const cells=table=>table.locator('th,td').evaluateAll(nodes=>nodes.map(node=>({
    value:node.textContent,fg:getComputedStyle(node).color,bg:getComputedStyle(node).backgroundColor
  })));
  const first=await cells(tables[0]),second=await cells(tables[1]);
  assert.deepEqual(first.map(c=>c.value),compareRows(rows,'ko').flat());
  assert.deepEqual(second.map(c=>c.value),rows.flat());
  const yellow='rgb(255, 221, 18)';
  assert.deepEqual([...first,...second].filter(c=>c.fg===yellow).map(c=>c.value),['+5%p']);
  assert.ok([...first,...second].every(c=>c.bg!==yellow));
});

const matched={kind:'metrics',title:'대조 결과',label:'측정',note:'전체 요청 50건 기준',
  items:[['정보 일치','41건','처리 가능'],['불일치 중단','9건','재확인 필요']]};

test('native shapes encode exact shares while counts, exceptions and unknowns remain editable',async t=>{
  const extra={...matched,title:'요청 50건의 결과',note:'조사 범위',
    items:[...matched.items,['처리 완료','미집계','별도 확인']]};
  const data={kind:'table',title:'점검 결과',label:'확인',note:'자료 수신 기준',
    rows:[['항목','이번 점검'],['전체','50건'],['정보 일치','41건'],['정보 불일치','9건']]};
  const page=await preview(t,'blueprint',matched,extra,data);
  for (const section of await page.locator('section').all()) {
    const widths=await section.locator('.portion[data-deck-native="shape"]').evaluateAll(nodes=>
      nodes.map(e=>e.getBoundingClientRect().width));
    assert.equal(widths.length,2);
    assert.ok(Math.abs(widths[0]/(widths[0]+widths[1])-41/50)<.0001);
    assert.equal(await section.locator('.portion.exception:nth-child(2)').count(),1);
  }
  assert.deepEqual(await page.locator('.value[data-deck-native="text"]').allTextContents(),
    ['41건','9건','41건','9건','미집계']);
  assert.deepEqual(await page.locator('table[data-deck-native="table"] :is(th,td)').allTextContents(),data.rows.flat());
});

test('missing, conflicting, qualified or incomparable totals never imply a partition',async()=>{
  const notes=['전체 요청','전체 요청 49건 기준','전체 요청 50명 기준','전체 요청 약 50건 기준',
    '전체 요청 50건 기준 · 집계 기준이 달라 비교 불가','전체 요청 50건 기준 · 중복 가능'];
  const variants=[...notes.map(note=>({...matched,note})),
    ...['9개','약 9건','9%','9건 이상'].map(value=>({...matched,items:[matched.items[0],['불일치',value,'재검토']]})),
    {...matched,items:[matched.items[0],['주소 불일치','9건','재검토']]},
    {...matched,layout:'evidence-pair'}];
  const {html}=await renderReference(brief(...variants.map((s,i)=>({...s,title:'분류 '+(i+1)}))),{art:'off'});
  assert.doesNotMatch(html,/<div class="portion/);
});

test('a matching sum cannot override a third-row warning, separate cohorts, or unrelated outcomes',async()=>{
  const s={...matched,title:'접수 50건의 대조 결과',note:'접수 기준'};
  const detail=(a,b)=>s.items.map(([k,v],i)=>[k,v,[a,b][i]]);
  const variants=[
    {items:[...s.items,['중복 요청','미집계','양쪽에 포함 가능']]},
    {items:[...s.items,['미분류','미집계','별도 확인']]},
    {items:detail('서울 지점만 집계','부산 지점만 집계')},
    {items:detail('이전 점검 결과','이번 점검 결과')},
    {items:[['만족','41건','처리 대상'],['불가','9건','설치 거부']]},
    ...['같은 요청이 양쪽에 포함될 수 있음','일부 요청은 양쪽 모두에 포함',
      '실제 요청 수는 52건','점검 대상 총 요청 52건','전체 오류 50건 기준'].map(note=>({note}))
  ];
  const {html}=await renderReference(brief(...variants.map((v,i)=>({...s,...v,title:(i+1)+'차 '+s.title}))),{art:'off'});
  assert.doesNotMatch(html,/<div class="portion/);
});

test('a side table requires an unambiguous total row and an aligned outcome label',async()=>{
  const table=(name,amount,title,note='조사 기준')=>({kind:'table',title,label:'자료',note,
    rows:[['항목','이번 점검'],[name,amount],['정보 일치','41건'],['불일치 중단','9건']]});
  const title='반납 요청 50건 중 9건 중단';
  const slides=[table('반납 요청','50건',title),
    table('소계 합계','50건','점검 현황'),table('이전 요청','50건',title+' 기록'),
    table('반납 요청','51건',title+' 내역'),table('합계','50건','점검 결과','양쪽 모두 포함'),
    table('반납 요청','50건','반납 요청 50건 중 41건 중단')];
  const {html,plan}=await renderReference(brief(...slides),{art:'off'});
  assert.ok(plan.slides.every(s=>s.composition==='side-table'));
  const sections=[...html.matchAll(/<section [\s\S]*?<\/section>/g)];
  assert.deepEqual(sections.map(([body])=>body.includes('<div class="portion')), [true,false,false,false,false,false]);
});

test('an overlapping source population or a qualified denominator prevents a band',async()=>{
  const caveat='재점검으로 인해 두 결과에 중복 집계될 수 있음';
  const {html}=await renderReference(brief(matched),{art:'off',sourceText:caveat});
  assert.doesNotMatch(html,/<div class="portion/);
  const notes=['총 50건 내외','총 50건 미집계','총 50건이 아님','총 50건에서 54건으로 수정',
    '총 50건은 지난 점검 수치','총 50건 기준, 미분류 5건 포함','총 50건 기준, 별도 심사 5건 제외',
    '총 50건과 다른 집단','총 50건 중 일부만 조사'];
  const slides=notes.map((note,i)=>({...matched,title:'요청 결과 '+(i+1),note}));
  const warnings=await renderReference(brief({...matched,source:caveat},...slides),{art:'off'});
  assert.doesNotMatch(warnings.html,/<div class="portion/);
});

test('incident baseline uses a higher contrast blue-grey in both the chart and preview',async t=>{
  const page=await preview(t,'alert',{kind:'table',label:'지연',title:'응답 시간 변화',note:'실측 기준',
    rows:[['구간','응답 시간'],['평소','15초'],['피크','60초'],['작업 후','25초']]});
  const chart=page.locator('[data-pptx-chart]');
  assert.equal(JSON.parse(await chart.getAttribute('data-pptx-chart')).chartColors[0],'72869A');
  assert.ok(await chart.locator('div').evaluateAll(nodes=>nodes.some(n=>getComputedStyle(n).backgroundColor==='rgb(114, 134, 154)')));
});
