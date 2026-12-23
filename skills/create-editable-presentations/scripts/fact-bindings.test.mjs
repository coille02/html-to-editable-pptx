import test from 'node:test';
import assert from 'node:assert/strict';
import {auditSource} from './source-facts.mjs';

const page=(content={},index=1)=>({page:index,charts:[],tables:[],texts:[],notes:'',...content});
const run=(sourceText,content,extra=[])=>auditSource([page(content),...extra],{sourceText});
const series=(labels,values,unit='s',name='Latency')=>({labels,series:[{name,values}],unit});

test('English labels on either side of measurements stay paired under a change of order',()=>{
  for (const [source,labels] of [
    ['Latency was 10s before and 20s after.',['Before','After']],
    ['Latency rose from 10 seconds before deployment to 20 seconds after deployment.',['Before deployment','After deployment']],
    ['Latency: 10s during peak; 20s after recovery.',['Peak','Recovery']],
    ['Latency 10s (baseline), 20s (maintenance).',['Baseline','Maintenance']],
    ['Latency rose from 10s at baseline to 20s during maintenance.',['Baseline','Maintenance']]
  ]) {
    assert.deepEqual(run(source,{charts:[series(labels,[10,20])],notes:source}).warnings,[],source);
    assert.doesNotThrow(()=>run(source,{charts:[series([...labels].reverse(),[20,10])]}));
    assert.throws(()=>run(source,{charts:[series(labels,[20,10])]}),/facts/,source);
  }
});

test('a unit in a native header applies to every bare value in the column',()=>{
  const source='부산 9ms, 대전 25ms, 제주 14ms. 전체 대기 9초, 처리 25초, 전송 14초.';
  const table=[['지역','소요 시간 (ms)'],['제주','14'],['대전','25'],['부산','9']];
  assert.deepEqual(run(source,{tables:[table]}).warnings,[]);
  assert.throws(()=>run(source,{tables:[[['지역','소요 시간 (초)'],...table.slice(1)]]}),/facts.binding/);
  assert.throws(()=>run(source,{tables:[[table[0],['제주','25'],['대전','14'],table[3]]]}),/facts.binding/);
  assert.throws(()=>run(source,{tables:[table],notes:'제주 9ms, 부산 14ms.'}),/facts.binding/);
});

test('two dimensions distinguish the same labels across multiple series and transposed tables',()=>{
  const source='North: Pickup 9 minutes, Delivery 18 minutes. South: Pickup 5 minutes, Delivery 12 minutes.';
  const chart={labels:['Pickup','Delivery'],series:[{name:'North',values:[9,18]},{name:'South',values:[5,12]}],unit:'min'};
  const rows=[['Stage','North','South'],['Pickup','9 min','5 min'],['Delivery','18 min','12 min']];
  assert.deepEqual(run(source,{charts:[chart],tables:[rows]}).warnings,[]);
  assert.throws(()=>run(source,{charts:[{...chart,series:[...chart.series].map((s,i)=>({...s,values:chart.series[1-i].values}))}]}),/facts.binding/);
  assert.throws(()=>run(source,{tables:[rows],notes:'North: Pickup 5 min, Delivery 12 min.'}),/facts.binding/);
});

test('unresolved categories stay visible and unambiguous speaker conflicts still fail',()=>{
  const source='Measurements were 2s and 8s.';
  const chart=series(['Engine','Network'],[2,8],'s','Time');
  assert.equal(run(source,{charts:[chart]}).warnings.filter(w=>w.startsWith('[facts.unresolved]')).length,2);
  assert.throws(()=>run(source,{charts:[chart],notes:'Network 2s, Engine 8s.'}),/facts.binding/);
  for (const labels of [['','Network'],['Engine','Engine'],['Engine']])
    assert.throws(()=>run(source,{charts:[{...chart,labels}]}),/facts/);
});

test('a recap on another slide must agree with source-bound labels',()=>{
  const source='검색 지연은 평일 13초, 주말 21초였다. 캐시를 적용한 뒤 지연은 7초로 줄었다.';
  const charts=[series(['평일','주말','캐시 적용 후'],[13,21,7],'초','지연')];
  assert.deepEqual(run(source,{charts},[page({notes:'캐시 적용 후 7초, 평일 13초였습니다.'},2)]).warnings,[]);
  assert.throws(()=>run(source,{charts},[page({notes:'캐시 적용 후 13초, 평일 7초였습니다.'},2)]),/facts.binding/);
});

test('a complete category cannot disappear from a chart produced from an authored table',()=>{
  const sourceText='Alpha 1s, Beta 4s, Gamma 3s.';
  const brief={slides:[{kind:'table',rows:[['Group','Time'],['Alpha','1s'],['Beta','4s'],['Gamma','3s']]}]};
  const chart=series(['Alpha','Gamma'],[1,3],'s','Time');
  assert.throws(()=>auditSource([page({charts:[chart]})],{sourceText,brief}),/facts.binding/);
});

