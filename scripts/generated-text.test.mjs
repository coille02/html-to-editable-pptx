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
const header = `<!doctype html><meta charset="utf-8"><style>
  @page {size:1280px 720px;margin:0}
  * {margin:0;box-sizing:border-box}
  section {width:1280px;height:720px;padding:64px;font:28px/1.5 Arial}
  .negative::before {content:"−"}
  .sign {color:transparent}
  .sign::before {content:"−";color:red}
  .gradient {background:linear-gradient(red,blue);background-clip:text;color:transparent}
  .rate::after {content:attr(data-unit)}
  .goal::before {content:"Target: "}
  .secret::after {content:"old"; opacity:0}
  .masked::before {content:"Draft"; color:rgba(30,40,50,0)}
  .cut::after {content:"Secret";display:inline-block;clip-path:inset(50%)}
  .zero::before {content:"−";font-size:0}
  .empty::before {content:"Draft";display:inline-block;width:0;overflow:hidden}
  .inset::after {content:"Draft";display:inline-block;clip-path:inset(24px)}
  .unit {text-transform:uppercase}
  .unit::after {content:" m";text-transform:none}
  .scaled {display:inline-block;font:40px/3 Arial;transform:scale(.6);clip-path:inset(37px 0)}
  .marker::before {content:""; background:#999}
  .number::before {content:counter(list-item)}
  [data-pptx-line] {display:block}
</style><section data-pptx-slide>`;

async function fixture(t, body) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'generated-text-'));
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 3 }));
  await writeFile(path.join(cwd, 'view.html'), header + body + '</section>');
  const run = (script, ...args) => exec(process.execPath,
    [fileURLToPath(new URL(script + '.mjs', import.meta.url)), ...args], { cwd, windowsHide: true, timeout: 30000 });
  return { run, read: name => readFile(path.join(cwd, name)) };
}

test('visible CSS signs, labels and units are editable once in both formats', async (t) => {
  const { run, read } = await fixture(t, `
    <h1 class="negative" data-deck-native="text" data-deck-id="amount">12%</h1>
    <p data-deck-native="text" data-deck-id="delta">Margin <span class="sign"></span>12%</p>
    <p data-deck-native="text" data-deck-id="sales">Sales $17M<span style="display:inline-block;clip-path:inset(24px)"> Internal estimate $40M</span></p>
    <p data-deck-native="text" data-deck-id="revenue">Revenue <span class="gradient"><b>$19M</b></span></p>
    <p data-deck-native="text" data-deck-id="length" class="unit">Length 50</p>
    <p data-deck-native="text" data-deck-id="rate" class="empty inset"><span class="zero">12%</span></p>
    <p data-deck-native="text" data-deck-id="scale">Remainder <span class="scaled">77%</span></p>
    <p class="goal" data-deck-native="text" data-deck-id="target">Conversion <span class="rate" data-unit="%">13</span></p>
    <p class="marker" data-deck-native="text" data-deck-id="lines" data-pptx-text-mode="lines">
      <span class="negative secret" data-pptx-line>3%p</span></p>
    <table data-deck-id="table" data-deck-native="table" data-pptx-table-mode="native">
      <tr><th class="masked cut">Change</th></tr><tr><td class="negative">10%</td></tr></table>`);
  await run('qa-html-deck', 'view.html', '--strict');
  await run('export-html-editable-deck', 'view.html', '.', '--profile=powerpoint-editable', '--format=pptx');
  await run('qa-pptx-package', 'view.hybrid.pptx', '--require-text-audit');
  await run('export-html-google-slides-plan', 'view.html', '.', '--profile=google-slides-native');
  await run('qa-google-slides-plan', 'view.google-slides.plan.json');
  const zip = await JSZip.loadAsync(await read('view.hybrid.pptx'));
  const xml = await zip.file('ppt/slides/slide1.xml').async('string');
  const pptx = Array.from(xml.matchAll(/<a:t>(.*?)<\/a:t>/g), m => m[1]);
  const plan = JSON.parse(await read('view.google-slides.plan.json'));
  const slides = plan.slides[0].batches.flatMap(b => b.requests.map(r => r.insertText?.text)).filter(Boolean);
  const expected = ['−12%', 'Margin −12%', 'Sales $17M', 'Revenue $19M', 'Target: Conversion 13%', '−3%p', 'Change', '−10%',
    'LENGTH 50 m', '12%', 'Remainder 77%'].sort();
  assert.deepEqual([pptx.sort(), slides.sort()], [expected, expected]);
});

test('generated content that cannot be read is diagnosed before an editable export drops it', async t => {
  const { run } = await fixture(t, '<h1 class="number" data-deck-id="step" data-deck-native="text">Review</h1>');
  for (const [script, ...args] of [
    ['qa-html-deck', '--strict'],
    ['export-html-editable-deck', '.', '--format=pptx', '--profile=powerpoint-editable'],
    ['export-html-google-slides-plan', '.', '--profile=google-slides-native'],
  ]) await assert.rejects(run(script, 'view.html', ...args), /generated-text.*step/);
});
