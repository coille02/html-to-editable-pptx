import { readFile } from 'node:fs/promises';
import { launchChromium } from './browser-options.mjs';
import { compareRows, validateBrief } from './brief-validation.mjs';
import { canChart, renderBars } from './reference-layout-charts.mjs';

// Keep the vocabulary usable without the example decks, artwork or network.
export const referenceLayouts = {
  'type-cover': ['lead'],
  'art-cover': ['lead'],
  'hero-stat': ['lead', 'metrics'],
  'paired-stat': ['metrics'],
  'evidence-pair': ['metrics', 'architecture', 'actions'],
  'cost-breakdown': ['metrics', 'table'],
  'number-table': ['table'],
  'comparison-table': ['table'],
  'decision-table': ['table'],
  'option-matrix': ['table'],
  'cost-comparison': ['table'],
  'monthly-schedule': ['table'],
  'bar-comparison': ['table'],
  'field-register': ['table', 'actions'],
  'grouped-register': ['table', 'actions'],
  'branch-path': ['architecture'],
  'scope-map': ['architecture'],
  'topology-map': ['architecture'],
  'ordered-flow': ['steps'],
  'worked-example': ['actions', 'steps'],
  'decision-split': ['actions'],
  'stop-go': ['actions'],
  'decision-tree': ['actions', 'architecture'],
  'readiness-checklist': ['actions'],
  'checklist': ['actions'],
  'editorial-index': ['actions'],
  'handoff-log': ['actions'],
};

const money = /비용|총액|도입가|가격|예산|견적|투자|원가|\b(costs?|budget|investment|price|tco)\b/i;
function alternatives(s, page, lang) {
  const label = s.label + ' ' + s.title;
  const n = s.items?.length;
  const has = pattern => pattern.test(label);
  const choices = [];
  if (s.kind === 'lead') {
    if (page > 1) choices.push('hero-stat');
    choices.push('type-cover', 'art-cover');
  } else if (s.kind === 'table') {
    const headers = s.rows[0].slice(1);
    if (s.compare) {
      if (canChart(s, lang)) choices.push('bar-comparison');
      choices.push('number-table');
    } else if (headers.length >= 2 && headers.every(v => /월$|^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(v))) {
      choices.push('monthly-schedule');
    } else if (has(money)) choices.push(headers.length >= 2 ? 'cost-comparison' : 'cost-breakdown');
    else if (s.rows[0].some(v => /다음 확인|조치|판단|조건|대응|\b(action|condition|response)\b/i.test(v))) choices.push('decision-table');
    else if (headers.length === 1 && /건수|수량|인원|횟수|비율|건\)|count|quantity|amount|frequency|rate/i.test(headers[0]) && canChart(s, lang)) choices.push('bar-comparison');
    else if (s.rows.slice(1).every(row => row.slice(1).every(v => /\d/.test(v)))) choices.push('number-table');
    else if (has(/대안|선택지|\boptions?\b/i) && headers.length >= 2) choices.push('option-matrix');
    choices.push('comparison-table');
  } else if (s.kind === 'architecture') {
    if (has(/토폴로지|복제|네트워크|topology|replica|network/i)) choices.push('topology-map');
    else if (has(/범위|대상|scope|boundary/i)) choices.push('scope-map');
    else if (has(/가설|사례|hypothes|incident/i)) choices.push('evidence-pair');
    choices.push('branch-path', 'decision-tree');
  } else if (s.kind === 'metrics') {
    if (has(money)) choices.push('cost-breakdown');
    if (n === 2 && s.items.every(row => row[1].length < 11)) choices.push('evidence-pair');
    choices.push('paired-stat');
  } else if (s.kind === 'steps') {
    if (has(/사례|example|case study/i)) choices.push('worked-example');
    choices.push('ordered-flow');
  } else {
    if (s.title.split('\n').length > 2) choices.push('editorial-index');
    else if (has(/인계|인수|handoff|handover/i)) choices.push('handoff-log');
    else if (has(/준비|시행 전|readiness|preflight/i)) choices.push('readiness-checklist');
    else if (has(/사례|example|case study/i)) choices.push('worked-example');
    else if (has(/중단|멈춰|멈추|\bstop\b/i)) choices.push('stop-go');
    else if (has(/계속|분기 조건|continue|proceed/i)) choices.push('decision-tree');
    else if (has(/목차|안건|agenda|overview/i) || (n === 4 && has(/승인|심의|결정|approval|decision/i))) choices.push('editorial-index');
    else if (n === 2) choices.push('decision-split', 'evidence-pair');
    else if (n === 3 && /미정|보류 사항|pending|undecided/i.test(s.items[2][0])) choices.push('decision-split');
    else if (n === 4) choices.push('grouped-register');
    choices.push('checklist', 'field-register');
  }
  return choices;
}

