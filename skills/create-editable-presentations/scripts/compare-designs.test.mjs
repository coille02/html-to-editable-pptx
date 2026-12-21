import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {crc32,deflateSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import Pptx from 'pptxgenjs';
import {compare} from './compare-designs.mjs';
import {bodyPages,measure,csv} from './score-runs.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
function png(color=[255,221,0]){
  const word=n=>Buffer.from([n>>>24,n>>>16,n>>>8,n]);
  const chunk=(type,body)=>{
    const data=Buffer.concat([Buffer.from(type),body]);
    return Buffer.concat([word(body.length),data,word(crc32(data))]);
  };
  const head=Buffer.concat([word(1280),word(720),Buffer.from([8,2,0,0,0])]);
  const row=Buffer.alloc(3841);
  row.fill(Buffer.from(color),1);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),
    chunk('IDAT',deflateSync(Buffer.concat(Array(720).fill(row)))),chunk('IEND',Buffer.alloc(0))]);
}
const image=png(),preview='candidate-01.png';
const read=file=>JSON.parse(readFileSync(file));
function put(path,obj){
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,Buffer.isBuffer(obj)||typeof obj==='string'?obj:JSON.stringify(obj));
}

const tasks=JSON.parse(readFileSync(new URL('../assets/benchmarks.json',import.meta.url)));
const pptx=new Pptx(),slide=pptx.addSlide();
slide.addText('Sample heading',{x:1,y:1,w:6,h:1});
slide.addNotes('Intro\n\nSources\nExample');
const deck=await pptx.write({outputType:'nodebuffer'});
const second=pptx.addSlide();
second.addText('Evidence',{x:1,y:1,w:6,h:1});
second.addNotes('Details\n\nSources\nExample');
const bodyDeck=await pptx.write({outputType:'nodebuffer'}),white=png([255,255,255]);
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'compare-'));
  t.after(()=>rmSync(root,{force:true,recursive:true}));
  const base=join(root,'a'),next=join(root,'b');
  for(const dir of [base,next]){
    const doc={mode:'file',promptSha256:hash('prompt'),rows:[],sources:{}};
    for(const task of ['ceph','logs','patch']){
      const build=task!=='patch',status=build?'built':'timeout';
      const run=task+'/runs/run-001/attempt-1',out=join(dir,run,'out');
      const source=tasks.find(t=>t.id===task).source,sha=hash(source),firstHash=hash('raw'+task);
      doc.sources[task]=sha;
      put(join(dir,task,'source.txt'),source);
      doc.rows.push({task,model:'model',trial:1,build,status,firstHash,file:build?run+'/out/deck.hybrid.pptx':null});
      put(join(dir,run,'attempt.json'),{build:build?'passed':'failed',category:build?null:status,responseSha256:firstHash});
      if(!build)continue;
      put(join(dir,run,'notes.json'),[{talk:'Intro',sources:['Example']}]);
      put(join(dir,run,'brief.json'),{slides:[{title:'Sample heading'}]});
      put(join(out,'deck.hybrid.pptx'),deck);
      put(join(out,'facts-report.json'),{pages:1,sourceSha256:sha,pptxSha256:hash(deck),notesCompared:true,warnings:[]});
      put(join(out,'storyboard.json'),{design:dir===next?{theme:task,mode:'auto',signals:['headline']}:undefined,
        slides:[{page:1,layout:'type-cover',referencePage:5,...(dir===next?{composition:'wide-title',variant:'wide'}:{})}]});
      put(join(out,'visual-review',preview),image);
      put(join(out,'visual-review/report.json'),{candidate:{sha256:hash(deck),pages:1},warnings:[],errors:[],slides:[
        {page:1,reference:{layout:'type-cover',page:5},candidate:{image:preview,imageSha256:hash(image),yellowPct:100,darkPct:0}}
      ]});
    }
    put(join(dir,'benchmark.json'),doc);
  }
  const data=JSON.parse(readFileSync(join(next,'benchmark.json')));
  return {base,next,data,root,out:join(next,'ceph/runs/run-001/attempt-1/out')};
}
test('cover checks use actual pixels across topics even if differently named. Keep timeout denominator.',async t=>{
  const {base,next}=fixture(t);
  const {tasks,totals}=await compare(base,next);
  assert.equal(totals.runs,3);
  assert.equal(totals.bothBuilt,2);
  assert.equal(totals.bothFailed,1);
  assert.equal(totals.sharedTopics,2);
  assert.equal(totals.after.all.status.timeout,1);
  assert.equal(totals.after.sameBackgroundAcrossTopics,true);
  assert.equal(totals.after.shared.meanYellowPct,100);
  assert.equal(totals.after.shared.referenceMatches,null);
  assert.equal(totals.after.shared.compositions['wide-title/wide'],2);
  assert.equal(totals.before.shared.compositions['type-cover'],2);
  assert.equal(tasks.ceph.after.sameBackgroundAcrossTopics,null);
  assert.equal(tasks.patch.after.all.meanYellowPct,null);
});

