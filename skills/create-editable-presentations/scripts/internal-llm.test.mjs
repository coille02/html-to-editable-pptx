import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const runner = fileURLToPath(new URL('./internal-llm.mjs', import.meta.url));
const secret = 'mock-only-bearer-token';
const source = '운영 메모\n내부 트래픽에만 적용하는 30일 시범 운영 제안. 확대 여부는 미정.';
const brief = {lang:'ko', source:'운영 메모', slides:[{kind:'lead', label:'내부 트래픽', title:'시범 운영 제안',
  body:'확대 여부 미정', value:'30일', caption:'제안 기간'}]};
const notes = [{talk:'내부 트래픽에서만 시범 운영을 제안합니다.',sources:['운영 메모']}];
const answer = content => JSON.stringify({choices:[{message:{content}, finish_reason:'stop'}],
  usage:{prompt_tokens:100, completion_tokens:75, total_tokens:175}});

async function mock(t, respond) {
  const cwd = await mkdtemp(join(tmpdir(),'internal-llm-'));
  await writeFile(join(cwd,'source.txt'),source);
  const requests = [];
  const server = createServer(async (req,res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    requests.push({url:req.url, method:req.method, auth:req.headers.authorization, body:raw && JSON.parse(raw)});
    respond(res, requests.length);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    await rm(cwd,{recursive:true, force:true});
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/v1';
  const cli = (...args) => new Promise(resolve => {
    execFile(process.execPath,[runner,'--base-url='+base,...args],
      {cwd, env:{...process.env,INTERNAL_LLM_API_KEY:secret}},(err,stdout,stderr) =>
        resolve({code:err?.code ?? 0, stdout, stderr}));
  });
  const run = (...args) => cli('source.txt','results','--model=tiny','--expected-slides=1',...args);
  const report = async () => JSON.parse(await readFile(join(cwd,'results','report.json'),'utf8'));
  return {cwd, requests, cli, run, report};
}

test('theme is a local rendering choice and is never sent in the model input',async t=>{
  const {cli,run,requests,report}=await mock(t,res=>res.end(answer('not json')));
  assert.equal((await run('--theme=__proto__')).code,2);
  assert.equal((await run('--theme=paper','--design=adaptive')).code,2);
  assert.equal((await cli('--theme=paper','--list-models')).code,2);
  assert.equal(requests.length,0);
  assert.equal((await run('--theme=paper','--repairs=0')).code,1);
  assert.equal(requests.length,1);
  assert.deepEqual(JSON.parse(requests[0].body.messages[1].content),
    {lang:'ko',expectedSlides:1,design:'reference',source});
  assert.equal((await report()).options.theme,'paper');
  assert.equal((await report()).options.art,'off');
});

test('local mock: list, reject unsupported value, repair on same model and build real editable deck', async t => {
  const {cli,run,report,requests,cwd} = await mock(t,(res,n) => {
    if (n === 1) return res.end(JSON.stringify({data:[{id:'tiny'}]}));
    res.end(answer(n === 2 ? JSON.stringify({brief,notes}).replace('30일','99일') : JSON.stringify({...brief,notes})));
  });
  assert.deepEqual(JSON.parse((await cli('--list-models')).stdout),{models:['tiny']});
  const result = await run('--design=adaptive');
  const data = await report();
  assert.equal(result.code,0,JSON.stringify({result,data}));
  assert.equal(requests.length,3);
  assert.deepEqual(requests.map(r => r.url),['/v1/models','/v1/chat/completions','/v1/chat/completions']);
  assert.ok(requests.every(req => req.auth === 'Bearer ' + secret));
  const [,first,repair] = requests;
  assert.equal(first.body.model,repair.body.model);
  assert.equal(first.body.max_tokens,4096);
  assert.equal(first.body.messages.length,2);
  assert.equal(JSON.parse(first.body.messages[1].content).source,source);
  assert.match(repair.body.messages.at(-1).content,/slide 1.value/);
  assert.doesNotMatch(JSON.stringify([first.body,repair.body,data,result]),/mock-only-bearer-token/);
  assert.deepEqual([data.firstPass,data.finalPass],[0,1]);
  const [run1] = data.runs;
  assert.equal(run1.firstCategory,'evidence');
  assert.equal(run1.attempts[0].build,'skipped');
  assert.equal(run1.attempts[1].qa.structural,'passed');
  assert.equal(run1.attempts[1].qa.visual,'pending');
  assert.equal(run1.attempts[1].tokens.total,175);
  assert.ok(run1.attempts[1].latencyMs >= 0);
  assert.deepEqual(await readdir(join(cwd,'results',run1.attempts[0].directory)),['attempt.json']);
  assert.equal((await readFile(join(cwd,'results',run1.pptx))).subarray(0,2).toString(),'PK');
  assert.equal((await run()).code,2);
  assert.equal(requests.length,3);
});

test('bounded repairs and fresh context for each model/trial, optional raw, facts stay local', async t => {
  const {run,report,requests,cwd} = await mock(t,res => res.end(answer('not json')));
  await writeFile(join(cwd,'facts.json'),JSON.stringify({version:1,metrics:[
    {name:'시범 운영',unit:'일',quote:'30일 시범 운영 제안',values:{'*':30}}
  ],forbiddenPhrases:['private ledger']}));
  const result = await run('--model=small','--trials=2','--repairs=1','--keep-raw','--facts=facts.json');
  assert.equal(result.code,1);
  const data = await report();
  assert.deepEqual([data.completedRuns,data.firstPass,data.finalPass],[4,0,0]);
  assert.deepEqual(requests.map(r => r.body.model),['tiny','tiny','tiny','tiny','small','small','small','small']);
  assert.ok(requests.every((r,i) => r.body.messages.length === 2 &&
    Boolean(JSON.parse(r.body.messages[1].content).feedback) === Boolean(i%2)));
  assert.deepEqual(data.byModel.map(m => m.calls),[4,4]);
  assert.ok(data.runs.every(r => r.firstCategory === 'json' && r.finalCategory === 'json' && !r.pptx));
  assert.doesNotMatch(JSON.stringify(requests),/private ledger|facts.json/);
  assert.equal(await readFile(join(cwd,'results/run-001/attempt-1/response.txt'),'utf8'),'not json');
});

test('redirects, key echoes and server failures do not trigger repairs or leak error bodies', async t => {
  const {run,requests,report,cwd} = await mock(t,(res,n) => {
    if (n === 1) res.writeHead(307,{location:'/unwanted'}).end();
    else if (n === 2) res.end(answer(secret));
    else res.writeHead(403).end(secret);
  });
  const result = await run('--trials=3','--keep-raw');
  assert.equal(result.code,1);
  const data = await report();
  assert.deepEqual(data.runs.map(r => r.firstCategory),['redirect','credential_echo','http']);
  assert.equal(requests.length,3);
  assert.doesNotMatch(JSON.stringify([result,data]),/mock-only-bearer-token/);
  assert.deepEqual(await readdir(join(cwd,'results/run-002/attempt-1')),['attempt.json']);
});

test('timeout and malformed arguments stop safely', async t => {
  const {cli,run,requests,report,cwd} = await mock(t,() => {});
  await writeFile(join(cwd,'bad-facts.json'),'{}');
  assert.equal((await run('--facts=bad-facts.json')).code,2);
  assert.equal((await cli('source.txt','bad','--expected-slides=1')).code,2);
  assert.equal((await run('--repairs=3')).code,2);
  assert.equal((await run('--timeout-ms=250')).code,1);
  assert.equal((await report()).runs[0].firstCategory,'timeout');
  assert.equal(requests.length,1);
});

test('reject tool requests, extra executable fields, bad notes and truncated JSON', async t => {
  const responses = [
    JSON.stringify({choices:[{message:{tool_calls:[{name:'code'}],content:'{}'}}]}),
    answer(JSON.stringify({brief,notes,command:'untrusted'})),
    answer(JSON.stringify({...brief,notes:[]})),
    answer(JSON.stringify({...brief,notes})).replace('"stop"','"length"'),
  ];
  const {run,report,requests} = await mock(t,(res,n) => res.end(responses[n-1]));
  assert.equal((await run('--trials=4','--repairs=0')).code,1);
  const data = await report();
  assert.deepEqual(data.runs.map(r => r.firstCategory),['api_format','schema','notes','truncated']);
  assert.ok(data.runs.every(r => r.attempts[0].build === 'skipped' && !r.pptx));
  assert.equal(requests.length,4);
});

test('a changed source cannot turn a draft into a passing deck', async t => {
  const {run,report,cwd} = await mock(t,async res => {
    await writeFile(join(cwd,'source.txt'),'원문 교체');
    res.end(answer(JSON.stringify({...brief,notes})));
  });
  const result = await run();
  assert.equal(result.code,1);
  const data = await report();
  assert.equal(data.runs[0].firstCategory,'input_changed');
  assert.equal(data.runs[0].pptx,null);
  assert.equal(data.runs[0].attempts.length,1);
});

test('default reference path repairs an incorrect speaker note after native PPTX validation', async t=>{
  const {run,report,cwd,requests} = await mock(t,(res,n)=>res.end(answer(JSON.stringify({...brief,notes:n===1?
    [{talk:'99일 시범 운영을 제안합니다.',sources:['운영 메모']}]:notes}))));
  const result=await run('--repairs=1','--max-tokens=8192');
  const data=await report();
  assert.equal(result.code,0,JSON.stringify(data));
  assert.equal(requests.length,2);
  assert.match(requests[1].body.messages.at(-1).content,/facts\.value/);
  const [run1]=data.runs;
  const [failed,success]=run1.attempts;
  assert.equal(failed.build,'failed');
  assert.equal(failed.schema,'passed');
  assert.equal(success.build,'passed');
  assert.equal(run1.firstCategory,'evidence');
  assert.ok(!(await readdir(join(cwd,'results',failed.directory,'out'))).includes('deck.hybrid.pptx'));
  const audit=JSON.parse(await readFile(join(cwd,'results',success.directory,'out','facts-report.json')));
  assert.equal(audit.notesCompared,true);
  assert.ok(audit.unitsChecked>0);
  assert.equal(audit.humanReview,'pending');
});

test('text-only profiles select exact live IDs; transient calls never spend a content repair', async t => {
  const {cli, requests, report, cwd} = await mock(t, (res, n) => {
    if (n===1) return res.end(JSON.stringify({data:[{id:'text-only'}, {id:'other'}]}));
    if (n===2) return res.writeHead(503).end('retry');
    if (n===3) return res.end(answer('{"slides":[]}'));
    if (n===4) return res.writeHead(429).end('throttled');
    res.end(answer(JSON.stringify({slides:[{
      kind:'lead', title:'시범 운영 제안',value:'30일',caption:'제안 기간',
      body:'확대 여부 미정',talk:'내부 트래픽에 한정한 제안입니다.'
    }]})));
  });
  await writeFile(join(cwd,'models.json'), JSON.stringify([{id:'text-only',input:'text'},{id:'old',input:'text'}]));
  const result=await cli('source.txt','results','--models-file=models.json','--network-retries=1','--expected-slides=1','--theme=paper');
  const data=await report();
  assert.equal(result.code,1); // The missing ID stays visible even if all selected runs succeed.
  assert.deepEqual(data.options.missingModels,['old']);
  assert.equal(data.completedRuns,1);
  assert.equal(data.finalPass,1,JSON.stringify(data));
  assert.equal(data.byModel[0].calls,4);
  assert.equal(data.byModel[0].networkRetries,2);
  assert.equal(data.byModel[0].repairs,1);
  assert.equal(requests.length,5);
  assert.deepEqual(requests[1].body,requests[2].body);
  assert.deepEqual(requests[3].body,requests[4].body);
  assert.ok(requests.slice(1).every(({body})=>body.model==='text-only' &&
    body.messages.every(m=>typeof m.content==='string')));
  assert.match(requests[1].body.messages[0].content, /rows\[0\]/);
  assert.equal(data.runs[0].attempts[0].category,'schema');
  assert.equal(data.runs[0].attempts[1].build,'passed');
  const plan=join(cwd,'results',data.runs[0].attempts[1].directory,'out','storyboard.json');
  assert.equal(JSON.parse(await readFile(plan)).design.theme,'paper');
});

test('invalid modalities, missing models and authentication errors never trigger fallback', async t=>{
  const {cli,requests,run,cwd,report} = await mock(t,(res)=>res.writeHead(401).end('no'));
  await writeFile(join(cwd,'bad.json'), JSON.stringify([{id:'text-only',input:'video'}]));
  assert.equal((await cli('source.txt','results','--models-file=bad.json','--expected-slides=1')).code,2);
  assert.equal(requests.length,0);
  assert.equal((await run('--network-retries=2','--format=legacy')).code,1);
  assert.equal(requests.length,1);
  assert.equal((await report()).byModel[0].calls,1);
  assert.match(requests[0].body.messages[0].content,/source name/);
});

test('bounded transport failure is one unsuccessful generation, with no content repair',async t=>{
  const {run,requests,report} = await mock(t,res=>res.writeHead(502).end('unavailable'));
  assert.equal((await run('--network-retries=1','--repairs=2')).code,1);
  const data=await report();
  assert.equal(requests.length,2);
  assert.equal(data.byModel[0].repairs,0);
  assert.equal(data.byModel[0].networkRetries,1);
  assert.equal(data.runs[0].attempts.length,1);
  assert.equal(data.runs[0].attempts[0].httpStatus,502);
});

test('check model IDs, escaped key echoes, and empty tool lists before storing drafts or repairing', async t => {
  const cases = [
    ['other','stop','{}'],
    ['tiny','stop',JSON.stringify({slides:[],debug:secret}).replaceAll('-', '\\u002d')],
    ['tiny','length',null],
    ['tiny','stop','{}'],
    ['tiny','length',JSON.stringify({[secret]:'value'}).replaceAll('-', '\\u002d')],
  ];
  const {run,report,requests,cwd} = await mock(t,(res,n) => {
    const [model, finish_reason, content] = cases[n-1];
    res.end(JSON.stringify({model,choices:[{finish_reason,message:{content,tool_calls:[]}}]}));
  });
  assert.equal((await run('--trials=5','--keep-raw','--repairs=0')).code,1);
  const data = await report();
  assert.deepEqual(data.runs.map(r => r.firstCategory),
    ['model_mismatch','credential_echo','truncated','schema','credential_echo']);
  assert.equal(data.runs[0].attempts[0].modelVerified,false);
  assert.equal(data.runs[2].attempts[0].modelVerified,true);
  assert.equal(requests.length, 5);
  for (const i of [0,1,4])
    assert.deepEqual(await readdir(join(cwd,'results',data.runs[i].attempts[0].directory)),['attempt.json']);
});
