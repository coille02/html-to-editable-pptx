import { compareRows, projectedColumn } from './brief-validation.mjs';
import { improvement } from './visualize-palette.mjs';

const font = 'Noto Sans CJK KR';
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

function pointColors({labels, values, name, change}, title, highlight, palette) {
  if (change !== undefined) return [palette?.comparison ?? '454B54', highlight];
  if (incidentStages(labels)) return [palette?.neutral ?? '72869A', highlight, palette?.caption ?? '233951'];
  const min = Math.min(...values), max = Math.max(...values);
  const peak = /최고|최대|최다|가장\s*(?:높|많|길|크|큰)|피크|\b(?:maximum|highest|peak|most|longest|largest)\b/i.test(title);
  const low = /최저|최소|가장\s*(?:낮|적|짧|작)|\b(?:minimum|lowest|fewest|shortest|smallest|least)\b/i.test(title);
  const lower = /지연|소요 시간|응답 시간|대기 시간|오류|실패|누락|불량|비용|\b(?:latency|delays?|response time|wait time|errors?|failures?|defects?|costs?|downtime)\b/i.test(name);
  const focus = (low || (!peak && lower)) ? min : max;
  return values.map(v => min !== max && v === focus ? highlight : palette?.neutral ?? '667480');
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

function nativeChart(item, id, left, width, height, { attrs, escape, accent: markerAccent = accent, chart }) {
  const ink = chart?.value ?? '1D1F23';
  const axis = chart?.rule ?? 'BCC6D6';
  const lineColor = chart?.line ?? '40566B';
  const { name, labels, values, colors, format, raw } = item;
  const { trend, stages } = item;
  const ceiling = Math.max(...values) * (trend ? 1.36 : 1.3);
  const roomy = trend && raw.every(v => fits(v, width / labels.length / 40));
  const shortLabels = item.price || labels.every(v => fits(v, width / labels.length / 36));
  const sizes = stages ? [19, 27] : roomy ? [18, 24] : [shortLabels ? 18 : 16, 20];
  const gap = stages ? 112 : 78;
  const spec = {
    type: trend ? 'line' : 'bar', labels, series: [{ name, values }],
    ...(item.price && {singleLineValues:true}),
    chartColors: trend ? [lineColor] : colors,
    ...(trend && { markerColors: colors, markerAccent }),
    showValue: true, showLegend: false,
    options: {
      ...(trend ? { lineSize: 3, lineSmooth: false, lineDataSymbol: 'circle', lineDataSymbolSize: 12,
        lineDataSymbolLineSize: 2, lineDataSymbolLineColor: 'FFFFFF' } :
        { barDir: 'col', barGrouping: 'clustered', varyColors: true, barGapWidthPct: gap }),
      showTitle: false, showBorder: false, showCatName: false, showCatAxisLabel: true,
      showCatAxisTitle: false, showValAxisTitle: false, showCatAxisLine: true,
      catAxisLineColor: axis, catAxisMajorTickMark: 'none', catAxisMinorTickMark: 'none',
      catAxisLabelFontFace: font, catAxisLabelFontSize: sizes[0], catAxisLabelFontBold: true, catAxisLabelColor: chart?.caption ?? ink,
      valAxisMinVal: 0, valAxisMaxVal: ceiling, valAxisHidden: true,
      ...(chart && {valAxisLabelColor:chart.caption}),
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
    '<polyline points="' + points.join(' ') + '" fill="none" stroke="#' + lineColor + '" stroke-width="4"/>' +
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
    '<div style="position:absolute;bottom:38px;left:0;width:100%;height:2px;background:#' + axis.toLowerCase() + '"></div>' +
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
    item.colors = pointColors(item, s.title, api.accent || accent, api.chart);
    item.trend = api.trend && monthlyTrend(s, lang);
    item.stages = incidentStages(item.labels) && item.raw.every(v => fits(v, 8)) && item.labels.every(v => fits(v, 11));
  }
  const pair = data.charts.length === 2;
  const width = pair ? 536 : 1104;
  const gains = data.charts.map(c => pair && api.chart && improvement(c.name,c.change));
  const divider = pair ? shape('chart-divider', 'chart-divider',
    'top:8px;left:575px;width:2px;height:359px;background:#' + (api.chart?.rule ?? 'e5e9f0'), 'line') : '';
  return divider + data.charts.map((item, i) => {
    const left = pair ? i * 616 : 24;
    const id = 'plot-' + (i + 1);
    const style = 'position:absolute;text-align:center;left:' + left + 'px;width:' + width + 'px;';
    return text(id + '-name', 'plot-name', data.field + '  ·  ' + item.name, 1,
      style + 'top:0;font-weight:700;font-size:26px') +
      nativeChart(item, id, left, width, pair ? 248 : 310, api) +
      (pair ? text(id + '-change', gains[i] ? 'plot-change improved' : 'plot-change', data.change + '  ' + item.change, 1,
        style + 'top:329px;font-size:24px;font-weight:700') : '');
  }).join('');
}

// Price alternatives are scenarios, not a time series. A projected saving in
// the title is valid here, but each alternative must have an explicit price.
// Never infer an aggregate from detail rows or a unit from the title.
// Price terms form an allowlist. The minimum is meaningful for a quoted
// cost, but not for a discount, a change from budget, or a unit rate.
const costMetric = /^(?:(?:초기|구매|구축|도입|장비|신규|총)\s*)*(?:비용|투자비?|투자액|견적(?:가|액)?|도입가|가격|구입가|구매가|요금|총액)$|^(?:(?:initial|purchase|installation|setup|total)\s+)*(?:costs?|prices?|investment|tco|quotes?)$/i;
const totalCost = /^(?:\d+\s*년(?:간)?\s*)?(?:총\s*(?:소유\s*)?(?:비용|원가|투자비|액)|비용\s*합계)$|^(?:\d+[- ]years?\s+)?(?:total\s+costs?(?: of ownership)?|tco)$/i;
const alternatives = /구매\s*조건|도입\s*방식|대안|선택지|시나리오|구축\s*방식|공급사|업체|비교안|\b(?:alternative|option|vendor|scenario|supplier)s?\b/i;

// Keep named options with a dated quote (e.g. "2025년 정가"), but never
// promote a period, accounting status or before/after pair into an option.
function priceAxis(v) {
  const t = v.normalize('NFKC').trim();
  if (projectedColumn(t) || identifier.test(t) || Number.isFinite(monthNumber(t))) return false;
  if (/^(?:[\d\s./~–-]+(?:년|년간|년차|일)?|FY\s*\d+)$|\d\s*(?:분기|개월|월|주차)|\d{4}[-./]\d|상반기|하반기|지난해|올해|전년|금년|작년|(?:지난|이번)\s*달/i.test(t)) return false;
  if (/매월|연간|월간|월별|일별|연별|분기별|누계|누적|평균|예산|실적|실제|집행액|계획|한도|변경|(?:^|\s)[월연일]\s*(?:비용|단가|요금)|[전후]$/.test(t)) return false;
  return !/\b(?:Q[1-4]|[1-4]Q|quarter\w*|FY\d*|before|after|previous|current|prior|next|monthly|annual(?:ly)?|daily|per|year\w*|month\w*|budget\w*|actuals?|average|cumulative)\b/i.test(t);
}

function priceComparisonBlocked(text) {
  const t = text.normalize('NFKC').replace(/\s+/g,'');
  if (/비교(?:대상|가능|할수는?|하지|하면|해서는)?[를는가이]?(?:없|불가|금지|아니|아님|제외|안|않|말|마|부적절|곤란|어렵)/.test(t)) return true;
  if (/기준일?[이가은도]?(?:서로)?(?:다르|다른|달라|상이|다름|불일치|아님|아니|일치하지않)|다른(?:산정|과금|적용|비교|가격)?기준|포함여부가달/.test(t)) return true;
  return /\b(?:different (?:basis|bases|criteria|assumptions|scopes)|not (?:for |a )?comparison|not on the same basis|noncomparable)\b/i.test(text);
}

function priceFits(text, ems) {
  // Allow compact Latin product names on a half-width axis.
  if (/[\r\n\t]/.test(text)) return false;
  return Array.from(text).reduce((w,c)=>w+(c===' ' ? .25 : /[MWmw]/.test(c) ? 1 : /[a-z0-9.,]/.test(c) ? .6 :
    /[A-Z+]/.test(c) ? .76 : 1), 0) <= ems;
}

function priceSeries(name, labels, raw, width) {
  const amounts = raw.map(v => /^([0-9,.]+)( ?(?:(?:억|만) ?원|원))$/.exec(v));
  if (amounts.some(m => !m || m[2] !== amounts[0][2])) return;
  const numbers = amounts.map(m => m[1]);
  // Source verification resolves 12 significant digits. Preserve a longer
  // literal in a native table instead of comparing its rounded form.
  if (numbers.some(v => v.replace(/[,.]/g,'').replace(/^0+/, '').length > 12)) return;
  const data = numbers.map(quantity);
  const grouped = data.some(d => d?.grouped);
  if (data.some(d => !d || d.large && d.grouped !== grouped)) return;
  const values = data.map(d => d.value);
  if (Math.min(...values) / Math.max(...values) < .025) return;

  // One format must reproduce every displayed decimal, including significant
  // trailing zeroes: 0.0# can show 2.5 and 2.53 together, but not 2.50 and 2.5.
  const places = numbers.map(v => v.split('.')[1]?.length ?? 0);
  const min = Math.min(...places), max = Math.max(...places);
  if (min < max && (!min || numbers.some((v,i) => places[i] > min && v.endsWith('0')))) return;
  const decimals = max ? '.' + '0'.repeat(min) + '#'.repeat(max - min) : '';
  const format = (grouped ? '#,##0' : '0') + decimals + '"' + amounts[0][2] + '"';
  const slot = width / labels.length;
  if (!fits(name,width / 31) || !distinct(labels.map(l => l.toLowerCase())) ||
      labels.some(l => !priceFits(l, slot / 28)) || raw.some(v => !fits(v, slot / 31))) return;
  return {name, labels, raw, values, format, price:true};
}

function costData(s) {
  if (s?.kind !== 'table' || s.compare || !Array.isArray(s.rows) ||
      s.rows.length < 3 || s.rows.length > 6) return;
  const [headers, ...rows] = s.rows;
  if (![2,3].includes(headers?.length) || !s.rows.every(r =>
    Array.isArray(r) && r.length === headers.length && r.every(v => typeof v === 'string' && v.trim()))) return;
  if (comparisonBlocked(s, headers, rows)) return;
  const summary = headers.length === 3;
  const [name,...values] = rows.at(-1);
  const labels = summary ? headers.slice(1) : rows.map(row => row[0]);
  if (!labels.every(priceAxis)) return;
  if ([s.title, s.label, s.note, ...s.rows.flat()].filter(Boolean).some(priceComparisonBlocked)) return;
  if ([s.title,s.label,s.note,...headers,...rows.map(r=>r[0])].some(v =>
    /목표|한도|상한|하한|미측정|미정|측정\s*전|한계값|기준\s*(?:상이|다름)|비교\s*금지|\b(?:unknown|unmeasured|target|limit|threshold|ceiling|cap|floor)\b/i.test(v))) return;
  if (!summary) {
    if (!alternatives.test(headers[0]) || !costMetric.test(headers[1]) ||
        identifier.test(headers[1]) || !fits(headers[0]+headers[1],33) ||
        labels.some(v => /합계|총액|소계|\b(?:total|subtotal)\b/i.test(v) || totalCost.test(v))) return;
    const chart = priceSeries(headers[1],labels,rows.map(r => r[1]),1104);
    if (chart) return {layout:'cost-bars',chart,caption:headers.join('  ·  ')};
    return;
  }
  // Keep all qualifications (e.g. a warranty period) inside the native
  // detail table. Only the explicit final total moves to the chart.
  const detail = s.rows.slice(0,-1);
  if (!totalCost.test(name) || !distinct(rows.map(r=>r[0].toLowerCase())) ||
      rows.slice(0,-1).some(r => totalCost.test(r[0])) ||
      !rows.slice(0,-1).some(r => r.slice(1).every(v => /\d\s*(?:[억만]\s*)?원/.test(v))) ||
      labels.some(v => /금액|수량|단가|비율|가격|증감|차액|\b(?:amount|quantity|price|delta)\b/i.test(v)) ||
      detail.some(r=>r.some((v,i)=>!priceFits(v,[7.8,7.5,11][i])))) return;
  const chart = priceSeries(name,labels,values,420);
  if (chart) return {layout:'cost-summary',chart,caption:name,detail};
}

export function costLayout(s) {
  return costData(s)?.layout;
}

export function renderCosts(s, lang, api) {
  const data = costData(s);
  if (!data) throw Error('Cost charts require distinct alternatives and comparable, explicitly priced values. Use a table for irregular or qualified values.');
  const {chart,caption,detail} = data;
  const {attrs,text,escape} = api;
  const min = Math.min(...chart.values), max = Math.max(...chart.values);
  chart.colors = chart.values.map(v => v === min && min !== max ? api.accent || accent : api.chart?.comparison ?? '667480');
  const left = detail ? 732 : 24, width = detail ? 420 : 1104;
  const plot = text('plot-1-name','plot-name',caption,1,
    'position:absolute;text-align:center;top:0;left:'+left+'px;width:'+width+'px;font-weight:700;font-size:26px') +
    nativeChart(chart,'plot-1',left,width,310,api);
  if (!detail) return plot;
  const row = (cells, tag) => '<tr>' + cells.map((v,i) =>
    '<'+tag+(api.chart && tag==='th' && i && min!==max ?
      ' data-color-role="'+(chart.values[i-1]===min?'proposed':'previous')+'"' : '')+
    ' style="padding:7px 10px;font-size:24px;text-align:'+(i?'right':'left')+'">'+escape(v)+'</'+tag+'>').join('') + '</tr>';
  return '<table '+attrs('table','table')+' data-pptx-table-mode="native" data-pptx-preview-native="true" style="width:710px">'+
    '<colgroup><col style="width:30%"><col style="width:29%"><col style="width:41%"></colgroup>'+
    '<thead>'+row(detail[0],'th')+'</thead><tbody>'+detail.slice(1).map(r=>row(r,'td')).join('')+'</tbody></table>'+plot;
}
