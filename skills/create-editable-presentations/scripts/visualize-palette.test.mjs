import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {launchChromium} from './browser-options.mjs';
import {renderReference} from './reference-layouts.mjs';
import {improvement,visualRoles} from './visualize-palette.mjs';
import {checkLayouts} from './source-facts.mjs';

const deck=(...slides)=>({lang:'ko',source:'운영 보고서',slides});
const chart={kind:'table',label:'시험 기간',title:'수집 결과',compare:true,note:'기간 내 관측값',
  rows:[['지표','기존 경로','새 경로'],['수집 지연 p95','42초','17초'],['누락률','0.8%','0.3%']]};
const metrics={kind:'metrics',label:'이중 기록',title:'저장 용량 변화',note:'전체 요청 기준',
  items:[['저장 용량','11% 증가','동시 기록'],['새 경로 용량','미측정','산출 전']]};
const split={kind:'actions',label:'검토',title:'연장 요청',note:'회의에서 결정',
  items:[['비결제','현재 시범 연장'],['결제','확대 보류 요청']]};

async function tab(t) {
  const browser=await launchChromium();
  t.after(()=>browser.close());
  return browser.newPage({viewport:{width:1280,height:720}});
}

test('Visualize paint is isolated from all slide geometry and type rules',async()=>{
  const css=await readFile(new URL('visualize.css',import.meta.url),'utf8');
  const blocks=css.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]*)\}/g);
  let count=0;
  for(const [,selector,body] of blocks) {
    assert.match(selector,/\[data-palette=visualize\]/);
    for(const d of body.split(';').map(t=>t.trim()).filter(Boolean)){
      assert.match(d,/^(?:--[a-z-]+|color|background-color|border-color):\s*(?:#[0-9a-f]{6}|white|var\(--[a-z-]+\))$/i);
      ++count;
    }
  }
  assert.ok(count>25);
});

test('only recognized lower-is-better decreases and verified numeric savings get green',()=>{
  for(const n of ['수집 지연 p95','누락률','Error rate','API latency'])assert.equal(improvement(n,'−2%p'),true);
  for(const n of ['성공률','거래 건수','오류율 목표','누락률 개선율','Income'])assert.equal(improvement(n,'−2%p'),false);
  assert.equal(improvement('누락률','+2%p'),false);
  const role=(metric,value)=>visualRoles({kind:'metrics',items:[[metric,value,'검토']]},'metric-columns')['item-1-value'];
  assert.equal(role('전력 비용','최대 25% 절감'),'improved');
  assert.equal(role('비용','10% 절감 미확인'),undefined);
  assert.equal(role('처리량','11% 증가'),undefined);
  assert.equal(role('저장 비용','미측정'),'unknown');
  assert.equal(role('지연 시간','11% 증가'),'attention');
});

