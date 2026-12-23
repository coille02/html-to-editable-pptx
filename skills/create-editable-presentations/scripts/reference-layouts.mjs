import {studioEvidence} from './studio-evidence.mjs';
import {studioFlow} from './studio-flow.mjs';
import {editorialCover} from './editorial-covers.mjs';
import {editorialFigure} from './editorial-figures.mjs';
import {editorialBody} from './editorial.mjs';
import {stageOptions, stageFor, recordStages, stageChart} from './stage-styles.mjs';
import {visualChart, visualRoles, improvement} from './visualize-palette.mjs';
import {coverDirection, rateBasis} from './cover-direction.mjs';
import {bodyChoice,evidenceChoice, composeBody, decision, diagramRoles, example, timedSeries, varyAdjacentBodies} from './body-layouts.mjs';
import {artPlan, artworkRequested, loadArtwork} from './topic-art.mjs';
import {paletteFor,selectDesign,validCover} from './design-selector.mjs';
import {artCompositions, coverArt, chartAccent} from './theme-art.mjs';
import { readFile } from 'node:fs/promises';
import { launchChromium } from './browser-options.mjs';
import { compareRows, repeatedLabel, validateBrief } from './brief-validation.mjs';
import { reviewStory } from './story-review.mjs';
import { isSimulation, simulationPages } from './qa-facts.mjs';
import {canPlanMonths, renderMonthPlan} from './month-plan.mjs';
import { canChart, monthlyTrend, renderBars, costLayout, renderCosts } from './reference-layout-charts.mjs';

