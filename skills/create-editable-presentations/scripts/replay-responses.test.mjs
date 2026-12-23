import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const entry = fileURLToPath(new URL('./replay-responses.mjs', import.meta.url));
const source = '운영 메모\n내부 트래픽에만 적용하는 30일 시범 운영 제안. 확대 여부는 미정.';
const sourceSha256 = createHash('sha256').update(source).digest('hex');
const value = {kind:'lead', label:'내부 트래픽', title:'시범 운영 제안',
  body:'확대 여부 미정', value:'30일', caption:'제안 기간'};
const raw = JSON.stringify({lang:'ko',source:'운영 메모',slides:[value],
  notes:[{talk:'내부 트래픽에서만 시범 운영을 제안합니다.',sources:['운영 메모']}]});

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(),'replay-'));
  t.after(() => rmSync(cwd,{force:true, recursive:true}));
  function put(path,data) {
    mkdirSync(dirname(join(cwd,path)),{recursive:true});
    writeFileSync(join(cwd,path),typeof data === 'string' ? data : JSON.stringify(data));
  }
  put('source.txt',source);
  put('offline.cjs', 'global.fetch=()=>{process.exit(94)};');
  const run = (dest='out', ...args) => {
    const {status, stdout, stderr} = spawnSync(process.execPath, ['--require','./offline.cjs',entry,
      'source.txt','in',dest,'--expected-slides=1', ...args], {
      cwd, encoding:'utf8', env:{...process.env, INTERNAL_LLM_API_KEY:'private-key-example'}
    });
    assert.doesNotMatch(stdout+stderr,/private-key-example|DO_NOT_ECHO|운영 메모/);
    return {status,stdout,stderr};
  };
  const read = path => readFileSync(join(cwd,path),'utf8');
  const report = (dest='out') => JSON.parse(read(dest+'/report.json'));
  return {cwd,put,run,read,report};
}

test('archived models, retries and no-response calls stay separate with no network or content disclosure', t => {
  const {put,run,read,report,cwd} = fixture(t);
  const model = 'archived-v1';
  const a = {directory:'run-001/attempt-1',number:1,build:'skipped',category:'json',feedback:'DO_NOT_ECHO'};
  const b = {directory:'run-001/attempt-2',number:2,build:'failed',category:'layout'};
  const c = {directory:'run-002/attempt-1',number:1,build:'skipped',category:'network'};
  const base = 'in/' + model + '/base/';
  put(base+'report.json',{options:{sourceSha256},runs:[
    {model,trial:1,firstPass:false,finalPass:false,attempts:[a,b]},
    {model,trial:2,firstPass:false,finalPass:false,attempts:[c]}
  ]});
  put(base + a.directory + '/response.txt','DO_NOT_ECHO');
  put(base + b.directory + '/attempt.json',b);
  put(base + b.directory + '/response.txt',raw);
  put(base + b.directory + '/out/visual-review/report.json',{review:'pending'});
  put('in/'+model+'/reference-principle/run-001/attempt-1/response.txt',raw);
  put('in/'+model+'/supplement/run-001/attempt-1/attempt.json',{...c,directory:a.directory});
  put('in/other/base/run-001/attempt-1/response.txt',raw.replace('30일','83일'));
  const result = run('out','--validate-only');
  assert.equal(result.status,1,result.stderr);
  const {groups,runs,apiCalls,options} = report();
  assert.equal(apiCalls,0);
  assert.equal(options.sourceSha256,sourceSha256);
  assert.equal(options.art,'off');
  assert.equal(groups.length,4);
  const group = groups.find(g=>g.model === model && g.set === 'base');
  assert.deepEqual([group.trials,group.attempts,group.missing,group.firstValid,group.anyValid],[2,3,1,0,1]);
  assert.equal(group.originalKnown,2);
  assert.equal(group.sourceUnverified,0);
  assert.equal(group.anyPass,undefined);
  const [r1,r2] = runs;
  assert.equal(r1.attempts[0].category,'json');
  assert.equal(r1.attempts[1].schema,'passed');
  assert.equal(r1.attempts[1].build,'skipped');
  assert.equal(r1.attempts[1].pptx,null);
  assert.equal(r2.attempts[0].originalCategory,'network');
  assert.equal(r2.attempts[0].category,'missing_response');
  assert.equal(groups.find(g=>g.set==='reference-principle').sourceUnverified,1);
  assert.equal(groups.find(g=>g.model==='other').anyValid,0);
  assert.equal(read(base+b.directory+'/response.txt'),raw);
  assert.equal(read('out/results.csv').trim().split('\n').length,7);
  assert.doesNotMatch(read('out/results.csv')+read('out/report.json'),/DO_NOT_ECHO|운영 메모|private-key-example/);
  assert.equal(run('out','--validate-only').status,2);
  assert.equal(run('in/nested/result','--validate-only').status,2);
  assert.equal(existsSync(join(cwd,'in/nested')),false);
});

