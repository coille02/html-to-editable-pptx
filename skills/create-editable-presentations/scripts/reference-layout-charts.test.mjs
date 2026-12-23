import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { readNativeEvidence } from './native-evidence.mjs';
import { renderReference } from './reference-layouts.mjs';
import { canChart, monthlyTrend, renderBars } from './reference-layout-charts.mjs';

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

const monthly = (labels, metric = 'Latency', values = ['18.0 ms','13.0 ms','24.0 ms','17.0 ms']) => ({
  kind: 'table', label: 'Service', title: 'Measured performance', note: 'All regions',
  rows: [['Month', metric], ...labels.map((l,i) => [l,values[i]])],
});

test('Only consecutive observed months in source order can use a line', () => {
  for (const labels of [['1월','2월','3월'], ['Apr','May','Jun','Jul'],
    ['November 2025','December 2025','January 2026'], ['2025년 11월','2025년 12월','2026년 1월'],
    ['2025-12','2026-01','2026-02']]) {
    const s = monthly(labels);
    assert.ok(monthlyTrend(s, 'en'));
    const [line] = specs(renderBars(s, 'en', {...api,trend:true}));
    assert.equal(line.type, 'line');
    assert.deepEqual(line.labels, labels);
    assert.deepEqual(line.series[0].values, [18,13,24,17].slice(0, labels.length));
    assert.equal(line.options.dataLabelFormatCode, '0.0" ms"');
    assert.equal(line.options.lineSmooth, false);
    assert.equal(line.markerColors[1], 'FFDD00');
    assert.equal(specs(renderBars(s, 'en', api))[0].type, 'bar');
  }
  for (const labels of [['1월','2월'], ['1월','2월','4월'], ['12월','1월','2월'],
    ['Nov','Oct','Sep'], ['Mar','Mar','Apr'], ['Jan','Feb','March estimate'], ['A','B','C']]) {
    assert.equal(monthlyTrend(monthly(labels), 'en'), false);
  }
  const s = monthly(['Jan','Feb','Mar']);
  for (const change of [{title:'Next forecast'}, {note:'예상 수치'}, {label:'목표'},
    {rows: [['Month','Projected rate'], ...s.rows.slice(1)]}]) {
    assert.equal(canChart({...s,...change}, 'en'), false);
  }
  assert.equal(monthlyTrend(monthly(['Jan','Feb','Mar'],'Version'), 'en'), false);
});

test('Event labels distinguish three observed stages and other comparisons follow the stated focus', () => {
  const plot = (s, options) => specs(renderBars(s, 'ko', {...api, accent:'CB4C41',...options}))[0];
  const incident = monthly(['평소','장애 시점','작업 분산 후'],'지연',['12초','86초','18초']);
  const bar = plot(incident, {trend:true});
  assert.equal(bar.type, 'bar');
  assert.equal(bar.options.valAxisMinVal, 0);
  assert.equal(bar.chartColors[1], 'CB4C41');
  assert.equal(new Set(bar.chartColors).size, 3);
  const counts = monthly(['1월','2월','3월'],'문의 건수',['8건','7건','9건']);
  const line = plot({...counts, title:'문의가 가장 적었던 달'}, {trend:true});
  assert.equal(line.markerColors[1], 'CB4C41');
  assert.equal(plot(counts).chartColors[2], 'CB4C41');
  const errors = monthly(['A','B','C'],'오류율',['3%','4%','2%']);
  assert.equal(plot(errors).chartColors[2], 'CB4C41');
  assert.equal(plot({...errors, title:'최대 오류율'}).chartColors[1], 'CB4C41');
  assert.equal(plot(monthly(['A','B','C'],'Rate',['3%','3%','3%'])).chartColors.includes('CB4C41'), false);
});

