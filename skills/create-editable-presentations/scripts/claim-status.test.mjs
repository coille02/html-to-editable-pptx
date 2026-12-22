import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {validateBrief} from './brief-validation.mjs';
import {auditSource} from './source-facts.mjs';

const source = readFileSync(new URL('../assets/server-patch/source.txt', import.meta.url), 'utf8');
const lead = {kind:'lead', label:'시범', title:'점검 결과', body:'사전 점검', value:'98% 이상', caption:'완료율 목표'};
const actions = item => ({kind:'actions', title:'시범 연장 제안', label:'의사결정 요청', note:'검토 필요',
  items:[item,['담당자','미정']]});
const metrics = item => ({kind:'metrics',title:'시범 비교',label:'지표',note:'점검 기준',
  items:[item,['11월 완료율','97.5%','점검 결과']]});
const brief = (slide,sourceText=source) => validateBrief({lang:'ko',source:'원문',slides:[slide]},{sourceText});
const audit = (page,slide,sourceText=source) => auditSource([{page:1,texts:[],tables:[],charts:[],notes:'',...page}],
  {sourceText,brief:slide && {slides:[slide]}});

test('a goal-only metric requires a visible goal label on the same card',()=>{
  for(const caption of ['완료율','다음 시범 완료율','달성 실적','완료율 실적']) {
    const slide={...lead,caption};
    assert.throws(()=>brief(slide),/target/);
    assert.throws(()=>audit({texts:[slide.value,caption]},slide),/facts.target/);
    assert.throws(()=>audit({texts:[slide.value,caption]}),/facts.target/);
  }
  for(const caption of ['완료율 목표','다음 시범 목표']) {
    brief({...lead,caption});
    audit({texts:[lead.value,caption]},{...lead,caption});
    audit({texts:[caption,lead.value]});
  }
  audit({notes:'연장 기간에는 누락률이 0.2% 이하로 낮아지는지 확인할 계획입니다.'},undefined,'다음 누락률 목표는 0.2% 이하이다.');
  for(const actual of ['점검 완료율은 98% 이상이었다. 다음 시범 완료율 목표는 98% 이상이다.',
    '완료율 목표 98% 이상을 달성했습니다.']) {
    brief({...lead,caption:'완료율 실적'},actual);
    audit({texts:['완료율 실적 98% 이상']},undefined,actual);
  }
});

test('a metric detail belongs to the target claim in the brief and exported objects',()=>{
  for(const item of [['완료율','98% 이상','달성'],['완료율 목표','98% 이상','달성 완료'],
    ['완료율 목표','98% 이상','달성'],['완료율 목표','98% 이상','실적'],['완료율','98% 이상','다음 시범']]){
    assert.throws(()=>brief(metrics(item)),/target/);
    assert.throws(()=>audit({texts:item},metrics(item)),/facts.target/);
  }
  const item=['완료율','98% 이상','다음 시범 목표'];
  brief(metrics(item));
  audit({texts:item},metrics(item));
  assert.throws(()=>audit({texts:['완료율','98% 이상','달성']},metrics(item)),/facts.target/);
  for (const text of ['다음 시범 완료율 98% 이상','목표 98% 이상 달성','목표 98% 이상을 달성한 실적','완료율은 98% 이상을 기록했습니다.']) {
    assert.throws(()=>brief({...lead,body:text}),/target/);
    assert.throws(()=>audit({notes:text}),/facts.target/);
  }
  for(const text of ['완료율 목표 98% 이상','목표 98% 이상을 달성하지 못했습니다','목표 98% 이상 달성 여부를 검토합니다.']) {
    brief({...lead,body:text});
    audit({notes:text});
  }
});

test('proposals cannot become recorded decisions in titles, notes, shapes or tables',()=>{
  for (const text of ['4주 연장 결정','4주 연장 결정됐다','결제 확대 보류 결정','4주 연장을 결정했습니다',
    '결제 확대 보류 결정 · 담당자 미정','시범 연장 결정 완료','4주 연장 결정은 완료','결제 확대를 보류하기로 했습니다']) {
    assert.throws(()=>brief({...lead,title:text}),/decision/,text);
    assert.throws(()=>audit({notes:text}),/facts.decision/,text);
    assert.throws(()=>audit({texts:[text]}),/facts.decision/,text);
  }
  for (const value of ['결정','결정됐다','결정되었습니다','결정 완료','결정함']){
    const item=['비결제 4주 연장',value];
    assert.throws(()=>brief(actions(item)),/decision/,value);
    assert.throws(()=>audit({tables:[[['항목','상태'],item]]}),/facts.decision/,value);
    assert.throws(()=>audit({texts:item}),/facts.decision/,value);
  }
  const approved='교육 예산을 결정했다. 4주 연장을 제안했다.';
  assert.throws(()=>brief({...lead,value:'4주',caption:'제안',title:'4주 연장 결정'},approved),/decision/);
  brief({...lead,value:'4주',caption:'기간',title:'4주 연장 결정'},'4주 연장을 결정했다.');
});

test('requests, undecided items and conclusions withheld for lack of evidence are not completed actions',()=>{
  for (const item of [['결정','연장 승인 여부'],['결정 요청','연장 승인 여부 결정 및 담당자 지정'],
    ['운영팀 제안','비결제 연장 여부 결정'],['결정 상태','미정'],['제안','결제 확대 보류'],
    ['판단','도입 효과 판단 보류'],['비결제 4주 연장','결정 필요']]) {
    brief(actions(item));
    audit({texts:item});
  }
  for(const title of ['4주 연장 결정 요청','연장을 결정할까요?','연장 여부는 결정되지 않았습니다',
    '운영팀 제안 · 결제 서비스 확대 보류','비결제 4주 연장과 결제 확대 보류 제안']) {
    brief({...lead,title});
    audit({notes:title});
  }
  brief({...lead,label:'운영팀 제안',title:'결제 확대 보류합니다'});
  for(const title of ['예산 집행 보류합니다','이미 결제 확대를 보류합니다','결제 확대를 보류했습니다'])
    assert.throws(()=>brief({...lead,label:'운영팀 제안',title}),/decision/,title);
  assert.throws(()=>brief({...lead,title:'결제 확대 보류합니다'}),/decision/);
});

test('a pending owner or a nearby goal cannot excuse an invented result',()=>{
  for (const text of ['4주 연장 결정으로 마무리','비결제 4주 연장을 결정하고 담당자는 미정','연장 여부를 결정했습니다',
    '98% 이상 목표 달성으로 종료','98% 이상 실적 달성 및 목표 상향','실적 98% 이상, 목표 미정',
    '제안 검토 후 4주 연장으로 결정','다음 시범 완료율 목표 98% 이상을 달성하였습니다',
    '98% 이상 목표 달성률을 기록','완료율 98% 이상 기록 및 목표 검토','10월과 11월 점검 완료율 94→94%']) {
    assert.throws(()=>brief({...lead,title:text}),/decision|target|source order/,text);
    assert.throws(()=>audit({notes:text}),/facts\.(decision|target|ratio)/,text);
    assert.throws(()=>audit({texts:[text]}),/facts\.(decision|target|ratio)/,text);
  }
});