test('raw-only input stays unverified, keeps its exact hash and cannot inject spreadsheet formulas', t => {
  const {put,run,read,report} = fixture(t);
  put('in/=demo/base/response.txt',raw);
  assert.equal(run('out','--validate-only').status,0);
  const {runs,groups} = report();
  assert.equal(runs[0].attempts[0].responseSha256,createHash('sha256').update(raw).digest('hex'));
  assert.equal(runs[0].originalFinalPass,null);
  assert.equal(groups[0].sourceUnverified,1);
  assert.equal(groups[0].model,'=demo');
  assert.match(read('out/results.csv'),/"'=demo"/);
});

test('source mismatches, metadata traversal and symlinks are rejected before writes', t => {
  const {cwd,put,run} = fixture(t);
  put('in/report.json',{options:{sourceSha256:'0'.repeat(64)},runs:[]});
  assert.equal(run('out','--validate-only').status,2);
  put('in/report.json',{runs:[{attempts:[{directory:'../outside'}]}]});
  assert.equal(run('out','--validate-only').status,2);
  put('in/report.json',{runs:[]});
  symlinkSync(join(cwd,'source.txt'), join(cwd,'in/response.txt'));
  assert.equal(run('out','--validate-only').status,2);
  assert.equal(existsSync(join(cwd,'out')),false);
});

test('theme rejects incompatible replay presets before writing', t=>{
  const {run,put,cwd}=fixture(t);
  put('in/model/response.txt',raw);
  assert.equal(run('out','--theme=paper','--design=classic').status,2);
  assert.equal(run('out','--theme=light').status,2);
  assert.ok(!existsSync(join(cwd,'out')));
});

test('a valid archived draft rebuilds an editable deck and records the original failure', t => {
  const {put,run,report,cwd} = fixture(t);
  const attempt = {directory:'run-001/attempt-1',number:1,category:'layout',build:'failed'};
  put('in/legacy/base/report.json',{options:{sourceSha256},runs:[
    {model:'legacy',trial:1,finalPass:false,attempts:[attempt]}]});
  put('in/legacy/base/run-001/attempt-1/response.txt',raw);
  put('in/legacy/base/run-001/attempt-1/attempt.json',attempt);
  const result = run('out','--theme=paper');
  assert.equal(result.status,0,result.stderr+result.stdout);
  const {runs,groups,options} = report();
  assert.equal(options.theme,'paper');
  assert.deepEqual([groups[0].firstPass,groups[0].anyPass,groups[0].recovered],[1,1,1]);
  assert.equal(groups[0].comparableFailures,1);
  const deck = join(cwd,'out',runs[0].attempts[0].pptx);
  assert.equal(readFileSync(deck).subarray(0,2).toString(),'PK');
  const {approval} = JSON.parse(readFileSync(join(dirname(deck),'facts-report.json')));
  assert.equal(runs[0].attempts[0].approval,approval.status);
  assert.equal(groups[0].anyPending,Number(approval.status==='pending'));
  assert.equal(groups[0].blockedOnly,Number(approval.status==='blocked'));
  assert.ok([1,2].includes(runs[0].attempts[0].renderAttempts));
  assert.equal(JSON.parse(readFileSync(join(dirname(deck),'storyboard.json'))).design.theme,'paper');
});
test('an interrupted trial keeps attempt numbers, the earlier source hash and no-response records', t => {
  const {put,run,report} = fixture(t);
  put('in/report.json',{options:{sourceSha256,models:['old-id']},runs:[]});
  put('in/run-001/attempt-1/.incomplete','');
  put('in/run-001/attempt-2/response.txt',raw);
  put('in/run-002/attempt-2/response.txt',raw);
  put('in/run-003/attempt-1/response.txt','');
  const result = run('out','--validate-only');
  assert.equal(result.status,1,result.stderr);
  const {groups,runs} = report();
  assert.equal(groups[0].model,'old-id');
  assert.equal(groups[0].trials,3);
  assert.equal(groups[0].missing,2);
  assert.equal(groups[0].firstValid,0);
  assert.equal(groups[0].anyValid,2);
  assert.equal(runs[0].attempts[0].category,'missing_response');
  assert.equal(runs[1].attempts[0].number,2);
  assert.equal(runs[2].attempts[0].category,'empty_response');
});

