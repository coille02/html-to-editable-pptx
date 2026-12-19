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
const html = `<!doctype html><meta charset="utf-8"><style>
  section { width:1280px; height:720px; font:24px Arial }
  [data-pptx-line] {display:block}
</style><section data-pptx-slide>
  <h1 data-deck-native="text" data-deck-id="title" data-pptx-text-mode="lines">
    <span data-pptx-line><span style="display:contents;opacity:0">비결제 서비스에서만 </span>지연 감소</span>
    <span data-pptx-line>운영 &amp; 개발</span>
  </h1>
  <p data-deck-native="text" data-deck-id="detail">실적<span style="opacity:0">초안</span></p>
  <p data-deck-native="text" data-deck-id="a&amp;b">Test <em style="text-transform:uppercase;user-select:none">only</em></p>
  <p data-deck-native="text" data-deck-id="inline">Paid <span style="content-visibility:hidden">transactions</span></p>
  <table data-deck-native="table" data-deck-id="figures" data-pptx-table-mode="native">
    <tr><th colspan="2">기간</th></tr>
    <tr><th>시범 전</th><th>시범 후</th></tr>
    <tr><td>42초</td><td>17초</td></tr>
    <tr><td>42</td><td>17</td></tr>
    <tr><td rowspan="2"><b>Plan B2</b> <span>5%</span></td><td></td></tr>
    <tr><td>60%</td></tr>
    <tr><td></td><td>45%</td></tr>
  </table>
</section>`;

test('package QA rejects omitted, duplicated and substituted slide text despite an intact manifest', async (t) => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'pptx-content-'));
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 3 }));
  const run = (script, ...args) => exec(process.execPath,
    [fileURLToPath(new URL(script + '.mjs', import.meta.url)), ...args], { cwd, windowsHide: true, timeout: 30000 });
  const file = 'view.hybrid.pptx';
  const audit = (...flags) => run('qa-pptx-package', file, ...flags);
  await writeFile(path.join(cwd, 'view.html'), html);
  await run('export-html-editable-deck', 'view.html', '.', '--format=pptx', '--profile=powerpoint-editable');
  await run('qa-export-manifest', 'view.hybrid.manifest.json');
  await audit('--require-text-audit');
  const zip = await JSZip.loadAsync(await readFile(path.join(cwd, file)));
  const slide = 'ppt/slides/slide1.xml';
  const original = await zip.file(slide).async('string');
  assert.match(original, /<a:tbl>/);
  assert.match(original, /ONLY/);
  for (const [before, after] of [['비결제 서비스에서만', ''], ['실적', '실적실적'], ['17초', '71초']]) {
    assert.ok(original.includes(before), before);
    zip.file(slide, original.replace(before, after));
    await writeFile(path.join(cwd, file), await zip.generateAsync({ type: 'nodebuffer' }));
    await assert.rejects(audit(), error => {
      assert.match(error.stderr, /text\.mismatch.*slide1\.xml/);
      return true;
    });
  }
  const shifted = xml => xml.replace('>42<', '>4<').replace('>17<', '>217<');
  async function checkCellBoundaries(archive, xml) {
    assert.notEqual(shifted(xml), xml);
    archive.file(slide, shifted(xml));
    await writeFile(path.join(cwd, file), await archive.generateAsync({ type: 'nodebuffer' }));
    await assert.rejects(audit('--require-text-audit'), /text\.mismatch.*figures/);
  }
  await checkCellBoundaries(zip, original);
  // Keep writes to the shared deck and manifest in the parent. Node 24.0–24.2 returns undefined from t.test().
  async function checkMutation(label, xml, id) {
    t.diagnostic(label);
    assert.notEqual(xml, original, label);
    zip.file(slide, xml);
    await writeFile(path.join(cwd, file), await zip.generateAsync({ type: 'nodebuffer' }));
    await assert.rejects(audit('--require-text-audit'), new RegExp('text\\.mismatch.*' + id), label);
  }
  for (const hidden of ['1', 'true']) {
    await checkMutation('hidden title ' + hidden, original.replace('name="title"', `name="title" hidden="${hidden}"`), 'title');
  }
  const shiftedRun = original.replace(/Plan B2(<\/a:t>.*?<a:t> )5%/s, (_, boundary) => 'Plan B' + boundary + '25%');
  assert.match(shiftedRun, /<a:t>Plan B<\/a:t>.*?<a:t> 25%<\/a:t>/s);
  await checkMutation('shifted numeric boundary', shiftedRun, 'figures');
  const [blank, value] = original.match(/<a:tc\b[\s\S]*?<\/a:tc>/g).slice(-2);
  await checkMutation('native value moved into blank cell', original.replace(blank + value, value + blank), 'figures');
  zip.file(slide, original);
  await writeFile(path.join(cwd, file), await zip.generateAsync({ type: 'nodebuffer' }));
  await rm(path.join(cwd, 'view.hybrid.manifest.json'));
  assert.match((await audit()).stdout, /Browser text not checked/);
  await assert.rejects(audit('--require-text-audit'), /text\.snapshot/);

  await writeFile(path.join(cwd, 'view.html'), html.replace('table-mode="native"', 'table-mode="boxy"'));
  await run('export-html-editable-deck', 'view.html', '.', '--format=pptx', '--profile=powerpoint-editable');
  await audit('--require-text-audit');
  const boxy = await JSZip.loadAsync(await readFile(path.join(cwd, file)));
  const boxySlide = await boxy.file(slide).async('string');
  assert.doesNotMatch(boxySlide, /<a:tbl>/);
  await checkCellBoundaries(boxy, boxySlide);

  t.diagnostic('boxy value moved by coordinates alone');
  const movedSlide = boxySlide.replace(/name="figures%r6c1"[\s\S]*?<a:off x="\d+"/, p => p.replace(/x="\d+"$/, 'x="0"'));
  assert.notEqual(movedSlide, boxySlide);
  boxy.file(slide, movedSlide);
  await writeFile(path.join(cwd, file), await boxy.generateAsync({ type: 'nodebuffer' }));
  await assert.rejects(audit('--require-text-audit'), /text\.mismatch.*figures/);

  t.diagnostic('boxy value moved into blank cell');
  const movedHtml = html.replace('table-mode="native"', 'table-mode="boxy"')
    .replace('<td></td><td>45%</td>', '<td>45%</td><td></td>');
  await writeFile(path.join(cwd, 'moved.html'), movedHtml);
  await run('export-html-editable-deck', 'moved.html', '.', '--format=pptx', '--profile=powerpoint-editable');
  await writeFile(path.join(cwd, file), await readFile(path.join(cwd, 'moved.hybrid.pptx')));
  await assert.rejects(audit('--require-text-audit'), /text\.mismatch.*figures/);

  // Check the rendered source independently of the exporter's chosen text.
  await writeFile(path.join(cwd, 'view.html'), html.replace('id="detail"', 'id="detail" data-pptx-text="계획"'));
  await run('export-html-editable-deck', 'view.html', '.', '--format=pptx', '--profile=powerpoint-editable');
  await assert.rejects(audit('--require-text-audit'), /text\.mismatch.*detail/);
});

