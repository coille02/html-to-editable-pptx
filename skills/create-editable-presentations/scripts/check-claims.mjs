#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {validateBrief} from './brief-validation.mjs';
import {auditSource} from './source-facts.mjs';
import {approvalState} from './qa-facts.mjs';

const tasks = JSON.parse(readFileSync(new URL('../assets/benchmarks.json', import.meta.url)));
const cases = [
  ['patch', 'review', ['결제 확대 보류']],
  ['patch', 'review', ['확대 보류']],
  ['logs', 'review', ['보관 정책 변경 보류']],
  ['patch', 'allow', ['결제 서비스 확대 보류(제안)']],
  ['patch', 'allow', ['다음 시범 목표','완료율 98% 이상']],
  ['patch', 'allow', ['연장 승인','여부 미정']],
  ['ceph', 'allow', ['제안','훈련 결과 후 이전 결정']],
  ['reinvent', 'allow', ['담당·결정','미정, 승인된 사항 없음']],
  ['patch', 'decision', ['결제 서비스 확대 보류 완료']],
  ['patch', 'decision', ['결제 서비스 확대 보류됨']],
  ['patch', 'decision', ['연장 승인 완료']],
  ['patch', 'target', ['실적','98%','다음 시범 목표']],
  ['patch', 'target', ['다음 시범 목표','완료율 98% 이상 달성']],
  ['patch', 'target', ['완료율 실적 98%']],
  ['patch', 'allow', ['완료율','98% 이상','목표'], ['지표','값','구분']],
  ['patch', 'target', ['완료율','98% 이상','실적'], ['지표','값','구분']],
  ['patch', 'allow', ['완료율','98% 이상','97.5%'], ['지표','목표','실적']],
  ['patch', 'binding', ['완료율','97.5%','98% 이상'], ['지표','목표','실적']],
];

function probe(task, expected, cells, header) {
  const sourceText = tasks.find(t=>t.id===task).source;
  const rows = header && [header,cells,header.map((_,i)=>i?'미정':'일정')];
  const page = {page:1, texts:rows?[]:cells, tables:rows?[rows]:[], notes:'', charts:[]};
  let actual;
  try {
    const report = auditSource([page], {sourceText});
    const decision = approvalState({...report,notesCompared:true}).blockers.some(w=>w.includes('[scope.decision]'));
    actual = decision?'review':'allow';
  } catch (error) {
    actual = /^\[facts\.(\w+)\]/.exec(error.message)?.[1] ?? 'unexpected-error';
  }
  if (rows || cells.length === 2) {
    const slide = {label:'검토', title:'시범 운영', note:'검토 결과',
      ...rows?{kind:'table', rows}:{kind:'actions',items:[cells,['일정','미정']]}};
    try {
      validateBrief({source:'검토 자료',lang:'ko',slides:[slide]}, {sourceText});
      if (expected==='target' || expected==='binding') return 'brief-missed-target';
    } catch (error) {
      if (!['target','binding'].includes(expected) || !/target/.test(error.message)) return 'unexpected-brief-error';
    }
  }
  return actual;
}
const checks = cases.map(([task, expected, cells, header],i) => ({
  id:i+1,task,expected,actual:probe(task,expected,cells,header)
}));
const failures=checks.filter(c=>c.expected!==c.actual);
console.log(JSON.stringify({mode:'synthetic',apiCalls:0,passed:checks.length-failures.length,total:checks.length,failures},null,2));
if(failures.length)process.exitCode=1;
