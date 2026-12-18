import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { buildGoogleSlidesPlan } from '../skills/create-editable-presentations/scripts/export-html-google-slides-plan.mjs';

const run = promisify(execFile);
const htmlQa = fileURLToPath(new URL('qa-html-deck.mjs', import.meta.url));
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
// The last image starts beyond Chromium's lazy-load threshold. Its authored
// handler must run before the first slide is harvested.
const html = `<!doctype html>
  <style>
    section { width: 1280px; height: 720px; }
    html:not(.pptx-export) section:last-of-type { margin-top: 12000px; }
  </style>
  ${Array.from({ length: 6 }, (_, i) => `
    <section data-page="x">
      <h1 id="title-${i}" data-deck-native="text" data-deck-editability="required">Page ${i + 1}</h1>
      <p id="body-${i}" data-deck-native="text" data-deck-editability="required">Body ${i + 1}</p>
      ${i === 5 ? `<img id="photo" loading="lazy" width="32" height="32" src="pixel.png"
        data-deck-native="image" data-deck-editability="required"
        onload="event.stopImmediatePropagation(); document.getElementById('title-0').textContent = 'Image loaded'">` : ''}
    </section>`).join('')}`;

async function exportFixture(t, wrapper, output, ...options) {
  const dir = await mkdtemp(path.join(tmpdir(), 'export-regression-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const input = path.join(dir, 'deck.html');
  await writeFile(path.join(dir, 'pixel.png'), pixel);
  await writeFile(input, html);
  const script = fileURLToPath(new URL(wrapper, import.meta.url));
  await run(process.execPath, [script, input, dir, '--selector=[data-page="x"]', ...options],
    { cwd: dir, timeout: 30_000, windowsHide: true });
  return JSON.parse(await readFile(path.join(dir, output), 'utf8'));
}

test('PPTX preserves lazy image handlers and exports the image and updated title natively', async (t) => {
  const { slides } = await exportFixture(t, 'export-html-editable-deck.mjs', 'deck.hybrid.manifest.json', '--format=pptx');
  assert.equal(slides.length, 6);
  const title = slides[0].entries.find((entry) => entry.objectId === 'title-0');
  assert.equal(title.text, 'Image loaded');
  assert.equal(title.emitted, true);
  const photo = slides[5].entries.find((entry) => entry.objectId === 'photo');
  assert.equal(photo.type, 'image');
  assert.deepEqual(photo.imageSize, { width: 1, height: 1 });
  assert.equal(photo.emitted, true);
});

test('Slides preserves equals signs and limits setup and content batches in order', async (t) => {
  const plan = await exportFixture(t, 'export-html-google-slides-plan.mjs', 'deck.google-slides.plan.json',
    '--title=A=B', '--max-requests=5');
  assert.equal(plan.title, 'A=B');
  assert.equal(plan.connector.createFile.arguments.title, 'A=B');
  const setup = plan.execution.setupBatches;
  assert.deepEqual(setup.map((batch) => batch.requests.length), [5, 1]);
  const creates = setup.flatMap((batch) => batch.requests.map((request) => request.createSlide));
  assert.deepEqual(creates.map((slide) => slide.insertionIndex), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(creates.map((slide) => slide.objectId), plan.slides.map((slide) => slide.slideObjectId));
  for (const [i, slide] of plan.slides.entries()) {
    assert.ok(slide.batches.every(({ requests }) => requests.length > 0 && requests.length <= 5));
    const texts = slide.batches.flatMap(({ requests }) => requests.map((r) => r.insertText?.text)).filter(Boolean);
    assert.deepEqual(texts, [i ? `Page ${i + 1}` : 'Image loaded', `Body ${i + 1}`]);
  }
});

test('programmatic Slides export rejects a zero request limit before accessing files', async () => {
  await assert.rejects(buildGoogleSlidesPlan({ maxRequests: 0 }), /max-?requests/i);
});

test('partial and nested line markers preserve all visible text once in PPTX and Slides', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'line-coverage-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const input = path.join(dir, 'lines.html');
  const opts = { cwd: dir, timeout: 30_000, windowsHide: true };
  const contents = `<!doctype html>
    <style>@page { size:1280px 720px; margin:0 } * { margin:0 }
      section { width:1280px; height:720px; font:24px/1.5 Arial; }
      [data-pptx-line] { display:block }
    </style>
    <section data-pptx-slide>
      <p data-deck-id="complete" data-deck-native="text" data-pptx-text-mode="lines">
        <span data-pptx-line>First <span style="opacity:0" class="pptx-line">Secret</span><b>line</b></span><span style="display:none">Hidden</span>
        <span style="opacity:0"><span data-pptx-line>Transparent</span></span>
        <span style="visibility:hidden">Invisible</span><span class="pptx-line">Second line</span>
      </p>
      <p data-deck-id="partial" data-deck-native="text" data-pptx-text-mode="lines">
        <span data-pptx-line>Improved by 20%</span><span style="display:contents;opacity:0"><b>Only on test data</b></span>
        <span style="opacity:0">Hidden alternative</span>
      </p>
      <p data-deck-id="nested" data-deck-native="text" data-pptx-text-mode="lines">
        <span data-pptx-line>Before <span class="pptx-line">nested</span> after</span>
      </p>
      <p data-deck-id="scope" data-deck-native="text" data-pptx-text-mode="lines">
        <span data-pptx-line>Revenue rose 12% <span style="display:contents;opacity:0">in the test group only</span></span>
        <span style="display:contents;opacity:0"><span data-pptx-line style="text-transform:uppercase">results by
          <strong>region</strong><i style="opacity:0">Secret</i></span></span>
        <span data-pptx-line><i style="opacity:0">Secret</i></span>
        <span data-pptx-line>Price $30<span style="display:inline-block;content-visibility:hidden"><b>Draft cost $3</b></span><i style="opacity:0"></i></span>
      </p>
      <p data-deck-id="ordinary" data-deck-native="text">
        Public <span style="opacity:0"><b style="visibility:visible">Secret</b></span><span style="visibility:hidden">Hidden<b style="visibility:visible">price</b></span>
      </p>
      <div style="opacity:0"><p data-deck-id="transparent" data-deck-native="text">Secret</p></div>
    </section>
    <section data-pptx-slide>
      <h1 data-deck-id="heading" data-deck-native="text">Table</h1>
      <table data-deck-id="prices" data-deck-native="table">
        <tr><td>Price<i style="opacity:0">Secret</i></td><td style="opacity:0">Draft cost</td></tr>
        <tr style="opacity:0"><td>Draft row</td><td>Secret</td></tr>
      </table>
    </section>`;
  await writeFile(input, contents);
  await run(process.execPath, [htmlQa, input], opts);
  await assert.rejects(run(process.execPath, [htmlQa, input, '--strict'], opts), (error) => {
    const log = error.stdout + error.stderr;
    assert.match(log, /pptx\.line-coverage: .*partial .*text outside line markers/);
    assert.match(log, /pptx\.line-coverage: .*nested .*nested line markers/);
    assert.doesNotMatch(log, /pptx\.line-coverage: .*complete /);
    return true;
  });
  for (const script of ['export-html-editable-deck.mjs', 'export-html-google-slides-plan.mjs']) {
    const cli = fileURLToPath(new URL(script, import.meta.url));
    await run(process.execPath, [cli, input, dir, ...(script.includes('editable') ? ['--format=pptx'] : [])], opts);
  }
  const manifest = JSON.parse(await readFile(path.join(dir, 'lines.hybrid.manifest.json'), 'utf8'));
  const expected = ['First line', 'Second line', 'Improved by 20%\nOnly on test data', 'Before nested after',
    'Revenue rose 12% in the test group only', 'RESULTS BY REGION', 'Price $30', 'Public price'];
  assert.deepEqual(manifest.slides[0].entries.map((e) => e.text), expected);
  assert.doesNotMatch(manifest.slides[0].objects.map((o) => o.text).join(' '), /Hidden|Secret|Transparent|Invisible|Draft/);
  const zip = await JSZip.loadAsync(await readFile(path.join(dir, 'lines.hybrid.pptx')));
  const xml = await zip.file('ppt/slides/slide1.xml').async('string');
  assert.deepEqual(Array.from(xml.matchAll(/<a:t>(.*?)<\/a:t>/g), (match) => match[1]), expected.flatMap((s) => s.split('\n')));
  const plan = JSON.parse(await readFile(path.join(dir, 'lines.google-slides.plan.json'), 'utf8'));
  const texts = plan.slides[0].batches.flatMap((batch) => batch.requests.map((r) => r.insertText?.text)).filter(Boolean);
  assert.deepEqual(texts, expected);
  const tableXml = await zip.file('ppt/slides/slide2.xml').async('string');
  assert.deepEqual(Array.from(tableXml.matchAll(/<a:t>(.*?)<\/a:t>/g), (match) => match[1]).filter(Boolean).sort(), ['Price', 'Table']);
  const cells = plan.slides[1].batches.flatMap((batch) => batch.requests.map((r) => r.insertText?.text)).filter(Boolean);
  assert.deepEqual(cells.sort(), ['Price', 'Table']);
});

test('editable exports use painted text and the displayed values of table cells', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'painted-text-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const input = path.join(dir, 'paint.html');
  const opts = { cwd: dir, timeout: 30_000, windowsHide: true };
  await writeFile(input, `<!doctype html>
    <style>@page { size:1280px 720px; margin:0 } * { margin:0 }
      section { width:1280px; height:720px; font:24px/1.5 Arial }
      [data-pptx-line] { display:block } th, td { width:180px }
    </style>
    <section data-pptx-slide>
      <h1 data-deck-native="text" data-deck-id="title">Sales $17M<span style="color:transparent;text-shadow:0 1px"> Draft $40M</span></h1>
      <p data-deck-native="text" data-deck-id="lines" data-pptx-text-mode="lines">
        <span data-pptx-line>Costs $3M<span style="display:inline-block;clip-path:inset(100%)"><b> Draft $1M</b></span></span>
        <span data-pptx-line style="-webkit-text-fill-color:transparent">Draft</span>
        <span style="clip-path:inset(100%);display:block"><span data-pptx-line>Draft</span></span>
        <span data-pptx-line style="clip-path:inset(50%)">Draft</span>
        <span data-pptx-line style="clip-path:inset(0 100% 0 0)">Draft</span>
        <span data-pptx-line style="clip-path:inset(35% 0 65%)">Draft</span>
        <span data-pptx-line style="clip-path:inset(10%);text-align:center">Visible</span>
        <span data-pptx-line>Paid <span style="color:transparent">Draft <b style="color:green">today</b></span></span>
        <span data-pptx-line style="background:black;color:transparent">Draft <b style="color:white">Approved</b></span>
      </p>
    </section>
    ${['native', 'boxy'].map(mode => `<section data-pptx-slide>
      <table data-deck-native="table" data-deck-id="rates" data-pptx-table-mode="${mode}">
        <tr><th data-pptx-text="Draft">Actual</th><th>Goal</th></tr>
        <tr><td data-pptx-text="45%"></td><td data-pptx-text="99%" style="color:transparent;background:black"><b style="color:white">45%</b>Draft</td></tr>
      </table>
    </section>`).join('')}`);
  for (const script of ['export-html-editable-deck.mjs', 'export-html-google-slides-plan.mjs']) {
    const cli = fileURLToPath(new URL(script, import.meta.url));
    await run(process.execPath, [cli, input, dir, ...(script.includes('editable') ? ['--format=pptx'] : [])], opts);
  }
  const zip = await JSZip.loadAsync(await readFile(path.join(dir, 'paint.hybrid.pptx')));
  const plan = JSON.parse(await readFile(path.join(dir, 'paint.google-slides.plan.json'), 'utf8'));
  const manifest = JSON.parse(await readFile(path.join(dir, 'paint.hybrid.manifest.json'), 'utf8'));
  for (const [i, name] of ['transparent and clipped text', 'native table', 'boxy table'].entries()) {
    await t.test(name, async () => {
      const expected = i ? ['Actual', 'Goal', '45%'] : ['Sales $17M', 'Costs $3M', 'Visible', 'Paid today', 'Approved'];
      const xml = await zip.file(`ppt/slides/slide${i + 1}.xml`).async('string');
      const pptx = Array.from(xml.matchAll(/<a:t>(.*?)<\/a:t>/g), (match) => match[1]).filter(Boolean);
      const slides = plan.slides[i].batches.flatMap((batch) => batch.requests.map((r) => r.insertText?.text)).filter(Boolean);
      assert.deepEqual({ pptx, slides }, { pptx: expected, slides: expected });
      const snapshot = JSON.stringify(manifest.slides[i].browserText);
      assert.doesNotMatch(snapshot, /Draft|99%/);
      assert.match(snapshot, i ? /45%/ : /Approved/);
      const textRun = xml.match(/<a:r>.*?<\/a:r>/gs).find((r) => /<a:t>(?:Approved|45%)<\/a:t>/.test(r));
      assert.match(textRun, /<a:srgbClr val="FFFFFF"/);
      const styles = plan.slides[i].batches.flatMap((batch) => batch.requests.map((r) => r.updateTextStyle?.style)).filter(Boolean);
      assert.deepEqual(styles.at(-1).foregroundColor.opaqueColor.rgbColor, { red: 1, green: 1, blue: 1 });
    });
  }
});

test('HTML QA checks table alignment with canonical and legacy native attributes', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'table-qa-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const tables = ['deck', 'pptx'].map((prefix) => `
    <table data-${prefix}-native="table" data-deck-id="${prefix}-table">
      <thead><tr><th>A</th><th>B</th></tr></thead>
      <tbody><tr><td>Only one column</td></tr></tbody>
    </table>`).join('');
  await writeFile(path.join(dir, 'tables.html'), `<!doctype html>
    <style>@page { size: 1280px 720px; margin: 0; }</style>
    <section data-page="x" style="width:1280px;height:720px">
      <h1 data-deck-native="text" data-deck-id="title">Tables</h1>${tables}
    </section>`);
  const { stdout } = await run(process.execPath, [htmlQa, 'tables.html', '--selector=[data-page="x"]'],
    { cwd: dir, timeout: 30_000, windowsHide: true });
  assert.equal(stdout.match(/table\.header-alignment/g)?.length, 2);
});

test('Korean demo has stable object IDs and no overlapping text', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'korean-qa-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const demo = fileURLToPath(new URL('../examples/korean-hybrid-demo.html', import.meta.url));
  const { stdout } = await run(process.execPath, [htmlQa, demo, '--strict', '--expected-slides=2'], { cwd: dir, timeout: 30_000, windowsHide: true });
  assert.doesNotMatch(stdout, /layout\.collision|deck\.id-missing/);
  const html = await readFile(demo, 'utf8');
  const chart = JSON.parse(html.match(/data-pptx-chart='([^']+)'/)[1]);
  // The chart heading is already a separate native text element.
  assert.ok(!chart.title);
  assert.deepEqual(chart.series[0].values, [38, 56, 74, 92]);
});
