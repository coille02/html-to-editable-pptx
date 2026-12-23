import test from 'node:test';
import assert from 'node:assert/strict';
import {auditSource, checkLayouts} from './source-facts.mjs';

const input = '도서관 2026년 3분기 현황. 신청자는 2분기 800명, 3분기 960명이다. 실제 참석은 2분기 640명, 3분기 720명이다. 신청자 대비 참석률은 80%에서 75%로 5%p 하락했다. 만족도 응답자 180명 중 긍정 응답은 92%다. 불참 이유는 조사하지 않았다. 다음 분기 대기자 알림은 검토 중이다. 시행은 미확정이다.';
const table = [['지표','2026년 2분기','2026년 3분기'],['신청','800명','960명'],['실제 참석','640명','720명']];
const chart = {labels:['2분기','3분기'],series:[{name:'신청',values:[800,960]},{name:'실제 참석',values:[640,720]}]};
const run = (overrides, facts, sourceText = input) => auditSource([{page:1, texts:[], tables:[], charts:[], notes:'', ...overrides}], {sourceText,facts});
test('source audit rejects a valid number for the wrong role, metric, period, or basis',()=>{
  assert.doesNotThrow(()=>run({tables:[table],charts:[chart],notes:'3분기에는 신청 960명, 실제 참석 720명입니다. 긍정 응답 92%는 응답자 180명 기준입니다.'}));
  for (const rows of [[table[0],['참석자','800명','960명']],[['지표','3분기','2분기'],table[1]], [table[0],['신청','960명','800명']]]) {
    assert.throws(()=>run({tables:[rows]}),/facts/);
  }
  for (const text of ['신청자 대비 참석률 92%','3분기 참석 인원 640명','응답자 960명 기준','긍정 응답 99%','대기자 알림은 다음 분기부터 시행','불참 이유 조사 여부 검토','시행 확정']) {
    assert.throws(()=>run({notes:text}),/facts/,text);
  }
  assert.throws(()=>run({charts:[{...chart,series:[{name:'신청',values:[800,990]}]}]}),/facts/);
  assert.throws(()=>run({charts:[{...chart,series:[{name:'신청',values:[640,720]}]}]}),/facts/);
  assert.throws(()=>run({charts:[{...chart,labels:['3분기','2분기']}]}),/facts/);
  assert.throws(()=>run({charts:[{labels:['2분기','3분기'],series:[{name:'참석률',values:[0.80,0.92]}],percent:true}]}),/facts/);
});
test('do not allow arbitrary numbers in visible text or speaker notes',()=>{
  assert.throws(()=>run({texts:['99%']}),/facts/);
  assert.throws(()=>run({notes:'응답률 97%'}),/facts/);
  assert.doesNotThrow(()=>run({texts:['신청 +160명 / 실제 참석 +80명','참석률 80% → 75%','검토 중','시행 미확정'],notes:'신청은 160명, 실제 참석은 80명 늘었습니다.'}));
  assert.doesNotThrow(()=>run({texts:['신청 +160명 (+20%)','참석률 5%p 하락','미참석 사유는 조사하지 않음']}));
});
test('operator ledger supports arbitrary metrics, source-anchored units and period mapping',()=>{
  const text='북부 직영 1분기 70건, 2분기 90건. 남부 직영 1분기 40건, 2분기 60건.';
  const facts={version:1, metrics:[{name:'북부',aliases:['North'],unit:'건',quote:'북부 직영 1분기 70건, 2분기 90건',values:{'1분기':70,'2분기':90}},{name:'남부',unit:'건',quote:'남부 직영 1분기 40건, 2분기 60건',values:{'1분기':40,'2분기':60}}]};
  const rows = [['센터','1분기','2분기'],['North','70건','90건'],['남부','40건','60건']];
  assert.doesNotThrow(()=>run({tables:[rows]},facts,text));
  assert.throws(()=>run({tables:[[rows[0],['North','40건','60건']]]},facts,text),/facts/);
  assert.throws(()=>run({texts:['North 1분기 90건']},facts,text),/facts/);
  assert.throws(()=>run({},facts,'북부 직영 1분기 99건'),/facts/);
  assert.throws(()=>run({texts:['남부 70건']},facts,text),/facts/);
  assert.throws(()=>run({notes:'2분기 북부는 60건이다.'},facts,text),/facts/);
});
test('planned chart and table must be materialized in the PPTX',()=>{
  const page = {page:1,charts:[chart],tables:[]};
  assert.throws(()=>checkLayouts([page],{slides:[{layout:'number-table'}]}),/layout/);
  assert.throws(()=>checkLayouts([{page:1,charts:[],tables:[table]}],{slides:[{layout:'bar-comparison'}]}),/layout/);
  assert.doesNotThrow(()=>checkLayouts([page],{slides:[{layout:'bar-comparison'}]}));
});