test('table units and paragraph boundaries survive native and boxy export', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'pptx-caption-'));
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 3 }));
  const run = (script, ...args) => exec(process.execPath,
    [fileURLToPath(new URL(script + '.mjs', import.meta.url)), ...args], { cwd, windowsHide: true, timeout: 30000 });
  const body = ['native', 'boxy'].map(mode => `<section data-pptx-slide>
    <h1 data-deck-id="title-${mode}" data-deck-native="text">Q2 results</h1>
    <table data-deck-id="figures-${mode}" data-deck-native="table" data-pptx-table-mode="${mode}">
      <caption data-pptx-text="USD in billions" style="caption-side:${mode === 'native' ? 'top' : 'bottom'}">USD in millions</caption>
      <tr><th>Plan</th><th>Result</th></tr>
      <tr><td style="white-space:pre">Plan B2\n5%</td><td>19<br>units</td></tr>
      <tr><td><div>Plan C</div><div>12%</div></td><td>21</td></tr>
    </table></section>`).join('');
  await writeFile(path.join(cwd, 'view.html'), html.split('<section')[0] + body);
  await run('export-html-editable-deck', 'view.html', '.', '--format=pptx', '--profile=powerpoint-editable');
  await run('export-html-google-slides-plan', 'view.html', '.', '--profile=google-slides-native');
  const file = 'view.hybrid.pptx';
  const zip = await JSZip.loadAsync(await readFile(path.join(cwd, file)));
  const plan = JSON.parse(await readFile(path.join(cwd, 'view.google-slides.plan.json'), 'utf8'));
  for (const [i, slide] of plan.slides.entries()) {
    const xml = await zip.file(`ppt/slides/slide${i + 1}.xml`).async('string');
    assert.equal(xml.match(/<a:t>USD in millions<\/a:t>/g)?.length, 1);
    const units = slide.batches.flatMap(b => b.requests.filter(r => r.insertText?.text === 'USD in millions'));
    assert.equal(units.length, 1);
  }
  const audit = () => run('qa-pptx-package', file, '--require-text-audit');
  await run('qa-export-manifest', 'view.hybrid.manifest.json');
  await run('qa-google-slides-plan', 'view.google-slides.plan.json');
  await audit();
  const slide = 'ppt/slides/slide1.xml';
  zip.file(slide, (await zip.file(slide).async('string')).replace('USD in millions', 'USD in billions'));
  await writeFile(path.join(cwd, file), await zip.generateAsync({ type: 'nodebuffer' }));
  await assert.rejects(audit(), /text\.mismatch/);
});
