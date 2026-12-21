import {coverDirection, rateBasis} from './cover-direction.mjs';
import {bodyChoice, composeBody, decision, timedSeries, varyAdjacentBodies} from './body-layouts.mjs';
import {artPlan, loadArtwork} from './topic-art.mjs';
import {paletteFor,selectDesign} from './design-selector.mjs';
import {artCompositions, coverArt, chartAccent} from './theme-art.mjs';
import { readFile } from 'node:fs/promises';
import { launchChromium } from './browser-options.mjs';
import { compareRows, validateBrief } from './brief-validation.mjs';
import { reviewStory } from './story-review.mjs';
import { isSimulation, simulationPages } from './qa-facts.mjs';
import { canChart, monthlyTrend, renderBars } from './reference-layout-charts.mjs';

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
  return defaultPage[layout];
}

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

function elements(page) {
  const attrs = (id, type = 'text') => `data-deck-id="s${page}-${id}" data-deck-native="${type}" data-deck-editability="required"`;
  const text = (id, cls, content, lines = 2, style = '') => {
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
    const rate = j>0 && tag==='td' && /^\d+(?:\.\d+)?\s?%$/.test(v);
    const cls = active ? 'active' : numeric[j] ? 'numeric' : '';
    return `<${tag} class="${cls}"${rate ? ' data-rate' : ''}>${escape(v)}</${tag}>`;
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

function renderSlide(s, page, brief, plan, theme, picture, sourceText) {
  const illustrated=picture && !picture.meta.skipped;
  const icons=illustrated && picture.icons;
  const concept=illustrated && s.kind!=='lead';
  const layout=illustrated && !concept?'art-cover':plan.layout;
  const composition=illustrated?'topic-'+picture.meta.role:plan.composition;
  const custom = !concept && s.kind !== 'lead' && composition !== layout;
  const wide = plan.variant === 'wide';
  const api = {...elements(page), sourceText, accent: chartAccent[theme], trend: plan.bodySignals?.includes('monthly-trend')};
  const { text, shape } = api;
  const split = !concept && ['worked-example','handoff-log','editorial-index'].includes(layout);
  const count = s.items?.length || s.rows?.length || 1;
  let body;
  if (s.kind === 'lead') {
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
  } else if (custom) {
    body = composeBody(s, plan, api, s.kind==='table' ? nativeTable(s,layout,brief.lang,api) : '');
  } else {
    const content = concept ? itemsBody(s,'illustration',api) : layout === 'bar-comparison' ? renderBars(s, brief.lang, api) :
      s.kind === 'table' ? nativeTable(s, layout, brief.lang, api) :
      s.kind === 'architecture' ? hierarchy(s, layout, api) : itemsBody(s, layout, api);
    body = (split ? shape('field','field') : '') +
      '<header>' + text('label', 'label', s.label, split ? 2 : 1) + text('title', '', s.title, split ? 5 : 2) + '</header>' +
      '<main>' + content + '</main><aside>' + shape('note-rule', 'note-rule') + text('note', 'note', s.note, split ? 5 : 2) + '</aside>';
  }
  const folio = [page, brief.slides.length].map(v => String(v).padStart(2, '0')).join(' / ');
  const credit=s.source??brief.source;
  const showSource=!/^(?:원문|source)$/i.test(credit.trim());
  const footer = '<footer>' + (showSource?text('source','source-note',credit,1):'') +
    (page===1 && s.kind==='lead' && !plan.explicit?'':text('page','page-num',folio,1,'margin-left:auto'))+'</footer>';
  const concise = !s.compare && ((layout === 'checklist' || (s.kind==='actions' && layout==='evidence-pair')) && count <= 4 &&
    s.items.every(([t,d]) => t.length <= 8 && d.length <= 22) && s.note.length <= 34 ||
    layout === 'number-table' && count <= 5 && s.rows[0].length <= 3 &&
    s.rows.every(row => row.every(cell => cell.length <= 9)));
  const duration = layout==='bar-comparison' && plan.bodySignals?.includes('aligned-durations');
  if (illustrated && !icons) {
    const alt=brief.lang==='ko'?'개념 이미지':'Concept illustration';
    body+='<img class="illustration" '+api.attrs('art','image')+' src="'+picture.src+'" alt="'+alt+'">';
  }
  const classes = icons ? 'icon-columns' : illustrated ? (concept?'concept':'lead photo') : custom ? 'body-auto' : [s.kind,layout,duration && 'duration',split && 'split',wide && 'wide'].filter(Boolean).join(' ');
  return `<section class="slide ${classes}${page===1 && s.kind==='lead'?' '+coverDirection(s,theme,brief.lang):''}" style="--n:${count}"${concise ? ' data-brief' : ''} data-size="${count}" data-pptx-slide data-layout="${layout}" data-composition="${composition}" aria-label="${escape(s.title)}">${body}${footer}</section>`;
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
      el.replaceChildren(...el.textContent.replace(/\bS3 (Tables|Metadata)/g,'S3\u00a0$1').split(/([^\S\u00a0]+)/u).map(part => {
        if (!part.trim()) return part;
        const word = document.createElement('span');
        word.style.whiteSpace = 'nowrap';
        word.textContent = part.replaceAll('\u00a0',' ');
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
    for (const image of slide.querySelectorAll('.illustration')) {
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

export async function renderReference(brief, options = {}) {
  // Validate even when used outside the CLI. The CLI separately checks source
  // grounding and the requested slide count before this rendering pass.
  validateBrief({ ...brief, slides: brief.slides.map(({ layout, ...s }) => s) });
  const design = selectDesign(options.originalBrief ?? brief, options);
  design.palette=paletteFor(design.theme);
  const first = brief.slides[0];
  const simulation = simulationPages(options.sourceText).has(1) && !isSimulation([first.title,first.label,first.body].join(' '));
  if(simulation) {
    const prefix = brief.lang==='ko' ? '가상 사례' : 'Simulation';
    brief = {...brief, slides:[{...first,label:prefix+' · '+first.label},...brief.slides.slice(1)]};
  }
  brief.slides.forEach((s,i)=>{
    if (Object.hasOwn(s,'layout')) checkOverride(s,i+1,brief.lang);
  });
  if (options.planning) return artPlan(brief,design.theme,options.sourceText);
  const pictures=await loadArtwork(brief, design.theme, options);
  const art = options.art==='off' ? {} : await coverArt(brief, design.theme, options.sourceText ?? '');
  // Preserve the more specific hardware photograph when the same subject is
  // available both ways. Explicit images and lightweight installs still work.
  const coverImage = pictures.get(1)?.meta;
  if (art.src && coverImage?.origin==='vector' &&
      ((art.name==='storage' && ['cluster','disk','rack','hw-ceph','hw-object-storage'].includes(coverImage.subject)) ||
       (art.name==='facility' && ['rack','hw-server-return','hw-physical-server'].includes(coverImage.subject)))) pictures.delete(1);
  const plan = { lang: brief.lang, design, slides: brief.slides.map((s, i) => {
    const page = i + 1;
    const explicit = Object.hasOwn(s, 'layout');
    const candidates = explicit ? [s.layout] : alternatives(s, page, brief.lang);
    const trend = !explicit && monthlyTrend(s, brief.lang);
    const timed = !explicit && !trend && timedSeries(s, brief.lang);
    if ((timed || trend) && !candidates.includes('bar-comparison')) candidates.unshift('bar-comparison');
    const illustrated = !i && artCompositions.includes(art.name);
    const layout = illustrated ? 'art-cover' : candidates[0];
    const entry = {page,kind:s.kind,layout,candidates:illustrated ? [layout] : candidates,explicit,
      composition:(!i && art.name) || layout};
    if (s.kind==='lead') return entry;
    const fit = explicit ? null : bodyChoice(s,layout);
    return {...entry, bodySignals: explicit ? ['user-layout'] : trend ? ['monthly-trend'] : timed ? ['aligned-durations'] : [s.kind],
      bodyFallback:false, ...fit, bodyCandidates:fit ? [fit.composition,...candidates] : candidates};
  }) };
  if(simulation) plan.scope='simulation';
  varyAdjacentBodies(brief.slides,plan.slides);
  const baseCss = (await Promise.all(['reference-layouts.css', 'theme.css', 'body-layouts.css'].map(file =>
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
      const slides = plan.slides.map((p, i) => renderSlide(brief.slides[i], p.page, brief, p, design.theme, pictures.get(p.page),options.sourceText));
      await page.setContent(`<!doctype html><html lang="${brief.lang}" data-design="reference" data-theme="${design.theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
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
      const errors = await page.evaluate(measure);
      if (!errors.length) {
        for (const [number,{meta}] of pictures) {
          const p=plan.slides[number-1];
          p.image=meta;
          if (!meta.skipped) {
            p.composition='topic-'+meta.role;
            if (p.kind==='lead') p.layout='art-cover';
            else {
              p.bodyCandidates=[p.composition,...p.bodyCandidates];
              p.bodySignals=['illustrated-concept'];
              p.bodyFallback=false;
            }
          }
        }
        for (const item of plan.slides) item.referencePage = ({storage:9, facility:32})[item.composition] ?? examplePage(item.layout, brief.slides[item.page - 1]);
        plan.story = reviewStory(brief.slides,plan.slides);
        return { html: (await page.content()) + '\n', plan };
      }
      for (const i of new Set(errors.map(e => e.index))) {
        const p = plan.slides[i];
        const picture=pictures.get(p.page);
        if (picture && !picture.meta.skipped) {
          picture.meta.skipped=errors.find(e=>e.index===i && e.reason)?.reason ?? 'copy-fit';
          continue;
        }
        if (p.kind!=='lead' && !p.explicit) {
          p.bodyFallback = true;
          if (p.composition !== p.layout) {
            const choice=p.bodyCandidates[p.bodyCandidates.indexOf(p.composition)+1];
            if(p.kind==='architecture' && p.bodySignals.includes('hypothesis') && choice===p.layout) {
              throw Error('slide '+p.page+' ('+p.composition+') '+errors.find(e=>e.index===i).message);
            }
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