test('Native mixed export retains the selected point, labels, precision and workbook values', async t => {
  const root = await mkdtemp(join(tmpdir(), 'monthly-trend-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const latency = monthly(['Jan','Feb','Mar','Apr']);
  const {html, plan} = await renderReference({lang:'en', source:'Operations desk', slides:[
    {...latency, layout:'bar-comparison', title:'Manual columns'},
    latency,
    {...monthly(['Jan','Feb','Mar'],'Cases',['11건','12건','15건']), title:'Case counts'}
  ]});
  assert.deepEqual(plan.slides.map(p => p.bodySignals), [['user-layout'],['monthly-trend'],['monthly-trend']]);
  const path = join(root,'deck.html');
  await writeFile(path, html);
  await promisify(execFile)(process.execPath, [
    fileURLToPath(new URL('./export-html-editable-deck.mjs',import.meta.url)),
    path, root, '--format=pptx', '--profile=powerpoint-editable',
  ]);
  const file = join(root,'deck.hybrid.pptx');
  const zip = await JSZip.loadAsync(await readFile(file));
  const xml = i => zip.file('ppt/charts/chart' + i + '.xml').async('string');
  assert.match(await xml(1), /<c:barChart>/);
  const line = await xml(2);
  assert.match(line, /<c:lineChart><c:grouping val="standard"/);
  assert.match(line, /<c:dPt><c:idx val="1"\/><c:marker><c:symbol val="diamond"/);
  assert.match(line, /<c:smooth val="0"/);
  const [, second, third] = await readNativeEvidence(file);
  assert.deepEqual(second.charts, [{labels:['Jan','Feb','Mar','Apr'],series:[{name:'Latency',values:[18,13,24,17]}],
    percent:false,unit:'ms',decimalPlaces:1}]);
  assert.equal(third.charts[0].unit, '건');
});

test('Month labels do not make incompatible observations or identifiers into a metric', async () => {
  const data = monthly(['Jan','Feb','Mar'], 'Case count', ['411','378','422']);
  const excluded = [
    {...data, note:'Different cohorts. Numbers are not comparable across months.'},
    {...data, title:'Service registry', rows:[['Month','Account number'], ...data.rows.slice(1)]},
    {...data, title:'Reference list', note:'Identifiers only'},
    {...data, title:'월별 집계', note:'월별 수치 비교 불가'},
    {...data, title:'고객 목록', rows:[['월','고객 번호'],...data.rows.slice(1)]}
  ];
  for (const s of excluded) assert.equal(canChart(s,'en'), false);
  const {html} = await renderReference({lang:'en', source:'Operations', slides:excluded.slice(0,3)});
  assert.equal(html.match(/data-deck-native="table"/g).length, 3);
  assert.ok(!html.includes('data-pptx-chart='));
  const counts = {...monthly(['1월','2월','3월'],'접수 건수',['10건','12건','15건']),
    note:'방문자 수 자료가 없어 방문자당 접수율 비교 불가'};
  assert.equal(monthlyTrend(counts,'ko'), true);
  assert.equal(monthlyTrend({...counts,note:'방문자당 접수율 비교는 불가'},'ko'), true);
  for (const note of ['접수 건수 비교 불가','해당 기간 집계 기준 변경으로 건수와 비율 비교는 불가',
    '해당 기간 집계 기준이 달라 건수 및 비율 비교 불가','기준이 달라 직접 비교도 불가합니다.',
    '월별 집계 기준이 다릅니다.','집계 기준이 바뀌었습니다.'])
    assert.equal(monthlyTrend({...counts,note},'ko'),false,note);
  for (const note of ['집계 기준 변경은 없습니다.', '측정 기준이 변경되지 않았습니다.'])
    assert.equal(monthlyTrend({...counts,note},'ko'),true,note);
});

test('Korean case particles must not connect incomparable months', async () => {
  const data = monthly(['1월','2월','3월'],'오류율',['8%','7%','9%']);
  const notes = ['월별로 분모가 달라 직접 비교가 불가능합니다.', '월별로 분모가 달라 직접 비교는 불가능합니다.',
    '3월부터 집계 기준을 변경했습니다.', '집계 기준 동일'];
  const slides = notes.map((note,i)=>({...data,title:'월별 오류율 '+(i+1),note}));
  const {html} = await renderReference({lang:'ko',source:'운영 기록',slides});
  const pages = [...html.matchAll(/<section [\s\S]*?<\/section>/g)].map(m=>m[0]);
  assert.deepEqual(pages.map(p=>p.includes('data-deck-native="table"')), [true,true,true,false]);
  assert.deepEqual(specs(html).map(c=>c.type), ['line']);
  assert.equal(canChart({...pair,note:'측정 기준을 변경했습니다.'},'ko'),false);
  assert.ok(monthlyTrend({...data,note:'집계 기준을 변경하지 않았습니다.'},'ko'));
});

test('LibreOffice mode preserves both axes and units in an editable table, including explicit comparisons', async()=>{
  const slides=[{...pair,title:'월별 변동',label:'지난달과 이번 달',note:'문의 건수와 오류 비율'},
    {...pair,layout:'bar-comparison',title:'발표 건수',label:'발표 자료',note:'두 달의 집계'}];
  const brief={lang:'ko',source:'월별 보고',slides};
  const original=structuredClone(brief);
  const {plan,html}=await renderReference(brief,{officeCompat:'libreoffice'});
  assert.equal(plan.officeCompat,'libreoffice');
  assert.ok(plan.slides.every(p=>p.replacedChart==='bar-comparison' && p.layout==='number-table'));
  assert.equal(specs(html).length,0);
  assert.equal((html.match(/<table\b/g)||[]).length,2);
  for(const label of pair.rows.flat()) assert.ok(html.includes(label),label);
  assert.deepEqual(brief,original);
  await assert.rejects(renderReference(brief,{officeCompat:'unknown'}),/office-compat/);
});
