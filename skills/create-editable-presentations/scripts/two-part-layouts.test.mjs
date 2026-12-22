import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bodyChoice,decision} from './body-layouts.mjs';
import {renderReference} from './reference-layouts.mjs';
import {launchChromium} from './browser-options.mjs';

const stage={kind:'actions',label:'처리 순서',title:'입력을 해석한 뒤 응답 생성',
  items:[['해석기','입력 문맥 해석'],['생성기','출력 토큰 생성']],note:'결합 구성에서 측정한 최대 속도'};
const routes={kind:'actions',label:'데이터 적재',title:'서로 다른 두 수집 경로',
  items:[['애플리케이션','직접 전송 → 로그 테이블'],['데이터베이스','변경분 복제 → 복제 테이블']],note:'자동 복제는 미리 보기'};
const choose=s=>bodyChoice(s,'evidence-pair')?.composition;

test('two stages need a forward sequence and ordered roles',()=>{
  assert.equal(choose(stage),'two-stage');
  assert.equal(choose({...stage,items:[['입력','데이터 읽기'],['출력','결과 기록']]}),'two-stage');
  assert.equal(choose({...stage,label:'역할',title:'두 처리기'}),undefined);
  assert.equal(choose({...stage,items:stage.items.toReversed()}),undefined);
  for(const note of ['처리 순서 미정','가설','두 단계는 독립 동작','역순으로 수행','연결하지 않음','동시에 처리','처리 순서가 아님']) {
    assert.equal(choose({...stage,note}),undefined,note);
  }
  assert.equal(choose({...stage, label:'Processing sequence',title:'Two stages',
    items:[['First','Input processing'],['Second','Output generation']]}),'two-stage');
});

test('unrelated pairs never gain a connection or a common endpoint',()=>{
  assert.equal(choose(routes),'paired-routes');
  for (const detail of ['다른 경로','a → b → c','a ← b','→ b','a →','a → b ← c']) {
    assert.notEqual(choose({...routes,items:[routes.items[0],['second',detail]]}),'paired-routes');
  }
  assert.equal(choose({...routes,layout:'evidence-pair'}),undefined);
});

test('native links follow the brief, explicit layout wins and the canvas stays warm',async()=>{
  const slides=[{kind:'cover',label:'설계',title:'수집 시스템'},stage,routes,{...stage,title:'수동 지정',layout:'evidence-pair'}];
  const {html,plan}=await renderReference({lang:'ko',source:'원문',slides},{theme:'stage'});
  assert.deepEqual(plan.slides.map(p=>p.composition),['type-cover','two-stage','paired-routes','evidence-pair']);
  const browser=await launchChromium();
  try {
    const p=await browser.newPage({viewport:{width:1280,height:720}});
    await p.setContent(html);
    const slide=p.locator('.slide');
    const links='[data-pptx-shape="rightArrow"]';
    for(const [index,n] of [0,1,2,0].entries())assert.equal(await slide.nth(index).locator(links).count(),n);
    assert.equal(await p.locator('img').count(),0);
    for(const i of [1,2]){
      const box=slide.nth(i);
      assert.equal(await box.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(250, 250, 249)');
      assert.ok(await box.locator('.note').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=28));
      const flat=s=>s.replace(/[\s→]/gu,'');
      assert.equal(flat(await box.locator('main').innerText()),flat(slides[i].items.flat().join('')));
    }
  } finally {await browser.close();}
});

test('operations use request metrics without implying an approval',()=>{
  for(const phrase of ['요청 집중도','요청 난도','요청 지연','요청 실패율'])assert.ok(!decision.test(phrase));
  for(const phrase of ['승인 요청','연장 요청','예산 요청'])assert.ok(decision.test(phrase));
});

test('explicit uncertainty, reverse order or contradictory directions suppress arrows',()=>{
  for(const note of ['두 단계 사이에 연결 없음','순서 없이 진행','장치를 따로 시험','출력을 먼저 측정하고 입력은 나중에 측정','output before input']){
    assert.equal(choose({...stage,note}),undefined,note);
  }
  assert.equal(choose({...stage,source:'두 단계는 독립 동작'}),undefined);
  assert.equal(choose({...routes,note:'경로는 아직 검토 중'}),undefined);
  for(const detail of ['변환 → 수집 ↠ 저장소','가 → 나 ⇆ 다','가 → 나 <- 다']){
    assert.equal(choose({...routes,items:[routes.items[0],['둘째',detail]]}),undefined);
  }
});

test('step numbers cannot contradict input and output order',()=>{
  assert.equal(choose({...stage,items:[['1단계','읽기'],['2단계','기록']]}),'two-stage');
  for(const items of [[['2단계','입력 A'],['1단계','출력 B']],[['입력','2단계 원문'],['출력','1단계 형식']],
    [['Step 2','Input signal'],['Step 1','Output brightness']],[['1단계','출력'],['2단계','입력']]]) {
    assert.equal(choose({...stage,items}),undefined);
  }
  for(const note of ['단계가 아닌 점검 항목','출력 후 입력 확인','Proposed flow']) {
    assert.equal(choose({...stage,note}),undefined);
  }
});

test('reading sizes increase only when the locked lines and table still fit',async()=>{
  const plain={kind:'actions',label:'운영',title:'진단할 항목',items:[['상태','경고 확인'],['지연','영향 확인'],['복구','추이 확인']],note:'데이터 보호 수준 확인'};
  const table={kind:'table',label:'안내',title:'기능 비교',rows:[['도구','기능'],['A','점검'],['B','조회']],note:'기능별 선택'};
  const slides=[{kind:'cover',label:'검토',title:'시스템 운영'},plain,table,{...plain,title:'다음 점검 항목',layout:'checklist'}];
  const {html}=await renderReference({lang:'ko',source:'원문',slides},{theme:'stage'});
  const browser=await launchChromium();
  try {
    const p=await browser.newPage({viewport:{width:1280,height:720}});
    await p.setContent(html);
    const size=(i,q)=>p.locator('.slide').nth(i).locator(q).first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
    assert.equal(await size(1,'h1'),52);
    assert.equal(await size(1,'.detail'),28);
    assert.equal(await size(2,'td'),27);
    assert.equal(await size(3,'h1'),46);
    assert.equal(await p.locator('.slide [data-limit],.slide td').evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1).length),0);
  } finally {await browser.close();}
});
