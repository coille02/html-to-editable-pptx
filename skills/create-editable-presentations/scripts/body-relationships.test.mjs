import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderReference} from './reference-layouts.mjs';
import {bodyChoice} from './body-layouts.mjs';

const slide=(title,items,kind='actions')=>({kind,title,label:'점검',items,note:'검토 현황'});
const render=(...slides)=>renderReference({lang:'ko',source:'운영 기록',slides});
const sections=html=>[...html.matchAll(/<section [\s\S]*?<\/section>/gu)].map(m=>m[0]);
const findings=[['관찰','같은 시각 쓰기 지연 증가'],['가설','읽기 부하와의 관계 미확인'],['영향','다른 지역의 영향 조사 중']];

test('an observation and two unresolved issues cannot acquire a causal path', async()=>{
  const incident=slide('영향 조사 현황',findings);
  const close=slide('후속 검토 제안',[['검토안','해당 기간 기록 대조'],['판단 요청','조사 진행 여부 검토']]);
  const {html,plan}=await render(incident,close,{...incident,title:'직접 지정',layout:'checklist'});
  assert.deepEqual(plan.slides.map(s=>s.composition),['evidence-review','proposal','checklist']);
  assert.deepEqual(plan.slides[0].bodyCandidates.slice(0,2),['evidence-review','review-rows']);
  assert.deepEqual(plan.slides[2].bodySignals,['user-layout']);
  const [first]=sections(html);
  assert.doesNotMatch(first,/data-pptx-shape="(?:line|ellipse)"/);
  assert.match(first,/data-deck-id="s1-item-1-field" data-deck-native="shape"/);
  for (const phrase of findings.flat()) assert.ok(first.includes(phrase),phrase);
  const english=slide('Investigation',[['Observed','Longer read times'],['Hypothesis','Slow cache'],['Unknown','Cause of invalidations']]);
  assert.equal(bodyChoice(english,'checklist').composition,'evidence-review');
  assert.equal(bodyChoice({...english,items:english.items.toReversed()},'checklist').composition,'review-rows');
});

test('a measured fallback keeps unverified claims separate even in architecture input',async()=>{
  const long=slide('장애 가설',[findings[0],['가설','네트워크트래픽증가와대기시간사이의인과관계미확인'],findings[2]],'architecture');
  const {html,plan}=await render(long);
  assert.equal(plan.slides[0].bodyFallback,true);
  assert.equal(plan.slides[0].composition,'review-rows');
  assert.doesNotMatch(sections(html)[0],/data-pptx-shape="(?:line|ellipse)"/);
  const competing=slide('분석 가설',[['부하 증가','지연 발생'],['가설 A','읽기 요청 증가'],['가설 B','쓰기 요청 증가']],'architecture');
  assert.equal(bodyChoice(competing,'evidence-pair').composition,'review-rows');
  assert.ok(html.includes(long.items[1][1]));
});

test('title and proposed explanations override a network branch without blocking a fitting base checklist',async()=>{
  const issue=slide('Replication hypotheses',[['Observation','Slow reads'],['Alternatives','Storage or routing'],['Unknown','Affected tenants']],'architecture');
  const alternative=slide('Network issues',[issue.items[0],['Possible explanation','Router load'],issue.items[2]],'architecture');
  const wide=[['데이터베이스부하관측치','Read latency increased'],['Hypothesis','Read amplification'],['Open question','Unknown cause']];
  const {plan,html}=await render(issue,alternative,slide('검증 가설',wide,'architecture'),slide('검증 결과',wide));
  assert.deepEqual(plan.slides.map(s=>s.composition),['evidence-review','evidence-review','review-compact','checklist']);
  assert.ok(plan.slides.slice(2).every(s=>s.bodyFallback));
  for(const section of sections(html).slice(0,3)) assert.doesNotMatch(section,/data-pptx-shape="(?:line|ellipse)"/);
});

