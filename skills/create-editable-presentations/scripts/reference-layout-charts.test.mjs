import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canChart, renderBars } from './reference-layout-charts.mjs';

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const api = {
  escape, text: (id, cls, value) => escape(value), shape: () => '',
  attrs: (id, type) => 'data-deck-native="' + type + '"',
};
function specs(html) {
  return Array.from(html.matchAll(/data-pptx-chart="([^"]+)"/g), ([, s]) =>
    JSON.parse(s.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&amp;', '&')));
}
const pair = {
  kind: 'table', compare: true,
  rows: [['지표', '지난달', '이번 달'], ['문의 건수', '970건', '1,230건'], ['오류 비율', '10.4%', '3.7%']],
};

test('Independent axes keep original units, category labels, exact percentages and computed changes', () => {
  assert.ok(canChart(pair, 'ko'));
  const html = renderBars(pair, 'ko', api);
  const [count, rate] = specs(html);
  assert.deepEqual(count.labels, ['지난달', '이번 달']);
  assert.deepEqual(count.series, [{ name: '문의 건수', values: [970, 1230] }]);
  assert.deepEqual(rate.series, [{ name: '오류 비율', values: [.104, .037] }]);
  assert.equal(count.options.dataLabelFormatCode, '#,##0"건"');
  assert.equal(rate.options.dataLabelFormatCode, '0.0%');
  assert.ok(count.options.valAxisMaxVal > 1230);
  assert.ok(rate.options.valAxisMaxVal < .2);
  for (const cell of pair.rows.flat()) assert.ok(html.includes(cell), cell);
  assert.ok(html.includes('+260건 (+26.8%)'));
  assert.ok(html.includes('−6.7%p'));
});

test('A category series escapes labels and retains precision in the workbook and slide', () => {
  const slide = {kind: 'table', rows: [['Type', 'A & B'], ['a"<b', '25.40 ms'], ['c', '24.07 ms']]};
  const html = renderBars(slide, 'en', api);
  const charts = specs(html);
  assert.equal(charts.length, 1);
  assert.ok(!html.includes('a"<b'));
  assert.deepEqual(charts[0].labels, ['a"<b', 'c']);
  assert.deepEqual(charts[0].series, [{name: 'A & B', values: [25.4, 24.07]}]);
  assert.equal(charts[0].options.dataLabelFormatCode, '0.00" ms"');
  assert.ok(html.includes('25.40 ms'));
});

test('Do not silently drop a row, change precision or strip a qualifier to fit a chart', () => {
  const more = { ...pair, rows: [...pair.rows, ['실패 건수', '32건', '8건']] };
  assert.equal(canChart(more, 'ko'), false);
  assert.throws(() => renderBars(more, 'ko', api), /number-table/);
  for (const initial of ['0%', '0.001%', '1%', '3.7% 이하', '3.7초', '-5.2%', '3.7%p', '03.7%']) {
    const unsafe = { ...pair, rows: [...pair.rows.slice(0, 2), ['비율', initial, '3.7%']] };
    assert.equal(canChart(unsafe, 'ko'), false, initial);
  }
  for (const [a, b] of [['12', '0002'], ['1,000', '1001'], ['1000000000000001', '1000000000000002']]) {
    assert.equal(canChart({ kind: 'table', rows: [['Type', 'Count'], ['A', a], ['B', b]] }, 'en'), false);
  }
});