function checkOverride(s, page, lang) {
  const { layout, kind, items } = s;
  const fail = hint => { throw Error(`slide ${page}.layout: ${hint}`); };
  if (typeof layout !== 'string' || !Object.hasOwn(referenceLayouts, layout) || !referenceLayouts[layout].includes(kind)) {
    const names = Object.keys(referenceLayouts).filter(k => referenceLayouts[k].includes(kind));
    fail(`Use one of ${names.join(', ')} for ${kind}, or omit layout.`);
  }
  if (layout === 'decision-split' && items.length > 3) fail('Use two decisions with at most one additional item, or use checklist.');
  if (layout === 'evidence-pair' && kind !== 'architecture' && items.length !== 2) {
    fail('Use exactly two items for evidence-pair, or omit layout.');
  }
  if (layout === 'bar-comparison' && !canChart(s, lang)) {
    fail('Use a two-column category/value table or two matched observations per metric with compare:true. Keep labels short and units consistent. For other data use number-table.');
  }
  if (['monthly-schedule', 'option-matrix', 'cost-comparison'].includes(layout) && (s.rows[0].length < 3 || s.compare)) {
    fail(`Use a label and at least two columns without compare for ${layout}, or select comparison-table.`);
  }
}

function escape(value) {
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.test(value)) {
    throw Error('Remove unsupported control characters from slide text.');
  }
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function elements(page) {
  const attrs = (id, type = 'text') => `data-deck-id="s${page}-${id}" data-deck-native="${type}" data-deck-editability="required"`;
  const text = (id, cls, content, lines = 2, style = '') => {
    const tag = id === 'title' ? 'h1' : 'p';
    return `<${tag} class="${cls}" ${attrs(id)} data-pptx-margin-pt="0" data-limit="${lines}" style="${style}">${escape(content)}</${tag}>`;
  };
  const shape = (id, cls, style = '', type = 'rect') =>
    `<div class="${cls}" ${attrs(id, 'shape')} data-pptx-shape="${type}" style="${style}"></div>`;
  return { attrs, text, shape, escape };
}

function cover(s, layout, { text, shape }) {
  // The right-hand block uses the supplied focal text as display type. Never
  // substitute a borrowed illustration or infer an image from a source URL.
  const fill = layout === 'type-cover' ? '' : shape('field', 'field');
  return fill + '<header>' + text('label', 'label', s.label, 1) + '</header>' +
    '<main><div class="copy">' + text('title', '', s.title, 3) + text('body', 'body', s.body, 4) +
    '</div><div class="focus">' + text('value', 'value', s.value, 1) + text('caption', 'caption', s.caption) +
    '</div></main>';
}

function nativeTable(s, layout, lang, { attrs }) {
  const rows = s.compare ? compareRows(s.rows, lang) : s.rows;
  const n = rows[0].length;
  const weight = v => [...v].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? 1 : .55), 0);
  const lengths = rows[0].map((_, i) => Math.sqrt(Math.max(5, ...rows.map(row => weight(row[i])))));
  const total = lengths.reduce((a, b) => a + b, 0);
  const widths = s.compare ? [28,19,19,34] : lengths.map(v => 50 / n + 50 * v / total);
  const numeric = rows[0].map((_, i) => i > 0 && rows.slice(1).every(row => /\d/.test(row[i])));
  const row = (cells, tag) => '<tr>' + cells.map((v, j) => {
    const active = layout === 'monthly-schedule' && j > 0 && tag === 'td' && /^(?:●|■|✓|진행|시행|작업|active|yes|x)$/i.test(v.trim());
    const cls = active ? 'active' : numeric[j] ? 'numeric' : '';
    return `<${tag} class="${cls}">${escape(v)}</${tag}>`;
  }).join('') + '</tr>';
  const compact = n > 4 || rows.length > 4 || rows.flat().some(v => weight(v) > 16);
  return `<table ${attrs('table', 'table')} class="${compact ? 'compact' : ''}" data-pptx-table-mode="native" data-pptx-preview-native="true">
    <colgroup>${widths.map(w => `<col style="width:${w}%">`).join('')}</colgroup>
    <thead>${row(rows[0], 'th')}</thead><tbody>${rows.slice(1).map(r => row(r, 'td')).join('')}</tbody></table>`;
}

