import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditDiversity,readAuditDeck} from './diversity-audit.mjs';

const plan=(...layouts)=>({lang:'ko',slides:layouts.map((layout,i)=>({page:i+1,layout}))});
const codes=d=>d.warnings.map(w=>w.code);
const repeated=()=>plan('type-cover','number-table','number-table','number-table','decision-split');

test('3 consecutive layouts and 35% share are independent signals, despite alternate compositions',()=>{
  const p=repeated();
  p.slides[2].composition='table-accent';
  const r=auditDiversity({plan:p});
  assert.equal(r.longestRun,3);
  assert.equal(r.layoutCounts['number-table'],3);
  assert.equal(r.compositionCounts['table-accent'],1);
  assert.deepEqual(codes(r).sort(),['layout-dominance','layout-run']);
  const twenty=Array.from({length:20},(_,i)=>i%3===0?'table':'other'+i);
  assert.equal(codes(auditDiversity({plan:plan(...twenty)})).length,0);
  twenty[17]='table';
  assert.deepEqual(codes(auditDiversity({plan:plan(...twenty)})),['layout-dominance']);
});

test('only deliberate comparison groups and teaching sequences explain repetitions',()=>{
  const p=repeated();
  p.slides.slice(1,4).forEach(s=>s.comparisonGroup='north-vs-south');
  const reviewed=auditDiversity({plan:p});
  assert.equal(reviewed.warnings.length,0);
  assert.equal(reviewed.exceptions.length,2);
  delete p.slides[3].comparisonGroup;
  assert.ok(codes(auditDiversity({plan:p})).includes('layout-run'));
  const training=plan('type-cover','ordered-flow','ordered-flow','ordered-flow','handoff-log');
  training.purpose='운영팀 교육';
  assert.equal(auditDiversity({plan:training}).exceptions.length,2);
  p.purpose=training.purpose;
  assert.ok(codes(auditDiversity({plan:p})).includes('layout-run'));
});

test('repeated opening is distinct from duplication of a whole reference',()=>{
  const main=plan('type-cover','hero-stat','ordered-flow','number-table','decision-split');
  const other=plan('type-cover','hero-stat','ordered-flow','comparison-table','checklist');
  const peers=[{id:'peer',plan:other}];
  const intro=auditDiversity({plan:main,peers});
  assert.deepEqual(codes(intro),['similar-opening']);
  const visuals={slides:main.slides.map(({page})=>({page,candidate:{imageSha256:'r'+page}}))};
  const clone=auditDiversity({plan:main,visual:visuals,peers:[{id:'copy',plan:other,visual:visuals}]});
  assert.ok(codes(clone).includes('reference-reuse'));
  assert.equal(clone.comparisons[0].exactRenders,5);
  assert.deepEqual(codes(auditDiversity({plan:main,peers:[]})),[]);
});

test('spatial reuse is detected with different text, and equivalent layout names alone are insufficient',()=>{
  const p=plan('type-cover','hero-stat','ordered-flow','checklist','decision-split');
  const boxes=(label,x=0)=>({slides:p.slides.map(({page})=>({objects:Array.from({length:5},(_,i)=>({
    text:label+i,emittedTypes:['text'],box:{px:{x:x+100*i,y:page*40+i*10,w:230,h:55}}
  }))}))});
  const check=offset=>auditDiversity({plan:p,manifest:boxes('A'),peers:[{id:'B',plan:p,manifest:boxes('B',offset)}]});
  assert.ok(codes(check(0)).includes('reference-reuse'));
  assert.ok(!codes(check(240)).includes('reference-reuse'));
});

test('a sustained dense stretch is measured on rendered copy and cannot hide behind a comparison group',()=>{
  const p=repeated();
  p.slides.slice(1,4).forEach(s=>s.comparisonGroup='portfolio');
  const visual={slides:[16,141,127,139,44].map((n,i)=>({page:i+1,candidate:{pageText:{nonSpaceCharacters:n}}}))};
  const r=auditDiversity({plan:p,visual});
  assert.equal(r.density[1].limit,140);
  assert.equal(r.density[1].characters,141);
  assert.deepEqual(codes(r).sort(),['copy-density','dense-run']);
});

test('chart QA distinguishes supported common-scale observations from unit or cohort conflicts',()=>{
  const check=(rows,extra={},layout='bar-comparison')=>codes(auditDiversity({plan:plan(layout),brief:{slides:[{kind:'table',title:'처리량',rows,...extra}]}}));
  const counts=[['센터','방문자'],['서부','12명'],['동부','4명']];
  assert.deepEqual(check(counts),[]);
  assert.ok(check([counts[0],counts[1],['동부','4초']]).includes('chart-fit'));
  assert.ok(check(counts,{note:'집계 기준이 다름'}).includes('chart-fit'));
  assert.ok(check([['항목','기존','신규'],['시간','2초','1명'],['속도','3개','7개']],{compare:true},'number-table').includes('comparison-fit'));
  assert.ok(check([['항목','기존','신규'],['시간','2초','1초'],['수량','3개','7개']],{compare:true,note:'비교 불가'},'number-table').includes('comparison-fit'));
});