test('body palette matches the selected web reference and leaves both covers, manual pages and native chart data alone',async t=>{
  const p=await tab(t);
  const input=deck({kind:'cover',label:'운영 검토',title:'수집 시범안'},chart,metrics,split,{...metrics,title:'기준별 저장 용량',layout:'evidence-pair'});
  const {html,plan}=await renderReference(input,{theme:'stage'});
  await p.setContent(html);
  assert.equal(plan.design.bodyPalette,'visualize');
  const prop=(selector,style='color')=>p.locator(selector).first().evaluate((n,k)=>getComputedStyle(n)[k],style);
  assert.equal(await p.locator('section[data-palette]').count(),3);
  assert.equal(await prop('.title-page','backgroundColor'),'rgb(255, 221, 18)');
  assert.equal(await prop('.bar-comparison','backgroundColor'),'rgb(250, 250, 249)');
  assert.equal(await prop('.plot-change'),'rgb(7, 127, 94)');
  assert.equal(await prop('.metrics .value'),'rgb(166, 95, 15)');
  assert.equal(await prop('[data-color-role=unknown]'),'rgb(95, 110, 133)');
  assert.equal(await prop('.decision-split .fill','backgroundColor'),'rgb(233, 238, 247)');
  assert.equal(await prop('.fill[data-color-role=hold]','backgroundColor'),'rgb(247, 239, 229)');
  const charts=await p.locator('[data-pptx-chart]').evaluateAll(ns=>ns.map(n=>JSON.parse(n.dataset.pptxChart)));
  assert.deepEqual(charts.map(c=>c.series[0].values),[[42,17],[0.008,0.003]]);
  for(const c of charts){
    assert.deepEqual(c.chartColors,['A67AF1','2E69EC']);
    assert.equal(c.options.dataLabelColor,'0F172A');
    assert.equal(c.options.catAxisLabelColor,'455368');
    assert.equal(c.options.valAxisLabelColor,'455368');
  }
  const positions=()=>p.locator('[data-deck-id]').evaluateAll(ns=>ns.map(n=>{
    const r=n.getBoundingClientRect();
    return [n.dataset.deckId,r.x,r.y,r.width,r.height,n.textContent,getComputedStyle(n).font];
  }));
  const saved=await positions();
  await p.locator('section[data-palette]').evaluateAll(ns=>ns.forEach(n=>n.removeAttribute('data-palette')));
  assert.deepEqual(await positions(),saved);
  const manual=await renderReference(input,{theme:'navy'});
  assert.doesNotMatch(manual.html,/ data-palette="visualize"/);
});

test('auto dark themes use readable light tables, and a custom metric layout preserves status colors',async t=>{
  const p=await tab(t);
  const table={kind:'table',label:'실적',title:'운영 현황',compare:true,note:'사내 집계',
    rows:[['항목','직전','현재'],['수집','100건','120건'],['성공','80건','102건'],['성공률','80%','85%']]};
  const tables=[table,{...table,compare:false,title:'실제 건수',rows:table.rows.slice(0,3)},
    {...table,compare:false,title:'대안 선택지',rows:[['구분','A','B'],['운영','자체','공급사'],['지원','직접','위탁']]}];
  const sample=deck(...tables,{...metrics,items:[...metrics.items,['처리 시간','30% 단축','현재 측정']]});
  const {plan,html}=await renderReference(sample);
  assert.equal(plan.design.theme,'charcoal');
  await p.setContent(html);
  const cells=await p.locator('td,th').evaluateAll(ns=>ns.map(el=>{
    const st=getComputedStyle(el);
    const light=rgb=>rgb.match(/\d+/g).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    const [lo,hi]=[light(st.color),light(st.backgroundColor)].sort((a,b)=>a-b);
    return [el.innerText,(hi+.05)/(lo+.05)];
  }));
  assert.ok(cells.length>=30);
  for (const [text,contrast] of cells) assert.ok(contrast>=4.5,text+' '+contrast);
  assert.deepEqual(await p.locator('.body-auto .value').evaluateAll(ns=>ns.map(n=>getComputedStyle(n).color)),
    ['rgb(166, 95, 15)','rgb(95, 110, 133)','rgb(7, 127, 94)']);
});

test('monthly activity and overlap remain source checked with the new palette',()=>{
  const rows=[['작업','기간'],['구축','3~4월'],['전환','4월']];
  const brief=deck({kind:'table',rows});
  const plan={design:{bodyPalette:'visualize'},slides:[{layout:'monthly-schedule',composition:'month-plan'}]};
  const page={page:1,charts:[],tables:[rows.map((r,i)=>[...r,...(i?['','']:['3월','4월'])])],
    tableFills:[[['','','EDF1F8','6938C8'],['','','2E69EC','6938C8'],['','','FFFFFF','6938C8']]]};
  checkLayouts([page],plan,brief);
  for(const [i,j,c] of [[1,2,'FFFFFF'],[2,2,'2E69EC'],[2,3,'2E69EC'],[0,3,'EDF1F8']]) {
    const changed=structuredClone(page);changed.tableFills[0][i][j]=c;
    assert.throws(()=>checkLayouts([changed],plan,brief),/facts.binding/);
  }
});
