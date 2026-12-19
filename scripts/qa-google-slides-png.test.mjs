import assert from 'node:assert/strict';
import test from 'node:test';
import { countPngAlpha } from '../skills/create-editable-presentations/scripts/qa-google-slides-plan.mjs';

function rgbaRow(filter, deltas) {
  return [filter, ...deltas.flatMap((delta) => [11, 53, 207, delta])];
}

test('RGBA scanlines count alpha after None, Sub, Up, Average and Paeth filtering', () => {
  const rows = [
    rgbaRow(0, [0, 40, 255, 127, 0, 255, 128, 99]),
    rgbaRow(1, [255, 1, 40, 215, 1, 100, 155, 1]),
    rgbaRow(2, [0, 20, 220, 0, 0, 155, 129, 0]),
    rgbaRow(3, [129, 245, 126, 101, 205, 1, 192, 255]),
    rgbaRow(4, [255, 1, 255, 0, 1, 255, 0, 1]),
  ];
  // Cumulative counts isolate each filter and exercise dependencies across rows.
  const expected = [[2, 4, 2], [5, 6, 5], [7, 9, 8], [10, 10, 12], [13, 11, 16]];
  for (const [filter, [transparent, partial, opaque]] of expected.entries()) {
    const raw = Buffer.from(rows.slice(0, filter + 1).flat());
    assert.deepEqual(countPngAlpha(raw, 8, filter + 1, true), { transparent, partial, opaque });
  }
});

test('Paeth can choose the original upper-left value after the row is overwritten', () => {
  const raw = Buffer.from([...rgbaRow(0, [100, 150]), ...rgbaRow(4, [206, 155])]);
  assert.deepEqual(countPngAlpha(raw, 2, 2, true), { transparent: 0, partial: 3, opaque: 1 });
});

test('RGB scanlines stay opaque and validate filters and byte lengths just like RGBA', () => {
  const rgb = Buffer.from([0, 1, 2, 3, 4].flatMap((filter) => [filter, 0, 64, 255]));
  assert.deepEqual(countPngAlpha(rgb, 1, 5, false), { transparent: 0, partial: 0, opaque: 5 });
  for (const hasAlpha of [false, true]) {
    const rowSize = hasAlpha ? 5 : 4;
    const raw = Buffer.alloc(rowSize * 2);
    raw[rowSize] = 5;
    assert.throws(() => countPngAlpha(raw, 1, 2, hasAlpha), /unsupported PNG filter 5/);
    assert.throws(() => countPngAlpha(raw.subarray(1), 1, 2, hasAlpha), /unexpected PNG scanline length/);
  }
});
