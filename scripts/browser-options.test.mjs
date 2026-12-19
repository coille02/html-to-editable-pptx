import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { chromium } from 'playwright';
import { inspectGoogleSlidesPlan } from '../skills/create-editable-presentations/scripts/qa-google-slides-plan.mjs';

const exec = promisify(execFile);
const absolute = (name) => fileURLToPath(new URL(name, import.meta.url));
const qa = 'qa-html-deck';
const pptx = 'export-html-editable-deck';
const slides = 'export-html-google-slides-plan';

async function fixture(t) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'browser-options-'));
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 3 }));
  await writeFile(path.join(cwd, 'deck.html'), `<!DOCTYPE html>
    <style>@page { size:1280px 720px; margin:0 } * { margin:0 } section { width:1280px; height:720px; position:relative }
      h1 { position:absolute; top:64px; left:96px; font:32px/40px Arial }
    </style>
    <section data-pptx-slide aria-label="Density">
      <h1 data-deck-id="title" data-deck-native="text" data-deck-editability="required">Density</h1>
      <img width="48" height="32" data-deck-id="icon" data-deck-native="image" data-deck-editability="required"
        src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=">
    </section>`);
  const run = (name, args, env = {}) => exec(process.execPath, [absolute(name + '.mjs'), ...args],
    { cwd, timeout: 45_000, windowsHide: true, env: { ...process.env, ...env } });
  return { cwd, run, read: (file) => readFile(path.join(cwd, file)) };
}

const commands = [
  [qa, ['deck.html']],
  [pptx, ['deck.html', '.', '--format=pptx']],
  [slides, ['deck.html', '.']],
  ['build-brief', [absolute('../examples/source-to-board-brief.brief.json'), 'brief.html']],
];
for (const [name, args] of commands) {
  test(name + ' honors an explicit CHROME_PATH even if the executable is missing', async (t) => {
    const { cwd, run } = await fixture(t);
    const CHROME_PATH = path.join(cwd, 'missing browser.exe');
    await assert.rejects(run(name, args, { CHROME_PATH }), { code: 1, stderr: /missing browser\.exe/ });
  });
  if (name === 'build-brief') continue;
  test(name + ' rejects invalid scales before launching Chromium', async (t) => {
    const { run } = await fixture(t);
    for (const value of ['0', '1.5', '4', '2x', '']) {
      await assert.rejects(run(name, [...args, '--device-scale-factor=' + value], { CHROME_PATH: 'missing' }),
        { code: 1, stderr: /--device-scale-factor must be 1, 2, or 3/ });
    }
  });
}

function size(png) {
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

test('HTML QA honors CHROME_PATH without the managed browser cache and defaults to 1x', async (t) => {
  const CHROME_PATH = process.env.CHROME_PATH || chromium.executablePath();
  if (!existsSync(CHROME_PATH)) return t.skip('Only the headless shell is installed.');
  const { cwd, run, read } = await fixture(t);
  await run(qa, ['deck.html', '--screenshots=normal'], { CHROME_PATH, PLAYWRIGHT_BROWSERS_PATH: cwd });
  assert.deepEqual(size(await read('normal/01.png')), [1280, 720]);
});

test('HTML QA captures full and PDF-style screenshots at 3x', async (t) => {
  const { run, read } = await fixture(t);
  await run(qa, ['deck.html', '--screenshots=full', '--pdf-screenshots=pdf', '--device-scale-factor=3']);
  for (const file of ['full/01.png', 'pdf/01.png']) assert.deepEqual(size(await read(file)), [3840, 2160]);
});

test('PPTX scales the embedded background without moving native objects or resizing slides', async (t) => {
  const { run, read } = await fixture(t);
  const exportAt = async (dir, ...flags) => {
    await run(pptx, ['deck.html', dir, '--format=pptx', ...flags]);
    const zip = await JSZip.loadAsync(await read(dir + '/deck.hybrid.pptx'));
    const background = zip.file(/^ppt\/media\/.+\.png$/)[0];
    const manifest = JSON.parse(await read(dir + '/deck.hybrid.manifest.json'));
    return { dimensions: size(await background.async('nodebuffer')), manifest };
  };
  const normal = await exportAt('normal');
  const high = await exportAt('high', '--device-scale-factor=2');
  assert.deepEqual(normal.dimensions, [1280, 720]);
  assert.deepEqual(high.dimensions, [2560, 1440]);
  assert.equal(high.manifest.deviceScaleFactor, 2);
  assert.deepEqual(high.manifest.viewport, { width: 1280, height: 720 });
  assert.deepEqual(high.manifest.pptx, normal.manifest.pptx);
  assert.deepEqual(high.manifest.slides[0].entries.map((e) => e.box), normal.manifest.slides[0].entries.map((e) => e.box));
});

test('Slides scales the underlay and image, preserves geometry and checks actual PNG density', async (t) => {
  const { cwd, run } = await fixture(t);
  let normalImage;
  for (const scale of [1, 2]) {
    await run(slides, ['deck.html', '.', '--device-scale-factor=' + scale]);
    const file = path.join(cwd, 'deck.google-slides.plan.json');
    const { errors, plan } = await inspectGoogleSlidesPlan(file);
    assert.deepEqual(errors, []);
    assert.equal(plan.canonicalDesign.deviceScaleFactor, scale);
    assert.deepEqual(plan.canonicalDesign.viewport, { width: 1280, height: 720 });
    assert.deepEqual(plan.slides[0].page.expectedSizePt, { widthPt: 720, heightPt: 405 });
    const underlay = plan.slides[0].underlay.assetPath;
    const image = plan.assets.find((asset) => asset.path !== underlay);
    assert.deepEqual(size(await readFile(underlay)), [1280 * scale, 720 * scale]);
    const captured = await readFile(image.path);
    assert.deepEqual(size(captured), [48 * scale, 32 * scale]);
    if (scale === 1) normalImage = captured;
    else {
      await writeFile(image.path, normalImage);
      assert.match((await inspectGoogleSlidesPlan(file)).errors.join('\n'), /48x32, expected 96x64/);
      await writeFile(image.path, captured);
    }
    delete plan.canonicalDesign.deviceScaleFactor;
    delete image.pixelSize;
    await writeFile(file, JSON.stringify(plan));
    const legacy = await inspectGoogleSlidesPlan(file);
    if (scale === 1) assert.deepEqual(legacy.errors, []);
    else assert.match(legacy.errors.join('\n'), /2560x1440, expected 1280x720/);
    plan.canonicalDesign.deviceScaleFactor = String(scale);
    await writeFile(file, JSON.stringify(plan));
    assert.match((await inspectGoogleSlidesPlan(file)).errors.join('\n'), /deviceScaleFactor/);
  }
});
