#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import {existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {ensure, json, layoutCount, packages, release, root, tarball, verifyKit} from './preflight-kit.mjs';

const usage = 'node scripts/preflight.mjs [--install [--cache=EXISTING_NPM_CACHE]] [--smoke]';
const checks = {};
const python = process.env.PYTHON || 'python3';
const env = {...process.env, npm_config_offline:'true', npm_config_update_notifier:'false', PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD:'1'};
delete env.INTERNAL_LLM_API_KEY;
delete process.env.INTERNAL_LLM_API_KEY;
function run(exe, args, cwd = root, timeout = 15000) {
  const result = spawnSync(exe,args,{cwd,timeout,env,encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024});
  ensure(result.status === 0,'Local command failed' + (result.error?.code ? ' (' + result.error.code + ')' : ''));
  return result.stdout.trim();
}
function npm(args, cwd) {
  return process.platform === 'win32' ? run('cmd.exe',['/d','/c','npm',...args],cwd,120000) :
    run('npm',args,cwd,120000);
}
async function check(key, action, hint) {
  try { checks[key] = {ok:true,result:await action()}; }
  catch (error) { checks[key] = {ok:false,error:hint || error.code || error.message}; }
  return checks[key].ok;
}

// Restrict installation to a fresh kit. Stage next to it so a failed npm ci
// cannot erase an existing node_modules or leave an incomplete installation.
function install(kit, lock, cache) {
  ensure(kit && (!!cache !== kit.archives), 'Use a fresh kit and supply --cache only if archives are external.');
  const target = join(root,'node_modules');
  ensure(!lstatSync(target,{throwIfNoEntry:false}),'node_modules already exists. Use a fresh kit.');
  const stage = mkdtempSync(join(root,'.install-'));
  try {
    mkdirSync(join(stage,'packages'));
    for (const name of ['package.json','npm-shrinkwrap.json']) writeFileSync(join(stage,name),readFileSync(join(root,name)));
    for (const item of packages(lock).filter(i => !i.optional)) {
      writeFileSync(join(stage,item.file),tarball(cache || root,item,!!cache));
    }
    npm(['ci','--offline','--ignore-scripts','--omit=optional','--no-audit','--no-fund','--no-update-notifier','--cache=./cache'],stage);
    renameSync(join(stage,'node_modules'),target);
    return 'npm ci --offline';
  } finally { rmSync(stage,{recursive:true,force:true}); }
}

async function browserCheck() {
  const {launchChromium} = await import('./browser-options.mjs');
  const browser = await launchChromium();
  try {
    checks.chromium = {ok:true,result:browser.version()};
    const page = await browser.newPage({offline:true,serviceWorkers:'block'});
    await page.setContent('<p lang="ko" style="font-family:Noto Sans CJK KR,Noto Sans KR,Pretendard,Malgun Gothic,sans-serif">한글점검</p>');
    const session = await page.context().newCDPSession(page);
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    const doc = await session.send('DOM.getDocument');
    const {nodeId} = await session.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'p'});
    const {fonts} = await session.send('CSS.getPlatformFontsForNode',{nodeId});
    ensure(fonts.some(f => f.glyphCount === 4 && /Noto Sans (?:CJK )?KR|Pretendard|Malgun Gothic|맑은 고딕/i.test(f.familyName)),
      'Install Noto Sans CJK KR, Noto Sans KR, Pretendard or Malgun Gothic.');
    return fonts.map(f => f.familyName);
  } finally { await browser.close(); }
}

