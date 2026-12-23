#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest as hash} from './preflight-kit.mjs';
import {comparisonFiles,comparisonVersions} from './delivery.mjs';
import {execFileSync,spawnSync} from 'node:child_process';
import {parseArgs,isDeepStrictEqual as same} from 'node:util';

const usage='node scripts/quality-comparison.mjs BASE_BUILD_DIR NEW_BUILD_DIR [--review=file.json] [--require-pass]';
// Review JSON: {baseSha256, candidateSha256, reviewer, pages:[{page, verdict, reason}]}.
// --require-pass exits 1 on pending/blocked. Invalid or stale inputs always exit 2.
const script=name=>fileURLToPath(new URL(name,import.meta.url));
const compact=s=>s.normalize('NFC').replace(/\s/gu,'');
const sorted=values=>values.map(compact).sort();
const text=s=>typeof s==='string'&&s.trim().length>0;
const reason=s=>text(s)&&/\p{L}/u.test(s)&&! /^(ok|pending|pass|todo|tbd|n\/a|none|미정|보류|통과|검토예정)[.!…]*$/iu.test(compact(s));
const check=(ok,message)=>{if(!ok)throw Error(message);};

// A text object can wrap or be split into numbered body fragments for emphasis.
// Keep words, numeric punctuation and multiplicity intact within each object.
export function pageCopy(lines){
  const groups=Object.groupBy(lines,e=>e.objectId.replace(/-body-part-\d+$/,'-body'));
  const part=e=>Number(/-body-part-(\d+)$/.exec(e.objectId)?.[1]??0);
  return Object.fromEntries(Object.entries(groups).map(([id,group])=>[id,
    compact(group.sort((a,b)=>part(a)-part(b)).map(e=>e.text).join(''))]));
}

export function checkBuild(info,sha,source,baseline,read){
  check(info.pptxSha256===sha&&info.sourceSha256===source,'Deck or source differs from build-info');
  if(baseline&&info.version==='0.6.7')return;
  check(comparisonVersions.includes(info.version),'Expected '+comparisonVersions.join(' or ')+' build');
  for(const file of comparisonFiles)
    check(info.comparisonSha256?.[file]===hash(read(file)),file+' differs from build-info');
}

export function revisions(review,reportHash,count){
  check(review.reportSha256===reportHash&&review.slides.length===count&&review.slides.every((s,i)=>s.page===i+1),
    'Visual review does not match report');
  const errors=review.slides.filter(s=>s.verdict==='revise').map(s=>({page:s.page,code:'page-revise'}));
  if(review.verdict==='revise')errors.push({code:'design-revise'});
  if(review.content?.verdict==='revise')errors.push({code:'content-revise'});
  return errors;
}

function readBuild(dir,baseline){
  const read=file=>readFileSync(join(dir,file));
  const json=file=>JSON.parse(read(file));
  const pptx='deck.hybrid.pptx',sha=hash(read(pptx));
  const facts=json('facts-report.json'),visual=json('visual-review/report.json');
  checkBuild(json('build-info.json'),sha,facts.sourceSha256,baseline,read);
  if(!baseline)visual.errors.push(...revisions(json('visual-review/review.json'),hash(read('visual-review/report.json')),visual.candidate.pages));
  const manifest=json('deck.hybrid.manifest.json'),plan=json('storyboard.json');
  check(sha===visual.candidate.sha256&&sha===facts.pptxSha256&&hash(read('facts-report.json'))===visual.factsSha256,
    'Deck or facts changed since rendering. Rebuild '+dir);
  check(/^[a-f0-9]{64}$/.test(facts.sourceSha256)&&facts.notesCompared===true,'Missing source or notes audit in '+dir);
  const native=JSON.parse(execFileSync(process.env.PYTHON||'python3',[script('native-evidence.py'),join(dir,pptx)],{maxBuffer:32*1024*1024}));
  const n=native.length;
  check(n>0&&[visual.candidate.pages,facts.pages,manifest.slides.length,plan.slides.length,visual.slides.length].every(x=>x===n),'Page counts differ in '+dir);
  const slides=native.map((data,i)=>{
    const s=manifest.slides[i],p=plan.slides[i],v=visual.slides[i],page=i+1;
    check(data.page===page&&s.index===i&&p.page===page&&v.page===page,'Page order mismatch in '+dir);
    const image='candidate-'+String(page).padStart(2,'0')+'.png';
    check(v.candidate.image===image&&hash(read(join('visual-review',image)))===v.candidate.imageSha256,
      'Review image mismatch on page '+page+' in '+dir);
    const lines=s.entries.filter(e=>e.type==='text');
    check(same(sorted(data.texts),sorted(lines.map(e=>e.text))),'Manifest text differs from PPTX on page '+page+' in '+dir);
    return {copy:pageCopy(lines),notes:compact(data.notes),tables:data.tables.map(rows=>rows.map(row=>row.map(compact))),charts:data.charts,
      measures:measureSlide(s,v.candidate),layout:p.layout};
  });
  return {sha,slides,source:facts.sourceSha256,approval:facts.approval,errors:visual.errors,warnings:visual.warnings};
}

