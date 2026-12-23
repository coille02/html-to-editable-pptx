import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {leadTreatment} from './studio-direction.mjs';
import {renderReference} from './reference-layouts.mjs';
import {auditDiversity} from './diversity-audit.mjs';

const load=async key=>JSON.parse(await readFile(new URL('../assets/'+key+'/brief.json',import.meta.url),'utf8'));
const options={edition:'studio',theme:'auto',art:'off'};

test('Auto leads adapt to content and avoid repeating a measurement on the closing page',()=>{
  const metric={value:'1.3배'},ctx={auto:true,composition:'hero-stat'};
  assert.equal(leadTreatment(metric,ctx),'measurement');
  assert.equal(leadTreatment(metric,{...ctx,previousLead:'measurement'}),'answer');
  assert.equal(leadTreatment(metric,{...ctx,previousLead:'measurement',last:true}),'recap');
  assert.equal(leadTreatment({value:'음성 공유'},ctx),'statement');
  for(const special of [{layout:'hero-stat'},{compare:true}])assert.equal(leadTreatment({...metric,...special},ctx),null);
  for(const skip of [{auto:false},{first:true},{art:{}}])assert.equal(leadTreatment(metric,{...ctx,...skip}),null);
});

test('Three independent manuscripts get different covers and second pages, without changing the source',async()=>{
  const seen=new Set(),covers=new Set();
  for(const key of ['snap-gke','aws-context','gpt-live']){
    const brief=await load(key);
    const before=structuredClone(brief);
    const {plan,html}=await renderReference(brief,options);
    assert.deepEqual(brief,before);
    for(const slide of plan.slides)assert.ok(slide.treatment,key+' page '+slide.page);
    seen.add(plan.slides[1].treatment);
    covers.add(plan.slides[0].surface);
    for(const [i,s] of brief.slides.entries()){
      if(s.kind!=='lead')continue;
      const body=html.match(new RegExp('data-deck-id="s'+(i+1)+'-body"[^>]*>(.*?)</p>','s'))[1];
      const lines=Array.from(body.matchAll(/<span data-pptx-line="">(.*?)<\/span>/gs),m=>m[1]);
      assert.deepEqual(lines,s.body.split('\n'));
    }
  }
  assert.equal(seen.size,3);assert.equal(covers.size,3);
});

test('A single wrapped tail gets a wider row, while a deliberate one-word line is preserved',async()=>{
  const brief=await load('snap-gke');brief.slides.length=3;
  brief.slides[1].body='측정 항목은 동일합니다.\n기존 화면에서 열어서 처리하던 업무 시간이 단축';
  const wide=await renderReference(brief,options);
  assert.equal(wide.plan.slides[1].reading,'wide-copy');
  assert.ok(wide.html.includes('업무 시간이 단축</span>'));
  brief.slides[1].body='처리 시간\n단축';
  const short=await renderReference(brief,options);
  assert.notEqual(short.plan.slides[1].reading,'wide-copy');
  assert.ok(short.html.includes('처리 시간</span><span data-pptx-line="">단축</span>'));
});

test('Dense reference copy keeps its threshold and gets an explicit note budget with no silent edits',async()=>{
  const brief=await load('gpt-live'),before=structuredClone(brief);
  const {plan}=await renderReference(brief,options);
  const report=auditDiversity({brief,plan});
  assert.deepEqual(brief,before);
  assert.equal(plan.slides[4].treatment,'attribute-rows');
  const {characters,limit,excess,noteCapacity}=report.density[4];
  assert.deepEqual([characters,limit,excess,noteCapacity],[127,110,17,12]);
});

test('Style, supplied cover and classic edition bypass automatic style selection',async()=>{
  const brief=await load('gpt-live');
  const fixed=await renderReference(brief,{...options,style:'charcoal-bold'});
  assert.equal(fixed.plan.slides[1].treatment,'exhibit');
  const cover=await renderReference(brief,{...options,cover:'warm'});
  assert.equal(cover.plan.design.cover,'warm');
  const classic=await renderReference(brief,{...options,edition:'classic'});
  assert.ok(!classic.plan.slides.some(p=>p.treatment));
});

test('A default Studio brief keeps the established interview and decision layouts',async()=>{
  const brief=await load('collection67/decision');
  const {plan}=await renderReference(brief,options);
  assert.deepEqual(plan.slides.slice(2).map(p=>p.treatment),['interview','alternatives']);
});