function smoke() {
  const work = mkdtempSync(join(tmpdir(),'slides-'));
  try {
    const slide = {kind:'lead',label:'출력 점검',title:'한글 문서 검토',value:'하루',caption:'검토 기간',body:'글꼴과 줄바꿈 확인'};
    const source = '점검표';
    const notes = [{talk:'한글 문서의 글꼴과 줄바꿈을 하루 동안 확인합니다.',sources:[source]}];
    writeFileSync(join(work,'source.txt'),[source,...Object.values(slide).slice(1),notes[0].talk].join('\n'));
    writeFileSync(join(work,'brief.json'),JSON.stringify({lang:'ko',source,slides:[slide]}));
    writeFileSync(join(work,'notes.json'),JSON.stringify(notes));
    run(process.execPath,[join(root,'scripts/create-presentation.mjs'),'brief.json','output','--source=source.txt',
      '--notes=notes.json','--expected-slides=1','--design=reference'],work,240000);
    const dir = join(work,'output');
    const report = JSON.parse(readFileSync(join(dir,'visual-review/report.json'),'utf8'));
    const facts = JSON.parse(readFileSync(join(dir,'facts-report.json'),'utf8'));
    ensure(facts.pages === 1 && facts.notesCompared && facts.sourceSha256,'Check source and notes audit.');
    const html = readFileSync(join(dir,'deck.html'),'utf8');
    ensure(report.candidate.pages === 1 && report.errors.length === 0 && existsSync(join(dir,'deck.hybrid.pptx')) &&
      html.includes('data-layout="type-cover"'),'Check reference render.');
    return {slides:1,design:'reference',notesCompared:facts.notesCompared,renderWarnings:report.warnings.map(w=>w.code)};
  } finally { rmSync(work,{recursive:true,force:true}); }
}

async function main() {
  const {values:v} = parseArgs({options:{install:{type:'boolean'},cache:{type:'string'},smoke:{type:'boolean'},help:{type:'boolean',short:'h'}}});
  if (v.help) return {usage};
  ensure(v.cache === undefined || (v.install && v.cache.trim()),usage);
  const kit = existsSync(join(root,'offline.json')) ? json('offline.json') : null;
  const pkg = json('package.json'), lock = json('npm-shrinkwrap.json');
  if (kit && !await check('checksums',()=>verifyKit(kit,lock,v.install))) return;
  if (!await check('release',()=>release(pkg,lock,kit ? kit.catalogVersion : json('assets/examples.json').version))) return;
  await check('node',()=>{ensure(process.versions.node.startsWith('24.'),'Use Node.js 24.');return process.versions.node;});
  await check('npm',()=>{
    const version = npm(['--version']);
    ensure(parseInt(version) >= 10,'Use npm 10 or newer.');
    return version;
  });
  if (v.install && (!checks.node.ok || !checks.npm.ok || !await check('install',()=>install(kit,lock,v.cache)))) return;
  await check('dependencies',async()=>{
    const versions = {};
    for (const p of packages(lock).filter(item=>!item.optional)) {
      const path = p.path + '/package.json';
      ensure(existsSync(join(root,path)) && json(path).version === p.version,'Require ' + p.name + '@' + p.version);
      versions[p.name] = p.version;
    }
    for (const name of Object.keys(pkg.dependencies)) await import(name);
    return versions;
  });
  await check('layouts',async()=>{
    const {referenceLayouts} = await import('./reference-layouts.mjs');
    const layouts = Object.keys(referenceLayouts);
    ensure(layouts.length === layoutCount,'Check reference layouts.');
    return layouts;
  });
  await check('internalLLM',()=>{
    const help = run(process.execPath,['scripts/internal-llm.mjs','--help']);
    ensure(help.includes('--list-models'),'Missing runner help.');
    return 'help only';
  },'Check scripts/internal-llm.mjs --help.');
  await check('python',()=>run(python,['-c','import sys,platform; print(platform.python_version()); sys.exit(sys.version_info.major != 3)']),'Set PYTHON to Python 3.');
  await check('pyMuPDF',()=>run(python,['-c','import fitz; print(fitz.VersionBind)']),'Install PyMuPDF for the selected Python.');
  await check('libreOffice',()=>{
    for (const name of ['soffice','libreoffice']) {
      try { const line = run(name,['--version']); if (line.includes('LibreOffice')) return line.split('\n')[0]; } catch {}
    }
    throw Error('Put soffice or libreoffice on PATH.');
  });
  checks.chromium = {ok:false,error:'Set CHROME_PATH or install a compatible Playwright browser locally.'};
  await check('koreanFonts',browserCheck,'Check Chromium and install a Korean sans-serif font listed in references/offline.md.');
  if (v.smoke) await check('smoke',smoke,'Check prerequisites and run create-presentation.mjs --design=reference with local inputs.');
}

try {
  const help = await main();
  const ok = Object.values(checks).every(check=>check.ok);
  console.log(JSON.stringify(help || {ok,checks},null,2));
  if (!ok) process.exitCode = 1;
} catch (error) {
  console.log(JSON.stringify({ok:false,error:error.code || 'Check release inputs or arguments.',usage}));
  process.exitCode = 1;
}
