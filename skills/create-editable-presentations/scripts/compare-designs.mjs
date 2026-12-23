#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {decodeCapturePng} from './capture-png.mjs';
import {readNativeEvidence} from './native-evidence.mjs';
import {editPresentation} from './presentation-edit.mjs';
import {bodyPages,coverage,qualityOf} from './score-runs.mjs';

const json=file=>JSON.parse(readFileSync(file,'utf8'));
const bundled=json(new URL('../assets/benchmarks.json',import.meta.url));
const catalog=json(new URL('./design-benchmarks.json',import.meta.url)).pages;
const compact=s=>s.normalize('NFKC').replace(/\s/g,'');
const hash=data=>createHash('sha256').update(data).digest('hex');
const digest=value=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const text=value=>typeof value==='string' && !!value.trim();
const keyOf=r=>JSON.stringify([r.task,r.model,r.trial]);
const count=(rows,predicate)=>rows.filter(predicate).length;
const frequencies=values=>Object.fromEntries([...new Set(values)].map(v=>[v,count(values,x=>x===v)]));
const check=(ok,reason)=>{if(!ok)throw Error(reason);};

// Recompute the cover percentages. Dominant colors across 8×4 cells describe
// the rendered background arrangement even when two themes carry different IDs.
function background(png,cover) {
  const {raw,width,height,colorType}=decodeCapturePng(png,{width:1280,height:720});
  check(raw && colorType===2,'invalid_cover_png');
  const stride=width*3+1;
  const cells=Array.from({length:32},()=>new Map());
  let yellow=0,dark=0;
  for(let y=0;y<height;y++){
    const row=y*stride, filter=raw[row];
    for(let i=row+1;i<row+stride && filter;i++){
      const a=i>row+3?raw[i-3]:0,b=y?raw[i-stride]:0,c=y&&i>row+3?raw[i-stride-3]:0;
      if(filter===4){
        const da=Math.abs(b-c),db=Math.abs(a-c),dc=Math.abs(a+b-2*c);
        raw[i]+=da<=db&&da<=dc?a:db<=dc?b:c;
      }else raw[i]+=filter===1?a:filter===2?b:(a+b)>>1;
    }
    for(let x=0,i=row+1;x<width;x++,i+=3){
      const r=raw[i],g=raw[i+1],b=raw[i+2];
      if(r>=220&&g>=180&&b<=80)yellow++;
      if(Math.max(r,g,b)<60)dark++;
      if(x%4||y%4)continue;
      const cell=cells[Math.floor(y/180)*8+Math.floor(x/160)], color=(r>>4)*256+(g>>4)*16+(b>>4);
      cell.set(color,(cell.get(color)??0)+1);
    }
  }
  for(const [pixels,reported] of [[yellow,cover.yellowPct],[dark,cover.darkPct]])
    check(Number.isFinite(reported)&&Math.abs(100*pixels/(width*height)-reported)<0.00501,'stale_cover_metrics');
  return hash(JSON.stringify(cells.map(c=>[...c].sort((a,b)=>b[1]-a[1])[0][0]))).slice(0,16);
}

