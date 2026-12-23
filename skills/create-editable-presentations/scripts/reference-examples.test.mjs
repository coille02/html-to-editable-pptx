// Exercise the files that readers actually open, independent of the build host.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {rebuild} from '../assets/rebuild-example.mjs';
import JSZip from 'jszip';
import {fileURLToPath} from 'node:url';
import {verifyDeck} from './qa-facts.mjs';
import {renderReference} from './reference-layouts.mjs';
import {authoredDeck} from './authored-deck.mjs';
import {planStory} from './plan-story.mjs';

const read = path => readFile(new URL('../assets/' + path, import.meta.url));
const catalog = JSON.parse(await read('examples.json'));
const expected = {
  'snap-gke':[6,1,0], 'aws-context':[6,1,0], 'gpt-live':[6,1,0],
  kakaopay:[4,1,0], 'kakaopay-yellow':[4,0,2], 'ceph-ops':[11,3,0],
  'ceph-proposal':[12,4,2], idc:[11,3,1]
};

for (const [key, [pages,tables,charts]] of Object.entries(expected)) {
  test('reference sources and native objects · ' + key, async t => {
    const item = catalog.examples[key];
    const file = name => read(item.directory + '/' + name);
    const deck = await JSZip.loadAsync(await file(item.deck));
    const outline = JSON.parse(await file(item.story));
    const story = item.brief ? outline : planStory(outline);
    const notes = JSON.parse(await file('notes.json'));
    const markup = (await file(item.source)).toString();
    const preview = await file(item.preview);
    assert.equal(preview.subarray(1,4).toString(), 'PNG');
    assert.equal(catalog.version,6);
    assert.equal(item.pages,pages);
    assert.equal(story.direction,item.direction);
    assert.equal(story.slides.length,pages);
    assert.equal(notes.length,pages);
    assert.deepEqual([...markup.matchAll(/<section\b[^>]*\bdata-layout="([^"]+)"/g)].map(m=>m[1]),
      story.slides.map(s=>s.layout));
    assert.equal(deck.file(/^ppt\/slides\/slide\d+\.xml$/).length,pages);
    assert.equal(deck.file(/^ppt\/charts\/chart\d+\.xml$/).length,charts);
    assert.equal(deck.file(/^ppt\/embeddings\/.+\.xlsx$/).length,charts);
    let count = 0;
    for (const [i,note] of notes.entries()) {
      const slide = await deck.file('ppt/slides/slide' + (i+1) + '.xml').async('string');
      count += (slide.match(/<a:tbl>/g)||[]).length;
      const text = await deck.file('ppt/notesSlides/notesSlide' + (i+1) + '.xml').async('string');
      assert.ok(note.talk.trim() && note.sources.length);
      for (const line of [...note.talk.split(/\r?\n/), ...note.sources]) {
        const xml = line.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
        assert.ok(text.includes('<a:t>' + xml + '</a:t>'), 'Mismatch in notes or sources on page ' + (i+1));
      }
    }
    assert.equal(count,tables);
    let options = item.evidence
      ? {sourceText:(await file(item.evidence)).toString()}
      : {conversionOnly:true};
    if (item.brief) {
      const brief=JSON.parse(await file(item.brief));
      const {sourceText}=options;
      options.brief=brief;
      await authoredDeck(markup,story,pages);
      const {plan}=await renderReference(brief,{sourceText,theme:'auto'});
      assert.deepEqual(plan.slides.map(p=>p.referencePage),Array.from({length:pages},(_,i)=>item.firstPage+i));
      for (const [i,p] of plan.slides.entries()) {
        const ref=story.slides[i];
        assert.ok(ref.question && ref.reason);
        assert.equal(p.layout,ref.layout);
        assert.equal(p.composition,ref.composition);
        assert.equal(p.referencePage,ref.referencePage);
      }
    }
    let input=fileURLToPath(new URL('../assets/'+item.directory+'/'+item.deck,import.meta.url));
    if(key==='kakaopay-yellow'){
      // The public binary is the archived v6.4 baseline. The current authored
      // source must export with both original warnings resolved.
      const old=await verifyDeck(input,{plan:story,notes,...options});
      assert.equal(old.approval.status,'blocked');
      assert.deepEqual(old.approval.blockers.map(msg=>msg.split(']')[0]),
        ['slide 3 [scope.measurement','slide 4 [scope.measurement']);
      const dir=await mkdtemp(join(tmpdir(),'reference-yellow-'));
      t.after(()=>rm(dir,{recursive:true,force:true}));
      const out=join(dir,'candidate');
      await rebuild(key,out);
      input=join(out,'deck.hybrid.pptx');
    }
    const verified = await verifyDeck(input,{plan:story,notes,...options});
    assert.equal(verified.scope, item.evidence ? 'source' : 'conversion-only');
    if (item.evidence) assert.deepEqual(verified.approval.blockers,[]);
    assert.equal(verified.tables,tables);
    assert.equal(verified.charts,charts);
    assert.equal(verified.pages,pages);
  });
}
