import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { inspectGoogleSlidesPlan } from '../skills/create-editable-presentations/scripts/qa-google-slides-plan.mjs';

test('Slides QA rejects a text box repeating the cell under it, but allows the same caption elsewhere', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'table-duplicates-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const input = path.join(dir, 'table.html');
  await writeFile(input, `<!doctype html>
    <style>
      * { margin: 0; padding: 0 }
      section { position: relative; width: 1280px; height: 720px; font: 24px Arial }
      table { position: absolute; top: 100px; width: 900px; border-collapse: collapse; table-layout: fixed }
      tr { height: 80px }
      p { position: absolute; width: 160px; height: 40px; top: 40px; left: 500px }
    </style>
    <section data-pptx-slide>
      <p data-deck-native="text" data-deck-id="caption">Net revenue</p>
      <table data-deck-native="table" data-deck-id="results" data-pptx-table-mode="native">
        <colgroup><col style="width:700px"><col style="width:200px"></colgroup>
        <tr><td rowspan="2">Net revenue</td><td>Q1</td></tr>
        <tr><td>Q2</td></tr>
      </table>
    </section>
    <section data-pptx-slide>
      <p data-deck-native="text" data-deck-id="summary" style="top:200px">Net revenue</p>
    </section>`);
  const cli = fileURLToPath(new URL('export-html-google-slides-plan.mjs', import.meta.url));
  await promisify(execFile)(process.execPath, [cli, input, dir, '--page-width-pt=1280', '--page-height-pt=720',
    '--max-requests=5'], { cwd: dir, windowsHide: true, timeout: 30_000 });
  const planPath = path.join(dir, 'table.google-slides.plan.json');
  const { plan, errors } = await inspectGoogleSlidesPlan(planPath);
  assert.deepEqual(errors, []);
  const requests = plan.slides[0].batches.flatMap((batch) => batch.requests);
  const box = requests.find((r) => r.createShape?.shapeType === 'TEXT_BOX').createShape;
  const table = requests.find((r) => r.createTable).createTable;
  const { transform } = box.elementProperties;
  const check = async (x, y) => {
    Object.assign(transform, { translateX: x, translateY: y });
    await writeFile(planPath, JSON.stringify(plan));
    return (await inspectGoogleSlidesPlan(planPath)).errors;
  };
  assert.deepEqual(await check(720, 200), []);
  const expectDuplicate = async () => {
    const duplicateErrors = await check(500, 200);
    assert.ok(duplicateErrors.some((error) => error.includes(box.objectId) && error.includes(table.objectId)),
      `Expected QA to identify the duplicate text box and its table. Errors: ${JSON.stringify(duplicateErrors)}`);
  };
  await expectDuplicate();
  for (const target of [box, table]) {
    t.diagnostic(`split inserts in ${target === box ? 'text box' : 'table cell'}`);
    const match = (r) => r.insertText?.objectId === target.objectId && r.insertText.text === 'Net revenue';
    const batch = plan.slides[0].batches.find((b) => b.requests.some(match));
    const index = batch.requests.findIndex(match);
    const original = batch.requests[index];
    const prefix = { insertText: { ...original.insertText, text: 'Net ' } };
    const suffix = { insertText: { ...original.insertText, text: 'revenue', insertionIndex: target === box ? 4 : 0 } };
    batch.requests.splice(index, 1, ...(target === box ? [prefix, suffix] : [suffix, prefix]));
    try {
      await expectDuplicate();
    } finally {
      batch.requests.splice(index, 2, original);
    }
  }
});