async function evidence(dir,row,source,version) {
  const run=row.task+'/runs/run-'+String(row.trial).padStart(3,'0')+'/attempt-1';
  const attempt=json(join(dir,run,'attempt.json'));
  check((attempt.responseSha256??null)===(row.firstHash??null) && (attempt.build==='passed')===row.build &&
    row.status===(attempt.category??(row.build?'built':'unknown')),'stale_attempt');
  if(!row.build){
    check(row.file==null && row.body==null && row.status!=='built' && (row.quality??'not-built')==='not-built','invalid_failure');
    return {status:row.status,built:false};
  }
  check(row.file===run+'/out/deck.hybrid.pptx','invalid_pptx_path');
  const out=join(dir,run,'out'),vis=join(out,'visual-review');
  const plan=json(join(out,'storyboard.json')),facts=json(join(out,'facts-report.json'));
  const report=join(vis,'report.json'),visual=json(report),review=join(vis,'review.json');
  if(existsSync(review))check(json(review).reportSha256===hash(readFileSync(report)),'stale_review');
  const sha=hash(readFileSync(join(dir,row.file)));
  check(sha===visual.candidate.sha256 && sha===facts.pptxSha256 && source===facts.sourceSha256,'stale_deck');
  const n=visual.candidate.pages;
  check(n>0&&n===facts.pages&&n===plan.slides.length&&n===visual.slides.length&&n===(row.slides??n),'invalid_page_count');
  let grid;
  for(const [i,slide] of visual.slides.entries()){
    const name='candidate-'+String(i+1).padStart(2,'0')+'.png';
    check(slide.page===i+1 && plan.slides[i].page===i+1 && slide.candidate.image===name,'invalid_preview');
    const {reference}=slide,story=plan.slides[i];
    if(reference)check(reference.page===story.referencePage&&reference.layout===story.layout,'stale_storyboard');
    const bytes=readFileSync(join(vis,name));
    check(hash(bytes)===slide.candidate.imageSha256,'stale_preview');
    if(!i)grid=background(bytes,slide.candidate);
  }
  const flags=(visual.warnings??[]).map(w=>w.code),matches=visual.references?.matchedPages??null;
  const reviews=attempt.reviewWarnings??row.reviewWarnings??null;
  check(!visual.errors?.length && flags.every(text) && Array.isArray(facts.warnings) &&
    (row.flags==null||JSON.stringify(row.flags)===JSON.stringify(flags)) &&
    (row.contentWarnings??facts.warnings.length)===facts.warnings.length &&
    (row.notesCompared??facts.notesCompared)===facts.notesCompared && (row.reviewWarnings??reviews)===reviews &&
    (reviews===null||Number.isSafeInteger(reviews)&&reviews>=0) &&
    (row.referenceMatches??matches)===matches && (matches===null||matches===count(visual.slides,s=>!!s.reference)),
    'invalid_quality_report');
  const {layout,composition=layout,variant=null}=plan.slides[0];
  const {theme=null,mode=null,signals=[]}=plan.design??{};
  check(text(layout)&&text(composition)&&(!plan.design||text(theme))&&
    (row.themeMode??mode)===mode&&Array.isArray(signals)&&signals.every(text)&&
    JSON.stringify(row.themeSignals??signals)===JSON.stringify(signals)&&
    (row.theme??theme)===theme&&(row.composition??composition)===composition,'invalid_design');
  const {yellowPct,darkPct,imageSha256}=visual.slides[0].candidate;
  // The out/ directory may be internally consistent yet belong to a different
  // trial of the same task. Bind the native file to this attempt's inputs.
  const task=bundled.find(t=>t.id===row.task&&hash(t.source)===source);
  check(task,'unknown_benchmark');
  let brief=json(join(dir,run,'brief.json')),notes=json(join(dir,run,'notes.json'));
  const presented=join(out,'presented.json');
  if (['0.6.1','0.6.2','0.6.3','0.6.4','0.6.5','0.6.6','0.6.7','0.6.8','0.6.9'].includes(version) || existsSync(presented)) {
    const expected=editPresentation(brief,notes,task.source,{version,theme:theme??'auto'});
    const edited=!isDeepStrictEqual(expected,{brief,notes});
    check(edited===existsSync(presented) && (!edited || isDeepStrictEqual(json(presented),expected)),'stale_presentation');
    ({brief,notes}=expected);
  }
  const pages=await readNativeEvidence(join(dir,row.file),{notes});
  check(pages.length===n && brief.slides.length===n && pages.every((p,i)=>{
    const title=brief.slides[i].title;
    return text(title)&&compact(p.texts.join('')).includes(compact(title));
  }),'stale_slide_title');
  check(plan.slides.every((s,i)=>s.kind===brief.slides[i].kind && (!i||text(s.kind))),'stale_storyboard');
  const body=bodyPages(plan,visual);
  if((version!==undefined&&!['0.5.3','0.5.4'].includes(version))||Object.hasOwn(row,'body'))check(isDeepStrictEqual(row.body,body),'stale_body');
  for(const p of body){
    const {candidates,bodyCandidates}=plan.slides[p.page-1],{layout:requested,...content}=brief.slides[p.page-1];
    check(text(p.layout)&&text(p.composition)&&Array.isArray(candidates)&&candidates.includes(p.layout)&&
      (bodyCandidates===undefined||Array.isArray(bodyCandidates)&&bodyCandidates.includes(p.composition))&&
      Number.isSafeInteger(p.referencePage)&&catalog[p.referencePage]?.layout===p.layout&&
      Array.isArray(p.signals)&&p.signals.every(text)&&typeof p.fallback==='boolean'&&
      p.explicit===(requested!==undefined)&&(!p.explicit||p.layout===requested&&!p.fallback)&&
      (!p.explicit||p.composition===p.layout)&&
      (!p.fallback||p.composition===p.layout||bodyCandidates?.indexOf(p.composition)>0),'invalid_body');
    // Do not count a change of slide content or notes as a design comparison.
    const note=notes[p.page-1];
    p.inputSha256=hash(JSON.stringify([Object.entries(content).sort(),note.talk,note.sources]));
  }
  const metrics=coverage(task,pages);
  for(const [key,value] of Object.entries(metrics))
    check(!Object.hasOwn(row,key)||JSON.stringify(row[key])===JSON.stringify(value),'stale_coverage');
  const quality=qualityOf(metrics,flags,facts,reviews);
  if(facts.approval) check(row.approval===facts.approval.status &&
    visual.factsSha256===hash(readFileSync(join(out,'facts-report.json'))),'stale_approval');
  check((row.quality??quality)===quality,'stale_quality');
  return {status:row.status,built:true,pptxSha256:sha,slides:n,body,cover:{theme,mode,signals,layout,composition,variant,grid,yellowPct,darkPct,imageSha256},
    flags,referenceMatches:matches,contentWarnings:facts.warnings.length,notesCompared:facts.notesCompared??null,
    quality,...metrics,reviewWarnings:reviews};
}