test('a missing archived successful response cannot be called a replay regression', t => {
  const {put,run,report} = fixture(t);
  put('in/report.json',{options:{sourceSha256},runs:[{model:'old',trial:1,finalPass:true,
    attempts:[{directory:'run-001/attempt-1',build:'passed'}]}]});
  put('in/run-001/attempt-1/attempt.json',{build:'passed'});
  assert.equal(run().status,1);
  const [group] = report().groups;
  assert.equal(group.regressed,0);
  assert.equal(group.originalPass,1);
  assert.equal(group.comparableSuccesses,0);
  assert.equal(group.missing,1);
});

test('session metadata identifies the interrupted model and per-model trial without a run entry', t => {
  const {put,run,report} = fixture(t);
  put('in/report.json',{options:{sourceSha256,models:['old-A','old-B'],trials:2},runs:[]});
  put('in/run-002/attempt-1/response.txt',raw);
  put('in/run-003/attempt-1/response.txt',raw);
  assert.equal(run('out','--validate-only').status,0);
  const {runs} = report();
  assert.deepEqual(runs.map(r=>[r.model,r.trial,r.attempts[0].sourceVerified]),
    [['old-A',2,true],['old-B',1,true]]);
});

test('inconsistent archive identity, options, outcomes and invalid ledgers stop before writing', t => {
  const {put,run,cwd} = fixture(t);
  const a = {directory:'run-001/attempt-1',number:1,category:'json',build:'skipped'};
  const b = {...a,directory:'run-001/attempt-2',number:2};
  const c = {...a,directory:'run-002/attempt-1'};
  const meta = {model:'one',trial:1,firstPass:false,finalPass:false,attempts:[a]};
  const opts = {sourceSha256,expectedSlides:1,lang:'ko',design:'reference',models:['one','two'],trials:1};
  put('in/'+a.directory+'/response.txt',raw);
  put('invalid.json',{});
  function rejected(runs,options=opts,attempt=a,...args) {
    put('in/report.json',{runs,options});
    put('in/'+a.directory+'/attempt.json',attempt);
    const result = run('out','--validate-only',...args);
    assert.equal(result.status,2,result.stdout);
    assert.equal(existsSync(join(cwd,'out')),false);
  }
  for (const changes of [{lang:'en'},{design:'classic'},{expectedSlides:2}]) {
    rejected([meta],{...opts,...changes});
  }
  for (const changes of [{directory:c.directory},{number:2},{category:'network'},{model:'two'},
    {build:'passed',category:null}]) rejected([meta],opts,{...a,...changes});
  rejected([{...meta,finalPass:true}]);
  rejected([{...meta,model:'two'}]);
  rejected([{...meta,attempts:[a,{...c,number:2,directory:'run-002/attempt-2'}]}]);
  rejected([meta,{...meta,attempts:[b]}]);
  rejected([meta],opts,a,'--facts=invalid.json');
});

test('a backup cannot add a trial, even when session IDs are missing or the set was renamed', t => {
  const {put, run, report, cwd} = fixture(t);
  const attempt = {directory:'run-001/attempt-1',number:1,category:'json',build:'skipped'};
  function copy(folder, runId, set='base') {
    const base = 'in/'+folder+'/old/'+set+'/';
    put(base+'report.json', {options:{sourceSha256,runId},runs:[
      {model:'old',trial:1,finalPass:false,attempts:[attempt]}]});
    put(base+attempt.directory+'/response.txt',raw);
  }
  function duplicate() {
    const r = run('bad','--validate-only');
    assert.equal(r.status,2,r.stdout);
    assert.match(r.stderr,/duplicate_trial/);
    assert.equal(existsSync(join(cwd,'bad')),false);
  }
  copy('original');
  copy('backup');
  duplicate();
  copy('original','session-a');
  duplicate();
  copy('backup','session-a');
  duplicate();
  copy('backup','session-b');
  assert.equal(run('good','--validate-only').status,0);
  const result = report('good');
  assert.equal(result.groups[0].trials,2);
  assert.deepEqual(result.runs.map(r=>r.runId).sort(),['session-a','session-b']);
  copy('third','session-a','supplement');
  duplicate();
});