test('an exact monthly point takes priority over a breakdown introduced by the same heading',()=>{
  const source='신규 대출은 6월 65건, 7월 73건이다. 7월 신규 대출은 분류에 따라 단행본 43건, 정기 간행물 30건이다.';
  const charts=values=>[series(['6월','7월'],values,'건','신규 대출')];
  assert.deepEqual(run(source,{charts:charts([65,73])}).warnings,[]);
  assert.throws(()=>run(source,{charts:charts([65,43])}),/facts/);
  const ambiguous=source+' 신규 대출은 6월 65건, 7월 70건이다.';
  const warnings=run(ambiguous,{charts:charts([65,73])}).warnings;
  assert.equal(warnings.length,1);
  assert.match(warnings[0],/^\[facts.unresolved\].*7월/);
});

test('source evidence, not the brief, authorizes visible labels and numbers',()=>{
  const sourceText='북부 배송 건수는 8월 12건, 9월 19건이다. 합계는 31건이다. 자전거 8건, 차량 11건이다.';
  const slides=[{kind:'lead',value:'31건',caption:'북부 배송 합계'},
    {kind:'metrics',items:[['자전거','8건'],['차량','11건']]}];
  const audit=(a,b,source=sourceText)=>auditSource([page({texts:['31건','북부 배송 합계']}),
    page({texts:['자전거',a,'차량',b]},2)],{sourceText:source,brief:{slides}});
  assert.deepEqual(audit('8건','11건').warnings,[]);
  assert.throws(()=>audit('11건','8건'),/facts.binding/);
  assert.throws(()=>audit('12건','11건'),/facts.binding/);
  assert.match(audit('8건','11건',sourceText.replace('19건','20건')).warnings[0],/북부 배송 합계/);
  assert.match(audit('8건','11건',sourceText.replace('북부 배송','남부 배송')).warnings[0],/북부 배송 합계/);
});

test('require all caption terms in the measured clause and retain unrelated ambiguity',()=>{
  const sourceText='검토 대상 후보는 동부 지점 직원 16명이다. 점검안은 출근 직후 25분간 적용한다. 제한 시간은 3초다.';
  const items=[['지점 직원 후보','16명'],['점검 기간','25분'],['연결 제한','3초']];
  const report=auditSource([page({texts:items.flat()})],{sourceText,brief:{slides:[{kind:'metrics',items}]}});
  assert.equal(report.warnings.length,1);
  assert.match(report.warnings[0],/^\[facts.unresolved\].*연결 제한/);
});

test('standalone cards and notes preserve identity without relying on a brief',()=>{
  const source='분류별 주문은 도서 75건, 문구 17건이다.';
  for (const texts of [['도서','일반 상품','17건','문구','75건'],['도서 17건','문구 75건'],['도서','총 17건','문구','총 75건']])
    assert.throws(()=>run(source,{texts}),/facts.binding/);
  assert.throws(()=>run(source,{notes:'도서는 17건, 문구는 75건.'}),/facts.binding/);
  assert.doesNotThrow(()=>run(source,{texts:['도서','75건','문구','17건']}));
});

test('avoid unit borrowing, prefix integers and unsupported subjects',()=>{
  const source='East 8s, West 11s.';
  const charts=[series(['East','West'],[8,11],'s','Time')];
  assert.throws(()=>run(source,{charts,notes:'11s East, 8s West.'}),/facts.binding/);
  assert.throws(()=>run(source,{tables:[[['Area','Time (ms)'],['East','8s']]]}),/facts.binding/);
  assert.throws(()=>run(source,{charts:[series(['East','West'],[8,11],'s','Time (ms)')]}),/facts.binding/);
  assert.ok(run(source,{charts,notes:'Delta 8s, Echo 11s.'}).warnings.length);
  assert.ok(run('East: Outbound 8s, West: Outbound 11s.',{charts}).warnings.length);
  assert.ok(run('20 workers 8s, 30 workers 11s.',{charts:[series(['2','3'],[8,11],'s','Workers')]}).warnings.length);
});

test('digits in site names identify a subject, not just a period or the quantity itself',()=>{
  for(const [a,b] of [['센터1','센터2'],['IDC1','IDC10'],['DC-1','DC-2']]) {
    const source=a+' 8건, '+b+' 13건.';
    assert.deepEqual(run(source,{texts:[b,'13건',a,'8건'],notes:a+'은 8건, '+b+'는 13건.'}).warnings,[]);
    for(const content of [{texts:[a+' 13건, '+b+' 8건']},{texts:[b,'8건',a,'13건']},
      {notes:a+'은 13건, '+b+'는 8건.'}]) assert.throws(()=>run(source,content),/facts.binding/,a);
  }
  assert.doesNotThrow(()=>run('7월 20건, 7월 조치 18건.',{texts:['7월', '18건']}));
});