function inventory(dir) {
  const doc=json(join(dir,'benchmark.json')),rows=new Map();
  check(doc.mode==='file'&&digest(doc.promptSha256)&&Array.isArray(doc.rows)&&doc.rows.length,'invalid_file_benchmark');
  for(const [task,sha] of Object.entries(doc.sources)){
    check(/^[a-z]+$/.test(task)&&digest(sha),'invalid_source');
    const file=join(dir,task,'source.txt');
    const source=existsSync(file)?readFileSync(file):bundled.find(t=>t.id===task)?.source;
    check(source && hash(source)===sha,'stale_source');
  }
  for(const r of doc.rows){
    check(Object.hasOwn(doc.sources,r.task)&&text(r.model)&&Number.isSafeInteger(r.trial)&&r.trial>0&&
      typeof r.build==='boolean'&&text(r.status)&&!r.repairs,'invalid_row');
    check(digest(r.firstHash)||(!r.build&&r.firstHash==null&&['missing_response','unreadable_response','timeout','network'].includes(r.status)),'invalid_response_hash');
    check(!rows.has(keyOf(r)),'duplicate_trial');
    rows.set(keyOf(r),r);
  }
  check(new Set(doc.rows.map(r=>r.model)).size===1,'invalid_model');
  const profile=join(dir,'profile.json');
  if(existsSync(profile)){
    const models=json(profile);
    check(Array.isArray(models)&&models.length===1&&models[0].id===doc.rows[0].model&&
      models[0].input==='text','invalid_profile');
  }
  if(doc.byModel){
    const [m]=doc.byModel;
    check(doc.byModel.length===1&&m.model===doc.rows[0].model&&m.completed===rows.size&&m.planned===rows.size&&
      m.built===count(doc.rows,r=>r.build),'incomplete_report');
  }
  check(Object.keys(doc.sources).every(t=>doc.rows.some(r=>r.task===t)),'incomplete_sources');
  return {doc,rows};
}

function summarize(rows) {
  const built=rows.filter(r=>r.built),covers=built.map(r=>r.cover);
  const pages=built.flatMap(r=>r.body),bodyLayouts=frequencies(pages.map(p=>p.layout)),
    bodyCompositions=frequencies(pages.map(p=>p.composition));
  const sum=key=>built.length && built.every(r=>Number.isFinite(r[key]))?built.reduce((n,r)=>n+r[key],0):null;
  return {runs:rows.length,built:built.length,status:frequencies(rows.map(r=>r.status)),slides:sum('slides'),
    bodyPages:pages.length,bodyLayouts,bodyCompositions,distinctBodyLayouts:Object.keys(bodyLayouts).length,
    distinctBodyCompositions:Object.keys(bodyCompositions).length,bodyFlags:frequencies(pages.flatMap(p=>p.flags)),
    explicitBodyPages:count(pages,p=>p.explicit),bodyFallbacks:count(pages,p=>p.fallback),
    quality:frequencies(built.map(r=>r.quality??'unknown')),flags:frequencies(built.flatMap(r=>r.flags)),
    missingEvidence:built.every(r=>Array.isArray(r.missing))?count(built,r=>r.missing.length):null,
    notesCompared:count(built,r=>r.notesCompared===true),
    referenceMatches:sum('referenceMatches'),contentWarnings:sum('contentWarnings'),reviewWarnings:sum('reviewWarnings'),
    themes:frequencies(covers.map(c=>c.theme??'unspecified')),layouts:frequencies(covers.map(c=>c.layout)),
    compositions:frequencies(covers.map(c=>[c.composition,c.variant].filter(Boolean).join('/'))),
    backgrounds:new Set(covers.map(c=>c.grid)).size,
    meanYellowPct:covers.length?Number((covers.reduce((n,c)=>n+c.yellowPct,0)/covers.length).toFixed(2)):null};
}