test('backup folders without any session metadata are ambiguous even for a flat response', t => {
  const {put,run} = fixture(t);
  for (const location of ['copy','original']) put('in/'+location+'/legacy/base/response.txt',raw);
  const result = run('out','--validate-only');
  assert.equal(result.status,2);
  assert.match(result.stderr,/duplicate_trial/);
});

test('interrupted attempts and missing reports do not establish an original final result', t => {
  const {put, run, report} = fixture(t);
  const a = {directory:'run-001/attempt-1',number:1,category:'network',build:'skipped'};
  const b = {...a,directory:'run-002/attempt-1',category:'schema'};
  const base = 'in/old/base/';
  put(base+'report.json',{options:{sourceSha256,models:['old'],trials:2,repairs:2},
    completedRuns:1,runs:[{model:'old',trial:1,firstPass:false,finalPass:false,attempts:[a]}]});
  put(base+b.directory+'/attempt.json',b);
  put(base+b.directory+'/response.txt',raw);
  put('in/old/supplement/'+a.directory+'/attempt.json',a);
  assert.equal(run().status,1);
  const {groups,runs} = report();
  assert.deepEqual(runs.map(r=>r.originalFinalPass),[false,null,null]);
  assert.deepEqual(runs.map(r=>r.originalFirstPass),[false,false,false]);
  assert.deepEqual(groups.map(g=>g.originalUnknown),[1,1]);
  assert.deepEqual(groups.map(g=>g.originalKnown),[1,0]);
  assert.deepEqual(groups.map(g=>g.recovered),[0,0]);
  assert.deepEqual(groups.map(g=>g.comparableFailures),[0,0]);
  assert.equal(groups[0].anyPass,1);
});

test('unverified attempts cannot establish a comparable original outcome', t => {
  const {put,run,report} = fixture(t);
  const a = {directory:'run-001/attempt-1',number:1,category:'layout',build:'failed'};
  put('in/report.json',{runs:[{model:'old',trial:1,finalPass:false,attempts:[a]}]});
  put('in/'+a.directory+'/response.txt',raw);
  assert.equal(run().status,0);
  const [group] = report().groups;
  assert.equal(group.anyPass,1);
  assert.equal(group.sourceUnverified,1);
  assert.equal(group.comparableFailures,0);
  assert.equal(group.recovered,0);
});

test('recorded response bytes must match before comparing with an archived success', t => {
  const {put,run,report}=fixture(t);
  put('in/attempt-1/attempt.json',{number:1,build:'passed',responseSha256:createHash('sha256').update(raw).digest('hex')});
  put('in/attempt-1/response.txt',raw+' ');
  const changed=run('changed','--validate-only');
  assert.equal(changed.status,2);
  assert.match(changed.stderr,/response_hash_mismatch/);
  put('in/attempt-1/response.txt',raw);
  assert.equal(run('ok','--validate-only').status,0);
  assert.equal(report('ok').runs[0].attempts[0].responseVerified,true);
});

test('two Apple event timeouts remain visible in both replay reports', {skip:process.platform==='win32'}, t => {
  const {put,cwd,report,read}=fixture(t);
  put('in/response.txt',raw);
  put('soffice','#!/bin/sh\necho timeout >> "$(dirname "$0")/calls"\necho "AppleEvent timed out (-1712)" >&2\nexit 1\n');
  chmodSync(join(cwd,'soffice'),0o700);
  const result=spawnSync(process.execPath,['--require','./offline.cjs',entry,
    'source.txt','in','out','--expected-slides=1','--theme=paper'],{
      cwd,encoding:'utf8',env:{...process.env,HOME:cwd,PATH:cwd+':'+process.env.PATH,PPTX_RENDER_SERIAL:'1'}
    });
  assert.equal(result.status,1,result.stderr);
  const attempt=report().runs[0].attempts[0];
  assert.equal(attempt.category,'render_timeout');
  assert.equal(attempt.renderAttempts,2);
  assert.equal(read('calls'),'timeout\ntimeout\n');
  assert.match(read('out/results.csv').trimEnd(),/,"2"$/);
});
