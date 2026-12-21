import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const entry=fileURLToPath(new URL('./create-presentation.mjs',import.meta.url));
function fixture(t){
  const cwd=mkdtempSync(join(tmpdir(),'presentation-default-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const run=(file,...args)=>spawnSync(process.execPath,
    [entry,file,'out','--source=source.txt',...args],{cwd,encoding:'utf8'});
  return {cwd,run};
}

test('theme is rejected before reading authored HTML or a legacy preset',t=>{
  const {cwd,run}=fixture(t);
  for(const call of [
    ['deck.html','--plan=plan.json','--notes=notes.json','--theme=yellow'],
    ['brief.json','--design=classic','--theme=auto'],
    ['brief.json','--theme=sky'],
  ]){
    const result=run(...call);
    assert.equal(result.status,1);
    assert.match(result.stderr,/Usage:.*create-presentation/);
  }
  assert.ok(!existsSync(join(cwd,'out')));
});

test('brief defaults to reference with automatic theme selection and a recorded composition',t=>{
  const {cwd,run}=fixture(t);
  const brief={lang:'ko',source:'운영 메모',slides:[{
    kind:'lead',label:'내부 트래픽',title:'시범 운영 제안',body:'확대 여부 미정',value:'30일',caption:'제안 기간'
  }]};
  writeFileSync(join(cwd,'source.txt'),'운영 메모\n내부 트래픽에만 적용하는 30일 시범 운영 제안. 확대 여부는 미정.');
  writeFileSync(join(cwd,'brief.json'),JSON.stringify(brief));
  const result=run('brief.json');
  assert.equal(result.status,0,result.stderr+result.stdout);
  const plan=JSON.parse(readFileSync(join(cwd,'out','storyboard.json')));
  assert.equal(plan.design.mode,'auto');
  assert.equal(plan.design.theme,'charcoal');
  assert.ok(plan.design.signals.includes('headline'));
  assert.ok(plan.slides[0].composition);
  assert.ok(existsSync(join(cwd,'out','deck.hybrid.pptx')));
});