// Keep the vocabulary usable without the example decks, artwork or network.
export const referenceLayouts = {
  'type-cover': ['lead','cover'],
  'art-cover': ['lead','cover'],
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

// Stable page links from assets/pages.md. Text-only and offline runners need no PDF reader.
const defaultPage = {
  'art-cover':1, 'number-table':2, 'branch-path':3, 'type-cover':5,
  'bar-comparison':6, 'hero-stat':7, 'decision-split':8, 'evidence-pair':10,
  'scope-map':11, 'option-matrix':12, 'comparison-table':13, 'paired-stat':14,
  'topology-map':15, 'cost-breakdown':16, 'cost-comparison':18, 'monthly-schedule':19,
  'ordered-flow':22, 'decision-table':24, 'stop-go':26, 'decision-tree':28,
  'checklist':30, 'handoff-log':31, 'editorial-index':33, 'field-register':34,
  'worked-example':37, 'grouped-register':39, 'readiness-checklist':41
};

// The catalogue identifies the example to compare against. Composition
// records the arrangement actually rendered and its native-object contract.
const family = {
  'price-terms':'option-matrix', 'budget-brief':'evidence-pair', 'budget-request':'decision-split',
  'cost-bars':'cost-breakdown', 'cost-summary':'cost-comparison', 'month-plan':'monthly-schedule'
};

const money = /비용|총액|도입가|가격|예산|견적|투자|원가|\b(costs?|budget|investment|price|tco)\b/i;
function examplePage(layout, slide) {
  const subject = slide.label + ' ' + slide.title;
  if (layout === 'bar-comparison' && !slide.compare) return 38;
  if (layout === 'number-table' && money.test(subject)) return 17;
  if (layout === 'decision-split' && /예산|심의|발주|구매|budget|procurement/i.test(subject)) return 20;
  if (layout === 'type-cover' && /당직|경보|장애|incident|on[- ]call/i.test(subject)) return 21;
  if (layout === 'art-cover' && /자동화|연동|automation|integration/i.test(subject)) return 32;
  if (layout === 'branch-path' && /자동화|연동|automation|integration/i.test(subject)) return 35;
  if (layout === 'decision-table' && /예외|알림|exception|notification/i.test(subject)) return 36;
  if (layout === 'evidence-pair' && /원인|가설|장애|hypothes|incident/i.test(subject)) return 29;
  if (layout === 'art-cover' && slide.kind === 'cover') return 9;
  return defaultPage[layout];
}

// Match a reference only after automatic layout selection and overflow
// recovery. These numbers refer to the catalog, never to the input order.
const briefingPages = {
  benchmark: {'type-cover:type-cover':43, 'hero-stat:hero-stat':44, 'ordered-flow:process':45,
    'evidence-pair:evidence-pair':46, 'number-table:number-table':47, 'hero-stat:detail-lead':48},
  definition: {'type-cover:question-cover':49, 'hero-stat:detail-lead':50, 'ordered-flow:process-track':51,
    'comparison-table:comparison-table':52, 'paired-stat:metric-columns':53, 'checklist:checklist':54},
  demo: {'type-cover:concept-cover':55, 'hero-stat:concept-lead':56, 'ordered-flow:ordered-flow':57,
    'comparison-table:comparison-table':58, 'paired-stat:paired-stat':59, 'decision-split:review-columns':60}
};

function briefingExamples(slides, pages) {
  if (slides[0].kind!=='cover' || slides[1]?.kind!=='lead') return;
  const heading=slides.map(s=>s.label+' '+s.title).join(' ');
  if (pages[0].composition==='question-cover' && /기준|정의|집계|definition|criteria/i.test(heading))
    return briefingPages.definition;
  if (pages[0].composition==='concept-cover' && /실습|시연|demo|walkthrough/i.test(heading))
    return briefingPages.demo;
  if (pages[0].composition==='type-cover' && /벤치마크|성능|처리량|benchmark|throughput|performance/i.test(heading))
    return briefingPages.benchmark;
}

// Keep a price attached to its terms. A mixed table with one upfront
// price and several qualitative rows must remain a complete editable table.
function priceTerms(s) {
  if (s.compare || s.rows.length < 4 || s.rows[0].length !== 3) return false;
  const [key,a,b] = s.rows[1];
  const unit = v => /^\d+(?:\.\d+)?\s*([억만]?\s*원)$/.exec(v)?.[1].trim();
  return /^(?:초기 |도입 |구축 )?(?:투자비?|비용|구매가|도입가)$/.test(key) &&
    a.length <= 11 && b.length <= 11 && unit(a) && unit(a) === unit(b) &&
    s.rows.slice(2).some(r => r.slice(1).every(v => !/\d/.test(v)));
}

function budgetLayout(s) {
  if (s.kind !== 'actions') return;
  const [headline, qualification, ...more] = s.note.split(' · ');
  if (s.items.length === 3 && qualification && !more.length &&
      /^(제안액|예산안?|요청액) \d[\d,.]*\s*[억만]?\s*원/.test(headline) &&
      headline.length <= 22 && qualification.length <= 38) return 'budget-brief';
  const [label,value] = s.items[0];
  if (s.items.length === 4 && /승인|심의|결정/.test(s.title) &&
      /제안액|예산안?|요청액/.test(label) && /^(?:부가세 (?:포함|별도) )?\d[\d,.]*\s*[억만]?\s*원$/.test(value))
    return 'budget-request';
}

// Tie a highlight to an unambiguous word from the headline. Never mark
// the first row merely because it comes first.
function evidenceRow(s) {
  const words = s.title.match(/[가-힣]{2,}|[a-zA-Z]{4,}/g) ?? [];
  const common = /^(확인|비교|검토|대상|결과|조건|항목|기준|사용|운영|가능|테스트|관리|내용)$/;
  const rows = s.rows.slice(1);
  const subjects = rows.filter(([label]) => {
    const tokens = label.split(/\s+/);
    return tokens.some(w => !common.test(w)) && tokens.every(w => words.includes(w));
  });
  if (subjects.length) return subjects.length === 1 ? subjects[0] : null;
  if (!/평가|검증|시험|benchmark|test results/i.test(s.label+' '+s.rows[0][0])) return null;
  const hits = new Set();
  for (const word of words.filter(w => !common.test(w))) {
    const match = rows.filter(row => row.some(v => v.split(/[^가-힣a-zA-Z]+/).includes(word)));
    if (match.length === 1) hits.add(match[0]);
  }
  return hits.size === 1 ? [...hits][0] : null;
}

// A standalone cover and its summary establish the reading direction. Keep
// the original candidates available if a new treatment cannot fit the copy.
function readingPlan(slides, pages, pictures) {
  const [cover, summary] = slides;
  if (cover.kind !== 'cover' || summary?.kind !== 'lead') return;
  const question = /[?？]$/.test(cover.title.trim());
  const concept = !/\d/.test(summary.value);
  if (!cover.layout && !pictures.has(1)) {
    if (question) pages[0].composition = 'question-cover';
    else if (concept) pages[0].composition = 'concept-cover';
  }
  for (const [i, s] of slides.entries()) {
    const p = pages[i];
    if (p.explicit || pictures.has(i+1)) continue;
    if (s.kind === 'lead') {
      if (!/\d/.test(s.value)) p.composition = 'concept-lead';
      else if ((i===1 && question) || /전망|추정|예상|\b(?:forecast|estimate)\b/i.test(s.label+' '+s.title))
        p.composition = 'detail-lead';
    }
    const heading = s.label+' '+s.title;
    const demo = /시연|실습|\b(?:demo|exercise|walkthrough)\b/i.test(heading);
    if (p.composition === 'process') {
      if (example.test(heading)) {
        p.composition = 'process-track';
      } else if (demo) {
        p.composition = p.layout;
      }
    }
    if (p.composition === 'metric-columns' && s.items.every(([,value])=>value.length<=5 && !/\d/.test(value)))
      p.composition = p.layout;
    if (demo && ['decision-split','checklist'].includes(p.composition) && s.items.length===3 &&
        !s.items.some(row=>row.some(v=>decision.test(v)))) {
      p.composition = 'review-columns';
    }
  }
}

function alternatives(s, page, lang) {
  const label = s.label + ' ' + s.title;
  const n = s.items?.length;
  const has = pattern => pattern.test(label);
  if (s.kind==='cover') return ['type-cover'];
  const choices = [];
  if (s.kind === 'lead') {
    if (page > 1) choices.push('hero-stat');
    choices.push('type-cover', 'art-cover');
  } else if (s.kind === 'table') {
    // Automatic variants precede the original lossless table candidates.
    const cost = costLayout(s);
    if (cost) choices.push(cost);
    else if (canPlanMonths(s)) choices.push('month-plan');
    else if (priceTerms(s)) choices.push('price-terms');
    const headers = s.rows[0].slice(1);
    const monthly = headers.length >= 2 && headers.every(v =>
      /(?:^|년|\s)\s*\d{1,2}월$|^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(v.trim()));
    const numeric = s.rows.slice(1).every(row => row.slice(1).every(v => /\d/.test(v)));
    if (s.compare) {
      if (canChart(s, lang)) choices.push('bar-comparison');
      choices.push('number-table');
    } else if (monthly) {
      choices.push(numeric ? 'number-table' : 'monthly-schedule');
    } else if (has(money)) choices.push(headers.length >= 2 ? 'cost-comparison' : 'cost-breakdown');
    else if (s.rows[0].some(v => /다음 확인|조치|판단|조건|대응|\b(action|condition|response)\b/i.test(v))) choices.push('decision-table');
    else if (headers.length === 1 && /건수|수량|인원|횟수|비율|건\)|count|quantity|amount|frequency|rate/i.test(headers[0]) && canChart(s, lang)) choices.push('bar-comparison');
    else if (numeric) choices.push('number-table');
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
    const budget = budgetLayout(s);
    if (budget) choices.push(budget);
    const pairedDecision = has(decision) || s.items.slice(0, 2).some(row => row.some(v => decision.test(v)));
    if (s.title.split('\n').length > 2) choices.push('editorial-index');
    else if (has(/인계|인수|handoff|handover/i)) choices.push('handoff-log');
    else if (has(/준비|시행 전|readiness|preflight/i)) choices.push('readiness-checklist');
    else if (has(/사례|example|case study/i)) choices.push('worked-example');
    else if (has(/중단|멈춰|멈추|\bstop\b/i)) choices.push('stop-go');
    else if (has(/계속|분기 조건|continue|proceed/i)) choices.push('decision-tree');
    else if (has(/목차|안건|agenda|overview/i) || (n === 4 && has(/승인|심의|결정|approval|decision/i))) choices.push('editorial-index');
    else if (n === 2) {
      if (pairedDecision) choices.push('decision-split');
      choices.push('evidence-pair');
    } else if (n === 3 && (pairedDecision || /미정|보류 사항|pending|undecided/i.test(s.items[2][0]))) choices.push('decision-split');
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

function elements(page, slide, roles, colors) {
  const attrs = (id, type = 'text') => `data-deck-id="s${page}-${id}" data-deck-native="${type}" data-deck-editability="required"` +
    (colors?.[id] ? ` data-color-role="${colors[id]}"` : '') +
    (roles?.[id] ? ` data-diagram-role="${roles[id]}"` : '');
  const text = (id, cls, content, lines = 2, style = '') => {
    if (id === 'label' && repeatedLabel(slide)) return '';
    const tag = id === 'title' ? 'h1' : 'p';
    return `<${tag} class="${cls}" ${attrs(id)} data-pptx-margin-pt="0" data-limit="${lines}" style="${style}">${escape(content)}</${tag}>`;
  };
  const shape = (id, cls, style = '', type = 'rect') =>
    `<div class="${cls}" ${attrs(id, 'shape')} data-pptx-shape="${type}"${['diamond','rightArrow'].includes(type)?' data-pptx-editability="native"':''} style="${style}"></div>`;
  return { attrs, text, shape, escape };
}

function splitValue(value) {
  if (value.includes('\n')) return value;
  // Preserve delimiters and units, including thousands separators in ratios.
  const pair = /,\s/.test(value) ? value.split(/(?<=,)\s+/u) : value.split(/\s+(?=\([^()]+\)$)/u);
  return pair.length === 2 && pair.every(part => /\d/.test(part)) ? pair.join('\n') : value;
}

function cover(s, layout, { text, shape }, wide, art, basis) {
  // The focal text stays editable in both the column and the wide lower band.
  const value = wide ? splitValue(s.value) : s.value;
  const fill = layout === 'type-cover' || art ? '' : shape('field', 'field');
  return fill + '<header>' + text('label', 'label', s.label, 1) + '</header>' +
    '<main><div class="copy">' + text('title', '', s.title, 3) + text('body', 'body', s.body, 4) +
    '</div><div class="focus">' + text('value', 'value', value, wide ? 2 : 1) + text('caption', 'caption', s.caption, wide ? 4 : 2) +
    (basis ? text('basis', 'basis', basis, 1) : '') + '</div></main>';
}

function nativeTable(s, layout, lang, { attrs, chart }) {
  const rows = s.compare ? compareRows(s.rows, lang) : s.rows;
  const n = rows[0].length;
  const weight = v => [...v].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? 1 : .55), 0);
  const lengths = rows[0].map((_, i) => Math.sqrt(Math.max(5, ...rows.map(row => weight(row[i])))));
  const total = lengths.reduce((a, b) => a + b, 0);
  const fractions=s.compare && rows.some(row=>row.slice(1,3).some(cell=>/\/\s*\d+\s*건/.test(cell)));
  const widths = s.compare ? (fractions?[20,26,26,28]:[28,19,19,34]) : lengths.map(v => 50 / n + 50 * v / total);
  const numeric = rows[0].map((_, i) => i > 0 && rows.slice(1).every(row => /\d/.test(row[i])));
  const focus = !s.layout && layout === 'comparison-table' && !s.compare && n === 3 ? evidenceRow(s) : null;
  const row = (cells, tag) => (cells === focus ? '<tr data-evidence>' : '<tr>') + cells.map((v, j) => {
    const active = layout === 'monthly-schedule' && j > 0 && tag === 'td' && /^(?:●|■|✓|진행|시행|작업|active|yes|x)$/i.test(v.trim());
    const rate = j>0 && tag==='td' && /^\d+(?:\.\d+)?\s?%$/.test(v);
    const improved = chart && s.compare && tag==='td' && j===3 && improvement(cells[0],v);
    const cls = active ? 'active' : numeric[j] ? 'numeric' : '';
    return `<${tag} class="${cls}"${improved ? ' data-color-role="improved"' : ''}${rate ? ' data-rate' : ''}>${escape(v)}</${tag}>`;
  }).join('') + '</tr>';
  const compact = n > 4 || rows.length > 4 || rows.flat().some(v => weight(v) > 16);
  return `<table ${attrs('table', 'table')}${s.compare ? ' data-compare' : ''} class="${compact ? 'compact' : ''}" data-pptx-table-mode="native" data-pptx-preview-native="true">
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

function budgetBody(s, layout, api) {
  const {text,shape} = api;
  const request = layout === 'budget-request';
  const [primary,context] = request ? s.items[0] : s.note.split(' · ');
  const [prefix,price] = request ? context.split(/ (?=\d)/) : [];
  const quote = !request && /^(제안액|예산안?|요청액) (\d[\d,.]*\s*[억만]?\s*원) (부가세 (?:별도|포함))$/.exec(primary);
  const heading = quote ?
    text('budget-caption','budget-caption',quote[1],1) +
    text('budget-amount','budget-amount',quote[2],1) +
    text('budget-basis','budget-basis',quote[3],1) :
    text('budget-label','budget-label',request ? primary : primary.replace(/([억만]) 원/g,'$1\u00a0원'),request ? 1 : 3);
  const lead = heading + shape('budget-rule','budget-rule') +
    (price ? text('budget-basis','budget-basis',prefix,1) : '') +
    text('budget-detail','budget-detail',price || context,2);
  const items = request ? s.items.slice(1) : s.items;
  const list = items.map(([topic,detail],i) => {
    const key = 'item-' + (i + (request ? 2 : 1)) + '-';
    return '<div class="item">' + (i ? shape(key+'rule','rule') : '') +
      text(key+'topic','topic',topic,2) + text(key+'detail','detail',detail,2) + '</div>';
  }).join('');
  return '<header>' + text('label','label',s.label,1) + text('title','',s.title,2) + '</header>' +
    '<main><div class="item budget">' + lead + '</div><div class="terms">' + list + '</div></main>' +
    (request ? '<aside>' + shape('note-rule','note-rule') + text('note','note',s.note,2) + '</aside>' : '');
}

function renderSlide(s, page, brief, plan, theme, picture, sourceText, canvas, stage, edition) {
  const illustrated=picture && !picture.meta.skipped;
  const icons=illustrated && picture.icons;
  const titleOnly=s.kind==='cover';
  const concept=illustrated && !titleOnly && s.kind!=='lead';
  const variant = family[plan.composition] && plan.composition;
  const layout=illustrated && !concept?'art-cover':variant || plan.layout;
  const composition=illustrated?'topic-'+picture.meta.role:plan.composition;
  const custom = !concept && s.kind !== 'lead' && composition !== layout;
  const wide = plan.variant === 'wide';
  const visual = !plan.explicit && !illustrated && canvas==='warm' && !titleOnly && s.kind!=='lead';
  const roles = visual ? diagramRoles(s,composition) : undefined;
  const colors = visual ? visualRoles(s,composition) : undefined;
  const chart = visual ? stageChart(stage?.style,visualChart) : undefined;
  const api = {...elements(page, s, roles, colors), sourceText, chart,
    accent: chart?.accent ?? chartAccent[theme], trend: plan.bodySignals?.includes('monthly-trend')};
  const { text, shape } = api;
  const split = !concept && ['worked-example','handoff-log','editorial-index'].includes(layout);
  const count = s.items?.length || s.rows?.length || 1;
  let selected;
  let body;
  if(edition){
    // Preserve the established default for layouts that do not opt into
    // automatic direction, including interviews, timelines and agendas.
    const ctx={auto:edition.auto,previousLead:edition.previousLead,direction:edition.direction==='auto'?'yellow-editorial':edition.direction,
      lang:brief.lang,composition,layout,first:page===1,last:page===brief.slides.length,
      art:illustrated?picture:null};
    const ink={...api,accent:'FFDD12',chart:{...visualChart,accent:'FFDD12',comparison:'42464B',neutral:'42464B',caption:'191B1E',value:'191B1E',axis:'B7B7B5',rule:'B7B7B5'}};
    let role;
    if (ctx.first && !icons && !edition.cover && (titleOnly || s.kind==='lead')){
      role='cover';
      if(ctx.auto && !ctx.art && composition==='concept-cover')ctx.direction='conference';
      selected=editorialCover(s,ink,ctx);
    } else if (!illustrated && ['architecture','table','steps'].includes(s.kind)){
      role='figure';
      if (s.kind==='table') ctx.table=layout==='bar-comparison'?renderBars(s,brief.lang,ink):
        layout==='month-plan'?renderMonthPlan(s,brief.lang,ink):
        ['cost-bars','cost-summary'].includes(layout)?renderCosts(s,brief.lang,ink):nativeTable(s,layout,brief.lang,ink);
      selected=studioFlow(s,ink,ctx);
      if(selected)role='flow';
      else selected=editorialFigure(s,ink,ctx);
    } else if(!icons && !titleOnly && !ctx.first){
      role='body';
      selected=studioEvidence(s,ink,ctx);
      if(selected)role='evidence';
      else selected=editorialBody(s,ink,ctx);
    }
    if(selected){
      selected.role=role;
      plan.treatment=selected.variant;
      if(selected.cover) plan.surface=selected.cover;
    }
  }
  if (selected) body=selected.html;
  else if (titleOnly) {
    body='<main><div>'+shape('accent','cover-accent')+text('label','label',s.label,1)+text('title','',s.title,4)+'</div></main>';
  } else if (s.kind === 'lead') {
    const basis=composition==='orbit' ? rateBasis(brief,sourceText) : '';
    body=cover(s, layout, api, wide, illustrated || artCompositions.includes(composition), basis);
  }
  else if (icons) {
    body='<header>'+text('label','label',s.label,1)+text('title','',s.title,2)+'</header><main>'+
      s.items.map(([name,detail],i)=>{
        const id='item-'+(i+1)+'-';
        return '<div class="item"><img class="illustration" '+api.attrs(id+'art','image')+
          ' alt="'+escape(name)+'" src="'+icons[i].src+'">'+text(id+'topic','topic',name,2)+text(id+'detail','detail',detail,3)+'</div>';
      }).join('')+'</main><aside>'+shape('note-rule','note-rule')+text('note','note',s.note,2)+'</aside>';
  } else if (!concept && ['budget-brief','budget-request'].includes(layout)) {
    body = budgetBody(s,layout,api);
  } else if (custom) {
    body = composeBody(s, plan, api, s.kind==='table' ? nativeTable(s,layout,brief.lang,api) : '');
  } else {
    const content = concept ? itemsBody(s,'illustration',api) : layout === 'bar-comparison' ? renderBars(s, brief.lang, api) :
      layout === 'month-plan' ? renderMonthPlan(s, brief.lang, api) :
      ['cost-bars','cost-summary'].includes(layout) ? renderCosts(s, brief.lang, api) :
      s.kind === 'table' ? nativeTable(s, layout, brief.lang, api) :
      s.kind === 'architecture' ? hierarchy(s, layout, api) : itemsBody(s, layout, api);
    body = (split ? shape('field','field') : '') +
      '<header>' + text('label', 'label', s.label, split ? 2 : 1) + text('title', '', s.title, split ? 5 : 2) + '</header>' +
      '<main>' + content + '</main><aside>' + shape('note-rule', 'note-rule') + text('note', 'note', s.note, split ? 5 : 2) + '</aside>';
  }
  const folio = [page, brief.slides.length].map(v => String(v).padStart(2, '0')).join(' / ');
  const credit=s.source??brief.source;
  const showSource=!/^(?:원문|source)$/i.test(credit.trim());
  const footer = titleOnly ? '' : '<footer>' + (showSource?text('source','source-note',credit,1):'') +
    (page===1 && s.kind==='lead' && !plan.explicit?'':text('page','page-num',folio,1,'margin-left:auto'))+'</footer>';
  const concise = !s.compare && ((layout === 'checklist' || (s.kind==='actions' && layout==='evidence-pair')) && count <= 4 &&
    s.items.every(([t,d]) => t.length <= 8 && d.length <= 22) && s.note.length <= 34 ||
    layout === 'number-table' && count <= 5 && s.rows[0].length <= 3 &&
    s.rows.every(row => row.every(cell => cell.length <= 9)));
  const duration = layout==='bar-comparison' && plan.bodySignals?.includes('aligned-durations');
  if (selected) {
    const framing=['cover','flow','evidence'].includes(selected.role)||['roles','lookup','conditions','practice','index','handover',
      'relay','interview','conversation','specimen','consolidation'].includes(selected.variant)?'fixed':stage?.variant??'headline';
    return `<section class="slide edition-${selected.role}" data-edition="studio" data-direction="${edition.direction}" data-visual="${selected.variant}" data-reading="${framing}" data-variant="${selected.variant}" data-size="${count}" style="--n:${count}" data-pptx-slide data-layout="${illustrated?layout:plan.layout}" data-composition="${composition}" aria-label="${escape(s.title)}">${body}${footer}</section>`;
  }
  if (illustrated && !icons) {
    const alt=brief.lang==='ko'?'개념 이미지':'Concept illustration';
    body+='<img class="illustration" '+api.attrs('art','image')+' src="'+picture.src+'" alt="'+alt+'">';
  }
  const autoTable = !plan.explicit && !custom && !concept && layout === 'comparison-table';
  const classes = titleOnly ? 'title-page'+(illustrated?' with-art':'') : icons ? 'icon-columns' : illustrated ? (concept?'concept':'lead photo') : custom ? 'body-auto' : [s.kind,layout,autoTable && 'auto-table', duration && 'duration',split && 'split',wide && 'wide'].filter(Boolean).join(' ');
  return `<section class="slide ${classes}${page===1 && s.kind==='lead'?' '+coverDirection(s,theme,brief.lang):''}"${stage ? ` data-stage="${stage.style}" data-variant="${stage.variant}" data-beat="${stage.beat}"` : ''} style="--n:${count}"${concise ? ' data-brief' : ''} data-size="${count}"${visual ? ' data-palette="visualize"' : ''} data-pptx-slide data-layout="${illustrated ? layout : plan.layout}" data-composition="${composition}" aria-label="${escape(s.title)}">${body}${footer}</section>`;
}

// Measure actual fonts in Chromium and lock the resulting lines for export.
// A candidate with excess copy is never truncated, scaled to fit or substituted
// for an explicitly chosen layout.
function measure({enlarge,autoOpening}) {
  const errors = [];
  for (const [index, slide] of document.querySelectorAll('.slide').entries()) {
    const report = (el, detail) => errors.push({ index, message: `${el.dataset.deckId}: ${detail}` });
    const box = el => el.getBoundingClientRect();
    let main = box(slide.querySelector('main'));
    if (enlarge[index]) slide.dataset.autoFit='true';
    for (const el of slide.querySelectorAll('[data-limit]')) {
      // Narrow columns may wrap at a middle dot or hyphen even with
      // keep-all. Measure each non-space run as one whole unit, including
      // its sign, qualifier, punctuation and any attached unit.
      el.replaceChildren(...el.textContent.replace(/\bS3 (Tables|Metadata)/g,'S3\u00a0$1').split(/([^\S\u00a0]+)/u).map(part => {
        if (!part.trim()) return part;
        const word = document.createElement('span');
        word.style.whiteSpace = 'nowrap';
        word.textContent = part.replaceAll('\u00a0',' ');
        return word;
      }));
      if (el.matches('.title-page:not(.with-art) h1')) {
        const group = el.parentElement;
        for (const size of [100,94,88,82,76]) {
          el.style.fontSize = size+'px';
          if (el.scrollWidth <= el.clientWidth && box(group).height <= main.height &&
              box(el).height <= 2.1*parseFloat(getComputedStyle(el).lineHeight)) break;
        }
      }
      if (index === 0 && autoOpening && !slide.classList.contains('product-title') &&
          el.matches('.title-page.with-art h1, .lead[data-composition=type-cover] h1, .lead.photo h1, .lead.wide h1')) {
        const initial = parseFloat(getComputedStyle(el).fontSize);
        const siblings = [...slide.querySelectorAll('main [data-limit]')];
        const maxLines = slide.classList.contains('with-art') ? 3 : 2;
        for (const size of [94,88,82,78,74,68]) {
          if (size <= initial) break;
          el.style.fontSize = size+'px';
          const fits = el.scrollWidth <= el.clientWidth &&
            box(el).height <= (maxLines + .1) * parseFloat(getComputedStyle(el).lineHeight) &&
            siblings.every(item => {
              const rect = box(item);
              return rect.top >= main.top && rect.bottom <= main.bottom;
            });
          if (fits) break;
          el.style.fontSize = '';
        }
      }
      if (el.matches('.budget-brief .budget-label')) {
        const group = el.parentElement;
        for (const size of [80,76,68,60,49]) {
          el.style.fontSize = size+'px';
          if (el.scrollWidth <= el.clientWidth &&
              box(el).height <= 3.1*parseFloat(getComputedStyle(el).lineHeight) &&
              box(el).top >= main.top && box(group.lastElementChild).bottom <= main.bottom) break;
        }
      }
      // An authored break is intentional. If Chromium adds a line with only
      // one word in a split summary, give the copy a full row before locking it.
      if(el.matches('.ed-copy') && slide.dataset.direction==='auto' &&
          ['answer','measurement'].includes(slide.dataset.visual)){
        const words=[...el.children];
        const threshold=parseFloat(getComputedStyle(el).fontSize)/2;
        for(let w=1;w<words.length;w++){
          const word=words[w],next=words[w+1];
          const before=word.previousSibling;
          if(before?.nodeType===3 && /[\r\n]/.test(before.textContent))continue;
          const row=box(word).top;
          if(row-box(words[w-1]).top>threshold && (!next || box(next).top-row>threshold)){
            slide.dataset.reading='wide-copy';
            main=box(slide.querySelector('main'));
            break;
          }
        }
      }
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
    // Reuse the locked line breaks. Try a larger size per semantic group,
    // keeping the existing style if its text or any sibling loses room.
    if (enlarge[index] && !slide.querySelector('img') && !errors.some(e=>e.index===index)) {
      const labels=[...slide.querySelectorAll('main [data-limit], header h1, aside .note')];
      const cells=[...slide.querySelectorAll('td,th')];
      const grid=slide.querySelector('main table');
      const fits=()=>{
        if (grid && (box(grid).top<main.top-1 || box(grid).bottom>main.bottom+1 ||
          cells.some(c=>c.scrollWidth>c.clientWidth+1))) return false;
        const rects=[];
        for(const el of labels) {
          if(el.scrollWidth>el.clientWidth+1 || (el.lastElementChild && box(el.lastElementChild).bottom>box(el).bottom+1)) return false;
          const bounds=el.closest('.item,.node,aside,header') || slide.querySelector('main');
          const b=box(bounds), r=box(el);
          if(r.top<b.top-1 || r.bottom>b.bottom+1 || r.left<b.left-1 || r.right>b.right+1) return false;
          if(el.closest('main') && (r.top<main.top-1 || r.bottom>main.bottom+1)) return false;
          if(rects.some(q=>q.left<r.right-1 && r.left<q.right-1 && q.top<r.bottom-1 && r.top<q.bottom-1))return false;
          rects.push(r);
        }
        return true;
      };
      const pair = slide.dataset.layout==='evidence-pair';
      for (const [selector,targets] of [
        ['header h1',pair ? [62,60,52,49] : [52,49]],['main .detail',[28,26,24]],['aside .note',[28,26]],
        ['th',[25,24]],['td',[27,26,24]]
      ]) {
        const group=[...slide.querySelectorAll(selector)].map(el=>({
          el,initial:el.style.fontSize,px:parseFloat(getComputedStyle(el).fontSize)
        }));
        for (const size of targets) {
          const changes=group.filter(g=>g.px<size);
          if (!changes.length) break;
          for(const {el} of changes) el.style.fontSize=size+'px';
          if (fits()) break;
          for(const {el,initial} of changes) el.style.fontSize=initial;
        }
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
    for (const image of slide.querySelectorAll('img[data-deck-native=image]')) {
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=32;
      const context=canvas.getContext('2d');
      context.drawImage(image,0,0,32,32);
      const rgba=context.getImageData(0,0,32,32).data;
      const pixels=new Uint32Array(rgba.buffer);
      if (pixels.every(pixel=>pixel===pixels[0])) errors.push({index,reason:'blank'});
      const region=box(image);
      for (const el of slide.querySelectorAll('[data-limit]')) {
        const r=box(el);
        if (r.right>region.left && r.left<region.right && r.bottom>region.top && r.top<region.bottom) report(el,'image overlap');
      }
    }
    for (const cell of slide.querySelectorAll('td,th')) {
      if (cell.scrollWidth > cell.clientWidth + 1) report(cell.closest('table'),
        `shorten rows[${cell.parentElement.rowIndex}][${cell.cellIndex}] or remove a column.`);
    }
  }
  return errors;
}

export async function referenceArtwork(brief,theme,options={}) {
  const pictures=await loadArtwork(brief, theme, options);
  const supplied=options.svgDir || (options.art && !['auto','illustrated','off'].includes(options.art));
  if (!artworkRequested(options) || supplied && theme!=='paper' || options.art==='illustrated' && pictures.has(1))
    return {pictures,art:{}};
  const art=await coverArt(brief,theme,options.sourceText??'');
  // Preserve the more specific hardware photograph when the same subject is
  // available both ways. Explicit images and lightweight installs still work.
  const coverImage = pictures.get(1)?.meta;
  if (art.src && coverImage?.origin==='vector' &&
      ((art.name==='storage' && ['cluster','disk','rack','hw-ceph','hw-object-storage'].includes(coverImage.subject)) ||
       (art.name==='facility' && ['rack','hw-server-return','hw-physical-server'].includes(coverImage.subject)))) pictures.delete(1);
  return {pictures,art};
}

export async function renderReference(brief, options = {}) {
  // Validate even when used outside the CLI. The CLI separately checks source
  // grounding and the requested slide count before this rendering pass.
  validateBrief({ ...brief, slides: brief.slides.map(({ layout, ...s }) => s) });
  if (options.officeCompat!==undefined && options.officeCompat!=='libreoffice') throw Error('Choose --office-compat=libreoffice.');
  if(options.edition!==undefined&&!['studio','classic'].includes(options.edition)) throw Error('Choose --edition=studio|classic.');
  const studio=options.edition==='studio';
  const disabledEdits=new Set();
  options = stageOptions(options,brief.slides.length);
  const disabledStages = new Set();
  const design = selectDesign(options.originalBrief ?? brief, options);
  design.palette=paletteFor(design.theme);
  if (!validCover('reference',options.cover)) throw Error('Choose --cover=yellow or --cover=warm.');
  const first = brief.slides[0];
  if (first.kind==='cover') {
    const dark=['conference','charcoal-bold','photo-driven'].includes(options.style);
    design.cover = options.cover ?? (!options.style || options.style==='yellow-editorial'?'yellow':dark?'charcoal':'warm');
  }
  const simulation = simulationPages(options.sourceText).has(1) && !isSimulation([first.title,first.label,first.body].join(' '));
  if(simulation) {
    const prefix = brief.lang==='ko' ? '가상 사례' : 'Simulation';
    brief = {...brief, slides:[{...first,label:prefix+' · '+first.label},...brief.slides.slice(1)]};
  }
  brief.slides.forEach((s,i)=>{
    if (Object.hasOwn(s,'layout')) checkOverride(s,i+1,brief.lang);
  });
  if (options.planning) return artPlan(brief,design.theme,options.sourceText);
  const {pictures,art}=await referenceArtwork(brief,design.theme,options);
  const plan = { lang: brief.lang, design, slides: brief.slides.map((s, i) => {
    const page = i + 1;
    const explicit = Object.hasOwn(s, 'layout');
    const candidates = explicit ? [s.layout] : alternatives(s, page, brief.lang);
    // A suggestion must never suppress semantic checks, a manual choice or width fallbacks.
    const preferred=options.preferredLayouts?.[i];
    if (!explicit && preferred && !family[candidates[0]] && !(s.kind==='architecture'&&evidenceChoice(s)) &&
        !(s.kind==='actions'&&!['evidence-pair','decision-split','checklist'].includes(candidates[0]))) {
      checkOverride({...s,layout:preferred},page,brief.lang);
      if (candidates.includes(preferred)) candidates.splice(candidates.indexOf(preferred),1);
      candidates.unshift(preferred);
    } else if (!explicit && preferred==='number-table' && costLayout(s)) {
      candidates.splice(0,candidates.length,'number-table','comparison-table');
    }
    const trend = !explicit && monthlyTrend(s, brief.lang);
    const timed = !explicit && !trend && timedSeries(s, brief.lang);
    if ((timed || trend) && !candidates.includes('bar-comparison')) candidates.unshift('bar-comparison');
    // LibreOffice discards embedded Excel links on save. Select the lossless
    // native table before scoring and overflow fallback, keeping both axes.
    const chartLayouts=['bar-comparison','cost-bars','cost-summary'];
    const replaceChart = options.officeCompat==='libreoffice' && s.kind==='table' && chartLayouts.includes(candidates[0]);
    if (replaceChart) {
      return {page,kind:s.kind,layout:'number-table',composition:'number-table',explicit,
        candidates:['number-table','comparison-table'],bodyCandidates:['number-table','comparison-table'],
        bodyFallback:false,bodySignals:['office-compat'],replacedChart:candidates[0]};
    }
    if (options.officeCompat==='libreoffice') {
      for (let j=candidates.length-1;j>=1;j--) if (chartLayouts.includes(candidates[j])) candidates.splice(j,1);
    }
    const illustrated = !i && artCompositions.includes(art.name);
    const variant = family[candidates[0]] ? candidates.shift() : null;
    const layout = illustrated ? 'art-cover' : family[variant] ?? candidates[0];
    if (s.kind==='cover' && s.layout==='art-cover' && !pictures.has(page)) throw Error('Slide 1 needs a cover picture. Supply an illustration or omit layout.');
    const entry = {page,kind:s.kind,layout,candidates:illustrated ? [layout] : candidates,explicit,
      composition:(!i && art.name) || layout};
    if (s.kind==='lead' || s.kind==='cover') return entry;
    if (variant) return {...entry,composition:variant,bodySignals:[variant],bodyFallback:false,
      candidates:[...new Set([layout,...candidates])],bodyCandidates:[variant,...candidates]};
    const fit = explicit ? null : bodyChoice(s,layout);
    return {...entry, bodySignals: explicit ? ['user-layout'] : trend ? ['monthly-trend'] : timed ? ['aligned-durations'] : [s.kind],
      bodyFallback:false, ...fit, bodyCandidates:fit ? [fit.composition,...candidates] : candidates};
  }) };
  if (options.officeCompat) plan.officeCompat=options.officeCompat;
  if(simulation) plan.scope='simulation';
  varyAdjacentBodies(brief.slides,plan.slides);
  const originalCompositions = plan.slides.map(p=>p.composition);
  if (design.mode==='auto') readingPlan(brief.slides, plan.slides, pictures);
  const alternativesByPage = plan.slides.map((p,i)=>p.composition!==originalCompositions[i] && originalCompositions[i]);
  const firstChoices=plan.slides.map(p=>p.composition);
  const canvas = design.mode === 'auto' || design.theme === 'stage' ? 'warm' : 'theme';
  if (canvas==='warm') design.bodyPalette = 'visualize';
  const baseCss = (await Promise.all(['reference-layouts.css', 'theme.css', 'body-layouts.css', 'month-plan.css', 'visualize.css', ...(options.style?['stage-styles.css']:[]),...(studio?['editorial.css','editorial-covers.css','editorial-figures.css','studio-direction.css','studio-evidence.css','studio-flow.css']:[])].map(file =>
    readFile(new URL(file, import.meta.url), 'utf8')))).join('\n');
  const background = (art.src ? '[data-composition="' + art.name + '"]{--art:url(' + art.src + ')}' : '');
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, javaScriptEnabled: false });
    while (true) {
      const seen=new Set();
      for (const {meta} of pictures.values()) {
        if (meta.skipped==='repeated-art') delete meta.skipped;
        if (meta.skipped) continue;
        const hashes=meta.hashes??[meta.sha256];
        if (hashes.some(hash=>seen.has(hash))) meta.skipped='repeated-art';
        else for(const hash of hashes) seen.add(hash);
      }
      const cover=pictures.get(1);
      const css=cover && !cover.meta.skipped ? baseCss : baseCss+background;
      const stages = plan.slides.map((p,i) => disabledStages.has(i) ? undefined : stageFor(options,p,pictures.get(p.page),plan.slides.length));
      let previousLead;
      const slides = plan.slides.map((p,i)=>{
        delete p.treatment;delete p.surface;
        const automatic=!options.style && !p.explicit;
        const edition=studio&&!disabledEdits.has(i)?{direction:options.style??(automatic?'auto':'yellow-editorial'),cover:options.cover,
          auto:automatic,previousLead}:null;
        const result=renderSlide(brief.slides[i], p.page, brief, p, design.theme, pictures.get(p.page),options.sourceText,canvas,stages[i],edition);
        if(p.kind==='lead' && p.treatment) previousLead=p.treatment;
        return result;
      });
      await page.setContent(`<!doctype html><html lang="${brief.lang}" data-design="reference" data-theme="${design.theme}" data-canvas="${canvas}" data-cover="${design.cover ?? 'none'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(brief.slides[0].title)}</title><style>${css}
.preview {display:none}
@media screen and (max-width:1279px) {
  body {width:max-content;min-width:100%}
  .slide {margin-left:0}
  .preview {display:block;position:sticky;top:0;left:0;width:100vw;z-index:10;font-size:16px;background:#171c23;color:white}
  .preview summary {cursor:pointer;padding:12px 16px}
  .preview:not([open]) .fit, .preview[open] .full {display:none}
  .preview:not([open]) + .slide {zoom:calc(100vw / 1280px);position:sticky;left:0}
}
</style></head><body>${slides.map((slide,i)=>`<details class="preview"><summary>${i+1} / ${slides.length}　<span class="full">${brief.lang==='ko'?'원본 크기':'Actual size'}</span><span class="fit">${brief.lang==='ko'?'화면 맞춤':'Fit width'}</span></summary></details>`+slide).join('\n')}</body></html>`);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(image=>image.decode()));
      });
      const errors = await page.evaluate(measure, {
        autoOpening: !plan.slides[0].explicit,
        enlarge: plan.slides.map(p=>!p.treatment && canvas==='warm' && !p.explicit && !['lead','cover'].includes(p.kind))
      });
      if (!errors.length) {
        for (const [number,{meta}] of pictures) {
          if (meta.skipped && (meta.origin?.startsWith('svg-') || brief.slides[number-1].layout==='art-cover'))
            throw Error('slide '+number+': requested artwork could not be placed ('+meta.skipped+').');
          if (meta.skipped) console.warn('[art] Slide '+number+': picture skipped ('+meta.skipped+').');
          const p=plan.slides[number-1];
          p.image=meta;
          if (!meta.skipped) {
            p.composition='topic-'+meta.role;
            if (p.kind==='lead' || p.kind==='cover') p.layout='art-cover';
            else {
              p.bodyCandidates=[p.composition,...p.bodyCandidates];
              p.bodySignals=['illustrated-concept'];
              p.bodyFallback=false;
            }
          }
        }
        // Publish the actual trial order only after layout selection finishes.
        for (const [i,p] of plan.slides.entries()) {
          if (p.bodyCandidates && firstChoices[i]!==originalCompositions[i]) {
            p.bodyCandidates=[...new Set([firstChoices[i],...p.bodyCandidates])];
            p.bodyFallback=p.composition!==firstChoices[i];
          }
        }
        // The offline orbit layout can use a CSS ring without a reference photo.
        const first=plan.slides[0];
        if (first.composition===art.name && art.src?.startsWith('data:image/jpeg;base64,')) first.bundledBackground=true;
        const examples = design.mode==='auto' && briefingExamples(brief.slides,plan.slides);
        for (const item of plan.slides) {
          const matched = item.explicit ? undefined : examples?.[item.layout+':'+item.composition];
          item.referencePage = matched ?? ({storage:9, facility:32})[item.composition] ??
            examplePage(item.layout,brief.slides[item.page-1]);
        }
        const renderedCopy = await page.locator('.slide').evaluateAll(slides => slides.map(s => {
          const text = [...s.querySelectorAll(':scope > :is(header, main, aside)')].map(el=>el.innerText).join('');
          return [...text.normalize('NFC').replace(/\s/gu,'')].length;
        }));
        recordStages(options,plan,stages,disabledStages);
        if(studio) {
          design.edition='studio';
          const readings=await page.locator('.slide').evaluateAll(slides=>slides.map(s=>s.dataset.reading));
          for(const [i,reading] of readings.entries())if(reading)plan.slides[i].reading=reading;
          if(plan.slides.every(p=>p.treatment)) design.palette='charcoal-yellow';
          if(plan.slides[0].surface)design.cover=plan.slides[0].surface;
          for(const [i,p] of plan.slides.entries()) {
            if(p.treatment) {p.variant=p.treatment;delete p.styleFallback;}
            else p.editionFallback=disabledEdits.has(i)?'copy-fit':'preserved-layout';
          }
        }
        plan.story = reviewStory(brief.slides,plan.slides,brief.lang,renderedCopy);
        return { html: (await page.content()) + '\n', plan };
      }
      for (const i of new Set(errors.map(e => e.index))) {
        if (plan.slides[i].treatment) {
          if(process.env.PPTX_LAYOUT_DIAGNOSTICS)console.warn('Studio fit',i+1,errors.filter(e=>e.index===i));
          disabledEdits.add(i);
          continue;
        }
        if (stages[i]) {disabledStages.add(i);continue;}
        const p = plan.slides[i];
        const picture=pictures.get(p.page);
        if (picture && !picture.meta.skipped) {
          picture.meta.skipped=errors.find(e=>e.index===i && e.reason)?.reason ?? 'copy-fit';
          continue;
        }
        if (alternativesByPage[i]) {
          p.composition = alternativesByPage[i];
          alternativesByPage[i] = null;
          continue;
        }
        if (p.kind!=='lead' && p.kind!=='cover' && !p.explicit) {
          p.bodyFallback = true;
          if (p.composition !== p.layout) {
            const choice=p.bodyCandidates[p.bodyCandidates.indexOf(p.composition)+1];
            if(p.kind==='architecture' && p.bodySignals.includes('hypothesis') && choice===p.layout) {
              throw Error('slide '+p.page+' ('+p.composition+') '+errors.find(e=>e.index===i).message);
            }
            if (family[p.composition]) p.layout = choice;
            p.composition = choice ?? p.layout;
            continue;
          }
        }
        if (p.composition==='orbit') {
          // Long captions can exceed the safe inner width of the artwork.
          p.layout='type-cover'; p.composition='band'; p.candidates=['type-cover','art-cover'];
          continue;
        }
        const next = p.candidates[p.candidates.indexOf(p.layout) + 1];
        if (!next && !p.explicit && !p.variant && p.layout === 'art-cover') {
          p.variant = p.composition = 'wide';
          continue;
        }
        if (!next) throw Error(`slide ${p.page} (${p.layout}) ` + errors.filter(e => e.index === i).map(e => e.message).join('\n'));
        p.layout = next;
        p.composition = next === 'art-cover' ? (p.variant = 'wide') : next;
      }
    }
  } finally {
    await browser.close();
  }
}
