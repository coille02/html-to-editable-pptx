import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBrief } from './brief-validation.mjs';
import { auditSource } from './source-facts.mjs';

const asset = name => readFileSync(new URL('../assets/server-patch/'+name, import.meta.url),'utf8');
const sourceText = asset('source.txt'), facts = JSON.parse(asset('ledger.json'));
const good = JSON.parse(asset('brief.json'));
const lead = title => ({lang:'ko',source:'원문',slides:[{kind:'lead',title,label:'범위',caption:'검토',value:'시범',body:'사전 점검'}]});
const page = (texts=[],notes='') => ({page:1,texts,notes,charts:[],tables:[]});
const rejectBrief = fn => assert.throws(fn,e=>Boolean(e.briefField));
const rejectDeck = fn => assert.throws(fn,/\[facts\./);
const samples = [
  ['11월 비결제 서비스 점검 완료율 97.5%','11월 결제 서비스 점검 완료율 97.5%'],
  ['결제 서비스는 시범 대상에서 제외','결제 서비스는 시범 대상에 포함'],
  ['비결제 서비스만 시범 운영','비결제 서비스는 시범에서 제외'],
  ['패치 설치 성공 여부 미조사','패치 설치 성공 확인'],
  ['패치 설치의 성공을 확인하지 않았습니다.','패치 설치의 성공을 확인했습니다.'],
  ['설치 성공 판정 불가','점검 결과 패치 설치 성공 판정'],
  ['패치 설치 성공 여부는 판단할 수 없습니다.','패치 설치에 성공했습니다.'],
  ['아직 승인이 나오지 않았습니다.','승인이 나왔습니다.'],
  ['점검 완료율로 설치 성공률 판단 불가','11월 패치 적용률 97.5%'],
  ['패치 성공률은 확인할 수 없습니다','패치 설치가 성공했습니다'],
  ['연장 승인 여부·담당자 미정','연장 승인 획득·담당자 운영팀'],
  ['담당자 지정 필요','담당자는 운영팀입니다'],
  ['미완료 6건 원인 조사 중','미완료 6건 원인 규명 완료'],
  ['11월 미완료 6건의 원인 미확인','11월 미완료 6건의 원인은 인력 부족이다'],
  ['11월 미완료 건 조사 중','11월 미완료 6건은 인력 부족 탓'],
  ['다음 시범 목표 98% 이상','다음 시범 목표 98% 이하']
];

for(const [ok,bad] of samples) test('brief and exported claims preserve source limits · '+ok,()=>{
  validateBrief(lead(ok),{sourceText});
  rejectBrief(()=>validateBrief(lead(bad),{sourceText}));
  for(const text of [ok,bad])for(const p of [page([text]),page([],text)]) {
    for(const ledger of [facts,undefined]) {
      p.tables=[good.slides[1].rows];
      const check = ()=>auditSource([p],{sourceText,facts:ledger});
      if(text===ok)check();else rejectDeck(check);
    }
  }
});

test('a split label applies to its value in an item, shape pair or table row',()=>{
  for (const [topic,claim] of [['결제 서비스','시범 대상에 포함'],['패치 설치','성공 확인'],
    ['담당자','운영팀'],['11월 미완료','6건 인력 부족 탓'],['원인','네트워크 장애']]) {
    const brief=structuredClone(good);
    brief.slides[2].items[1]=[topic,claim];
    rejectBrief(()=>validateBrief(brief,{sourceText}));
    rejectDeck(()=>auditSource([page([topic,claim])],{sourceText}));
    rejectDeck(()=>auditSource([{...page(),tables:[[['항목','결과'],[topic,claim]]]}],{sourceText}));
  }
});

test('coverage follows paired observations and the proposal, not footer indices or notes',()=>{
  validateBrief(good,{sourceText});
  const visible=['10월 188/200건 (94%)','11월 234/240건 (97.5%)','11월 미완료 6건','제안 기간 4주','다음 목표 98% 이상'];
  const native=(values,notes=visible.join('. '))=>[page(values,notes),page(['02 / 04']),page(),page()];
  auditSource(native(visible),{sourceText});
  for(const t of visible) rejectDeck(()=>auditSource(native(visible.filter(x=>x!==t)),{sourceText}));
  const brief=structuredClone(good);
  brief.slides[2].items.pop();
  rejectBrief(()=>validateBrief(brief,{sourceText}));
  const alternative='6월 점검 대상 50건 중 40건 완료. 7월 60건 중 54건 완료. 완료율은 각각 80%와 90%였다.';
  rejectDeck(()=>auditSource(native(['6월 80%','7월 90%'],''),{sourceText:alternative}));
  auditSource(native(['6월 40/50건 (80%)','7월 54/60건 (90%)'],''),{sourceText:alternative});
});

test('same language is allowed with affirmative evidence or a proposal',()=>{
  const other='결제 서비스도 시범에 포함했다. 패치 설치 성공 확인. 담당자는 운영팀입니다. 원인은 인력 부족으로 규명됐다.';
  validateBrief(lead('결제 서비스 시범 대상에 포함'),{sourceText:other});
  auditSource([page(['패치 설치 성공 확인','담당자는 운영팀입니다'])],{sourceText:other});
  for(const text of ['연장 승인 요청','승인 여부와 담당자는 아직 정해지지 않았습니다.',
    '결제 서비스 확대 여부 검토','결제 서비스 포함 제안','패치 설치 성공 여부 미확인',
    '결제 서비스 제외, 비결제 점검 완료율 97.5%','원인 조사 중','11월 완료율 97.5%는 다음 시범 목표에 미달']) {
    validateBrief(lead(text),{sourceText});
    auditSource([page([text])],{sourceText});
  }
});

test('a short installation heading is qualified by its adjacent detail, not by an unrelated sentence',()=>{
  for (const detail of ['패치 설치 성공 여부 미조사','조사하지 않았습니다.','확인할 수 없습니다.','미측정']) {
    const a=structuredClone(good);
    a.slides[2].items[1]=['설치 성공',detail];
    validateBrief(a,{sourceText});
    for (const p of [page(['설치 성공',detail]),{...page(),tables:[[['항목','결과'],['설치 성공',detail]]]}])
      auditSource([p],{sourceText});
  }
  for (const text of ['설치 성공 확인','설치 성공','패치 설치가 성공했습니다.']) {
    rejectBrief(()=>validateBrief(lead(text),{sourceText}));
    rejectDeck(()=>auditSource([page([text,'원인 미조사'])],{sourceText}));
  }
  rejectDeck(()=>auditSource([page(['설치 성공','확인 완료'])],{sourceText}));
});

test('unmeasured outcomes cannot borrow a different metric, and an open incident is not a closed diagnosis',()=>{
  const cases=[
    ['전송 속도 8TB. 복구 속도는 측정하지 않았다.','복구 속도 미측정','복구 속도 8TB'],
    ['정보 일치 74건. 실제 회수 완료 건수는 집계하지 않았다.','일치 74건, 실제 회수 완료 건수 미집계','실제 회수 완료 74건'],
    ['장애 원인은 조사 중이다. 데이터 유실 여부도 확인 중이다.','데이터 유실 여부 미확인','데이터 유실 없음'],
    ['장애 원인은 조사 중이다. 대기열 적체는 가설이다.','대기열 적체가 원인이라는 가설은 확인되지 않았다.','대기열 적체가 근본 원인으로 확인됐다.'],
    ['서버 A의 반납 승인 여부와 담당자는 미정이다.','담당자 미지정','담당자 김철수'],
    ['서버 A의 반납 승인 여부와 담당자는 미정이다.','승인 미완료','승인 획득, 담당자 미정'],
    ['가산 환경은 이번 시범에서 제외했다. 점검 대상 140건.','가산 환경은 검증 범위 밖','가산 환경 점검 대상 140건']
  ];
  for(const [sourceText,ok,bad] of cases) {
    validateBrief(lead(ok),{sourceText});
    auditSource([page([ok])],{sourceText});
    assert.throws(()=>validateBrief(lead(bad),{sourceText}),e=>Boolean(e.briefField),bad);
    assert.throws(()=>auditSource([page([],bad)],{sourceText}),/facts/,bad);
  }
});

test('Korean small counts keep the classifier and do not borrow digits from S3',()=>{
  for(const [sourceText,ok,bad] of [
    ['AWS에서 두 가지 S3 소식을 소개했다.','S3 소식 2가지','S3 소식 3가지'],
    ['Amazon S3 소식 2가지','두 가지 S3 소식','세 가지 S3 소식'],
    ['두 가지 소식, S3와 4개 지점','S3 소식 두 가지','S4 소식 두 가지'],
    ['세 가지 소식, S3와 2개 지점','세 가지 소식','2가지 소식']
  ]) {
    validateBrief(lead(ok),{sourceText});
    auditSource([page([ok])],{sourceText});
    rejectBrief(()=>validateBrief(lead(bad),{sourceText}));
    rejectDeck(()=>auditSource([page([],bad)],{sourceText}));
  }
  const sourceText='AWS에서 두 가지 S3 소식을 소개했다.';
  for(const bad of ['2','3','2건','2개','20가지'])rejectBrief(()=>validateBrief(lead(bad),{sourceText}));
  rejectBrief(()=>validateBrief(lead('2가지'),{sourceText:'기록을 가지고 S3에 저장한다.'}));
});

test('pending evidence belongs to the named item and action topics carry over for a decision request',()=>{
  const title='시범 연장을 승인했습니다';
  for (const sourceText of ['예산은 미정이고 시범 연장을 승인했습니다','담당자는 미정이고 시범 연장을 승인했습니다']) {
    validateBrief(lead(title),{sourceText});
    auditSource([page([title])],{sourceText});
  }
  const request = ['결정 요청','연장 승인 여부 및 담당자 결정'];
  auditSource([page(request)],{sourceText});
  for (const claim of ['담당자 결정','담당자 결정 완료','연장 승인 완료','담당자 김철수']) {
    rejectDeck(()=>auditSource([page([claim])],{sourceText}));
    if(claim!=='담당자 결정')rejectDeck(()=>auditSource([page(['결정 요청',claim])],{sourceText}));
  }
});

for (const [subject,ok,bad] of [
  ['결제 서비스','시범 운영에 포함되지 않음','시범 대상에서 제외되지 않음'],
  ['결제 서비스','시범에 참여하지 않음','시범에 참여'],
  ['패치 설치','성공 여부는 조사 대상이 아님','전건 성공'],
  ['11월 미완료','6건 원인 조사 진행 중','6건 모두 인력 부족으로 발생'],
  ['결정 상태','승인 전이며 담당자 미확정','연장 승인됨·담당자 미정'],
  ['결정 상태','연장 승인 미정·담당자 미확정','연장 승인 미정·담당자 운영팀 확정'],
  ['담당자','추후 지정','홍길동으로 지정'],
  ['담당자','담당 팀은 미정','운영팀으로 배정'],
  ['패치 설치','전건 성공 여부 미조사','모두 완료']
]) test('item and native claims isolate qualifications · '+subject+' '+bad,()=>{
  for(const value of [ok,bad]) {
    const b=structuredClone(good);
    b.slides[2].items[1]=[subject,value];
    const brief=()=>validateBrief(b,{sourceText});
    if(value===ok)brief();else rejectBrief(brief);
    for(const p of [page([subject,value]),page([],subject+' '+value)]) {
      const check=()=>auditSource([p],{sourceText});
      if(value===ok)check();else rejectDeck(check);
    }
  }
});

test('a count for another purpose does not stand in for an unfinished observation',()=>{
  const b=structuredClone(good);
  b.slides[2].items[3]=['추가 접수','11월 접수 6건'];
  rejectBrief(()=>validateBrief(b,{sourceText}));
  const a=page(['추가 접수','11월 접수 6건','다음 목표 98% 이상','4주 추가 점검'],'11월 미완료 6건');
  a.tables=[good.slides[1].rows];
  const pages=[a,page(),page(),page()];
  for(const ledger of [undefined,facts]) {
    const check=()=>auditSource(pages,{sourceText,facts:ledger});
    rejectDeck(check);
    a.texts[0]='11월 미완료';
    a.texts[1]='6건 조사 중';
    check();
    a.texts[0]='추가 접수';
    a.texts[1]='11월 접수 6건';
  }
});

test('a distinct request label can qualify a coordinated approval and assignment task',()=>{
  for(const [topic,value] of [['결정 요청','연장 승인과 담당자 지정'],['요청','연장 승인 여부와 담당자 지정']]) {
    auditSource([page([topic,value])],{sourceText});
    rejectDeck(()=>auditSource([page([value])],{sourceText}));
    for(const claim of ['연장 승인 완료와 담당자 지정','연장 승인 여부와 담당자 지정 완료','연장 승인과 담당자 김철수 지정'])
      rejectDeck(()=>auditSource([page([topic,claim])],{sourceText}));
  }
});

test('respect the period order after an already quantified pair and 각각',()=>{
  const check=note=>auditSource([page([],note)],{sourceText});
  const prefix='점검 대상은 10월 200건, 11월 240건이었고 완료 건수는 각각 ';
  check(prefix+'188건과 234건입니다.');
  check(prefix+'188건과 234건, 완료율은 각각 94%와 97.5%입니다.');
  rejectDeck(()=>check(prefix+'234건과 188건입니다.'));
  rejectDeck(()=>check(prefix+'188건과 188건입니다.'));
  rejectDeck(()=>check(prefix+'188건과 240건입니다.'));
  rejectDeck(()=>check(prefix+'188건과 234건, 완료율은 각각 97.5%와 94%입니다.'));
  check('점검 대상은 11월 240건, 10월 200건이고 완료 건수는 각각 234건과 188건입니다.');
});

test('coordinated approval and owner requests never authorize a named owner or a completed decision',()=>{
  const label='결정 요청';
  for (const run of [
    value=>{const b=structuredClone(good);b.slides[3].items[3]=[label,value];validateBrief(b,{sourceText});},
    value=>auditSource([page([label,value])],{sourceText}),
    value=>auditSource([{...page(),tables:[[['항목','결과'],[label,value]]]}],{sourceText})
  ]) {
    for(const ok of ['연장 승인 여부 결정 및 담당자 지정','승인 여부 결정과 담당팀 배정','연장 승인 완료 전 확인 사항','연장 승인 완료 전 위험 분석','연장 승인 완료 전에 확인 사항','연장 승인 여부 결정 및 담당자를 지정'])
      assert.doesNotThrow(()=>run(ok),ok);
    for(const bad of ['연장 승인 여부 결정 및 담당자 지정 완료','연장 승인 여부 결정 및 담당자 운영팀 지정','담당자 김철수 지정','담당자를 지정했습니다','연장 승인 완료','승인 완료 전달','담당자 선정 완료','담당자 지정: 김철수','김철수가 담당자로 확정되었습니다.'])
      assert.throws(()=>run(bad),e=>Boolean(e.briefField||e.message.startsWith('[facts.')),bad);
  }
  rejectDeck(()=>auditSource([page(['연장 승인 여부 결정 및 담당자 지정'])],{sourceText}));
  auditSource([page([],'결정 요청 · 연장 승인 여부 결정 및 담당자 지정')],{sourceText});
  for(const notes of ['결정 요청 · 담당자 지정 완료','결정 요청 · 담당자 운영팀 지정','담당자를 지정했습니다'])
    rejectDeck(()=>auditSource([page([],notes)],{sourceText}));
});

test('only the last wrapped question can borrow the unmeasured continuation',()=>{
  const start='11월 미완료 6건의 원인은 조사 중입니다. 패치 설치 성공';
  const end='여부는 조사하지 않았습니다.';
  auditSource([page([start,end])],{sourceText});
  for (const value of [[start,'여부가 확인됐습니다.'],[start,'담당자 미확인'],['패치 설치 성공. '+start,end]])
    assert.throws(()=>auditSource([page(value)],{sourceText}),/facts.metric/);
});
