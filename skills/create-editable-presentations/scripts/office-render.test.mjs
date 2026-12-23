import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./office_render.py', import.meta.url));
const options = {skip:process.platform==='win32'};
const shim = `#!/usr/bin/env python3
import pathlib, sys, time
root = pathlib.Path.cwd()
dest = pathlib.Path(sys.argv[sys.argv.index('--outdir')+1])
deck = pathlib.Path(sys.argv[-1])
mode = deck.stem
trace = root / (mode + '.log')
first = not trace.exists()
with trace.open('a') as f:
    print(dest, file=f)
pdf = dest / (mode + '.pdf')
if mode == 'broken':
    print('Error: permission denied for customer-1712/deck.pptx', file=sys.stderr)
    sys.exit(7)
if mode == 'missing':
    sys.exit(0)
if mode == 'hang':
    time.sleep(10)
if mode == 'child' and first:
    import subprocess
    child = subprocess.Popen([sys.executable, '-c', "from pathlib import Path; import time; Path('active').touch(); time.sleep(.5); Path('leak').touch()"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    while not (root/'active').exists():
        time.sleep(.01)
    print('AppleEvent timed out (-1712)',file=sys.stderr)
    sys.exit(1)
if (mode == 'retry' and first) or mode == 'timeout':
    pdf.write_text('partial')
    print('AppleEvent timed out (-1712)', file=sys.stderr)
    sys.exit(1)
if mode.startswith('busy'):
    with (root / 'busy').open('x'):
        time.sleep(.25)
    (root / 'busy').unlink()
pdf.write_text('complete ' + mode)
`;

function fixture(t) {
  const cwd=mkdtempSync(join(tmpdir(),'pptx render '));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  writeFileSync(join(cwd,'office'),shim,{mode:0o700});
  return {
    async convert(name,budget=12) {
      const result=await run(process.env.PYTHON||'python3',['-c',`
import json, runpy, sys
from pathlib import Path
convert = runpy.run_path(sys.argv[1])['convert']
print(json.dumps(convert('./office',Path.cwd(),'pdf',Path(sys.argv[2]+'.pptx'),budget=float(sys.argv[3]))))
`,script,name,String(budget)],{cwd,timeout:16000,env:{...process.env,HOME:cwd,PPTX_RENDER_SERIAL:'1'}});
      return JSON.parse(result.stdout);
    },
    leaked:()=>existsSync(join(cwd,'leak')),
    pdf:name=>existsSync(join(cwd,name+'.pdf'))&&readFileSync(join(cwd,name+'.pdf'),'utf8'),
    paths:name=>readFileSync(join(cwd,name+'.log'),'utf8').trim().split('\n')
  };
}

test('parallel jobs share one desktop conversion slot and publish only their own output',options,async t=>{
  const {convert,pdf}=fixture(t);
  const results=await Promise.all(['busyA','busyB','busyC'].map(name=>convert(name)));
  assert.ok(results.every(x=>x.serial && x.attempts===1));
  for(const name of ['busyA','busyB','busyC']) assert.equal(pdf(name),'complete '+name);
});

test('retry Apple event timeout once in a fresh directory',options,async t=>{
  const {convert,pdf,paths}=fixture(t);
  assert.equal((await convert('retry')).attempts,2);
  assert.equal(new Set(paths('retry')).size,2);
  assert.equal(pdf('retry'),'complete retry');
});

for(const [name,code,attempts] of [['broken','failed',1],['timeout','timeout',2],['missing','missing',1]]) {
  test('reject '+name+' without publishing partial output',options,async t=>{
    const {convert,pdf,paths}=fixture(t);
    await assert.rejects(convert(name),e=>e.stderr.includes('[render.'+code+']'));
    assert.equal(paths(name).length,attempts);
    assert.equal(pdf(name),false);
    assert.equal((await convert('next')).attempts,1);
  });
}

test('a hung child releases the slot within the shared time budget',options,async t=>{
  const {convert,pdf}=fixture(t);
  await assert.rejects(convert('hang',1),e=>e.stderr.includes('[render.timeout]'));
  assert.equal(pdf('hang'),false);
  assert.equal((await convert('next')).attempts,1);
});

test('a detached converter cannot write after its launcher reports an Apple event timeout',options,async t=>{
  const {convert,leaked}=fixture(t);
  assert.equal((await convert('child')).attempts,2);
  await new Promise(resolve=>setTimeout(resolve,600));
  assert.equal(leaked(),false);
});