function hierarchy(s, layout, { text, shape }) {
  const vertical = ['scope-map', 'topology-map', 'evidence-pair'].includes(layout);
  const paths = ['stem', 'fork', 'arm-a', 'arm-b'].map(id => shape(id, id, '', 'line')).join('');
  const nodes = s.items.map(([topic, detail], i) => {
    const id = 'node-' + i;
    const backdrop = layout === 'topology-map' || (layout === 'evidence-pair' && !i) ||
      (layout === 'scope-map' && i) || (layout === 'decision-tree' && !i);
    return '<div class="node ' + (i === 0 ? 'root' : 'child') + '">' +
      (backdrop ? shape(id + '-field', 'fill') : '') +
      text(id + '-topic', 'topic', topic) + text(id + '-detail', 'detail', detail, i && !vertical ? 4 : 3) + '</div>';
  }).join('');
  return '<div class="tree ' + (vertical ? 'vertical' : 'horizontal') + '">' + paths + nodes + '</div>';
}

function itemsBody(s, layout, { text, shape }) {
  const side = ['editorial-index', 'worked-example', 'handoff-log'].includes(layout);
  const tree = layout === 'decision-tree' || layout === 'ordered-flow';
  const band = ['decision-split', 'readiness-checklist', 'grouped-register'].includes(layout);
  const columns = layout === 'evidence-pair' || (s.kind === 'metrics' && layout === 'hero-stat');
  const numbered = ['editorial-index','readiness-checklist','worked-example','grouped-register'].includes(layout);
  let before = tree ? shape('stem', 'stem', '', 'line') : '';
  if (columns) before += shape('division', 'division');
  const items = s.items.map(([a,b,c], i) => {
    const id = 'item-' + (i + 1) + '-';
    const triple = c !== undefined;
    const special = layout === 'decision-split' && i < 2;
    let marks = '';
    if (special || (layout === 'stop-go' && i === s.items.length - 1) ||
        (layout === 'readiness-checklist' && i % 2 === 1)) marks = shape(id + 'field', 'fill');
    else if (!(band || columns || side || tree) || i && !band && !columns) marks = shape(id + 'rule', 'rule');
    if (tree) marks += shape(id + 'joint', 'joint', '', 'ellipse');
    if (numbered) marks += text(id + 'index', 'index', String(i+1).padStart(2, '0'), 1);
    return '<div class="item">' + marks +
      text(id + 'topic', 'topic', a, 2) +
      (triple ? text(id + 'value', s.kind === 'metrics' ? 'value' : 'action', b, s.kind === 'metrics' ? 1 : 2) : '') +
      text(id + 'detail', 'detail', c ?? b, special || columns || band ? 5 : 3) + '</div>';
  });
  return before + items.join('');
}

function renderSlide(s, page, brief, layout) {
  const api = elements(page);
  const { text, shape } = api;
  const split = ['worked-example','handoff-log','editorial-index'].includes(layout);
  const count = s.items?.length || s.rows?.length || 1;
  let body;
  if (s.kind === 'lead') body = cover(s, layout, api);
  else {
    const content = layout === 'bar-comparison' ? renderBars(s, brief.lang, api) :
      s.kind === 'table' ? nativeTable(s, layout, brief.lang, api) :
      s.kind === 'architecture' ? hierarchy(s, layout, api) : itemsBody(s, layout, api);
    body = (split ? shape('field','field') : '') +
      '<header>' + text('label', 'label', s.label, split ? 2 : 1) + text('title', '', s.title, split ? 5 : 2) + '</header>' +
      '<main>' + content + '</main><aside>' + shape('note-rule', 'note-rule') + text('note', 'note', s.note, split ? 5 : 2) + '</aside>';
  }
  const folio = [page, brief.slides.length].map(v => String(v).padStart(2, '0')).join(' / ');
  const footer = '<footer>' + text('source', 'source-note', s.source ?? brief.source, 1) + text('page', 'page-num', folio, 1) + '</footer>';
  return `<section class="slide ${s.kind} ${layout}${split ? ' split' : ''}" style="--n:${count}" data-size="${count}" data-pptx-slide data-layout="${layout}" aria-label="${escape(s.title)}">${body}${footer}</section>`;
}

