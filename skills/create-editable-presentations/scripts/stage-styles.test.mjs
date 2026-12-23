import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launchChromium } from './browser-options.mjs';
import { referenceLayouts, renderReference } from './reference-layouts.mjs';
import { stageStyles, styleNames, stageOptions } from './stage-styles.mjs';

const example = JSON.parse(await readFile(new URL('./fixtures/reference-layouts.json',import.meta.url),'utf8'));
const deck = title => ({lang:'ko',source:'기술 검토',slides:[{kind:'cover',title,label:'설계안'}]});

test('Direction and beat inputs are allowlisted. User-supplied artwork settings win.',()=>{
  assert.equal(styleNames.length,8);
  for (const name of styleNames) assert.ok(Object.isFrozen(stageStyles[name]));
  for (const style of ['constructor','__proto__','',null,'none','blue"']) {
    assert.throws(()=>stageOptions({style},1),/--style/);
  }
  for (const rhythm of [['diagram','pause'],['unknown'],Array(1),null]) {
    assert.throws(()=>stageOptions({style:'conference',rhythm},1),/rhythm/);
  }
  assert.equal(stageOptions({style:'illustrated',art:'off'},1).art,'off');
  assert.equal(stageOptions({style:'photo-driven',art:'./pictures'},1).art,'./pictures');
  assert.equal(stageOptions({style:'photo-driven'},1).art,'illustrated');
});

test('All indexed families preserve source labels and native objects across distinct measured reading orders',async t=>{
  const browser=await launchChromium();
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const positions=example.slides.map(()=>[]);
  const original=structuredClone(example);
  let baseline;
  for (const style of [undefined,'yellow-editorial','technical-diagram','conference']) {
    const {html,plan}=await renderReference(example,{style});
    assert.deepEqual(example,original);
    assert.equal(plan.design.style,style);
    if (!style) assert.doesNotMatch(html,/data-stage=/);
    await page.setContent(html);
    await page.evaluate(()=>document.fonts.ready);
    const rendered=await page.locator('.slide').evaluateAll(slides=>slides.map(slide=>{
      const root=slide.getBoundingClientRect();
      const objects=[...slide.querySelectorAll('[data-deck-id]')];
      // Compare the coordinates of text, tables and charts. Ignore font,
      // paint and decoration, and ignore small shifts under 48 CSS pixels.
      const geometry=objects.filter(el=>el.dataset.deckNative!=='shape').flatMap(el=>{
        const r=el.getBoundingClientRect();
        return [r.x-root.x,r.y-root.y];
      });
      return {variant:slide.dataset.variant,geometry,native:objects.map(el=>
        [el.dataset.deckId,el.dataset.deckNative,el.textContent.replace(/\s/g,'')])};
    }));
    baseline??=rendered;
    for (const [i,p] of plan.slides.entries()) {
      assert.equal(p.layout,example.slides[i].layout);
      assert.equal(rendered[i].variant,p.variant);
      assert.deepEqual(rendered[i].native,baseline[i].native,p.layout);
      const g=rendered[i].geometry;
      if (!positions[i].some(prev=>prev.every((v,k)=>Math.abs(v-g[k])<48))) positions[i].push(g);
    }
    t.diagnostic((style??'default')+' cumulative distinct geometries = '+positions.flat().length);
  }
  assert.equal(positions.length,Object.keys(referenceLayouts).length);
  for (const [i,set] of positions.entries()) assert.ok(set.length>=2,example.slides[i].layout);
  assert.ok(positions.flat().length>=60);
});

test('Image directions keep a real asset when one exists and disclose missing cover art',async()=>{
  const photo=await renderReference(deck('AI 가속기'),{style:'photo-driven'});
  assert.equal(photo.plan.slides[0].variant,'art-west');
  assert.ok(photo.plan.slides[0].image.sha256);
  if (photo.plan.slides[0].image.origin==='vector') assert.equal(photo.plan.design.artFallback,'photo-unconfirmed');
  const art=await renderReference(deck('Ceph 스토리지'),{style:'illustrated'});
  assert.equal(art.plan.slides[0].variant,'art-east');
  assert.ok(art.plan.slides[0].image.sha256);
  const plain=await renderReference(deck('운영 제안'),{style:'photo-driven',art:'off'});
  assert.equal(plain.plan.design.artFallback,'no-cover-art');
  assert.equal(plain.plan.slides[0].variant,'book');
  const warm=await renderReference(deck('운영 제안'),{style:'conference',cover:'warm'});
  assert.equal(warm.plan.design.cover,'warm');
  assert.equal(warm.plan.slides[0].variant,undefined);
});
