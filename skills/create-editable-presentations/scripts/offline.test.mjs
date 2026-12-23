import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {digest, json, packages, release, root, tarball} from './preflight-kit.mjs';

function temp(t) {
  const work = mkdtempSync(join(tmpdir(),'offline-'));
  t.after(()=>rmSync(work,{recursive:true,force:true}));
  return work;
}

function run(cwd, script, args, status) {
  const result = spawnSync(process.execPath,['scripts/'+script+'.mjs',...args],{
    cwd,encoding:'utf8',timeout:30000,env:{...process.env,INTERNAL_LLM_API_KEY:'deliberate-test-marker'}
  });
  assert.equal(result.status,status,result.stdout + result.stderr);
  assert.ok(!result.stdout.includes('deliberate-test-marker'));
  return JSON.parse(result.stdout);
}

test('release checks distinguish package, lock and catalog versions',()=>{
  const pkg = json('package.json'), lock = json('npm-shrinkwrap.json');
  assert.deepEqual(release(pkg,lock,6),{version:'0.6.9',catalogVersion:6});
  assert.throws(()=>release(pkg,lock,5));
  assert.throws(()=>release({...pkg,version:'0.5.0'},lock,6));
  lock.packages[''].version = '0.5.0';
  assert.throws(()=>release(pkg,lock,6));
});

test('private kit preserves runtime code and excludes input files, credentials and npm endpoints', t=>{
  const work = temp(t), kit = join(work,'new folder');
  const result = run(root,'prepare-offline',[kit],0);
  assert.equal(result.private,true);
  assert.equal(result.archives,false);
  assert.equal(result.sha256,digest(readFileSync(join(kit,'SHA256SUMS'))));
  const files = readdirSync(kit,{recursive:true,withFileTypes:true}).filter(v=>v.isFile());
  assert.equal(files.length,result.files+1);
  for (const file of files) {
    assert.doesNotMatch(file.name,/^\.|\.(?:pdf|pptx|html?|png|svg|tgz|txt|test\.mjs)$/i);
    const text = readFileSync(join(file.parentPath,file.name),'utf8');
    assert.doesNotMatch(text,/deliberate-test-marker|registry\.npmjs\.org|KakaoPay-Log-Pilot|IDC-Operations|Ceph-Proposal/);
  }
  for (const name of ['reference-layouts.mjs','internal-llm.mjs','native-evidence.py','source-facts.mjs',
    'studio-direction.mjs','studio-direction.css','studio-flow.mjs','studio-flow.css','studio-evidence.mjs','studio-evidence.css']) {
    assert.ok(existsSync(join(kit,'scripts',name)));
  }
  assert.ok(!existsSync(join(kit,'node_modules')));
  assert.deepEqual(readdirSync(join(kit,'assets')),['benchmarks.json']);
  run(root,'prepare-offline',[kit],1);
  const extra = join(kit,'unexpected.txt');
  writeFileSync(extra,'unlisted');
  const unexpected = run(kit,'preflight',['--install','--cache='+work],1);
  assert.match(unexpected.checks.checksums.error,/extra files/);
  rmSync(extra);
  writeFileSync(join(kit,'scripts/brief.css'),'changed');
  const denied = run(kit,'preflight',['--install','--cache='+work],1);
  assert.equal(denied.checks.checksums.ok,false);
  assert.ok(!existsSync(join(kit,'node_modules')));
});

test('missing or corrupted npm cache files fail closed',t=>{
  const work = temp(t), kit = join(work,'kit');
  assert.match(run(root,'prepare-offline',[kit,'--cache='+work],1).error,/Missing offline archive/);
  assert.ok(!existsSync(kit));
  const first = packages(json('npm-shrinkwrap.json'))[0];
  writeFileSync(join(work,'broken.tgz'),'wrong data');
  assert.throws(()=>tarball(work,{...first,cached:'broken.tgz'},true),/Invalid archive/);
});

test('the optional offline reference set includes every editable original and rebuild input',t=>{
  const dest = join(temp(t),'with-references');
  const result = run(root,'prepare-offline',[dest,'--with-references'],0);
  assert.equal(result.references,true);
  const {examples} = JSON.parse(readFileSync(join(dest,'assets/examples.json'),'utf8'));
  assert.equal(Object.keys(examples).length,8);
  assert.equal(Object.values(examples).reduce((n,item)=>n+item.pages,0),60);
  for (const item of Object.values(examples)) {
    for (const part of [item.deck,item.source,item.story,item.preview,'notes.json',...[item.brief,item.evidence].filter(Boolean)]) {
      const name=join('assets',item.directory,part);
      assert.equal(digest(readFileSync(join(dest,name))),digest(readFileSync(join(root,name))));
    }
  }
  for(const name of ['scripts/plan-story.mjs','assets/rebuild-example.mjs','assets/Reference-Decks-v5.pdf','assets/Reference-Decks-v6.pdf','assets/server-patch/ledger.json'])
    assert.ok(existsSync(join(dest,name)));
  writeFileSync(join(dest,'assets/kakaopay/notes.json'),'[]');
  const check=run(dest,'preflight',['--install','--cache='+dest],1);
  assert.match(check.checks.checksums.error,/Changed reference/);
});

test('reference kits copy pinned topic pictures and reject a modified image before install',t=>{
  const dest = join(temp(t),'topic-art');
  run(root,'prepare-offline',[dest,'--with-references'],0);
  const pins = json('scripts/public-references.json');
  const art = Object.keys(pins).filter(name=>name.startsWith('assets/art/') && name.endsWith('.jpg'));
  assert.ok(art.length);
  assert.deepEqual(readdirSync(join(dest,'assets/art')).sort(),art.map(path=>path.slice('assets/art/'.length)).sort());
  for (const name of art) assert.equal(digest(readFileSync(join(dest,name))),pins[name]);
  writeFileSync(join(dest,art[0]),'changed');
  const check=run(dest,'preflight',['--install','--cache='+dest],1);
  assert.equal(check.checks.checksums.error,'Changed reference file: ' + art[0]);
  assert.ok(!existsSync(join(dest,'node_modules')));
});

test('the offline kit checks the published claim examples before a private replay',t=>{
  const dest = join(temp(t),'claims');
  run(root,'prepare-offline',[dest],0);
  const result=run(dest,'check-claims',[],0);
  assert.equal(result.mode,'synthetic');
  assert.equal(result.apiCalls,0);
  assert.equal(result.total,18);
  assert.equal(result.passed,result.total);
  assert.deepEqual(result.failures,[]);
});