test('reject missing or duplicated pairs, wrong prompt/model/trial, and changed source or first response',async t=>{
  const {base,next,data}=fixture(t);
  for(const change of [
    d=>d.rows.pop(),d=>d.rows.push(d.rows[0]),d=>d.rows[0].trial++,
    d=>d.promptSha256=hash('other'),d=>d.rows[0].model='B',d=>d.sources.logs=hash('different'),
    d=>d.rows[2].firstHash=hash('other'),d=>d.rows[1].file='../deck.hybrid.pptx',
    d=>d.rows[0].themeMode='explicit',d=>d.rows[0].quality='ready-for-review',d=>d.rows[0].quality='check',d=>d.rows[0].missing=[]
  ]){
    const d=structuredClone(data);
    change(d);
    put(join(next,'benchmark.json'),d);
    await assert.rejects(()=>compare(base,next));
  }
});

test('stale cover metrics, render and PPTX cannot pass by reusing a report',async t=>{
  const {base,next,out}=fixture(t);
  const report=join(out,'visual-review/report.json'),doc=JSON.parse(readFileSync(report));
  doc.slides[0].candidate.yellowPct=0;
  put(report,doc);
  await assert.rejects(()=>compare(base,next),/stale_cover_metrics/);
  put(join(out,'visual-review',preview),'changed');
  await assert.rejects(()=>compare(base,next),/stale_preview/);
  put(join(out,'deck.hybrid.pptx'),'changed');
  await assert.rejects(()=>compare(base,next),/stale_deck/);
});

test('CLI writes one new report and refuses to overwrite',async t=>{
  const {base,next,root}=fixture(t);
  const dest=join(root,'result.json');
  const run=()=>spawnSync(process.execPath,[fileURLToPath(new URL('./compare-designs.mjs',import.meta.url)),base,next,dest]);
  assert.equal(run().status,0);
  assert.equal(JSON.parse(readFileSync(dest)).humanReview,'pending');
  assert.equal(run().status,2);
});

test('check native deck notes and titles against the attempt, reference layout against plan, and model against profile',async t=>{
  const {base,next,out}=fixture(t);
  for (const [path,edit,expected] of [
    ['../notes.json',n=>n[0].talk='Another trial',/speaker notes/],
    ['../brief.json',b=>b.slides[0].title='Wrong slide',/stale_slide_title/],
    ['storyboard.json',p=>p.slides[0].layout='art-cover',/stale_storyboard/],
    ['storyboard.json',p=>p.slides[0].referencePage=4,/stale_storyboard/]
  ]) {
    const file=join(out,path),original=readFileSync(file),modified=JSON.parse(original);
    edit(modified);
    put(file,modified);
    await assert.rejects(()=>compare(base,next),expected);
    put(file,original);
  }
  put(join(next,'profile.json'),[{id:'wrong',input:'text'}]);
  await assert.rejects(()=>compare(base,next),/invalid_profile/);
});

async function bodyFixture(t){
  const result=fixture(t);
  for(const dir of [result.base,result.next]){
    const upgraded=dir===result.next,doc=read(join(dir,'benchmark.json'));
    doc.version=upgraded?'0.5.5':'0.5.4';
    for(const row of doc.rows.filter(r=>r.build)){
      const out=dirname(join(dir,row.file)),run=dirname(out);
      const changed=upgraded&&row.task==='ceph',image2=changed?white:image;
      const layout=changed?'decision-split':'checklist',referencePage=changed?8:30;
      const plan=read(join(out,'storyboard.json')),visual=read(join(out,'visual-review/report.json'));
      plan.slides.push({page:2,kind:'actions',layout,referencePage,candidates:[layout],explicit:false,
        composition:upgraded?row.task+'-actions':layout,...(upgraded?{bodySignals:['topic']}: {})});
      visual.candidate={pages:2,sha256:hash(bodyDeck)};
      if(changed)visual.warnings.push({page:2,code:'reference-density'});
      visual.slides.push({page:2,reference:{layout,page:referencePage},
        candidate:{image:'candidate-02.png',imageSha256:hash(image2)}});
      put(join(out,'storyboard.json'),plan);
      put(join(out,'visual-review/report.json'),visual);
      put(join(out,'visual-review/candidate-02.png'),image2);
      put(join(out,'deck.hybrid.pptx'),bodyDeck);
      put(join(out,'facts-report.json'),{...read(join(out,'facts-report.json')),pages:2,pptxSha256:hash(bodyDeck)});
      put(join(run,'brief.json'),{slides:[{title:'Sample heading'},{kind:'actions',title:'Evidence'}]});
      put(join(run,'notes.json'),[{talk:'Intro',sources:['Example']},{talk:'Details',sources:['Example']}]);
      if(upgraded)Object.assign(row,await measure(tasks.find(t=>t.id===row.task),{
        ...row,pptx:row.file,firstPass:true,finalPass:true,attempts:[read(join(run,'attempt.json'))]},dir,null,true));
    }
    put(join(dir,'benchmark.json'),doc);
  }
  return result;
}

