import { compareRows } from './brief-validation.mjs';

const font = 'Noto Sans CJK KR';
const ink = '1D1F23';
const accent = 'FFDD00';

// A chart has a single number format per series. Do not strip qualifiers,
// coerce missing observations to zero or silently change stated precision.
function quantity(raw) {
  const match = /^((?:[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*|0)(?:\.(\d{1,6}))?)( ?)(%|명|개|건|회|대|초|분|시간|원|ms|s|h|MB|GB|TB)?$/.exec(raw);
  if (!match || raw !== raw.trim()) return null;
  const [, numeral, decimals = '', gap, unit = ''] = match;
  const plain = numeral.replaceAll(',', '');
  // Store percentages as fractions in the workbook and cache. Scaling by
  // exponent avoids an extra floating-point rounding step on values like 0.7%.
  const value = Number(plain + (unit === '%' ? 'e-2' : ''));
  if (!(value > 0) || !Number.isFinite(value) || plain.replace('.', '').length > 15) return null;
  const suffix = unit === '%' ? gap + '%' : unit ? '"' + gap + unit + '"' : '';
  const format = (decimals ? '.' + '0'.repeat(decimals.length) : '') + suffix;
  return { value, format, grouped: numeral.includes(','), large: Number(plain) >= 1000 };
}

function fits(text, ems) {
  if (typeof text !== 'string' || !text.trim() || /[\r\n\t]/.test(text)) return false;
  const width = Array.from(text).reduce((w, ch) => w + (/[\d a-z.,]/.test(ch) ? .60 : 1), 0);
  return width <= ems;
}

function distinct(labels) {
  return new Set(labels.map(s => s.trim().normalize('NFKC'))).size === labels.length;
}

function seriesSpec(name, labels, raw, change) {
  const data = raw.map(quantity);
  const grouped = data.some(x => x?.grouped);
  if (data.some(x => !x || x.format !== data[0].format || (x.large && x.grouped !== grouped))) return null;
  const values = data.map(x => x.value);
  if (Math.min(...values) / Math.max(...values) < .025) return null;
  const paired = change !== undefined;
  const slot = (paired ? 536 : 1104) / labels.length;
  if (!fits(name, paired ? 12 : 24) || !distinct(labels) ||
      labels.some(x => !fits(x, Math.min(15, slot / 28))) ||
      raw.some(x => !fits(x, Math.min(10, slot / 33))) || (paired && !fits(change, 17))) return null;
  return {
    name, labels, raw, change, values,
    format: (grouped ? '#,##0' : '0') + data[0].format,
    colors: paired ? ['454B54', accent] : values.map(v => v === Math.max(...values) ? accent : '667480'),
  };
}

function chartData(s, lang) {
  if (s?.kind !== 'table' || !Array.isArray(s.rows) || s.rows.length < 3 || s.rows.length > 6) return null;
  const [headers, ...rows] = s.rows;
  if (!s.rows.every(r => Array.isArray(r) && r.length === (s.compare ? 3 : 2))) return null;
  if (!fits(headers[0], s.compare ? 7 : 18)) return null;
  if (s.compare) {
    if (rows.length !== 2 || !distinct(rows.map(row => row[0]))) return null;
    const [head, ...compared] = compareRows(s.rows, lang);
    return { field: head[0], change: head[3],
      charts: compared.map(([name, a, b, delta]) => seriesSpec(name, headers.slice(1), [a, b], delta)) };
  }
  return { field: headers[0], charts: [seriesSpec(headers[1], rows.map(r => r[0]), rows.map(r => r[1]))] };
}

export function canChart(s, lang) {
  try {
    return chartData(s, lang)?.charts.every(Boolean) ?? false;
  } catch {
    // A projected column or an unsupported unit cannot be an observed pair.
    return false;
  }
}

function nativeChart(item, id, left, width, height, { attrs, escape }) {
  const { name, labels, values, colors, format, raw } = item;
  const ceiling = Math.max(...values) * 1.3;
  const spec = {
    type: 'bar', labels, series: [{ name, values }], chartColors: colors,
    showValue: true, showLegend: false,
    options: {
      barDir: 'col', barGrouping: 'clustered', varyColors: true, barGapWidthPct: 78,
      showTitle: false, showBorder: false, showCatName: false, showCatAxisLabel: true,
      showCatAxisTitle: false, showValAxisTitle: false, showCatAxisLine: true,
      catAxisLineColor: 'BCC6D6', catAxisMajorTickMark: 'none', catAxisMinorTickMark: 'none',
      catAxisLabelFontFace: font, catAxisLabelFontSize: 16, catAxisLabelFontBold: true, catAxisLabelColor: ink,
      valAxisMinVal: 0, valAxisMaxVal: ceiling, valAxisHidden: true,
      valAxisLabelFontFace: font, valGridLine: { style: 'none' },
      dataLabelPosition: 'outEnd', dataLabelColor: ink, dataLabelFormatCode: format,
      dataLabelFontBold: true, dataLabelFontFace: font, dataLabelFontSize: 20,
    },
  };
  // The HTML preview is entirely inside the one native chart. The exporter
  // replaces it with a chart whose numbers remain linked to an embedded XLSX.
  const slot = width / labels.length;
  const baseline = 40;
  const columns = labels.map((label, i) => {
    const h = Math.round(values[i] / ceiling * (height - baseline));
    const lane = 'position:absolute;text-align:center;white-space:nowrap;font-weight:700;left:' +
      (i * slot) + 'px;width:' + slot + 'px;';
    return '<div style="position:absolute;background:#' + colors[i] + ';bottom:' + baseline +
      'px;left:' + ((i + .22) * slot) + 'px;width:' + slot * .56 + 'px;height:' + h + 'px"></div>' +
      '<span class="chart-label" style="' + lane + 'bottom:' + (baseline + h + 4) +
      'px;font-size:27px">' + escape(raw[i]) + '</span>' +
      '<span class="axis-label" style="' + lane + 'bottom:0;font-size:22px">' + escape(label) + '</span>';
  }).join('');
  return '<div class="chart" ' + attrs(id, 'chart') +
    ' data-qa-native-container-ok="true" data-pptx-preview-native="true" data-pptx-chart="' +
    escape(JSON.stringify(spec)) + '" style="position:absolute;left:' + left + 'px;top:55px;width:' +
    width + 'px;height:' + height + 'px;line-height:1.25;color:#' + ink + '">' +
    '<div style="position:absolute;bottom:38px;left:0;width:100%;height:2px;background:#bcc6d6"></div>' +
    columns + '</div>';
}

export function renderBars(s, lang, api) {
  const data = chartData(s, lang);
  if (!data?.charts.every(Boolean)) {
    throw Error('bar-comparison needs two observed rows with compare:true, or 2–5 categories in two columns. ' +
      'Use short distinct labels and positive comparable values with consistent units and precision. ' +
      'For zeros, qualifiers or extreme ratios, choose number-table.');
  }
  const { text, shape } = api;
  const pair = data.charts.length === 2;
  const width = pair ? 536 : 1104;
  const divider = pair ? shape('chart-divider', 'chart-divider',
    'top:8px;left:575px;width:2px;height:359px;background:#e5e9f0', 'line') : '';
  return divider + data.charts.map((item, i) => {
    const left = pair ? i * 616 : 24;
    const id = 'plot-' + (i + 1);
    const style = 'position:absolute;text-align:center;left:' + left + 'px;width:' + width + 'px;';
    return text(id + '-name', 'plot-name', data.field + '  ·  ' + item.name, 1,
      style + 'top:0;font-weight:700;font-size:26px') +
      nativeChart(item, id, left, width, pair ? 248 : 310, api) +
      (pair ? text(id + '-change', 'plot-change', data.change + '  ' + item.change, 1,
        style + 'top:329px;font-size:23px;font-weight:700') : '');
  }).join('');
}
