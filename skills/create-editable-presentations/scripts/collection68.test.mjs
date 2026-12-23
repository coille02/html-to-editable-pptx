import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {verifyDeck} from './qa-facts.mjs';
import {renderReference} from './reference-layouts.mjs';
import {digest} from './preflight-kit.mjs';
import {launchChromium} from './browser-options.mjs';
import {styleNames} from './stage-styles.mjs';

const path=name=>fileURLToPath(new URL('../assets/collection68/'+name,import.meta.url));
const json=async name=>JSON.parse(await readFile(path(name),'utf8'));
const {decks,pdf,pptxIncluded}=await json('index.json');
const old=await json('../collection67/index.json');
const {decks:checks}=await json('checks.json');
const {decks:priorChecks}=await json('../collection67/checks.json');

test('6.8 gallery uses the 12 original manuscripts and covers all eight style directions',async()=>{
  assert.deepEqual(decks.map(d=>d.key),old.decks.map(d=>d.key));
  assert.equal(decks.length,12);
  assert.deepEqual(new Set(decks.map(d=>d.options.style)),new Set(styleNames));
  assert.equal(new Set(decks.map(d=>d.slides[0].treatment)).size,12);
  assert.equal(decks.reduce((n,d)=>n+d.pages,0),51);
  assert.equal((await readFile(path(pdf))).subarray(0,5).toString(),'%PDF-');
});

for(const [i,d] of decks.entries()){
  test('6.8 reference · source, exact notes and layout evidence · '+d.key,async t=>{
    const prior=old.decks[i],evidence=checks[d.key];
    for(const field of ['brief','notes','source']){
      assert.equal(d[field],'../collection67/'+prior[field]);
      assert.equal(digest(await readFile(path(d[field]))),evidence.inputs[field]);
    }
    assert.equal(d.baseline,'../collection67/'+prior.deck);
    assert.equal(priorChecks[d.key].pptxSha256,evidence.previousPptxSha256);
    assert.equal(evidence.sourceSha256,evidence.inputs.source);
    assert.match(evidence.pptxSha256,/^[a-f0-9]{64}$/);
    if(old.pptxIncluded!==false||existsSync(path(d.baseline)))
      assert.equal(digest(await readFile(path(d.baseline))),evidence.previousPptxSha256);
    assert.equal(d.firstPage,prior.firstPage);
    assert.equal(d.pages,prior.pages);
    const brief=await json(d.brief),notes=await json(d.notes),sourceText=await readFile(path(d.source),'utf8');
    const art=d.options.art==='local'?path(d.key):d.options.art;
    const {plan}=await renderReference(brief,{...d.options,art,sourceText});
    assert.deepEqual(plan.slides.map(p=>p.treatment),d.slides.map(p=>p.treatment));
    assert.deepEqual(d.slides.map(p=>p.title),prior.slides.map(p=>p.title));
    assert.equal(evidence.comparison,'passed');
    assert.equal(evidence.review.length,d.pages);
    assert.ok(evidence.review.every((r,i)=>r.page===i+1&&['better','equal'].includes(r.verdict)&&r.reason.trim()));
    if(pptxIncluded===false&&!existsSync(path(d.deck))){
      t.diagnostic('Source distribution · original PPTX not included, native objects not inspected');
      return;
    }
    const audit=await verifyDeck(path(d.deck),{brief,plan,notes,sourceText});
    assert.deepEqual(audit.approval.blockers,[]);
    assert.equal(audit.pptxSha256,evidence.pptxSha256);
    assert.equal(audit.sourceSha256,evidence.inputs.source);
    assert.equal(audit.notesCompared,true);
    assert.equal(audit.pages,prior.pages);
  });
}

test('Studio retains physical reading orders across the original 27 families and eight styles',async t=>{
  const fixture=JSON.parse(await readFile(new URL('./fixtures/reference-layouts.json',import.meta.url)));
  const browser=await launchChromium();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const distinct=fixture.slides.map(()=>[]);
  for(const style of styleNames){
    const {html}=await renderReference(fixture,{edition:'studio',style,art:'off'});
    await page.setContent(html);
    await page.evaluate(()=>document.fonts.ready);
    const positions=await page.locator('.slide').evaluateAll(slides=>slides.map(slide=>{
      const root=slide.getBoundingClientRect();
      return [...slide.querySelectorAll('[data-deck-id]:not([data-deck-native=shape])')].flatMap(el=>{
        const box=el.getBoundingClientRect();
        return [box.x-root.x,box.y-root.y];
      });
    }));
    for(const [i,g] of positions.entries()){
      if(!distinct[i].some(prev=>prev.length===g.length&&prev.every((v,k)=>Math.abs(v-g[k])<48)))distinct[i].push(g);
    }
  }
  assert.equal(distinct.length,27);
  assert.ok(distinct.every(variants=>variants.length>=2));
  t.diagnostic('Eight styles, distinct positions within layout families = '+distinct.flat().length);
  assert.ok(distinct.flat().length>=81);
});
