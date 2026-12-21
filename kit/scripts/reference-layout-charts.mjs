import { compareRows, projectedColumn } from './brief-validation.mjs';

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

// A native category axis spaces points evenly. Require consecutive months
// in source order, with explicit years when crossing December.
const months = 'january february march april may june july august september october november december'.split(' ');
function monthNumber(label) {
  const text = label.trim().toLowerCase();
  const ko = /^(?:(\d{4})년\s*)?(0?[1-9]|1[0-2])월$/.exec(text);
  const iso = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text);
  if (ko || iso) {
    const [, year, month] = ko || iso;
    return Number(year ?? 0) * 12 + Number(month);
  }
  const en = /^([a-z]+)\.?(?:\s+(\d{4}))?$/.exec(text);
  if (!en) return NaN;
  const index = months.findIndex(m => en[1] === m || en[1] === m.slice(0,3));
  return index < 0 ? NaN : Number(en[2] ?? 0) * 12 + index + 1;
}

export function monthlyTrend(s, lang) {
  if (s?.compare || !canChart(s, lang) || s.rows.length < 4) return false;
  const periods = s.rows.slice(1).map(row => monthNumber(row[0]));
  return periods.every((m,i) => m === periods[0] + i);
}

function incidentStages(labels) {
  // A staged incident is an event, not a performance ranking. Distinguish
  // the last measurement without implying that the baseline was restored.
  return labels.length === 3 &&
      /평소|정상|기준|[사직]전|장애 전|\b(?:normal|baseline|before)\b/i.test(labels[0]) &&
      /장애|피크|사고|발생|\b(?:incident|outage|peak|during)\b/i.test(labels[1]) &&
      /이후|후$|복구|회복|\b(?:after|recovery|post|restored)\b/i.test(labels[2]);
}

function pointColors({labels, values, name, change}, title, highlight) {
  if (change !== undefined) return ['454B54', highlight];
  if (incidentStages(labels)) return ['72869A', highlight, '233951'];
  const min = Math.min(...values), max = Math.max(...values);
  const peak = /최고|최대|최다|가장\s*(?:높|많|길|크|큰)|피크|\b(?:maximum|highest|peak|most|longest|largest)\b/i.test(title);
  const low = /최저|최소|가장\s*(?:낮|적|짧|작)|\b(?:minimum|lowest|fewest|shortest|smallest|least)\b/i.test(title);
  const lower = /지연|소요 시간|응답 시간|대기 시간|오류|실패|누락|불량|비용|\b(?:latency|delays?|response time|wait time|errors?|failures?|defects?|costs?|downtime)\b/i.test(name);
  const focus = (low || (!peak && lower)) ? min : max;
  return values.map(v => min !== max && v === focus ? highlight : '667480');
}

