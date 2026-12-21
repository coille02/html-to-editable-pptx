import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isSimulation,reviewScope,verifyDeck} from './qa-facts.mjs';

const pages=(...lines)=>lines.map((line,i)=>({page:i+1,texts:[line],tables:[],charts:[],notes:''}));
const review=(line,source)=>reviewScope(pages(line),source).join(' ');

test('a negative decision cannot authorize an approval, nor is a precondition an approval',()=>{
  for (const source of ['백업 이전을 승인하지 않았다.','백업 이전은 아직 미정이다.','교육 시행 완료. 백업 이전은 미승인이다.']) {
    assert.match(review('백업 이전 승인 완료',source),/scope.decision/);
    assert.match(review('백업 이전을 승인했습니다.',source),/scope.decision/);
    assert.equal(review('백업 이전 승인 완료 전 확인 사항',source),'');
  }
  assert.match(review('The migration was approved.','The migration was not approved.'),/scope.decision/);
  assert.equal(review('교육 시행 완료','교육 시행 완료. 백업 이전을 승인하지 않았다.'),'');
  assert.equal(review('백업 이전 승인 완료','백업 이전 승인 완료.'),'');
  const mixed='교육 승인 완료. 백업 이전을 승인하지 않았다.';
  assert.match(reviewScope([{...pages('')[0],texts:['백업 이전','승인 완료']}],mixed).join(' '),/scope.decision/);
});

test('a measurement status follows its subject in text, notes and table rows',()=>{
  const source='개발망 지연은 10초로 측정했다. 운영망 지연은 미측정이다.';
  assert.match(review('개발망 지연 미측정',source),/scope.measurement/);
  assert.equal(review('운영망 지연 미측정',source),'');
  assert.match(reviewScope([{...pages('')[0],texts:['개발망 지연','미측정']}],source).join(' '),/scope.measurement/);
  const [p]=pages('점검 상태');
  p.notes='개발망 지연은 측정하지 않았습니다.';
  assert.match(reviewScope([p],source).join(' '),/scope.measurement/);
  p.notes='';
  p.tables=[[['지표','상태'],['개발망 지연','미측정']]];
  assert.match(reviewScope([p],source).join(' '),/scope.measurement/);
  assert.match(review('복원 비용과 소요 시간 모두 미측정','복원 비용과 소요 시간을 먼저 측정하자고 제안했다.'),/scope.measurement/);
  assert.equal(review('복구 속도 미측정','복구 속도는 측정하지 않았다.'),'');
});

test('explicit simulation language, including English word boundaries, survives native extraction',()=>{
  for (const line of ['대규모의 운영 환경','원가상승','가상자산 실적','가상 머신','가상계좌 입금'])
    assert.equal(isSimulation(line),false,line);
  for (const line of ['Synthetic case study','모의 데이터로 작성','가상 장애 사례','IDC 서버 반납 가상 운영 기록','가상 검토안']) {
    assert.match(review('현황',line),/scope.simulation/,line);
    assert.equal(review(line,line),'',line);
  }
});

test('a numbered local exercise needs the disclosure on the named page',()=>{
  const source='운영 교육 자료\n\n3장 가상 사례';
  assert.deepEqual(reviewScope(pages('운영 교육','점검','가상 사례'),source),[]);
  assert.match(reviewScope(pages('운영 교육','가상 사례','실습'),source).join(' '),/slide 3 .*scope.simulation/);
});

test('the real Ceph reference discloses a local exercise on slide nine only',async()=>{
  const file=name=>new URL('../assets/ceph-ops/'+name,import.meta.url);
  const sourceText=await readFile(file('source.txt'),'utf8');
  const notes=JSON.parse(await readFile(file('notes.json'),'utf8'));
  const report=await verifyDeck(file('Ceph-Ops-GPT-6.2-Astra.pptx'),{sourceText,notes});
  assert.equal(report.pages,11);
  assert.deepEqual(report.approval.blockers,[]);
  assert.match(reviewScope(pages('운영 교육','미표시 실습'),sourceText).join(' '),/scope.simulation/);
});

test('punctuation, conditional language and chart series retain their subjects',()=>{
  for(const source of ['교육 승인 완료. 백업 이전은 미정이다.','백업 이전 승인이 보류됐다.','백업 이전은 승인을 받지 못했다.']){
    assert.match(review('백업 이전, 승인 완료',source),/scope.decision/);
    assert.equal(review('백업 이전 승인 완료 전에 확인',source),'');
  }
  const source='개발망 지연은 측정했다. 운영망 지연은 미측정이다.';
  for(const claim of ['개발망 지연, 미측정','개발망과 운영망 지연 모두 미측정','모두 미측정'])
    assert.match(review(claim,source),/scope.measurement/);
  assert.match(review('모두 미측정','운영망 지연은 미측정이다.'),/scope.measurement/);
  const [slide]=pages('현황');
  slide.charts=[{labels:['서울','부산'],series:[{name:'미측정'}]}];
  assert.match(reviewScope([slide],'서울 8건, 부산 13건').join(' '),/scope.measurement/);
});

test('explicit scope applies to every numbered exercise or the whole presentation',()=>{
  const local='운영 교육\n\n2장 가상 사례\n3장 가상 사례';
  assert.match(reviewScope(pages('운영 교육','가상 사례','장애 상황'),local).join(' '),/slide 3 .*scope.simulation/);
  assert.deepEqual(reviewScope(pages('운영 교육','가상 사례','가상 실습'),local),[]);
  for(const source of ['운영 교육\n\n3장\n가상 사례','교육안 10장 중 3장에서는 가상 사례'])
    assert.deepEqual(reviewScope(pages('운영 교육','배경','가상 사례'),source),[]);
  const deck='복구 훈련\n\n이 자료 전체는 가상 데이터로 작성하였다.';
  assert.match(reviewScope(pages('운영 교육','가상 사례'),deck).join(' '),/slide 1 .*scope.simulation/);
  assert.deepEqual(reviewScope(pages('가상 데이터','복구 절차'),deck),[]);
});
