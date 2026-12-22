import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderReference} from './reference-layouts.mjs';
import {checkLayouts} from './source-facts.mjs';
const deck=(...slides)=>({source:'투자 위원회 자료',lang:'ko',slides});
const terms={kind:'table',title:'공급사와 운영 주체',label:'대안 검토',note:'인건비 제외',
  rows:[['항목','대안 A','대안 B'],['초기 투자비','11.5억 원','8.4억 원'],['운영','외부','내부'],['계약','3년','1년']]};
const review={kind:'table',title:'서비스 무중단 증설 확인',label:'운영 검증',note:'사전 검증 환경',
  rows:[['기준','A','B'],['장비 추가','중단 후 반영','중단 없이 증설'],['유지보수','사내','외주']]};
const intro={kind:'actions',label:'도입 배경',title:'센터 이전 계획',
  items:[['승인','일정 확인'],['이관','작업 일정 협의'],['점검','복원 확인']],
  note:'제안액 8.4억 원은 부가세 별도 · 명세 합계는 제안액을 40만 원 초과'};
const request={...intro,label:'예산안',title:'투자 승인 요청',items:[['투자 제안액','부가세 별도 8.4억 원'],...intro.items],
  note:'발주 전 초과 금액 확인'};
test('Emphasize explicit proposal, option prices, unique title evidence and request without changing the copy',async()=>{
  const input=deck(intro,terms,review,request);
  const {html,plan}=await renderReference(input,{theme:'auto'});
  assert.deepEqual(plan.slides.map(p=>p.composition),['budget-brief','price-terms','comparison-table','budget-request']);
  assert.equal(plan.story.issues.filter(i=>i.code==='adjacent-role-change').length,0);
  const pages=html.match(/<section [\s\S]*?<\/section>/g);
  for(const [i,s] of input.slides.entries()){
    const clean=x=>x.replace(/<[^>]*>|\s/g,'');
    const visible=clean(pages[i]);
    for(const field of [s.title,s.label,...s.note.split(' · '),...(s.items??s.rows).flat()]) assert.ok(visible.includes(clean(field)),field);
    assert.equal(plan.slides[i].bodyFallback,false);
  }
  assert.match(pages[2],/<tr data-evidence=/);
});
test('Preserve explicit layouts, incompatible units, and ambiguous evidence',async()=>{
  const mixed=structuredClone(terms);mixed.rows[1][2]='840만 원';mixed.title='비용 항목과 계약 기준';
  const ambiguous=structuredClone(review);ambiguous.rows[2][2]='증설';
  const {html,plan}=await renderReference(deck({...intro,layout:'checklist'},{...terms,layout:'comparison-table'},mixed,ambiguous,
    {...request,layout:'editorial-index'}));
  assert.ok(plan.slides.every(p=>!['budget-brief','price-terms','budget-request'].includes(p.composition)));
  assert.doesNotMatch(html,/<tr data-evidence=/);
});
test('Cost and calendar layouts require their native objects',()=>{
  const empty={page:1,tables:[],charts:[]};
  for(const [layout,items] of [['month-plan',{}],['cost-bars',{tables:[[]]}],['cost-summary',{charts:[{}]}],['cost-summary',{tables:[[]]}],['price-terms',{}]]){
    assert.throws(()=>checkLayouts([{...empty,...items}],{slides:[{layout}]}),/facts.layout/);
  }
});

test('A title naming a task takes priority over a word buried in a different row',async()=>{
  const s={...review,title:'다음 과제는 물품 이력 관리',label:'후속 과제',
    rows:[['업무','기록','예외'],['물품 관리','장비','회수 누락'],['감사','변경 이력','만료']]};
  const {html}=await renderReference(deck(s));
  assert.match(html,/<tr data-evidence=[^>]*><td[^>]*>물품 관리<\/td>/);
});

test('Detect option and price swaps, incorrect display units and lost warranty terms in the exported view',()=>{
  const brief=deck({...terms,rows:[...terms.rows,['총비용','14.2억 원','9.35억 원']]});
  const plan={slides:[{layout:'cost-comparison',composition:'cost-summary'}]};
  const check=p=>checkLayouts([p],plan,brief);
  const page={page:1,tables:[terms.rows],charts:[{unit:'억 원',labels:['대안 A','대안 B'],
    series:[{name:'총비용',values:[14.2,9.35]}]}]};
  check(page);
  for(const mutate of [
    p=>p.charts[0].series[0].values.reverse(),
    p=>p.charts[0].labels.reverse(),
    p=>p.charts[0].unit='만 원',
    p=>p.charts[0].displayWarning='rounded',
    p=>p.tables[0].at(-1).pop()
  ]){
    const changed=structuredClone(page);
    mutate(changed);
    assert.throws(()=>check(changed),/facts.binding/);
  }
});
test('Verify schedule activity and concurrent work against the original periods',()=>{
  const rows=[['작업','기간'],['설치','3~4월'],['배포','4월']];
  const plan={slides:[{layout:'monthly-schedule',composition:'month-plan'}]};
  const check=p=>checkLayouts([p],plan,deck({...terms,rows}));
  const page={page:1,charts:[],tables:[rows.map((r,i)=>[...r,...(i?['','']:['3월','4월'])])],
    tableFills:[[['','','E8EDF1','FFDD12'],['','','345574','FFDD12'],['','','FFFFFF','FFDD12']]]};
  check(page);
  for (const mutate of [
    p=>p.tables[0][0][3]='5월',p=>p.tables[0][1][1]='4월',
    p=>p.tableFills[0][2][3]='FFF7CD',p=>p.tableFills[0][2][2]='345574'
  ]){
    const changed=structuredClone(page);
    mutate(changed);
    assert.throws(()=>check(changed),/facts.binding/);
  }
});

test('A scope with checks and a record has a common header. Long proposals keep the amount in bounds',async()=>{
  const scope={kind:'actions',label:'검사 절차',title:'외부 작업자 출입 검사',
    items:[['적용 대상','공장 방문자'],['입장 확인','승인번호 확인'],['예외 기록','처리 내역 보관']],note:'외부 방문자 기준'};
  const long=structuredClone(request);
  long.items[0]=['예산안','부가세 별도 987,654,321,000원'];
  const generic={...review,title:'성능 확인',rows:[['기준','A','B'],['확인','미정','미정'],['성능 비율','높음','낮음']]};
  const {plan,html}=await renderReference(deck(scope,long,generic));
  assert.equal(plan.slides[0].composition,'scope-checks');
  assert.equal(plan.slides[1].composition,'editorial-index');
  assert.equal(plan.slides[1].bodyFallback,true);
  assert.match(html,/987,654,321,000원/);
  assert.match(html,/<tr data-evidence=[^>]*><td[^>]*>성능 비율<\/td>/);
});
