import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderReference} from './reference-layouts.mjs';
import {bodyChoice, timedSeries, varyAdjacentBodies} from './body-layouts.mjs';
import {auditSource} from './source-facts.mjs';
import {coverage} from './score-runs.mjs';

const page={label:'절차',title:'파일 수신',note:'처리 기록'};
const steps=keys=>({...page,kind:'steps',items:keys.map(k=>[k,'확인','검사 결과'])});
const flow=(a,b)=>steps(['점검',a,b]);
const table={...page,kind:'table',title:'응답 시간',rows:[['구간','지연'],['평소','12초'],['피크','86초'],['작업 후','18초']]};
const deck=(...slides)=>({lang:'ko',source:'내부 관측',slides});

const checklist=(title,keys,detail='확인')=>({...page,title,kind:'actions',items:keys.map(k=>[k,detail])});
function checklistPlan(...slides) {
  const plans=slides.map(s=>{
    const layout=s.layout??'checklist', explicit=!!s.layout;
    const choice=explicit?null:bodyChoice(s,layout);
    return {layout,explicit,composition:layout,bodySignals:[explicit?'user-layout':'actions'],...choice,
      bodyCandidates:choice?[choice.composition,layout]:[layout]};
  });
  varyAdjacentBodies(slides,plans);
  return plans;
}
const equipment=checklist('장비 점검',['전원','연결','냉각']);
const access=checklist('출입 관리',['신분증','방문증','입실 기록']);
const delivery=checklist('배송 확인',['목적지','수령인','연락처']);

test('different checklist topics use three compositions with the original fallback',()=>{
  const plans=checklistPlan(equipment,access,delivery);
  assert.deepEqual(plans.map(p=>p.composition),['checklist','review-columns','review-rows']);
  assert.deepEqual(plans[2].bodyCandidates,['review-rows','checklist']);
  assert.ok(plans[2].bodySignals.includes('changed-topics'));
});

test('checklist variety leaves comparisons, repeated topics and explicit layouts intact',()=>{
  for(const third of [{...delivery,title:'배송 조건 비교'},{...delivery,layout:'checklist'},{...equipment,title:'야간 장비 점검'}]) {
    const plans=checklistPlan(equipment,access,third);
    assert.deepEqual(plans.map(p=>p.composition),['checklist','review-columns','checklist']);
    assert.deepEqual(plans[2].bodyCandidates,['checklist']);
  }
  const repeated=checklistPlan(equipment,access,{...access,title:'야간 출입 관리'});
  assert.deepEqual(repeated.map(p=>p.composition),['checklist','checklist','checklist']);
});

test('long checklist details prefer rows even without a preceding checklist',()=>{
  const details='전산 기록에 표시된 주소와 배송지 정보를 대조하고 불일치한 항목을 문서에 별도로 기록';
  const long=checklist('주소 점검',['배송지','수신자','연락처'],details);
  for (const p of [checklistPlan(long)[0],checklistPlan(equipment,long)[1]]) {
    assert.deepEqual(p.bodyCandidates,['review-rows','checklist']);
    assert.deepEqual(p.bodySignals,['long-details']);
  }
  assert.equal(checklistPlan({...long,layout:'checklist'})[0].composition,'checklist');
});

test('one theme supports independent decisions on each slide and preserves manual choices',async()=>{
  const fork=flow('일치 시','불일치 시');
  const brief=deck(fork,{...fork,title:'직접 지정 순서',layout:'ordered-flow'},table,{...table,title:'직접 지정 표',layout:'number-table'},
    {...flow('검토','이관'),title:'처리 방법\n확인과 이관'},
    {...page,kind:'actions',title:'Log fields',items:[['Request type','Method'],['URL','Endpoint'],['Request size','Bytes']]});
  const copy=structuredClone(brief);
  const {html,plan}=await renderReference(brief,{theme:'paper'});
  assert.deepEqual(brief,copy);
  assert.equal(plan.design.theme,'paper');
  assert.deepEqual(plan.slides.map(p=>p.composition),['fork','ordered-flow','bar-comparison','number-table','process','checklist']);
  assert.deepEqual(plan.slides[0].bodyCandidates,['fork','ordered-flow']);
  assert.deepEqual(plan.slides[1].bodySignals,['user-layout']);
  assert.deepEqual(plan.slides[2].bodySignals,['aligned-durations']);
  assert.equal(plan.slides[3].bodyFallback,false);
  assert.equal((html.match(/data-pptx-chart="/g)??[]).length,1);
});

test('route opposing states without promoting a partial noun match or a successive task',()=>{
  for(const [a,b] of [['충족 시','미충족 시'],['If pass','If fail'],['When valid','When invalid'],['Success','Failure'],['Fail','Pass'],['Valid','Invalid']]) {
    assert.equal(bodyChoice(flow(a,b),'ordered-flow').composition,'fork');
  }
  for(const [a,b] of [['승인 요청','이상 유무 점검'],['승인','실패'],['검토','이관']]) {
    assert.notEqual(bodyChoice(flow(a,b),'ordered-flow')?.composition,'fork');
  }
  const pair={kind:'metrics',items:[['주소 불일치','5건','주소'],['이름 불일치','2건','이름']]};
  assert.equal(bodyChoice(pair,'evidence-pair'),null);
});

test('duration bars require comparable observations and keep the printed precision',()=>{
  assert.ok(timedSeries(table,'ko'));
  for(const row of [['Forecast','8초'],['예상치','9초'],['목표','35초'],['기타','0초'],['사후','17분'],['평균','약 5초'],['두 값','12.0초']]) {
    assert.ok(!timedSeries({...table,rows:[...table.rows,row]},'ko'));
  }
  assert.ok(!timedSeries({...table,title:'목표 지연'},'ko'));
  const pages=unit=>[{page:1,texts:[],notes:'',tables:[],charts:[{labels:['기존 경로','새 경로'],series:[{name:'수집 지연',values:[42,17]}],unit,decimalPlaces:1}]}];
  assert.deepEqual(coverage({required:['42.0초','17.0초','17분'],context:[]},pages('초')).missing,['17분']);
  const sourceText='수집 지연 p95 기존 경로 42초, 새 경로 17초.';
  assert.doesNotThrow(()=>auditSource(pages('초'),{sourceText}));
  assert.throws(()=>auditSource(pages('분'),{sourceText}),/facts/);
});

test('measured side rail can yield to a wider layout without dropping copy',async()=>{
  const title='현장 조사 이후 서비스 적용 범위와 제외 사항 확인을 위한 정기 점검 결과';
  const s={...page,title,kind:'actions',items:[['범위','점검 대상'],['부하','미확인'],['변경','조사 중']]};
  const {html,plan:{slides:[p]}}=await renderReference(deck(s));
  assert.equal(p.bodyCandidates[0],'limits');
  assert.equal(p.bodyFallback,true);
  assert.equal(p.composition,p.layout);
  assert.ok(html.includes('aria-label="'+title+'"'));
});

test('a proposed measurement preserves the two cost figures without claiming an unknown result',()=>{
  const choice=value=>bodyChoice({kind:'metrics',title:'비용 비교',note:'복구 비용 제외',
    items:[['기존','74만원','현재'],['대안','58만원','예상'],['복구 시간',value,'운영팀']]},'cost-breakdown');
  assert.equal(choice('우선 측정 제안').composition,choice('미측정').composition);
  assert.deepEqual(choice('측정 제안').bodySignals,['two-estimates','measurement-proposal']);
  assert.notEqual(choice('91만원')?.composition,'cost-gap');
});
