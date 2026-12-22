import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBrief } from './brief-validation.mjs';

const source = readFileSync(new URL('../assets/server-patch/source.txt', import.meta.url), 'utf8');
const lead = {kind:'lead', title:'시범 결과', label:'결과', body:'점검 요약', value:'결과', caption:'측정 범위'};
function check(slide, sourceText=source) {
  const value = typeof slide==='string' ? {...lead, title:slide} : slide;
  validateBrief({lang:'ko',source:'원문',slides:[value]}, {sourceText});
}
function reject(slide, sourceText=source) {
  assert.throws(()=>check(slide,sourceText), e=>e.briefField?.startsWith('slide 1.'), JSON.stringify(slide));
}

test('consecutive months can share a unit within a single year',()=>{
  for (const t of ['2026년 10~11월','2026년 10월~11월','10·11월','10~11월','2026년 10월과 11월']) check(t);
  for (const t of ['2027년 10~11월','10~12월','11~10월','10~11월 14일']) reject(t);
  reject('2026년 10~11월','2025년 10월, 2026년 11월');
  reject('2026년 10~12월','2026년 10월과 12월');
});

test('ratios must preserve the period, both counts, the order and the matching rate',()=>{
  check('10월 188/200건 (94%), 11월 234/240건 (97.5%)');
  check('11월 234건 / 240건');
  check('188/200건 (94%)','점검 대상 200건 중 188건을 완료했다. 완료율 94%.');
  reject('188/200건 (95%)','점검 대상 200건 중 188건을 완료했다. 완료율 94%. 전년 95%.');
  check('10월 200건 중 188건을 완료');
  for (const t of ['11월 188/200건','200/188건','188/240건','188/200건 (97.5%)','188/200명','188']) reject(t);
});

test('monthly claims and table cells bind each number to the right observation',()=>{
  check('10월 94%, 11월 97.5%');
  check('10월 94%에서 97.5%로 상승');
  check('10월과 11월 완료율은 각각 94%와 97.5%');
  check('11월 234건 완료');
  for (const t of ['10월 97.5%, 11월 94%','11월 188건 완료','11월 점검 완료 240건',
    '10월과 11월 완료율은 각각 97.5%와 94%','11월 설치 성공률 97.5%']) reject(t);
  const table={kind:'table',label:'결과',title:'월별 비교',note:'실측',
    rows:[['지표','10월','11월'],['점검 대상','200건','240건'],['점검 완료','188건','234건'],['완료율','94%','97.5%']]};
  check(table);
  for (const swap of [['점검 대상','188건','234건'],['점검 완료','234건','188건'],['완료율','97.5%','94%']])
    reject({...table,rows:[table.rows[0],swap,table.rows[2]]});
  check({...table,rows:[['월','점검 완료(건)','완료율'],['10월','188','94%'],['11월','234','97.5%']]});
  reject({...table,rows:[['월','점검 완료(건)','완료율'],['10월','234','94%'],['11월','188','97.5%']]});
  reject({...lead,value:'94%',caption:'11월 완료율'});
});

test('differences need an observed basis, a consistent sign and the matching metric',()=>{
  for (const t of ['대상 40건 증가','점검 완료 46건 증가','10월 미완료 12건','미완료 6건 감소','완료율 3.5%p 증가','완료율 3.5%p 개선']) check(t);
  for (const t of ['40건','10월 미완료 12건 증가','11월 완료 234건 증가','대상 46건 증가','11월 미완료 12건','미완료 6건 증가','대상 40건 감소',
    '완료율 3.5%p 감소','완료율 3.5% 증가','설치 성공률 3.5%p 증가','완료율 목표 +3.5%p',
    '목표 달성 12건','완료율 -3.5%p 증가','10월 미완료 12명']) reject(t);
  const other='3월 20건 중 10건 완료. 4월 30건 중 24건 완료. 완료율은 각각 50%와 80%였다.';
  check('4월 미완료 6건',other);
  check('완료율 30%p 상승',other);
  reject('완료율 3.5%p 상승',other);
});

test('decision questions, pending deferral and definite decisions have different meanings',()=>{
  for (const t of ['연장은 승인하고 결제 확대는 보류할까?','보류 제안','운영팀 제안 보류','운영팀 제안 · 결제 서비스 확대 보류','보류; 승인·담당자 미정']) check(t);
  check({...lead, value:'보류', caption:'운영팀 제안'});
  check({...lead, label:'운영팀 제안', title:'결제 확대 보류'});
  check({...lead, label:'운영팀 제안', title:'결제 확대 보류합니다'});
  reject({...lead, label:'운영팀 제안', title:'결제 확대 보류했습니다'});
  reject({...lead, label:'운영팀 제안', title:'연장 승인 완료'});
  for (const t of ['연장 승인 완료','연장 승인 완료·담당자 미정','연장을 승인하고 결제 확대를 보류합니다','결제 확대를 보류했습니다',
    '이미 연장은 승인하고 결제 확대는 보류할까?','연장을 승인했고 담당자는 미정']) reject(t);
});

test('change direction is checked even with an inverted English order or only the ending value',()=>{
  const en='Latency fell from 42s to 17s.';
  check('Latency fell to 17s from 42s.',en);
  reject('Latency rose to 17s from 42s.',en);
  reject('Latency rose to 42s from 17s.',en);
  reject('Latency rose to 17s.',en);
  const ko='수집 지연은 42초에서 17초로 감소했다.';
  check('수집 지연 17초로 감소',ko);
  reject('수집 지연 17초 증가',ko);
  reject('수집 지연 17초 증가','수집 지연 42초 → 17초');
  reject('수익률 -5%에서 -3%로 감소','수익률 -5%에서 -3%로 상승');
});