// Gate both automatic routes. For example, "Account number" contains
// "count" but is an identifier, even with three consecutive month labels.
const identifier = /식별자|번호|코드|버전|아이디|\b(?:ids?|identifiers?|code|serial|version|rank)\b|\b(?:account|customer|employee|order|invoice|ticket|phone|reference|case)\s*(?:numbers?|no\.?|#)$/i;
const incomparable = /비교[가는를도]?\s*(?:불가|안\s*됩|할\s*수\s*없|하지\s*마)|(?:집계|산정|측정|수집)\s*기준[이은을]?\s*(?:다름|다릅|달라|바뀌|변경(?!\s*(?:(?:하지|되지)\s*않|[은이]?\s*없)))|\b(?:not (?:directly )?comparable|non[- ]?comparable|incomparable|(?:cannot|can't|do not|should not) (?:be compared|compare)|different (?:cohorts|populations|denominators))\b/i;

export function comparisonBlocked(s, headers, rows) {
  const context = [s.title, s.label, s.note, ...headers].filter(Boolean);
  const isCount = !s.compare && rows.every(([,value]) => /(?:건|개|명|대|회)$/.test(value));
  return context.some(text => text.normalize('NFKC').split(/[.!?。\n]/).some(clause => {
    if (/식별자\s*(?:전용|만)|\b(?:ids?|identifiers?) only\b/i.test(clause)) return true;
    // A count can still be compared when the missing denominator only
    // precludes calculating a separate per-unit rate.
    const scoped = isCount ? clause.replace(/(?<!해)당\s*[가-힣]+[율률]\s*비교/g, '') : clause;
    return incomparable.test(scoped);
  }));
}

function seriesSpec(name, labels, raw, change) {
  if (identifier.test(name.normalize('NFKC').trim())) return null;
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
  };
}

function chartData(s, lang) {
  if (s?.kind !== 'table' || !Array.isArray(s.rows) || s.rows.length < 3 || s.rows.length > 6) return null;
  const [headers, ...rows] = s.rows;
  if (!s.rows.every(r => Array.isArray(r) && r.length === (s.compare ? 3 : 2))) return null;
  if (!fits(headers[0], s.compare ? 7 : 18) || comparisonBlocked(s, headers, rows)) return null;
  const context = [s.title, s.label, s.note, ...headers, ...rows.map(row => row[0])].filter(Boolean);
  if (context.some(t => projectedColumn(t) ||
    /예측|예정|가정|미측정|한도|상한|하한|\b(?:expected|predicted|hypothetical|threshold|SLO|SLA)\b/i.test(t))) return null;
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

function nativeChart(item, id, left, width, height, { attrs, escape, accent: markerAccent = accent }) {
  const { name, labels, values, colors, format, raw } = item;
  const { trend, stages } = item;
  const ceiling = Math.max(...values) * (trend ? 1.36 : 1.3);
  const roomy = trend && raw.every(v => fits(v, width / labels.length / 40));
  const sizes = stages ? [19, 27] : roomy ? [18, 24] : [16, 20];
  const gap = stages ? 112 : 78;
  const spec = {
    type: trend ? 'line' : 'bar', labels, series: [{ name, values }],
    chartColors: trend ? ['40566B'] : colors,
    ...(trend && { markerColors: colors, markerAccent }),
    showValue: true, showLegend: false,
    options: {
      ...(trend ? { lineSize: 3, lineSmooth: false, lineDataSymbol: 'circle', lineDataSymbolSize: 12,
        lineDataSymbolLineSize: 2, lineDataSymbolLineColor: 'FFFFFF' } :
        { barDir: 'col', barGrouping: 'clustered', varyColors: true, barGapWidthPct: gap }),
      showTitle: false, showBorder: false, showCatName: false, showCatAxisLabel: true,
      showCatAxisTitle: false, showValAxisTitle: false, showCatAxisLine: true,
      catAxisLineColor: 'BCC6D6', catAxisMajorTickMark: 'none', catAxisMinorTickMark: 'none',
      catAxisLabelFontFace: font, catAxisLabelFontSize: sizes[0], catAxisLabelFontBold: true, catAxisLabelColor: ink,
      valAxisMinVal: 0, valAxisMaxVal: ceiling, valAxisHidden: true,
      valAxisLabelFontFace: font, valGridLine: { style: 'none' },
      dataLabelPosition: trend ? 't' : 'outEnd', dataLabelColor: ink, dataLabelFormatCode: format,
      dataLabelFontBold: true, dataLabelFontFace: font, dataLabelFontSize: sizes[1],
    },
  };
  // The HTML preview is entirely inside the one native chart. The exporter
  // replaces it with a chart whose numbers remain linked to an embedded XLSX.
  const slot = width / labels.length;
  const baseline = 40;
  const heights = values.map(v => Math.round(v / ceiling * (height - baseline)));
  const points = heights.map((h,i) => [(i + .5) * slot, height - baseline - h]);
  const line = trend ? '<svg width="' + width + '" height="' + height + '" style="position:absolute">' +
    '<polyline points="' + points.join(' ') + '" fill="none" stroke="#40566B" stroke-width="4"/>' +
    points.map(([x,y],i) => {
      const mark = colors[i] === markerAccent ? '<rect x="-12" y="-12" width="24" height="24" transform="rotate(45)"' :
        '<circle r="8"';
      return '<g transform="translate(' + x + ' ' + y + ')">' + mark + ' fill="#' + colors[i] +
        '" stroke="white" stroke-width="3"/></g>';
    }).join('') + '</svg>' : '';
  const barWidth = slot * 100 / (100 + gap);
  const columns = labels.map((label, i) => {
    const h = heights[i];
    const lane = 'position:absolute;text-align:center;white-space:nowrap;font-weight:700;left:' +
      (i * slot) + 'px;width:' + slot + 'px;';
    const bar = trend ? '' : '<div style="position:absolute;background:#' + colors[i] + ';bottom:' + baseline +
      'px;left:' + (points[i][0] - barWidth/2) + 'px;width:' + barWidth + 'px;height:' + h + 'px"></div>';
    return bar + '<span class="chart-label" style="' + lane + 'bottom:' + (baseline + h + (trend ? 20 : 4)) +
      'px;font-size:' + Math.round(sizes[1]*4/3) + 'px">' + escape(raw[i]) + '</span>' +
      '<span class="axis-label" style="' + lane + 'bottom:0;font-size:' + Math.round(sizes[0]*4/3) + 'px">' +
      escape(label) + '</span>';
  }).join('');
  return '<div class="chart" ' + attrs(id, 'chart') +
    ' data-qa-native-container-ok="true" data-pptx-preview-native="true" data-pptx-chart="' +
    escape(JSON.stringify(spec)) + '" style="position:absolute;left:' + left + 'px;top:55px;width:' +
    width + 'px;height:' + height + 'px;line-height:1.25;color:#' + ink + '">' +
    '<div style="position:absolute;bottom:38px;left:0;width:100%;height:2px;background:#bcc6d6"></div>' +
    line + columns + '</div>';
}

export function renderBars(s, lang, api) {
  const data = chartData(s, lang);
  if (!data?.charts.every(Boolean)) {
    throw Error('bar-comparison needs two observed rows with compare:true, or 2–5 categories in two columns. ' +
      'Use short distinct labels and positive comparable values with consistent units and precision. ' +
      'For zeros, qualifiers or extreme ratios, choose number-table.');
  }
  const { text, shape } = api;
  for (const item of data.charts) {
    item.colors = pointColors(item, s.title, api.accent || accent);
    item.trend = api.trend && monthlyTrend(s, lang);
    item.stages = incidentStages(item.labels) && item.raw.every(v => fits(v, 8)) && item.labels.every(v => fits(v, 11));
  }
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