test('CLI reads sibling build directories, rejects mismatched page orders and never prints body copy',async t=>{
  const root=await mkdtemp(join(tmpdir(),'diversity-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const p=plan('type-cover','hero-stat','ordered-flow','checklist');
  const v={slides:p.slides.map(({page})=>({page,candidate:{imageSha256:'page'+page}}))};
  const dirs=[join(root,'A'),join(root,'B')];
  for(const path of dirs){
    await mkdir(join(path,'visual-review'),{recursive:true});
    await writeFile(join(path,'storyboard.json'),JSON.stringify(p));
    await writeFile(join(path,'visual-review/report.json'),JSON.stringify(v));
    await writeFile(join(path,'brief.json'),JSON.stringify({slides:p.slides.map(()=>({title:'SECRET'}))}));
  }
  const cli=fileURLToPath(new URL('./diversity-audit.mjs',import.meta.url));
  const out=execFileSync(process.execPath,[cli,...dirs],{encoding:'utf8'});
  assert.ok(codes(JSON.parse(out)).includes('reference-reuse'));
  assert.ok(!out.includes('SECRET'));
  v.slides.reverse();
  assert.throws(()=>auditDiversity({plan:p,visual:v}),/visual/);
  await assert.rejects(readAuditDeck(join(root,'missing')),/ENOENT/);
});

test('repeated manuscript openings survive a change in displayed layouts',()=>{
  const main=plan('type-cover','hero-stat','ordered-flow','comparison-table');
  const alt=plan('art-cover','type-cover','worked-example','decision-split');
  main.slides.forEach((s,i)=>s.kind=['cover','lead','steps','table'][i]);
  alt.slides.forEach((s,i)=>s.kind=['cover','lead','steps','actions'][i]);
  const r=auditDiversity({plan:main,peers:[{id:'earlier',plan:alt}]});
  assert.equal(r.comparisons[0].kindOpening,3);
  assert.equal(r.comparisons[0].opening,0);
  assert.deepEqual(codes(r),['similar-opening']);
});

test('visual copy and chart evidence stay visible in authored and guided decks',()=>{
  const p=plan('type-cover','bar-comparison','number-table','checklist');
  p.story={copy:[{characters:14},{characters:55},{characters:65},{characters:48}]};
  const visual={slides:[20,58,147,45].map((n,i)=>({page:i+1,candidate:{pageText:{nonSpaceCharacters:n}}}))};
  assert.deepEqual(codes(auditDiversity({plan:p,visual})).sort(),['chart-evidence','copy-density']);
  p.slides[1].evidence=['common-scale'];
  assert.deepEqual(codes(auditDiversity({plan:p,visual})),['copy-density']);
});

test('same topical wording on one page alone cannot trigger a reference-reuse finding',()=>{
  const p=plan('type-cover','branch-path','editorial-index','decision-split');
  const brief={slides:p.slides.map((s,i)=>({title:'새로운 감사 기록을 검토하는 방법과 주요 업무 항목 '+i}))};
  const other={slides:brief.slides.map((s,i)=>i===0?s:{title:'전혀 다른 발표의 도입부와 마무리 정리'})};
  assert.ok(codes(auditDiversity({plan:p,brief,peers:[{plan:p,brief}]})).includes('reference-reuse'));
  assert.ok(!codes(auditDiversity({plan:p,brief,peers:[{plan:p,brief:other}]})).includes('reference-reuse'));
});

test('authored decks remain auditable without a visual report and respect an explicit training genre',async t=>{
  const root=await mkdtemp(join(tmpdir(),'diversity-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const p=plan('type-cover','ordered-flow','ordered-flow','ordered-flow','handoff-log');
  p.genre='training';
  await writeFile(join(root,'storyboard.json'),JSON.stringify(p));
  const noManifest=auditDiversity(await readAuditDeck(root));
  assert.equal(noManifest.density[0].characters,null);
  assert.equal(noManifest.exceptions.length,2);
  await writeFile(join(root,'deck.hybrid.manifest.json'),JSON.stringify({slides:p.slides.map((_,index)=>({
    index,browserText:[{text:'투자 제안'}]
  }))}));
  const report=auditDiversity(await readAuditDeck(root));
  assert.equal(report.density[0].characters,4);
  assert.equal(report.density[0].source,'browser');
});

test('the packaged reference sequences match the actual twenty decks and detect a shared opening',async()=>{
  const json=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
  const sequences=await json('reference-sequences.json');
  const {examples}=await json('../assets/examples.json');
  const {decks}=await json('../assets/collection67/index.json');
  assert.equal(Object.keys(sequences).length,20);
  for (const [id,e] of Object.entries(examples)){
    const html=await readFile(new URL('../assets/'+e.directory+'/'+e.source,import.meta.url),'utf8');
    assert.deepEqual(sequences[id],Array.from(html.matchAll(/<section [^>]*?data-layout="(.+?)"/g),m=>m[1]));
  }
  for(const e of decks)assert.deepEqual(sequences[e.key],e.slides.map(s=>s.layout));
  const result=auditDiversity({plan:{...plan(...sequences['snap-gke']),audience:'conference'}});
  assert.ok(result.referenceMatches.some(r=>r.id==='aws-context'&&r.opening>=3));
  assert.ok(codes(result).includes('reference-sequence'));
});
