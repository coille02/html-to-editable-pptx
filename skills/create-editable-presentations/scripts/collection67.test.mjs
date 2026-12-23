import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {digest} from './preflight-kit.mjs';
import {verifyDeck} from './qa-facts.mjs';
import {renderReference} from './reference-layouts.mjs';

const local = name => fileURLToPath(new URL('../assets/collection67/'+name,import.meta.url));
const json = async name => JSON.parse(await readFile(local(name),'utf8'));
const {decks,pdf,pptxIncluded} = await json('index.json');
const checks = await json('checks.json');

test('v6.7 gallery · 12 distinct narratives, continuous PDF ranges',async()=>{
  assert.equal(decks.length,12);
  assert.equal(new Set(decks.map(d=>d.key)).size,decks.length);
  assert.equal(new Set(decks.map(d=>d.genre)).size,decks.length);
  assert.equal(new Set(decks.map(d=>d.slides.map(s=>s.layout).join(','))).size,decks.length);
  assert.ok(new Set(decks.flatMap(d=>d.slides.map(s=>s.layout))).size>=20);
  let page=1;
  for(const deck of decks){
    assert.equal(deck.firstPage,page);
    assert.equal(deck.pages,deck.slides.length);
    page+=deck.pages;
  }
  assert.equal(page-1,51);
  assert.equal((await readFile(local(pdf))).subarray(0,5).toString(),'%PDF-');
});

for(const item of decks){
  test('v6.7 gallery · source, speaker notes, layouts and evidence · '+item.key,async t=>{
    const brief=await json(item.brief);
    const notes=await json(item.notes);
    const sourceText=await readFile(local(item.source),'utf8');
    assert.match(brief.slides[0].label,/가상 사례/);
    assert.match(sourceText,/^가상 사례/);
    assert.equal(brief.slides[0].title,item.title);
    assert.equal(notes.length,item.pages);
    assert.ok(notes.every(n=>n.talk.trim() && n.sources.length));
    const {plan}=await renderReference(brief,{sourceText,...item.options});
    for(const [i,slide] of plan.slides.entries()){
      const record=item.slides[i];
      assert.ok(record.role);
      assert.equal(record.page,i+1);
      assert.equal(record.title,brief.slides[i].title);
      assert.equal(record.kind,brief.slides[i].kind);
      assert.equal(record.layout,slide.layout);
      assert.equal(record.composition,slide.composition);
      assert.equal(record.image,slide.image?.subject);
    }
    const evidence=checks.decks[item.key];
    assert.equal(digest(sourceText),evidence.sourceSha256);
    assert.equal(evidence.native.slides,item.pages);
    assert.equal(evidence.native.notes,item.pages);
    assert.match(evidence.pptxSha256,/^[a-f0-9]{64}$/);
    if(pptxIncluded===false&&!existsSync(local(item.deck))){
      t.diagnostic('Source distribution · original PPTX not included, native objects not inspected');
      return;
    }
    const report=await verifyDeck(local(item.deck),{brief,plan,notes,sourceText});
    assert.equal(report.scope,'source');
    assert.equal(report.pages,item.pages);
    assert.equal(report.notesCompared,true);
    assert.deepEqual(report.approval.blockers,[]);
    assert.equal(report.pptxSha256,evidence.pptxSha256);
    assert.equal(report.sourceSha256,evidence.sourceSha256);
    assert.equal(report.tables,evidence.native.tables);
    assert.equal(report.charts,evidence.native.charts);
  });
}
