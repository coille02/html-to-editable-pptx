import test from 'node:test';
import assert from 'node:assert/strict';
import {compareQuality,measureSlide,pageCopy,checkBuild,revisions} from './quality-comparison.mjs';
import {delivery,comparisonFiles} from './delivery.mjs';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('pairing another action with an unchanged condition is a copy change',()=>{
  const rows=['예약 가능','모두 대여 중','대여소 선택','대기 알림'].map((text,i)=>({objectId:'s2-row-'+i,text}));
  const original=pageCopy(rows);
  assert.deepEqual(pageCopy([...rows].reverse()),original);
  [rows[2].text,rows[3].text]=[rows[3].text,rows[2].text];
  assert.notDeepEqual(pageCopy(rows),original);
});

for (const version of ['0.6.8','0.6.9']) test(version+' validates its own sidecars as baseline and candidate',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'comparison-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  for(const name of comparisonFiles)await writeFile(join(dir,name),name);
  await delivery(dir,{version},{pages:1,pptxSha256:'deck',sourceSha256:'src',approval:{status:'pending'}});
  const info=JSON.parse(await readFile(join(dir,'build-info.json')));
  const run=(build,baseline=false,changed)=>checkBuild(build,'deck','src',baseline,file=>file===changed?'other':file);
  assert.equal(info.version,version);
  for (const baseline of [true,false]){
    run(info,baseline);
    for(const name of comparisonFiles)assert.throws(()=>run(info,baseline,name),/build-info/);
    assert.throws(()=>run({...info,comparisonSha256:undefined},baseline),/build-info/);
    assert.throws(()=>run({...info,sourceSha256:'wrong'},baseline),/build-info/);
    assert.throws(()=>run({...info,pptxSha256:'wrong'},baseline),/build-info/);
    assert.throws(()=>run({...info,version:'0.6.6'},baseline),/Expected/);
  }
});

test('only a 6.7 baseline may predate the comparison sidecars',()=>{
  const legacy={version:'0.6.7',pptxSha256:'deck',sourceSha256:'src'};
  checkBuild(legacy,'deck','src',true);
  assert.throws(()=>checkBuild(legacy,'deck','src',false),/0.6.8/);
  assert.throws(()=>checkBuild(legacy,'wrong','src',true),/build-info/);
  assert.throws(()=>checkBuild(legacy,'deck','wrong',true),/build-info/);
});

test('any matching request for revision vetoes a positive comparison',()=>{
  for(const level of ['design','content','page']){
    const [a,b,r]=pair();
    const v={reportSha256:'match',slides:r.pages.map(({page})=>({page,verdict:'pending'})),content:{verdict:'pending'}};
    assert.deepEqual(revisions(v,'match',4),[]);
    assert.throws(()=>revisions(v,'stale',4),/does not match/);
    ({design:v,content:v.content,page:v.slides[2]})[level].verdict='revise';
    b.errors=revisions(v,'match',4);
    assert.equal(compareQuality(a,b,r).status,'blocked');
  }
});

test('reflow and numbered emphasis fragments preserve copy, including decimal punctuation and labels',()=>{
  const one=(id,text)=>({objectId:'s03-'+id,text});
  const label=one('label','조회');
  const before=pageCopy([label,one('body','요청별로 조회하면 80회, 97.5%')]);
  const lines=[one('body-part-1','요청별로'),one('body-part-1','조회하면'),one('body-part-2','80회'),
    one('body-part-3',', 97.5%'),label];
  assert.deepEqual(pageCopy(lines),before);
  assert.notDeepEqual(pageCopy([...lines,label]),before);
  lines[3].text=', 975%';
  assert.notDeepEqual(pageCopy(lines),before);
});

function pair(){
  const slides=Array.from({length:4},(_,i)=>({
    layout:'design-'+i,copy:['약정','97.5%'],notes:'참고자료·source.txt',tables:[],charts:[],
    measures:{strip:false,frame:'position-'+i,coverage:1,bodyMinPt:24,labelPt:16,focusPct:8}
  }));
  const a={slides,sha:'a'.repeat(64),source:'c'.repeat(64),approval:{status:'pending',blockers:[]},warnings:[],errors:[]};
  const b={...structuredClone(a),sha:'b'.repeat(64)};
  const review={baseSha256:a.sha,candidateSha256:b.sha,reviewer:'Fixture',
    pages:slides.map((_,i)=>({page:i+1,verdict:'equal',reason:'The labels remain legible.'}))};
  return [a,b,review];
}