test('pair non-lead pages by inputs and distinguish composition labels from changed PNGs',async t=>{
  const {base,next,out}=await bodyFixture(t);
  const {totals,rows,tasks}=await compare(base,next);
  assert.equal(totals.sameCover,2);
  assert.equal(totals.matchedBodyPages,2);
  assert.equal(totals.changedBodyLayouts,1);
  assert.equal(totals.changedBodyCompositions,2);
  assert.equal(totals.changedBodyPNGs,1);
  assert.equal(totals.labelOnlyBodyChanges,1);
  assert.equal(totals.before.shared.distinctBodyLayouts,1);
  assert.equal(totals.after.shared.distinctBodyCompositions,2);
  assert.equal(totals.after.shared.bodyFlags['reference-density'],1);
  assert.equal(tasks.ceph.comparisonFlags['new-body-warning'],1);
  assert.deepEqual(rows[0].comparison.body[0].addedFlags,['reference-density']);
  assert.deepEqual(rows[0].before.body[0].signals,[]);
  assert.deepEqual(rows[0].after.body[0].signals,['topic']);
  assert.equal(tasks.logs.comparisonFlags['body-label-only'],1);
  assert.equal(tasks.patch.matchedBodyPages,0);
  assert.match(csv(read(join(next,'benchmark.json')).rows),/"2=decision-split","2=ceph-actions","2=topic","2=false","2=false"/);
  const file=join(out,'../brief.json'),brief=read(file);
  brief.slides[1].note='Rewritten';
  put(file,brief);
  const {tasks:{ceph}}=await compare(base,next);
  assert.equal(ceph.matchedBodyPages,0);
  assert.equal(ceph.after.shared.bodyPages,0);
  assert.equal(ceph.after.all.bodyPages,1);
  assert.equal(ceph.comparisonFlags['unmatched-body'],1);
});

test('skip additional leads and retain explicit and fallback decisions on the actual page',()=>{
  const plan={slides:[{page:1,kind:'lead'},{page:2,kind:'actions',layout:'checklist',explicit:true},
    {page:3,kind:'lead'},{page:4,kind:'steps',layout:'ordered-flow',bodyFallback:true,explicit:false}]};
  const slides=plan.slides.map(p=>({candidate:{imageSha256:hash(String(p.page))}}));
  const body=bodyPages(plan,{slides});
  assert.deepEqual(body.map(p=>[p.page,p.explicit,p.fallback,p.imageSha256]),
    [[2,true,false,hash('2')],[4,false,true,hash('4')]]);
});

test('reject stale or missing body data, inconsistent references, notes and previews',async t=>{
  const {base,next,out}=await bodyFixture(t);
  for(const [file,edit,expected] of [
    [join(next,'benchmark.json'),d=>d.rows[0].body[0].signals=[],/stale_body/],
    [join(next,'benchmark.json'),d=>delete d.rows[0].body,/stale_body/],
    [join(out,'storyboard.json'),d=>d.slides[1].composition='invented',/stale_body/],
    [join(out,'visual-review/report.json'),d=>d.slides[1].reference.layout='ceph-actions',/stale_storyboard/],
    [join(out,'../notes.json'),d=>d[1].talk='Other text',/speaker notes/]
  ]){
    const original=readFileSync(file),d=JSON.parse(original);
    edit(d);
    put(file,d);
    await assert.rejects(()=>compare(base,next),expected);
    put(file,original);
  }
  put(join(out,'visual-review/candidate-02.png'),image);
  await assert.rejects(()=>compare(base,next),/stale_preview/);
});

test('a substituted editorial record cannot override the native evidence',async t=>{
  const {base,next,out}=fixture(t);
  put(join(out,'presented.json'),{brief:{slides:[{title:'Forged'}]},notes:[]});
  await assert.rejects(()=>compare(base,next),/stale_presentation/);
});
