import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { readNativeEvidence } from './native-evidence.mjs';
import { verifyDeck } from './qa-facts.mjs';

const asset = name => fileURLToPath(new URL('../assets/server-patch/' + name, import.meta.url));
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const normalize = text => text.replace(/\s+/g, ' ').trim();

test('server patch reference keeps source values, decision scope and speaker notes editable', async t => {
  const work = await mkdtemp(join(tmpdir(), 'server-patch-'));
  t.after(() => rm(work, { recursive: true, force: true }));
  const output = join(work, 'output');
  await promisify(execFile)(process.execPath, [
    fileURLToPath(new URL('./create-presentation.mjs', import.meta.url)),
    asset('brief.json'), output, '--design=reference', '--expected-slides=4',
    '--source=' + asset('source.txt'), '--notes=' + asset('notes.json'), '--facts=' + asset('ledger.json'),
  ]);

  const plan = await json(join(output, 'storyboard.json'));
  const html = await readFile(join(output, 'deck.html'), 'utf8');
  const layouts = ['type-cover', 'number-table', 'grouped-register', 'editorial-index'];
  assert.deepEqual(plan.slides.map(s => s.layout), layouts);
  assert.deepEqual([...html.matchAll(/<section\b[^>]*\bdata-layout="([^"]+)"/g)].map(m => m[1]), layouts);

  const pptx = join(output, 'deck.hybrid.pptx');
  const deck = await JSZip.loadAsync(await readFile(pptx));
  assert.equal(deck.file(/^ppt\/slides\/slide\d+\.xml$/).length, 4);
  assert.equal(deck.file(/^ppt\/charts\/chart\d+\.xml$/).length, 0);
  assert.equal(deck.file(/^ppt\/embeddings\/.+\.xlsx$/).length, 0);

  const brief = await json(asset('brief.json'));
  const notes = await json(asset('notes.json'));
  const slides = await readNativeEvidence(pptx, { notes });
  assert.deepEqual(slides.map(s => s.notes), notes.map(n => n.talk));
  assert.deepEqual(slides.map(s => s.tables.length), [0, 1, 0, 0]);
  assert.deepEqual(slides[1].tables[0], [
    ['지표', '2026년 10월', '2026년 11월', '변화 (계산)'],
    ['점검 대상', '200건', '240건', '+40건 (+20%)'],
    ['점검 완료', '188건', '234건', '+46건 (+24.5%)'],
    ['점검 완료율', '94%', '97.5%', '+3.5%p'],
  ]);
  assert.ok(!slides[1].texts.includes('234건'));
  for (const [i, slide] of slides.entries()) {
    const s = brief.slides[i];
    const text = normalize(slide.texts.join(' '));
    for (const field of [s.label, s.title, s.body, s.value, s.caption, s.note, ...(s.items ?? []).flat(), brief.source]) {
      if (field) assert.ok(text.includes(normalize(field)), 'Missing native text on slide ' + (i + 1) + ': ' + field);
    }
  }

  const report = await verifyDeck(pptx, {
    plan, brief, notes, sourceText: await readFile(asset('source.txt'), 'utf8'), facts: await json(asset('ledger.json')),
  });
  assert.deepEqual(report, await json(join(output, 'facts-report.json')));
  assert.equal(report.scope, 'source-and-ledger');
  assert.equal(report.pages, 4);
  assert.equal(report.tables, 1);
  assert.equal(report.charts, 0);
  assert.equal(report.notesCompared, true);
});
