import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, link, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { launchChromium } from '../skills/create-editable-presentations/scripts/browser-options.mjs';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('./qa-visual-review.mjs', import.meta.url));

test('manual review pairs full renders by slide number and records the reviewer’s choices offline', async (t) => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'visual-review-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const browser = await launchChromium();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const run = (...args) => exec(process.execPath, [cli, 'html', 'pptx', 'review.html', ...args], { cwd });
  const renderer = '--renderer=PowerPoint';
  for (const dir of ['html', 'pptx']) await mkdir(path.join(cwd, dir));
  const capture = async (file, width, height) => {
    await page.setViewportSize({ width, height });
    await page.setContent('<h1>' + file + '</h1>');
    await page.screenshot({ type: 'png', path: path.join(cwd, file) });
  };
  await capture('html/02.png', 1280, 720);
  await capture('html/01.png', 1280, 720);
  await capture('pptx/Slide1.PNG', 960, 540);
  await assert.rejects(run(), /--renderer/);
  await assert.rejects(run(renderer), /count/i);
  await capture('pptx/Slide3.png', 960, 540);
  await assert.rejects(run(renderer), /slide 2/i);
  const move = (a, b) => rename(path.join(cwd, 'pptx', a), path.join(cwd, 'pptx', b));
  await move('Slide3.png', 'Slide01.png');
  await assert.rejects(run(renderer), /duplicate/i);
  await move('Slide01.png', 'Slide2.png');
  await assert.rejects(run(renderer, '--expected-slides=3'), /count/i);
  await writeFile(path.join(cwd, 'pptx/Slide2.png'), 'invalid');
  await assert.rejects(run(renderer), /PNG/);
  await capture('pptx/Slide2.png', 960, 720);
  await assert.rejects(run(renderer), /16:9/);
  const original = path.join(cwd, 'html/02.png');
  const comparison = path.join(cwd, 'pptx/Slide2.png');
  for (const alias of process.platform === 'win32' ? [link] : [link, symlink]) {
    await rm(comparison);
    await alias(original, comparison);
    await assert.rejects(run(renderer), /same file/i);
  }
  await rm(comparison);
  await copyFile(original, comparison);
  await run(renderer);
  await copyFile(path.join(cwd, 'html/01.png'), comparison);
  await assert.rejects(run(renderer), /slide 2 matches HTML slide 1/);
  await capture('pptx/Slide2.png', 960, 540);
  await run('--renderer=LibreOffice');
  await run(renderer, '--expected-slides=2');
  for (const dir of ['html', 'pptx']) await rm(path.join(cwd, dir), { recursive: true });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(pathToFileURL(path.join(cwd, 'review.html')).href);
  const decisions = page.getByRole('combobox');
  assert.deepEqual(await decisions.evaluateAll(els => els.map(el => el.value)), ['unreviewed', 'unreviewed']);
  await page.getByRole('button', { name: /HTML.*01\.png/ }).click();
  assert.equal(await page.locator('dialog img').evaluate(img => img.width), 1280);
  await page.keyboard.press('Escape');

  async function download() {
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: /download/i }).click();
    return JSON.parse(await readFile(await (await event).path(), 'utf8'));
  }
  await decisions.first().selectOption('pass');
  const partial = await download();
  assert.equal(partial.status, 'incomplete');
  assert.equal(partial.renderer, 'PowerPoint');
  assert.deepEqual(partial.slides.map(s => s.decision), ['pass', 'unreviewed']);
  assert.equal(partial.slides[0].pptx.file, 'Slide1.PNG');
  assert.match(partial.slides[1].html.sha256, /^[a-f0-9]{64}$/);
  await decisions.last().selectOption('revise');
  await page.getByRole('textbox', { name: /notes/i }).last().fill('Chart labels clipped');
  const complete = await download();
  assert.equal(complete.status, 'revise');
  assert.equal(complete.slides[1].notes, 'Chart labels clipped');
  await decisions.last().selectOption('pass');
  assert.equal((await download()).status, 'pass');
});