function changes(before,after) {
  if(!before.built||!after.built)return null;
  const sameCover=before.cover.imageSha256===after.cover.imageSha256,body=[],flags=[];
  if(!sameCover)flags.push('changed-cover');
  if(after.missing.some(v=>!before.missing.includes(v)))flags.push('new-missing-evidence');
  if(after.reviewTerms.some(v=>!before.reviewTerms.includes(v)))flags.push('new-review-term');
  if(before.notesCompared&&!after.notesCompared)flags.push('notes-unchecked');
  for(const a of before.body){
    const b=after.body.find(p=>p.page===a.page&&p.inputSha256===a.inputSha256);
    if(!b)continue;
    const compositionChanged=a.composition!==b.composition,pngChanged=a.imageSha256!==b.imageSha256;
    const addedFlags=b.flags.filter(code=>!a.flags.includes(code));
    body.push({page:a.page,layoutChanged:a.layout!==b.layout,compositionChanged,pngChanged,addedFlags});
    if(addedFlags.length)flags.push('new-body-warning');
    if(compositionChanged&&!pngChanged)flags.push('body-label-only');
    if(!compositionChanged&&pngChanged)flags.push('body-render-only');
  }
  if(body.length!==before.body.length||body.length!==after.body.length)flags.push('unmatched-body');
  return {sameCover,body,flags};
}

function paired(rows) {
  const both=rows.filter(r=>r.before.built&&r.after.built);
  const matched=both.flatMap(r=>r.comparison.body);
  const tasks=[...new Set(both.map(r=>r.task))];
  function side(name){
    const all=summarize(rows.map(r=>r[name])),shared=summarize(both.map(r=>({...r[name],
      body:r[name].body.filter(p=>r.comparison.body.some(m=>m.page===p.page))})));
    const means=tasks.map(task=>summarize(both.filter(r=>r.task===task).map(r=>r[name])).meanYellowPct);
    return {all,shared,sharedTaskMeanYellowPct:means.length?Number((means.reduce((a,b)=>a+b)/means.length).toFixed(2)):null,
      sameBackgroundAcrossTopics:tasks.length<2?null:shared.backgrounds===1};
  }
  return {runs:rows.length,bothBuilt:both.length,sharedTopics:tasks.length,
    sameCover:count(both,r=>r.comparison.sameCover),matchedBodyPages:matched.length,
    changedBodyLayouts:count(matched,m=>m.layoutChanged),changedBodyCompositions:count(matched,m=>m.compositionChanged),
    changedBodyPNGs:count(matched,m=>m.pngChanged),labelOnlyBodyChanges:count(matched,m=>m.compositionChanged&&!m.pngChanged),
    comparisonFlags:frequencies(both.flatMap(r=>r.comparison.flags)),
    bothFailed:count(rows,r=>!r.before.built&&!r.after.built),unverifiedInputs:count(rows,r=>!r.responseSha256),
    before:side('before'),after:side('after')};
}

export async function compare(before,after){
  const a=inventory(before),b=inventory(after);
  check(a.doc.promptSha256===b.doc.promptSha256&&a.doc.format===b.doc.format,'different_prompt');
  check(a.rows.size===b.rows.size,'missing_trial');
  const rows=[];
  for (const [key,r] of a.rows){
    const s=b.rows.get(key),{model,task,trial}=r,source=a.doc.sources[task];
    check(s,'missing_trial');
    check(source===b.doc.sources[task]&&(r.firstHash??null)===(s.firstHash??null),'different_inputs');
    const [left,right]=await Promise.all([evidence(before,r,source,a.doc.version),evidence(after,s,source,b.doc.version)]);
    rows.push({model,task,trial,sourceSha256:source,responseSha256:r.firstHash??null,before:left,after:right,
      comparison:changes(left,right)});
  }
  const tasks=Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.task)).map(([t,group])=>[t,paired(group)]));
  return {schema:1,humanReview:'pending',versions:[a.doc.version,b.doc.version],promptSha256:a.doc.promptSha256,
    totals:paired(rows),tasks,rows};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const usage='node scripts/compare-designs.mjs FIRST_BENCHMARK_DIR SECOND_BENCHMARK_DIR NEW_REPORT.json';
  try{
    const args=process.argv.slice(2);
    if(args.length===1&&args[0]==='--help')console.log(usage);
    else{
      check(args.length===3,usage);
      const report=await compare(args[0],args[1]);
      writeFileSync(args[2],JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
      console.log(JSON.stringify(report.totals));
    }
  }catch(err){console.error(err.code??err.message);process.exitCode=2;}
}
