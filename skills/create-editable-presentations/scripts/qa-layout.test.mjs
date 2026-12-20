import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./qa-layout.mjs', import.meta.url));
const css = `<style>
  section{width:1280px;height:720px;position:relative;overflow:hidden;font:32px/1.2 sans-serif}
  p,table{margin:0;position:absolute;top:60px;left:80px}
  table{width:400px;height:160px;background:white}
</style>`;
const slide = (items, layout = '') => `<section data-pptx-slide data-layout="${layout}">${items}</section>`;
const label = (text, style = '') => `<p data-deck-native="text" style="${style}">${text}</p>`;

async function run(t, html, other, exit = 0) {
  const dir = await mkdtemp(join(tmpdir(), 'qa-layout-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'deck.html'), css + html);
  const args = ['deck.html', '--json'];
  if (other != null) {
    await writeFile(join(dir, 'other.html'), css + other);
    args.push('--compare=other.html');
  }
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8', timeout: 30000 });
  assert.equal(result.status, exit, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

test('accept nested native labels, table cells and shape overlays without executing scripts', async t => {
  const html = slide(`<div data-deck-native="shape" style="position:absolute;inset:0"></div>
    <table data-deck-native="table"><tr><td data-pptx-native="text"><b>비용</b></td><td>20</td></tr></table>
    <div data-deck-native="chart" style="position:absolute;left:600px;width:400px;height:200px">
      <span data-pptx-native="text">nested label</span></div>
    <script>document.body.remove()</script>`);
  const report = await run(t, html);
  assert.deepEqual(report.errors, []);
  assert.equal(report.slides, 1);
});

test('block real text collisions, cropped runs, empty slides and table collisions', async t => {
  const table = '<table data-pptx-native="table"><tr><td>Revenue</td></tr></table>';
  const html = slide(label('Same place') + label('Overlapping')) +
    slide(label('Too far outside', 'left:1275px;white-space:nowrap')) +
    slide(label('Cut off', 'overflow:hidden;width:12px;white-space:nowrap')) +
    slide('<footer>' + label('Page number only') + '</footer>') +
    slide(table + label('Table overlap')) +
    slide(table.replace('<table', '<table style="top:650px"')) +
    slide(label('Valid') + label('  ')) +
    slide(label('Valid') + '<p data-deck-native="text" data-deck-editability="required" hidden>Hidden</p>');
  const report = await run(t, html, null, 1);
  assert.deepEqual(report.errors.map(e => [e.slide, e.code]), [
    [1, 'overlap'], [2, 'cropped'], [3, 'cropped'], [4, 'missing-text'],
    [5, 'overlap'], [6, 'cropped'], [7, 'empty-text'], [8, 'hidden-text'],
  ]);
});

test('a different cover, colors or layout names cannot hide repeated body layouts', async t => {
  const a = slide(label('A')) + slide(label('Body'), 'a').repeat(3);
  const b = slide(label('B', 'left:240px')) + slide('<header>' + label('New header', 'left:620px') + '</header>' + label('Body', 'color:gold'), 'b').repeat(3);
  const report = await run(t, a, b, 1);
  assert.deepEqual(report.comparison.matchingBodySlides, [2, 3, 4]);
  assert.equal(report.errors[0].code, 'identical-body-layouts');
});

test('repetition across three slides is advisory and changed geometry passes', async t => {
  const a = [100, 350, 700].map(x => slide(label('Story', `left:${x}px`), 'steps')).join('');
  const b = slide(label('Cover')) + slide(label('Other', 'left:500px')).repeat(2);
  const report = await run(t, a, b);
  assert.deepEqual(report.warnings, [{ file: 'deck.html', code: 'repeated-layout', from: 1, to: 3 }]);
  assert.deepEqual(report.comparison.matchingBodySlides, []);
});

test('reject input without slides', async t => {
  const report = await run(t, '<p>No deck</p>', null, 1);
  assert.equal(report.errors[0].code, 'no-slides');
});

test('reject mismatched comparison lengths', async t => {
  const html = slide(label('A'));
  const report = await run(t, html, html.repeat(2), 1);
  assert.deepEqual(report.errors, [{ code: 'slide-count-mismatch' }]);
});

test('block pale table text on yellow while preserving dark labels', async t => {
  const body = color => slide('<table data-deck-native="table"><tr><th style="background:#ffdd00;color:' +
    color + '">변경 후</th></tr></table>');
  const bad = await run(t, body('white'), null, 1);
  assert.equal(bad.errors[0].code, 'cell-contrast');
  await run(t, body('#19191b'));
});

test('flag a persistent title/subtitle pair in flat or header markup, excluding folios', async t => {
  const deck = Array.from({length:6}, (_,i) => {
    const title = '<h1 data-deck-native="text" style="position:absolute;top:50px;left:72px;font-size:44px;margin:0">Title</h1>';
    const sub = i < 5 ? label('Different scope ' + i, 'top:119px;left:72px;font-size:24px') : '';
    const foot = '<footer>' + [90,430,830].map(x=>label('Source', 'top:655px;left:'+x+'px')).join('') + '</footer>';
    return slide((i%2 ? '<header>'+title+sub+'</header>' : title+sub) + label('Body', 'top:290px') + foot, String(i));
  }).join('');
  const report = await run(t, deck);
  assert.deepEqual(report.warnings, [{ file:'deck.html', code:'uniform-heading', pages:[1,2,3,4,5] }]);
});

test('find reused body geometry beyond a sequence despite shifts, names, colors and an extra caption', async t => {
  const frame = i => slide([240,360,480,590].map((y,j) =>
    label('Body '+i+' '+j, 'color:'+(i ? 'red' : 'blue')+';top:'+(y+i*6)+'px;left:'+(90+i*5)+'px')).join('') +
    (i===2 ? label('Extra caption', 'top:580px;left:780px') : ''), 'body'+i);
  const other = slide(label('Other', 'left:310px'));
  const report = await run(t, frame(0)+other+frame(1)+other+frame(2));
  assert.deepEqual(report.warnings, [{ file:'deck.html', code:'recurring-body', pages:[1,3,5] }]);
  const series = await run(t, frame(0)+frame(1)+frame(2));
  assert.deepEqual(series.warnings, []);
});

test('highlight recurring card groups once and ignore empty backgrounds', async t => {
  const panels = i => slide([100,475,850].map(x =>
    '<div style="position:absolute;top:200px;width:340px;height:300px;background:gold;left:'+x+'px"></div>'+
    label('Panel '+i, 'left:'+(x+15)+'px;top:260px')).join(''), 'tiles'+i);
  const other = slide(label('Other', 'left:310px'));
  const deck = panels(0)+other+panels(1)+other+panels(2);
  const report = await run(t, deck);
  assert.deepEqual(report.warnings, [{ file:'deck.html', code:'recurring-panels', pages:[1,3,5] }]);
  const unfilled = await run(t, deck.replaceAll('top:260px','top:550px'));
  assert.deepEqual(unfilled.warnings, [{ file:'deck.html', code:'recurring-body', pages:[1,3,5] }]);
});
