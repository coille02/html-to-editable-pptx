import test from 'node:test';
import assert from 'node:assert/strict';
import {auditSource} from './source-facts.mjs';
import {reviewScope} from './qa-facts.mjs';
import {readFileSync} from 'node:fs';

const tasks=JSON.parse(readFileSync(new URL('../assets/benchmarks.json',import.meta.url),'utf8'));

const source=id=>tasks.find(t=>t.id===id).source;
const page={page:1,texts:['가상 사례'],tables:[],charts:[],notes:''};
function metrics(sourceText,...items) {
  return auditSource([{...page,texts:items.flat()}],{sourceText,brief:{slides:[{kind:'metrics',items}]}});
}
function table(sourceText,...rows) {
  return auditSource([{...page,tables:[rows]}],{sourceText});
}
function held(run) {
  try { assert.match(run().warnings.join(' '),/facts.unresolved/); }
  catch(e) { if(!/^\[facts\./.test(e.message)) throw e; }
}

test('rate labels require the source action and the displayed time basis',()=>{
  const s=source('ceph');
  for(const label of ['일일 적재','일일 적재량','하루 적재량'])
    assert.deepEqual(metrics(s,[label,'8TB']).warnings,[]);
  assert.deepEqual(metrics(s,['적재 속도','8TB/일']).warnings,[]);
  assert.deepEqual(metrics(s.replace('매일','하루에'),['적재 속도','8TB/일']).warnings,[]);
  assert.deepEqual(table(s,['항목','값'],['하루 적재량','8TB']).warnings,[]);
  assert.deepEqual(metrics('검증에서 매일 17GB를 전송했다.',['일일 전송량','17GB']).warnings,[]);
  held(()=>metrics(s,['적재 속도','8TB']));
  held(()=>metrics(s,['일일 적재','120TB']));
  held(()=>metrics(s,['적재 속도','8TB/월']));
  held(()=>metrics(s,['일일 적재','8TB/시간']));
  held(()=>metrics(s,['일일 삭제','8TB']));
  held(()=>metrics(s.replace('매일','한 번'),['일일 적재량','8TB']));
  held(()=>metrics(s.replace('적재했다','적재하지 않았다'),['일일 적재량','8TB']));
  held(()=>metrics(s+' 매일 3TB를 적재했다.',['일일 적재량','8TB']));
});

test('request totals and outcomes stay distinct across headings, metrics and notes',()=>{
  const s=source('idc'),rows=[['구분','건수'],['반납 요청','80건'],['정보 일치','74건'],['정보 불일치','6건']];
  assert.deepEqual(table(s,...rows).warnings,[]);
  assert.deepEqual(table(s,...rows.map((r,i)=>[...r,['비고','총계','대조','중단'][i]])).warnings,[]);
  assert.deepEqual(metrics(s,['정보 일치 건수','74건'],['정보 불일치 건수','6건']).warnings,[]);
  assert.deepEqual(metrics(s,['반납 요청 처리 결과','74건 일치']).warnings,[]);
  held(()=>metrics(s,['반납 요청 처리 결과','74건']));
  held(()=>metrics(s,['회수 완료','80건']));
  held(()=>table(s,['구분','지난 점검'],['정보 불일치','6건']));
  assert.throws(()=>metrics(s,['정보 일치 건수','6건']),/facts.binding/);
  assert.throws(()=>table(s,rows[0],['정보 일치','6건'],['정보 불일치','74건']),/facts.binding/);
  assert.throws(()=>auditSource([{...page,notes:'정보 일치 건수는 6건입니다.'}],{sourceText:s}),/facts.binding/);
});

test('monthly actuals and alternative estimates keep their own scenario and unit',()=>{
  const s=source('logs');
  assert.deepEqual(metrics(s,['대안 월 비용','640만원'],['현행 월 비용','900만원']).warnings,[]);
  assert.deepEqual(table(s,['구분','현행','대안'],['보관 기간','30일','14일'],['월 비용','900만원','640만원']).warnings,[]);
  assert.deepEqual(table(s,['구분','월 비용','보관 기간'],['현행','900만원','30일'],['대안','640만원','14일']).warnings,[]);
  held(()=>metrics(s,['대안 월 비용','900만원']));
  held(()=>metrics(s,['대안 연 비용','640만원']));
  held(()=>metrics(s,['대안 월 비용','640원']));
  held(()=>metrics(s,['현행 예상 월 비용','900만원']));
  held(()=>table(s,['항목','현행','대안'],['예상 월 비용','900만원','640만원']));
  held(()=>metrics(s+' 대안의 예상 월 비용은 450만원이다.',['대안 월 비용','640만원']));
});

test('a baseline and incident point are not interchangeable or proof of a maximum',()=>{
  const s=source('incident');
  assert.deepEqual(metrics(s,['평시 지연','12초'],['장애 시점 지연','86초'],['작업 분산 후 지연','18초']).warnings,[]);
  assert.deepEqual(table(s,['시점','지연 시간'],['평시','12초'],['장애 시점','86초'],['작업 분산 후','18초']).warnings,[]);
  assert.deepEqual(table(s,['시점','평시','장애 시점','작업 분산 후'],['지연 시간','12초','86초','18초']).warnings,[]);
  assert.deepEqual(table(s,['구분','지연 시간','설명'],['평시','12초','관측'],['장애 시점','86초','관측'],['작업 분산 후','18초','관측']).warnings,[]);
  held(()=>metrics(s,['평시 지연','86초']));
  held(()=>metrics(s,['평시 지연','18초']));
  held(()=>metrics(s,['장애 시점 최대 지연','86초']));
  held(()=>metrics(s,['평시 복구 지연','12초']));
  held(()=>metrics(s.replace('평소','점검 기간'),['평시 지연','12초']));
});

test('native text and notes bind the same concrete scope without a draft',()=>{
  for(const [id,label,value] of [['idc','정보 일치 건수','6건'],['logs','대안 월 비용','900만원'],
      ['incident','평시 지연','86초'],['ceph','일일 적재량','120TB']]){
    for(const content of [{texts:[label,value]},{notes:label+' '+value}]){
      assert.throws(()=>auditSource([{...page,...content}],{sourceText:source(id)}),/facts.binding/);
    }
  }
  held(()=>auditSource([{...page,notes:'일일 적재량 8TB/주'}],{sourceText:source('ceph')}));
});

test('missing measurements never transfer to a different subject or imply missing results',()=>{
  const review=(id,content)=>reviewScope([{...page,...content}],source(id)).join(' ');
  for (const [id,fields] of [
    ['ceph',['복구 속도','미측정']],['logs',['복원 비용·소요 시간','측정 제안']],
    ['idc',['회수 완료 건수','미집계']],['incident',['평시 수준까지 회복되지 않았다.']],
    ['reinvent',['도입 효과는 다루지 않음']]
  ]) assert.equal(review(id,{texts:['가상 사례',...fields]}),'');
  for(const [id,subject,status] of [
    ['ceph','복원 비용·복구 속도','미측정'], ['logs','복원 비용','미측정'],
    ['idc','회수율','미집계'],['incident','평시 회복 여부','미확인'],
    ['incident','평시 수준까지 회복','완료'],['reinvent','실제 도입 효과','미확인'],
    ['reinvent','도입 효과','미측정']
  ]) for(const content of [{texts:['가상 사례',subject,status]},{notes:subject+' '+status},{tables:[[['항목','상태'],[subject,status]]]}])
    assert.match(review(id,content),/scope\.(?:measurement|status)/,JSON.stringify(content));
});