test('a local Korean quantity predicate and its duration can supply a metric name',()=>{
  const metric=(sourceText,caption,value)=>auditSource([page({texts:[value,caption]})],
    {sourceText,brief:{slides:[{kind:'lead',value,caption}]}});
  const source='일일 처리 시험에서 24TB를 적재했다. 매일 12TB를 삭제했다.';
  assert.deepEqual(metric(source,'적재량','24TB').warnings,[]);
  assert.throws(()=>metric(source,'적재량','12TB'),/facts.binding/);
  const duration='기존안은 감사 기록을 60일 동안 보관하며 비용은 8만원이다. 대안은 감사 기록을 15일 동안 보관하고 비용은 3만원이다.';
  const table=(a,b)=>run(duration,{tables:[[['항목','기존안','대안'],['감사 보관 기간',a,b],['비용','8만원','3만원']]]});
  assert.deepEqual(table('60일','15일').warnings,[]);
  assert.throws(()=>table('15일','60일'),/facts/);
  const review=metric(source,'복구량','24TB');
  assert.match(review.warnings[0],/facts.unresolved.*복구량.*24TB.*--facts/);
  assert.equal(metric(source,'적재량','24TB').metricMatches,1);
});

test('retain the named subject in from-to clauses but never borrow a different metric',()=>{
  const check=(sourceText,value,caption='장애 시점 처리 지연')=>auditSource([page({texts:[value,caption]})],
    {sourceText,brief:{slides:[{kind:'lead',value,caption}]}});
  const source='요청 처리 지연이 평소 5초에서 장애 시점 26초로 증가했다.';
  assert.deepEqual(check(source,'26초').warnings,[]);
  assert.throws(()=>check(source,'5초'),/facts/);
  assert.match(check('요청 처리 지연이 평소 5초였다. 장애 시점 복구 시간은 26초였다.','26초').warnings[0],/facts.unresolved/);
  assert.match(check(source,'26초','장애 시점 전송 지연').warnings[0],/facts.unresolved/);
  assert.match(check('처리 지연이 평소 5초에서 장애 시점 복구 시간이 26초로 바뀌었다.','26초').warnings[0],/facts.unresolved/);
});

test('a shared value or numeric prefix alone cannot bind a subject, but a reviewed source alias can',()=>{
  const check=(sourceText,caption,facts)=>auditSource([page({texts:['8건',caption]})],
    {sourceText,facts,brief:{slides:[{kind:'lead',caption,value:'8건'}]}});
  assert.match(check('센터10 8건.','센터1').warnings[0],/facts.unresolved/);
  const quote='승인 대기 8건',caption='추가 검토가 필요한 신청';
  const facts={version:1,metrics:[{name:caption,aliases:['승인 대기'],quote,unit:'건',values:{'*':8}}]};
  assert.match(check(quote,caption).warnings[0],/facts.unresolved.*승인 대기 8건.*--facts/);
  assert.deepEqual(check(quote,caption,facts).warnings,[]);
  assert.throws(()=>check('승인 대기 2건. 거부 8건.',caption,facts),/facts.ledger/);
});

test('site totals in sentences and notes have explicit owners, consecutive label shapes do not',()=>{
  const source='센터1 8건, 센터2 13건.';
  for(const swap of ['센터1의 실적 13건, 센터2의 실적 8건.', '센터1은 총 13건, 센터2는 총 8건입니다.','센터 1 13건, 센터 2 8건.','비교 결과는 센터1 13건과 센터2 8건이다.']){
    assert.throws(()=>run(source,{texts:[swap]}),/facts.binding/);
    assert.throws(()=>run(source,{notes:swap}),/facts.binding/);
  }
  for(const values of [['8건','13건'],['13건','8건']])
    assert.match(run(source,{texts:['센터1','센터2',...values]}).warnings[0],/facts.unresolved/);
});

test('do not borrow part of a weekday, the first site of a sum or a different site with the same metric',()=>{
  const check=(sourceText,caption,value)=>auditSource([page({texts:[value,caption]})],
    {sourceText,brief:{slides:[{kind:'lead',caption,value}]}}).warnings;
  for(const site of ['센터1','IDC1'])assert.deepEqual(check(site+'은 8TB를 적재했다.',site+' 적재량','8TB'),[]);
  assert.match(check('월요일 8TB를 적재했다.','월 적재량','8TB')[0],/facts.unresolved/);
  assert.match(check('센터1 8건, 센터2 13건. 합계 21건.','센터1 합계','21건')[0],/facts.unresolved/);
  assert.match(check('서울 센터1 점검 완료 8건.','부산 센터2 점검 완료','8건')[0],/facts.unresolved/);
});

test('an excluded subject cannot supply a missing term in an affirmative label',()=>{
  for(const [sourceText,excluded,actual,value] of [['원본이 아닌 백업 용량은 10TB.','원본 용량','백업 용량','10TB'],
    ['실적이 아니라 예상 비용은 10만원이다.','실적 비용','예상 비용','10만원']]){
    const table=label=>run(sourceText,{tables:[[['항목','값'],[label,value]]]}).warnings;
    const lead=caption=>auditSource([page({texts:[value,caption]})],
      {sourceText,brief:{slides:[{kind:'lead',caption,value}]}}).warnings;
    for(const check of [table,lead]){
      if (excluded==='실적 비용') assert.throws(()=>check(excluded),/facts.target/);
      else assert.match(check(excluded)[0],/facts.unresolved/);
      assert.deepEqual(check(actual),[]);
    }
  }
});