// Measure actual fonts in Chromium and lock the resulting lines for export.
// A candidate with excess copy is never truncated, scaled to fit or substituted
// for an explicitly chosen layout.
function measure() {
  const errors = [];
  for (const [index, slide] of document.querySelectorAll('.slide').entries()) {
    const report = (el, detail) => errors.push({ index, message: `${el.dataset.deckId}: ${detail}` });
    const box = el => el.getBoundingClientRect();
    const main = box(slide.querySelector('main'));
    for (const el of slide.querySelectorAll('[data-limit]')) {
      // Narrow columns may wrap at a middle dot or hyphen even with
      // keep-all. Measure each non-space run as one whole unit, including
      // its sign, qualifier, punctuation and any attached unit.
      el.replaceChildren(...el.textContent.split(/(\s+)/u).map(part => {
        if (!part.trim()) return part;
        const word = document.createElement('span');
        word.style.whiteSpace = 'nowrap';
        word.textContent = part;
        return word;
      }));
      const lines = [];
      let top;
      const size = parseFloat(getComputedStyle(el).fontSize);
      for (const word of el.children) {
        const y = box(word).top;
        if (!lines.length || Math.abs(y - top) > size / 2) {
          lines.push([]);
          top = y;
        }
        lines.at(-1).push(word.textContent);
      }
      el.dataset.pptxTextMode = 'lines';
      el.replaceChildren(...lines.map(words => {
        const span = document.createElement('span');
        span.dataset.pptxLine = '';
        span.textContent = words.join(' ');
        return span;
      }));
      if (lines.length > Number(el.dataset.limit) || el.scrollWidth > el.clientWidth + 1) {
        report(el, `shorten "${el.innerText.slice(0, 48)}" to fit ${el.dataset.limit} line(s) or choose a wider layout.`);
      }
    }
    for (const el of slide.querySelectorAll('main [data-limit], main table, header h1, aside p')) {
      const region = el.closest('.item,.node,aside,header');
      const r = box(el);
      const b = region ? box(region) : main;
      if (r.top < b.top - 1 || r.bottom > b.bottom + 1 ||
          (el.closest('main') && (r.top < main.top - 1 || r.bottom > main.bottom + 1))) {
        report(el, 'content exceeds its region. Use shorter wording or reorganize the slide.');
      }
    }
    for (const cell of slide.querySelectorAll('td,th')) {
      if (cell.scrollWidth > cell.clientWidth + 1) report(cell.closest('table'),
        `shorten rows[${cell.parentElement.rowIndex}][${cell.cellIndex}] or remove a column.`);
    }
  }
  return errors;
}

export async function renderReference(brief) {
  // Validate even when used outside the CLI. The CLI separately checks source
  // grounding and the requested slide count before this rendering pass.
  validateBrief({ ...brief, slides: brief.slides.map(({ layout, ...s }) => s) });
  const plan = { lang: brief.lang, slides: brief.slides.map((s, i) => {
    const page = i + 1;
    const explicit = Object.hasOwn(s, 'layout');
    if (explicit) checkOverride(s, page, brief.lang);
    const candidates = explicit ? [s.layout] : alternatives(s, page, brief.lang);
    return { page, kind: s.kind, layout: candidates[0], candidates, explicit };
  }) };
  const css = await readFile(new URL('./reference-layouts.css', import.meta.url), 'utf8');
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, javaScriptEnabled: false });
    while (true) {
      const slides = plan.slides.map((p, i) => renderSlide(brief.slides[i], p.page, brief, p.layout));
      await page.setContent(`<!doctype html><html lang="${brief.lang}" data-design="reference"><head><meta charset="utf-8">
<title>${escape(brief.slides[0].title)}</title><style>${css}</style></head><body>${slides.join('\n')}</body></html>`);
      await page.evaluate(() => document.fonts.ready);
      const errors = await page.evaluate(measure);
      if (!errors.length) return { html: (await page.content()) + '\n', plan };
      for (const i of new Set(errors.map(e => e.index))) {
        const p = plan.slides[i];
        const next = p.candidates[p.candidates.indexOf(p.layout) + 1];
        if (!next) throw Error(`slide ${p.page} (${p.layout}) ` + errors.filter(e => e.index === i).map(e => e.message).join('\n'));
        p.layout = next;
      }
    }
  } finally {
    await browser.close();
  }
}
