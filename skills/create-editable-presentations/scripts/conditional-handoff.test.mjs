import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyChoice } from './body-layouts.mjs';
import { renderReference } from './reference-layouts.mjs';
import { launchChromium } from './browser-options.mjs';

const route={
  kind:'steps',label:'입고 검사',title:'신청 대조와 차이 확인 순서',note:'원본과 대조 기록 보관',
  items:[['수집기','입력 수집','입고 내역과\n창고 신청 기록'],['검사기','신청번호 대조','승인 유형 판정'],
    ['수집기','현장 알림','확인 대상만 검사 요청서 생성']]
};
const flow=s=>bodyChoice(s,'ordered-flow')?.composition;
const change=(r,c,v)=>{
  const s=structuredClone(route);
  s.items[r][c]=v;
  return s;
};
const ready={kind:'actions',label:'현장 준비',title:'점검할 항목',note:'정상 사례를 확인한 뒤 예외 처리 시작',
  items:[['정상','정상 신청'],['입력 오류','누락, 무효'],['창고 대조','창고 불일치, 수령자 이름 불일치, 입고 누락'],['후속 조치','확인 요청서 자동 생성']]};

test('only joined sources, a check and an explicitly conditional action form the two paths',()=>{
  assert.equal(flow(route),'conditional-handoff');
  assert.equal(flow({...route,title:'Check process',items:[
    ['App','Collect inputs','Order and\nReceipt'],['Worker','Compare IDs','Match orders'],
    ['App','Store alert','Open ticket only if needed']]}),'conditional-handoff');
  for(const s of [
    {...route,layout:'ordered-flow'}, {...route,title:'현장별 역할'}, {...route,items:route.items.toReversed()},
    {...route,source:'두 단계가 독립 동작'}, change(0,2,'실적 보고서\n신청 기록'),
    change(0,2,'인사과\n소속 직원 명단'),change(2,2,'알림 성공 시에만 담당자 요청서 제출'),
    {...route,note:'통지 전송 완료 후 요청서 제출'},
    change(0,2,'입고 결과\n신청 기록'), change(0,2,'입고 기록과\n입고 기록'),
    change(0,2,'입고 기록과\n창고 서류와\n현장 출입증'),change(0,1,'신청 승인'),
    change(1,1,'요청서 전달'), change(2,1,'자료 보관'),change(2,2,'모든 입고 요청서 제출'),
    ...['승인 여부 미확인','병렬 처리','순서가 아님','호출 흐름은 가설','알림을 먼저 보냄','조건부 제출 제외',
      '알림 후 확인 → 요청','신청 대조를 생략','수집기와 검사기는 연결하지 않음','No decision yet'].map(note=>({...route,note}))
  ]) assert.notEqual(flow(s),'conditional-handoff',JSON.stringify(s));
});

test('the editable handoff preserves each word, falls back on overflow and reflows automatic checks only',async t=>{
  const long=change(0,2,'공용전자문서보관소승인대조내역과\n신청 기록');
  const slides=[route,{...route,title:'수동 지정',layout:'ordered-flow'},
    {...long,title:'제출 확인 순서'}, ready,{...ready,title:'고정된 준비 항목',layout:'readiness-checklist'}];
  const {html,plan}=await renderReference({lang:'ko',source:'입고 기록',slides},{theme:'stage'});
  assert.deepEqual(plan.slides.map(p=>p.composition),[
    'conditional-handoff','ordered-flow','ordered-flow','readiness-checklist','readiness-checklist']);
  assert.equal(plan.slides[2].bodyFallback,true);
  const browser=await launchChromium();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  await page.setContent(html);
  const sections=page.locator('.slide');
  const diagram=sections.first().locator('main');
  const compact=s=>s.replace(/\s/g,'');
  assert.equal(compact(await diagram.innerText()),compact(route.items.flat().join('')));
  assert.equal(await diagram.locator('[data-deck-native="shape"][data-pptx-shape="line"]').count(),5);
  assert.equal(await diagram.locator('[data-deck-native="text"]').count(),10);
  assert.equal(await page.locator('[data-pptx-shape="rightArrow"]').count(),3);
  const [join,upper,lower]=await diagram.locator('[data-pptx-shape="rightArrow"]').evaluateAll(nodes=>
    nodes.map(el=>el.getBoundingClientRect().toJSON()));
  assert.ok(join.right<upper.left && upper.bottom<join.top && join.bottom<lower.top);
  assert.equal(await sections.nth(3).locator('.item').nth(2).locator('.detail [data-pptx-line]').count(),2);
  const sizes=i=>sections.nth(i).locator('.detail').evaluateAll(els=>els.map(el=>parseFloat(getComputedStyle(el).fontSize)));
  assert.ok((await sizes(3)).every(px=>px===28));
  assert.ok((await sizes(4)).every(px=>px===22));
});