test('Korean denominator, split metric shapes and ambiguous decisions',()=>{
  assert.doesNotThrow(()=>run({notes:'2분기 신청 800명 중 640명이 참석했고, 3분기에는 960명 중 720명이 참석했습니다.'}));
  assert.throws(()=>run({notes:'전체 신청자 기준 만족도 92%'}),/facts.basis/);
  assert.throws(()=>run({tables:[[['지표','2분기','3분기'],['신청','800','990']]]}),/facts.value/);
  assert.throws(()=>run({notes:'차기 시행 승인 완료'}),/facts.decision/);
  const sourceText='비결제 시범. 10월 점검 대상 200건 중 188건을 완료했고 11월에는 240건 중 234건을 완료했다. 완료율은 각각 94%와 97.5%였다. 설치 결과는 미조사. 다음 완료율 목표는 98% 이상이다.';
  const pages=[{page:1,texts:['설치 성공률','97.5%'],notes:'',tables:[],charts:[]}];
  assert.doesNotThrow(()=>run({tables:[[['지표','10월','11월'],['점검 대상','200건','240건'],['점검 완료','188건','234건']]]},undefined,sourceText));
  assert.throws(()=>auditSource(pages,{sourceText,brief:{slides:[{kind:'metrics',items:[['설치 성공률','97.5%','원문']]}]}}),/facts.metric/);
  assert.throws(()=>run({notes:'점검 완료율 98% 달성'},undefined,sourceText),/facts.target/);
  assert.throws(()=>run({notes:'패치 성공률 97.5%'},undefined,sourceText),/facts.metric/);
});
test('required evidence must be attributed on the slide with the right period',()=>{
  const src='북부 1분기 70건, 2분기 90건.';
  const entry={name:'북부',quote:src,unit:'건',values:{'1분기':70,'2분기':90},required:true};
  const opts={version:1,metrics:[entry]};
  assert.throws(()=>run({notes:src},opts,src),/facts.missing/);
  assert.throws(()=>run({texts:['북부 70건','북부 90건']},opts,src),/facts.missing/);
  assert.throws(()=>run({texts:[src]},{...opts,metrics:[{...entry,values:{'1분기':90}}]},src),/facts.ledger/);
  assert.doesNotThrow(()=>run({tables:[[['센터','1분기','2분기'],['북부','70건','90건']]]},opts,src));
});
test('reviewed rates allow verified percentage points and keep separate future targets',()=>{
  const sourceText='10월과 11월 집계. 완료율은 각각 94%와 97.5%였다. 다음 완료율 목표는 98% 이상이다. 점검 완료 188건. 미완료 6건.';
  const facts={version:1,metrics:[
    {name:'완료율',quote:'완료율은 각각 94%와 97.5%였다',unit:'%',values:{'10월':94,'11월':97.5},required:true},
    {name:'점검 완료',aliases:['완료'],unit:'건',quote:'점검 완료 188건',values:{'*':188}}]};
  const result=delta=>run({texts:['미완료 6건','다음 완료율 목표 98% 이상'],tables:[[['기준','10월','11월','변화 (계산)'],['점검 완료율','94%','97.5%',delta]]]},facts,sourceText);
  assert.equal(result('+3.5%p').computed,1);
  assert.throws(()=>result('+4%p'),/facts.value/);
});

test('Studio schedules preserve the source intervals and distinguish parallel from inactive cells',()=>{
  const rows=[['업무','기간'],['기획','1~2월'],['개발','2~3월'],['운영','4월']];
  const brief={slides:[{kind:'table',rows}]};
  const plan={design:{edition:'studio',bodyPalette:'visualize'},slides:[{composition:'month-plan',treatment:'calendar'}]};
  const table=rows.map((row,i)=>row.concat(i?['','','','']:['1월','2월','3월','4월']));
  const fills=[
    ['EDECE6','FFDD12','EDECE6','EDECE6'],
    ['191B1E','FFDD12','FFFFFF','FFFFFF'],
    ['FFFFFF','FFDD12','191B1E','FFFFFF'],
    ['FFFFFF','FFF7CD','FFFFFF','191B1E']
  ].map(colors=>['','',...colors]);
  const page={page:1,tables:[table],tableFills:[fills],charts:[]};
  assert.doesNotThrow(()=>checkLayouts([page],plan,brief));
  for(const [row,col,color] of [[1,2,'FFFFFF'],[1,3,'FFF7CD'],[3,3,'FFDD12'],[2,5,'191B1E']]){
    const altered=structuredClone(page);
    altered.tableFills[0][row][col]=color;
    assert.throws(()=>checkLayouts([altered],plan,brief),/facts.binding/);
  }
  for (const other of [{design:{}},{slides:[{composition:'month-plan'}]}])
    assert.throws(()=>checkLayouts([page],{...plan,...other},brief),/facts.binding/);
  const shifted=structuredClone(page);
  shifted.tables[0][0][2]='2월';
  assert.throws(()=>checkLayouts([shifted],plan,brief),/facts.binding/);
});