export function measureSlide(s,v){
  const {widthPx:w,heightPx:h}=s.slide;
  const main=s.entries.filter(e=>e.type==='text'&&!/-(?:page|source)$/.test(e.objectId));
  const label=main.find(e=>e.objectId.endsWith('-label'));
  const title=main.find(e=>e.objectId.endsWith('-title'));
  const note=main.find(e=>e.objectId.endsWith('-note'));
  const body=main.filter(e=>!/(?:-label|-title)$/.test(e.objectId));
  const font=e=>e.style.fontSizePt;
  const frame=[title,note].map(e=>{
    if(!e)return '-';
    const {x,y}=e.box.px;
    return [Math.round(20*x/w),Math.round(16*y/h),e.style.textAlign].join(',');
  }).join('/');
  const strip=s.entries.some(e=>{
    const b=e.box.px;
    return e.type==='shape'&&e.style.backgroundAlpha>0&&b.w>=w*.75&&b.y>=h*.69&&b.h>=h*.045&&b.h<=h*.25;
  });
  check(w>0&&h>0&&main.length&&main.every(e=>Number.isFinite(font(e))&&font(e)>0)&&
    typeof v.blankRender==='boolean'&&typeof v.pictureTextOverlap==='boolean'&&
    [v.focusTypePct,v.textAreaPct,v.hiddenTextSpans,v.separatePictures,
      s.summary.coverage.nativeTextCharacters,s.summary.droppedObjects].every(Number.isFinite),
    'Missing geometry, native coverage or rendered metrics');
  return {strip,frame,bodyMinPt:body.length?Math.min(...body.map(font)):null,labelPt:label?font(label):null,
    titlePt:title?font(title):null,focusPct:v.focusTypePct,textAreaPct:v.textAreaPct,contrast:v.minContrast,
    images:v.separatePictures,overlap:v.pictureTextOverlap,hidden:v.hiddenTextSpans,blank:v.blankRender,
    coverage:s.summary.coverage.nativeTextCharacters,dropped:s.summary.droppedObjects};
}

function reviewPages(review,base,candidate){
  if(review===undefined)return new Map();
  check(review.baseSha256===base.sha&&review.candidateSha256===candidate.sha,'Review does not match this pair of PPTX files');
  check(text(review.reviewer)&&Array.isArray(review.pages),'Missing reviewer or page verdicts');
  const pages=new Map();
  for(const item of review.pages){
    check(Number.isInteger(item.page)&&item.page>=1&&item.page<=candidate.slides.length&&!pages.has(item.page),'Unknown or duplicate page verdict');
    check(['better','equal','worse'].includes(item.verdict)&&reason(item.reason),'Provide a verdict and reason for page '+item.page);
    pages.set(item.page,item);
  }
  return pages;
}

