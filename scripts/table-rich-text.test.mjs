import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';

const modes = ['native', 'boxy'];
const html = `<!doctype html><meta charset="utf-8">
  <style>
    @page { size:1280px 720px; margin:0 }
    * { margin:0 }
    section { width:1280px; height:720px; font:24px/1.5 Arial }
    table { border-collapse:collapse }
    td { width:320px; height:64px; color:#222 }
  </style>
  ${modes.map(mode => `<section data-pptx-slide aria-label="${mode}">
    <table data-deck-id="pilot-${mode}" data-deck-native="table" data-pptx-table-mode="${mode}">
      <tr>
        <td rowspan="2" data-deck-native="text" data-deck-id="metric-${mode}">
          <span>수집 <b>지연</b></span><span hidden>숨김</span><i style="font-size:0">숨은 주석</i> 결과
        </td>
        <td>📊 17초 <span style="color:#c00000"><b>17초</b></span></td>
      </tr>
      <tr><td>누락률 <span style="opacity:0">비공개</span><strong style="color:#008000">0.3%</strong> 유지</td></tr>
      <tr><td colspan="2" style="font-weight:bold">일정<br><span style="font-weight:normal;text-transform:uppercase">may</span></td></tr>
      <tr><td colspan="2">A <b style="color:#c00000;user-select:none;text-transform:uppercase">new data</b></td></tr>
    </table>
  </section>`).join('')}`;

test('mixed emphasis belongs to the painted text in each editable table cell', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'table-rich-'));
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 3 }));
  const run = (script, ...args) => promisify(execFile)(process.execPath,
    [fileURLToPath(new URL(script + '.mjs', import.meta.url)), ...args], { cwd, windowsHide: true, timeout: 45000 });
  await writeFile(path.join(cwd, 'pilot.html'), html);
  await run('export-html-editable-deck', 'pilot.html', '.', '--format=pptx');
  await run('export-html-google-slides-plan', 'pilot.html', '.');
  await run('qa-pptx-package', 'pilot.hybrid.pptx', '--require-text-audit');
  await run('qa-google-slides-plan', 'pilot.google-slides.plan.json');
  const zip = await JSZip.loadAsync(await readFile(path.join(cwd, 'pilot.hybrid.pptx')));
  const plan = JSON.parse(await readFile(path.join(cwd, 'pilot.google-slides.plan.json'), 'utf8'));
  const expected = ['수집 지연 결과', '📊 17초 17초', '누락률 0.3% 유지', '일정\nMAY', 'A NEW DATA'];
  const highlights = ['지연', '17초', '0.3%', '일정', 'NEW DATA'];
  const colors = ['222222', 'C00000', '008000', '222222', 'C00000'];
  for (const [i, mode] of modes.entries()) {
    await t.test(mode, async () => {
      const xml = await zip.file(`ppt/slides/slide${i + 1}.xml`).async('string');
      const runs = Array.from(xml.matchAll(/<a:r>.*?<a:t>(.*?)<\/a:t><\/a:r>/gs));
      assert.equal(runs.map(r => r[1]).join(''), expected.join('').replace('\n', ''));
      const bold = runs.filter(r => r[1] && r[0].includes('b="1"'));
      assert.deepEqual(bold.map(r => r[1].trim()), highlights);
      bold.forEach((r, j) => assert.ok(r[0].includes(`<a:srgbClr val="${colors[j]}"`)));
      const requests = plan.slides[i].batches.flatMap(batch => batch.requests);
      const inserts = requests.map(r => r.insertText).filter(Boolean);
      assert.deepEqual(inserts.map(r => r.text), expected);
      const styled = requests.map(r => r.updateTextStyle).filter(r => r?.style.bold);
      assert.equal(styled.length, highlights.length);
      for (const [j, { objectId, cellLocation, textRange, style }] of styled.entries()) {
        assert.equal(objectId, inserts[j].objectId);
        assert.deepEqual(cellLocation, inserts[j].cellLocation);
        assert.equal(textRange.type, 'FIXED_RANGE');
        assert.equal(textRange.startIndex, expected[j].lastIndexOf(highlights[j]));
        assert.equal(expected[j].slice(textRange.startIndex, textRange.endIndex).trimEnd(), highlights[j]);
        const { red, green, blue } = style.foregroundColor.opaqueColor.rgbColor;
        assert.equal([red, green, blue].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('').toUpperCase(), colors[j]);
      }
    });
  }
});