test('a hypothesis in the slide note has the same force as one in the title', async()=>{
  const issue=slide('네트워크 지연 원인 조사',[['관측','응답 지연 발생'],['라우터','패킷 손실'],['스토리지','쓰기 부하 증가']],'architecture');
  const note='두 원인 모두 가설이며 인과관계는 미확인 상태';
  const {html,plan}=await render({...issue,note},{...issue,title:'네트워크 지연 원인 가설'},
    {...issue,title:'네트워크 구성',note:'실제 연결 구조'},
    {...issue,title:'원인 조사',note:note.normalize('NFD')},
    {...issue,title:'네트워크 실제 구성',note:'가설은 다음 장에서 검토합니다.'});
  assert.deepEqual(plan.slides.map(p=>p.composition),['review-rows','review-rows','network-branch','review-rows','network-branch']);
  assert.deepEqual(sections(html).map(s=>(s.match(/data-pptx-shape="line"/g)??[]).length),[0,0,4,0,4]);
  assert.ok(html.includes(note));
});

test('separate first-position requests can change emphasis in place',async()=>{
  const a=slide('Resource review',[['Approval','Replace printers'],['Estimate','Fixed price']]);
  const b=slide('Next steps',[['Decision','Choose vendor'],['Owner','Purchasing']]);
  const {plan}=await render(a,b);
  assert.deepEqual(plan.slides.map(s=>s.composition),['decision-focus','opening-request']);
});

test('explicit endpoints use one path, while a shared network root branches',async()=>{
  const transfer=slide('권역별 네트워크',[['범위','권역별 저장소'],['송신','지점 장비'],['수신','해당 권역 서버']],'architecture');
  const branch=slide('서비스 토폴로지',[['게이트웨이','요청 분류'],['읽기 노드','상품 조회'],['쓰기 노드','상품 등록']],'architecture');
  const {html,plan}=await render(transfer,branch,{...transfer,title:'기존 구성',layout:'topology-map'});
  assert.deepEqual(plan.slides.map(s=>s.composition),['transfer','network-branch','topology-map']);
  const [a,b]=sections(html);
  assert.equal(a.match(/data-pptx-shape="line"/g).length,1);
  assert.equal(a.match(/data-pptx-shape="ellipse"/g).length,2);
  assert.equal(b.match(/data-pptx-shape="line"/g).length,4);
  for (const part of [a,b]) {
    assert.equal(part.match(/data-deck-id="s\d-node-\d-(?:topic|detail)" data-deck-native="text"/g).length,6);
    assert.doesNotMatch(part,/<img |<svg /);
  }
});

test('emphasize one request in place without elevating an operational field',async()=>{
  const issue=slide('교체 시험 심의',[['제안','장비 교체 시험'],['결정 요청','시험 후 교체 여부 결정'],['미정','세부 일정']]);
  const {html,plan}=await render(issue);
  assert.equal(plan.slides[0].composition,'decision-focus');
  const [main]=sections(html);
  assert.ok(main.indexOf('장비 교체 시험') < main.indexOf('시험 후 교체 여부 결정'));
  assert.ok(main.indexOf('시험 후 교체 여부 결정') < main.indexOf('세부 일정'));
  assert.match(main,/data-deck-id="s1-item-2-field" data-deck-native="shape"/);
  assert.equal(bodyChoice(slide('로그',[['요청 크기','바이트'],['상태','코드']]),'decision-split'),null);
});

test('change adjacent geometry selectively, retaining matched series and explicit layouts',async()=>{
  const a=slide('현장 점검',[['장비','등록 상태'],['계정','사용자명'],['보관','현장 확인']]);
  const b=slide('출고 준비 사항 확인 전 점검 목록',[['대상','출고품'],['포장','수량 대조'],['장소','방문 접수']]);
  const c=slide('업무 기준',[['지원','현장 담당자'],['상담','평일'],['휴무','공휴일']]);
  const {plan}=await render(a,{...a,title:'지점 점검'},c,{...b,title:'수동 지정',layout:'checklist'});
  assert.deepEqual(plan.slides.map(s=>s.composition),['checklist','checklist','review-columns','checklist']);
  assert.deepEqual(plan.slides[2].bodyCandidates.slice(0,2),['review-columns','checklist']);
  const limits=slide('조사 한계',[['시점','개관 당시'],['운영','미확인'],['인원','미조사']]);
  const proposal=slide('최종 제안',[['제안','현장 조사'],['검토 요청','방문 여부 결정']]);
  const adjacent=await render(limits,proposal);
  assert.deepEqual(adjacent.plan.slides.map(s=>s.composition),['limits','decision-focus']);
  assert.deepEqual(adjacent.plan.slides[1].bodyCandidates.slice(0,3),['decision-focus','proposal','decision-split']);
});
