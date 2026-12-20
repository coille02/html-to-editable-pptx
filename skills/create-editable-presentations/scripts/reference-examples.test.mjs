// Exercise the files that readers actually open, independent of the build host.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {fileURLToPath} from 'node:url';
import {verifyDeck} from './qa-facts.mjs';
import {planStory} from './plan-story.mjs';

const read = path => readFile(new URL('../assets/' + path, import.meta.url));
const catalog = JSON.parse(await read('examples.json'));
const expected = {
  kakaopay:[4,1,0], 'kakaopay-yellow':[4,0,2], 'ceph-ops':[11,3,0],
  'ceph-proposal':[12,4,2], idc:[11,3,1]
};

for (const [key, [pages,tables,charts]] of Object.entries(expected)) {
  test('v5 reference sources and native objects · ' + key, async () => {
    const item = catalog.examples[key];
    const file = name => read(item.directory + '/' + name);
    const deck = await JSZip.loadAsync(await file(item.deck));
    const story = planStory(JSON.parse(await file(item.story)));
    const notes = JSON.parse(await file('notes.json'));
    const markup = (await file(item.source)).toString();
    const preview = await file(item.preview);
    assert.equal(preview.subarray(1,4).toString(), 'PNG');
    assert.equal(catalog.version,5);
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
    const verified = await verifyDeck(fileURLToPath(new URL('../assets/'+item.directory+'/'+item.deck,import.meta.url)),
      {plan:story,notes,conversionOnly:true});
    assert.equal(verified.tables,tables);
    assert.equal(verified.charts,charts);
    assert.equal(verified.pages,pages);
  });
}
