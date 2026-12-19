import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';

const exec = promisify(execFile);
const modes = ['native', 'boxy'];
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const html = `<!doctype html><meta charset="utf-8">
  <style>
    @page { size:1280px 720px; margin:0 }
    * { margin:0 }
    section { width:1280px; height:720px; font:24px/1.5 Arial }
    table { border-collapse:collapse }
    th, td { width:240px; height:60px; text-align:left }
    th:first-child, td:first-child { background:#ffff00 }
  </style>
  ${modes.map(mode => `<section data-pptx-slide aria-label="${mode}">
    <h1 data-deck-id="title-${mode}" data-deck-native="text">Q2 results</h1>
    <table data-deck-id="sales-${mode}" data-deck-native="table" data-pptx-table-mode="${mode}">
      <caption ${mode === 'boxy' ? 'data-deck-id="units" data-deck-native="text"' : ''}>USD <span data-deck-id="scale-${mode}" data-deck-native="text">millions</span></caption>
      <thead><tr>
        <th data-deck-id="goal-${mode}" data-deck-native="shape text">Goal</th>
        <th data-deck-id="actual-${mode}" data-deck-native="text">Actual</th>
      </tr></thead>
      <tbody><tr>
        <td data-deck-id="target-${mode}" data-deck-native="shape">17</td>
        <td data-deck-id="result-${mode}" data-deck-native="text">
          <strong style="color:#854100"><span data-pptx-id="value-${mode}" data-pptx-native="text" data-deck-editability="required">17</span></strong>
          <img data-deck-id="mark-${mode}" data-deck-native="image" src="${pixel}" width="16" height="16">
        </td>
      </tr></tbody>
    </table>
    <p data-deck-id="note-${mode}" data-deck-native="text">17</p>
  </section>`).join('')}`;

test('annotating cells and inline text keeps one editable copy per table cell', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'table-ownership-'));
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 3 }));
  const run = (script, ...args) => exec(process.execPath,
    [fileURLToPath(new URL(script + '.mjs', import.meta.url)), ...args], { cwd, windowsHide: true, timeout: 30000 });
  await writeFile(path.join(cwd, 'sales.html'), html);
  await run('qa-html-deck', 'sales.html', '--strict', '--expected-slides=2');
  await run('export-html-editable-deck', 'sales.html', '.', '--format=pptx');
  await run('export-html-google-slides-plan', 'sales.html', '.');
  const zip = await JSZip.loadAsync(await readFile(path.join(cwd, 'sales.hybrid.pptx')));
  const plan = JSON.parse(await readFile(path.join(cwd, 'sales.google-slides.plan.json'), 'utf8'));
  const expected = ['Q2 results', 'Goal', 'Actual', 'USD millions', '17', '17', '17'].sort();
  for (const [i, mode] of modes.entries()) {
    t.diagnostic(mode);
    const xml = await zip.file(`ppt/slides/slide${i + 1}.xml`).async('string');
    const pptx = Array.from(xml.matchAll(/<a:t>(.*?)<\/a:t>/g), m => m[1]).filter(Boolean).sort();
    const slide = plan.slides[i];
    const requests = slide.batches.flatMap(batch => batch.requests);
    const slides = requests.map(r => r.insertText?.text).filter(Boolean).sort();
    assert.deepEqual({ pptx, slides }, { pptx: expected, slides: expected });
    const emphasis = Array.from(xml.matchAll(/<a:r>.*?<\/a:r>/gs))
      .filter(([run]) => run.includes('<a:t>17</a:t>') && run.includes('854100') && run.includes('b="1"'));
    assert.equal(emphasis.length, 1, 'the annotated number keeps its emphasis');
    const styles = requests.map(r => r.updateTextStyle?.style).filter(Boolean);
    assert.equal(styles.filter(s => s.bold && Math.round(s.foregroundColor?.opaqueColor?.rgbColor?.red * 255) === 133).length, 1);
    assert.equal(xml.includes('<a:tbl>'), mode === 'native');
    assert.equal(requests.some(r => r.createTable), mode === 'native');
    assert.equal(requests.filter(r => r.insertText?.cellLocation).length, mode === 'native' ? 4 : 0);
    assert.match(xml, /<p:pic>/);
    assert.equal(slide.objects.find(o => o.deckId === `mark-${mode}`)?.planned.decision, 'native');
    const pptxFills = Array.from(xml.matchAll(/<a:srgbClr val="FFFF00"/g), m => m.index);
    const slidesFills = requests.flatMap((r, index) => {
      const fill = r.updateShapeProperties?.shapeProperties?.shapeBackgroundFill
        ?? r.updateTableCellProperties?.tableCellProperties?.tableCellBackgroundFill;
      const rgb = fill?.solidFill?.color?.rgbColor;
      return rgb?.red === 1 && rgb.green === 1 && rgb.blue === 0 && fill.solidFill.alpha === 1 ? [index] : [];
    });
    assert.deepEqual([pptxFills.length, slidesFills.length], [2, 2], 'one fill per tinted cell');
    if (mode === 'native') {
      assert.ok(pptxFills.every(index => index > xml.indexOf('<a:tbl>') && index < xml.indexOf('</a:tbl>')));
      assert.ok(slidesFills.every(index => requests[index].updateTableCellProperties));
    } else {
      for (const [i, text] of ['Goal', '17'].entries()) {
        assert.ok(pptxFills[i] < xml.indexOf(`<a:t>${text}</a:t>`));
        assert.ok(slidesFills[i] < requests.findIndex(r => r.insertText?.text === text));
      }
    }
    assert.equal(slide.objects.find(o => o.deckId === `sales-${mode}`)?.authored.priority, 'required');
    for (const id of [`sales-${mode}`, `note-${mode}`, ...(mode === 'boxy' ? ['units'] : [])]) {
      assert.ok(xml.includes(`name="${id}`));
      assert.equal(slide.objects.find(o => o.deckId === id)?.planned.decision, 'native');
    }
  }
  await run('qa-export-manifest', 'sales.hybrid.manifest.json');
  await run('qa-pptx-package', 'sales.hybrid.pptx', '--require-text-audit');
  await run('qa-google-slides-plan', 'sales.google-slides.plan.json');
});
