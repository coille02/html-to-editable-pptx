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

test('PPTX QA checks the linked capture at the requested density and ignores native icons', async (t) => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'pptx-density-'));
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 3 }));
  const run = (script, ...args) => exec(process.execPath,
    [fileURLToPath(new URL(script + '.mjs', import.meta.url)), ...args], { cwd, windowsHide: true, timeout: 30000 });
  await writeFile(path.join(cwd, 'view.html'), `<!doctype html>
    <style>*{margin:0}section{width:1280px;height:720px}</style>
    <section data-pptx-slide><h1 data-deck-native="text" data-deck-id="title">Density</h1>
      <img data-deck-native="image" data-deck-id="icon" width="48" height="32"
        src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=">
    </section>`);
  await run('export-html-editable-deck', 'view.html', '.', '--format=pptx', '--mode=image');
  const manifest = path.join(cwd, 'view.image.manifest.json');
  const legacy = JSON.parse(await readFile(manifest, 'utf8'));
  delete legacy.deviceScaleFactor;
  await writeFile(manifest, JSON.stringify(legacy));
  assert.match((await run('qa-pptx-package', 'view.image.pptx')).stdout, /1280x720/);
  await writeFile(manifest, JSON.stringify({ ...legacy, deviceScaleFactor: '1' }));
  await assert.rejects(run('qa-pptx-package', 'view.image.pptx'), { code: 1, stderr: /capture.settings/ });
  const normal = await readFile(path.join(cwd, 'view-image-slides-png/01.png'));
  await run('export-html-editable-deck', 'view.html', '.', '--format=pptx', '--profile=powerpoint-editable', '--device-scale-factor=2');
  const file = path.join(cwd, 'view.hybrid.pptx');
  const audit = () => run('qa-pptx-package', file, '--require-text-audit');
  await audit();
  const zip = await JSZip.loadAsync(await readFile(file));
  const rels = 'ppt/slides/_rels/slide1.xml.rels';
  const xml = await zip.file(rels).async('string');
  const images = [...xml.matchAll(/Target="\.\.\/media\/([^"]+)"/g)];
  assert.equal(images.length, 2);
  const capture = await zip.file('ppt/media/' + images[0][1]).async('nodebuffer');
  const save = async bytes => {
    zip.file('ppt/media/alternate.png', bytes);
    await writeFile(file, await zip.generateAsync({ type: 'nodebuffer' }));
  };
  zip.file(rels, xml.replace(images[0][1], 'alternate.png'));
  await save(capture);
  await audit();
  await save(normal);
  await assert.rejects(audit(), { code: 1, stderr: /alternate\.png.*1280x720.*2560x1440/ });
  const corrupt = Buffer.from(capture);
  corrupt[corrupt.indexOf('IDAT') + 4] ^= 0xff;
  for (const invalid of [capture.subarray(0, 33), capture.subarray(0, -12), corrupt]) {
    await save(invalid);
    await assert.rejects(audit(), { code: 1, stderr: /capture\.format.*alternate\.png/ });
  }
  await save(Buffer.from('invalid'));
  await assert.rejects(audit(), { code: 1, stderr: /alternate\.png.*PNG/ });
});
