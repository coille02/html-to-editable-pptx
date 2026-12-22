import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {coverage,measure,summarize,csv,prices} from './score-runs.mjs';
import {validateBrief} from './brief-validation.mjs';
const tasks=JSON.parse(readFileSync(new URL('../assets/benchmarks.json',import.meta.url)));
function workspace(t) {
  const dir=mkdtempSync(join(tmpdir(),'bench-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  return dir;
}

test('count visible table cells & series with units, never substrings of larger values or percent points',()=>{
  const task={required:['30일','900만원','14일','640만원','6건','98%','94%'],context:['절감','예상']};
  const c=coverage(task,[{texts:['16건','98%p'],tables:[[['항목','기간','월 비용'],['현행','30일','900만원'],['예상','14일','640만원']]],
    charts:[{percent:true,labels:['10월'],series:[{name:'완료율',values:[0.94]}]}]}]);
  assert.deepEqual(c,{required:7,found:5,missing:['6건','98%'],reviewTerms:['절감']});
});

test('cost includes all turns once and stays unknown on mismatch, absent identity, missing tokens or transport retries',async t=>{
  const file=join(workspace(t),'rates.json');
  writeFileSync(file,JSON.stringify({currency:'KRW',models:{A:{input:10,output:20}}}));
  const rates=prices(file);
  const one={category:'schema',transport:[{}],modelVerified:true,tokens:{prompt:1000,completion:500,reasoning:400},latencyMs:300};
  const result=(delta,local=false)=>measure(tasks[0],{model:'A',trial:1,firstPass:false,finalPass:false,attempts:[one,{...one,...delta}]},'',rates,local);
  const r=await result({});
  assert.equal(r.estCost,0.04);
  assert.deepEqual([r.calls,r.repairs,r.retries,r.input,r.output,r.reasoning,r.requestMs],[2,1,0,2000,1000,800,600]);
  for (const d of [{modelVerified:false},{modelVerified:null},{tokens:{}},{transport:[{},{}]}])
    assert.equal((await result(d)).estCost,null);
  assert.equal((await result({},true)).estCost,null);
  const [partial,absent]=summarize([r],['A','B'],2);
  assert.deepEqual([partial.notRun,partial.estCost,absent.completed,absent.notRun],[1,null,0,2]);
  assert.ok(csv([{model:'=A1'}]).includes("'=A1"));
  writeFileSync(file,JSON.stringify({currency:'KRW',models:{A:{input:-10,output:20}}}));
  assert.throws(()=>prices(file),/invalid_rates/);
});

test('file mode keeps all six tasks with missing replies, refuses output reuse, never sends requests',t=>{
  const cwd=workspace(t);
  const entry=fileURLToPath(new URL('./benchmark.mjs',import.meta.url));
  mkdirSync(join(cwd,'raw'));
  writeFileSync(join(cwd,'offline.cjs'),'global.fetch=()=>process.exit(94);');
  const run=(...args)=>spawnSync(process.execPath,['--require','./offline.cjs',entry,'out','--responses=raw','--model=local',...args],{cwd});
  assert.equal(run('--theme=light').status,2);
  assert.equal(run().status,1);
  const {rows,byModel,version,requestedTheme,requestedArt}=JSON.parse(readFileSync(join(cwd,'out/benchmark.json')));
  assert.equal(version,'0.6.4');
  assert.equal(requestedTheme,'auto');
  assert.equal(requestedArt,'off');
  assert.match(readFileSync(join(cwd,'out/results.csv'),'utf8'),/"theme","themeMode","themeSignals","composition"/);
  assert.equal(rows.length,10);
  assert.equal(new Set(rows.map(r=>r.task)).size,6);
  assert.ok(rows.every(r=>r.status==='missing_response'&&r.calls===null&&r.estCost===null));
  assert.equal(byModel[0].built,0);
  assert.equal(run().status,2);
});

test('a deferred judgement about unmeasured performance is separate from an approved delay',()=>{
  const verify=title=>validateBrief({lang:'ko',source:'검토',slides:[{kind:'lead',title,label:'복구',value:'검토',caption:'비용',body:'복구 속도 미측정'}]},
    {sourceText:tasks.find(t=>t.id==='ceph').source});
  assert.doesNotThrow(()=>verify('복구 성능 판단 보류'));
  assert.doesNotThrow(()=>verify('이전 미승인'));
  assert.throws(()=>verify('이전 승인'));
});

import {reviewScope} from './qa-facts.mjs';
test('scope notices refer to visible text, not a qualifier hidden in the notes',()=>{
  const page=(...texts)=>({page:1,texts,tables:[],charts:[],notes:'가상 결과'});
  const s='가상 사례. 검증 시간을 측정하자고 제안했다.';
  assert.deepEqual(reviewScope([page('가상 사례','측정 제안')],s),[]);
  const flags=reviewScope([page('월별 성공률','담당자 지정','미측정')],s);
  assert.deepEqual(flags.map(w=>w.split(']')[0].split('[')[1]),['scope.simulation','scope.period','scope.owner','scope.measurement']);
});