export function compareQuality(base,candidate,review){
  const verdicts=reviewPages(review,base,candidate);
  const warnings=[],blockers=[];
  if(base.source!==candidate.source)blockers.push('source-changed');
  if(base.slides.length!==candidate.slides.length)blockers.push('page-count');
  if(candidate.approval.status==='blocked'||candidate.approval.blockers.length)blockers.push('source-review');
  const byPage=(items,page)=>items.filter(e=>(e.page??0)===page).map(e=>e.code);
  for(const e of [...candidate.errors,...candidate.warnings]){
    check(text(e.code)&&(e.page==null||Number.isInteger(e.page)&&e.page>=0&&e.page<=candidate.slides.length),'Unknown page in audit');
  }
  blockers.push(...byPage(candidate.errors,0));
  warnings.push(...byPage(candidate.warnings,0));
  const pages=candidate.slides.map((s,i)=>{
    const page=i+1,prev=base.slides[i],before=prev?.measures,after=s.measures;
    const issues=byPage(candidate.errors,page),hints=byPage(candidate.warnings,page),vote=verdicts.get(page);
    for(const k of ['copy','notes','tables','charts'])if(!same(prev?.[k],s[k]))issues.push(k+'-changed');
    if(after.coverage!==1||after.dropped)issues.push('native-loss');
    if(after.hidden||after.blank)issues.push('hidden-or-blank');
    if(after.overlap)hints.push('picture-overlap');
    if(after.contrast!=null&&after.contrast<3)hints.push('contrast');
    if(after.labelPt!=null&&after.labelPt<15)hints.push('small-label');
    if(after.bodyMinPt!=null&&(after.bodyMinPt<16||after.bodyMinPt<before?.bodyMinPt*.85))hints.push('small-body');
    if(after.focusPct<before?.focusPct*.8)hints.push('smaller-focus');
    if(after.strip&&!before?.strip)hints.push('added-strip');
    if(vote?.verdict==='worse')issues.push('review-regression');
    if(issues.length)blockers.push(...issues.map(k=>page+'/'+k));
    warnings.push(...hints.map(k=>page+'/'+k));
    return {page,layout:s.layout,before,after,warnings:hints,blockers:issues,review:vote??null};
  });
  const framing=slides=>{
    const body=slides.slice(1).map(s=>s.measures);
    const frames=Object.values(Object.groupBy(body,s=>s.frame)).map(g=>g.length);
    return {body:body.length,strips:body.filter(s=>s.strip).length,mostRepeatedFrame:Math.max(0,...frames)};
  };
  const before=framing(base.slides),after=framing(candidate.slides);
  if(after.mostRepeatedFrame>=3&&after.mostRepeatedFrame>before.mostRepeatedFrame)warnings.push('repeated-frame');
  if(after.strips>=2&&after.strips>after.body/2)warnings.push('strip-dominance');
  const status=blockers.length?'blocked':verdicts.size===pages.length?'passed':'pending';
  return {schema:1,status,baseSha256:base.sha,candidateSha256:candidate.sha,reviewer:review?.reviewer??null,
    framing:{before,after},blockers,warnings,pages};
}

if(import.meta.main){
  try {
    const {positionals:dirs,values}=parseArgs({allowPositionals:true,options:{review:{type:'string'},'require-pass':{type:'boolean'},help:{type:'boolean'}}});
    if(values.help){console.log(usage);process.exit(0);}
    check(dirs.length===2&&values.review!=='',usage);
    const review=values.review===undefined?undefined:JSON.parse(readFileSync(values.review,'utf8'));
    const [base,candidate]=dirs.map((dir,i)=>readBuild(dir,i===0));
    const run=spawnSync(process.execPath,[script('qa-layout.mjs'),join(dirs[1],'deck.html'),'--json'],{encoding:'utf8'});
    check([0,1].includes(run.status)&&run.stdout,run.stderr||'Layout audit unavailable');
    const layout=JSON.parse(run.stdout);
    check(layout.slides===candidate.slides.length,'HTML slide count changed');
    for(const e of layout.errors)candidate.errors.push({page:e.slide,code:e.code});
    for(const e of layout.warnings)candidate.warnings.push({code:e.code});
    const result=compareQuality(base,candidate,review);
    console.log(JSON.stringify(result,null,2));
    if(values['require-pass']&&result.status!=='passed')process.exitCode=1;
  }catch(error){console.error(error.message);process.exitCode=2;}
}