test('every slide needs a verdict for this exact pair, even without warnings',()=>{
  const [a,b,r]=pair();
  assert.equal(compareQuality(a,b).status,'pending');
  assert.equal(compareQuality(a,b,r).status,'passed');
  for(const key of ['baseSha256','candidateSha256'])assert.throws(()=>compareQuality(a,b,{...r,[key]:'d'.repeat(64)}),/pair/);
  assert.throws(()=>compareQuality(a,b,{...r,pages:[...r.pages,r.pages[0]]}),/duplicate/);
  for(const reason of [' ','TODO','Pending','ok','pass','-', '미정']){
    r.pages[3].reason=reason;
    assert.throws(()=>compareQuality(a,b,r),/reason/);
  }
  r.pages.pop();
  assert.equal(compareQuality(a,b,r).status,'pending');
  r.pages[0].verdict='worse';
  const report=compareQuality(a,b,r);
  assert.equal(report.status,'blocked');
  assert.deepEqual(report.blockers,['1/review-regression']);
});

test('a positive review cannot waive changed text, citations, data or structural errors',()=>{
  const [a,b,r]=pair();
  r.pages.forEach(p=>p.verdict='better');
  b.source='d'.repeat(64);
  b.slides[0].copy[1]='975%';
  b.slides[1].notes='';
  b.slides[2].tables=[[['2']]];
  b.slides[3].charts=[{series:[6]}];
  b.slides[2].measures.coverage=.99;
  b.slides[3].measures.hidden=1;
  b.errors.push({page:2,code:'text-overlap'});
  const report=compareQuality(a,b,r);
  assert.equal(report.status,'blocked');
  assert.deepEqual(report.blockers.sort(),['source-changed','1/copy-changed','2/notes-changed','2/text-overlap',
    '3/tables-changed','3/native-loss','4/charts-changed','4/hidden-or-blank'].sort());
  assert.ok(report.pages[1].blockers.includes('text-overlap'));
});

test('frame repetition across layout names and readability regressions prompt review',()=>{
  const [a,b,r]=pair();
  for(const s of b.slides.slice(1))Object.assign(s.measures,{frame:'left/footer',strip:true});
  Object.assign(b.slides[3].measures,{bodyMinPt:15,labelPt:12,focusPct:5,contrast:2});
  const report=compareQuality(a,b);
  assert.equal(report.status,'pending');
  assert.deepEqual(report.framing.after,{body:3,strips:3,mostRepeatedFrame:3});
  for(const code of ['repeated-frame','strip-dominance','4/small-label','4/small-body','4/smaller-focus','4/contrast'])
    assert.ok(report.warnings.includes(code),code);
  assert.equal(compareQuality(a,b,r).status,'passed');
});

test('measure the filled lower band and text positions in the exported geometry',()=>{
  const s={slide:{widthPx:1000,heightPx:500},summary:{coverage:{nativeTextCharacters:1},droppedObjects:0},entries:[
    {type:'text',objectId:'topic-title',box:{px:{x:50,y:40}},style:{textAlign:'start',fontSizePt:32}},
    {type:'shape',box:{px:{x:50,y:400,w:900,h:45}},style:{backgroundAlpha:1}}
  ]};
  const v={focusTypePct:8,textAreaPct:10,hiddenTextSpans:0,separatePictures:0,blankRender:false,pictureTextOverlap:false};
  assert.throws(()=>measureSlide(s,{}),/Missing geometry/);
  const initial=measureSlide(s,v);
  assert.equal(initial.strip,true);
  s.entries[0].box.px.x=500;
  s.entries[1].box.px.w=300;
  assert.equal(measureSlide(s,v).strip,false);
  assert.notEqual(measureSlide(s,v).frame,initial.frame);
});
