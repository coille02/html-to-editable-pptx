#!/usr/bin/env node
import { lstatSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { repairField } from './brief-repair.mjs';
import { launchChromium } from './browser-options.mjs';
import { compareRows, reviewBrief, validateBrief } from './brief-validation.mjs';

const escape = (s) => s.trim().replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n+/g, '\n').replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function renderSlide(slide, index, brief, design, renderer) {
  const { kind, items } = slide;
  const prefix = `s${index + 1}-`;
  const attrs = (id, type = 'text') => `data-deck-id="${prefix}${id}" data-deck-native="${type}" data-deck-editability="${type === 'shape' ? 'preferred' : 'required'}"`;
  const text = (id, cls, content, lines, tag = 'p') =>
    `<${tag} class="${cls}" ${attrs(id)} data-pptx-margin-pt="0" data-limit="${lines}">${escape(content)}</${tag}>`;
  const shape = (id, cls = 'rule', hint = '') => `<div class="${cls}" ${attrs(id, 'shape')}${hint}></div>`;
  const lead = kind === 'lead';
  const decision = kind === 'actions' && index === brief.slides.length - 1;
  const closing = decision && items.length <= 3;
  const title = text('title', 'title', slide.title, closing ? 5 : lead ? 3 : 2, 'h1');
  const source = slide.source ?? brief.source;
  const folio = String(index + 1).padStart(2, '0') + ' / ' + String(brief.slides.length).padStart(2, '0');
  if (renderer) {
    const markup = renderer(slide, index, brief, { text, shape, attrs, escape, source, folio, compareRows, design });
    if (markup) return markup;
  }
  let body;
  if (lead) {
    body = `<div>${title}${text('body', 'body', slide.body, 4)}</div>
      <div class="focal">${text('value', 'value', slide.value, 1)}${text('caption', 'caption', slide.caption, 2)}</div>`;
  } else if (kind === 'table') {
    const rows = slide.compare ? compareRows(slide.rows, brief.lang) : slide.rows;
    const row = (cells, tag) => `<tr>${cells.map((cell) => `<${tag}>${escape(cell)}</${tag}>`).join('')}</tr>`;
    const cols = rows[0].length;
    const paired = rows.length <= 4 && cols === 3 &&
      rows.slice(1).every((row) => row.slice(1).every((cell) => cell.length <= 10 && /\d/.test(cell)));
    const first = cols === 2 ? 40 : cols === 3 ? 36 : 28;
    const widths = slide.compare ? [29, 19, 19, 33] : rows[0].map((_, i) => i ? (100 - first) / (cols - 1) : first);
    const variant = slide.compare ? 'paired comparison' : paired ? 'paired' : 'data';
    body = `<table class="${variant}" ${attrs('table', 'table')} data-rows="${rows.length}" data-pptx-table-mode="native" data-pptx-preview-native="true">
      <colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>
      <thead>${row(rows[0], 'th')}</thead>
      <tbody>${rows.slice(1).map((cells) => row(cells, 'td')).join('\n')}</tbody></table>`;
  } else if (kind === 'architecture') {
    const nodes = items.map(([topic, detail], i) => {
      const key = `item-${i + 1}`;
      return `<div class="node">${text(key + '-topic', 'topic', topic, 1)}${text(key + '-detail', 'detail', detail, 2)}</div>`;
    });
    const links = ['inlet', 'fork', 'upper', 'lower'].map(id => shape(id, id, ' data-pptx-shape="line"'));
    body = nodes.join('\n') + `<div class="links">${links.join('')}</div>`;
  } else {
    body = items.map(([a, b, c], i) => {
      const key = `item-${i + 1}`;
      if (kind === 'metrics') return `<div class="metric">${shape(key + '-rule')}
        ${text(key + '-label', 'topic', a, 1)}${text(key + '-value', 'value', b, 1)}
        ${text(key + '-detail', 'detail', c, 3)}</div>`;
      if (kind === 'steps') return `<div class="step">${text(key + '-period', 'period', a, 1)}
        <div class="track">${shape(key + '-link')}${shape(key + '-dot', 'dot', ' data-pptx-shape="ellipse"')}</div>
        ${text(key + '-action', 'topic', b, 2)}${text(key + '-detail', 'detail', c, 3)}</div>`;
      return `<div class="action">${shape(key + '-rule')}
        ${text(key + '-topic', 'topic', a, 2)}${text(key + '-detail', 'detail', b, 2)}</div>`;
    }).join('\n');
  }
  return `<section class="slide ${kind}${closing ? ' closing' : ''}" data-pptx-slide data-size="${items?.length ?? 0}" aria-label="${escape(slide.title)}">
    ${decision && design !== 'classic' ? shape('decision-fill', 'decision-fill') + '\n    ' : ''}<header>${text('label', 'label', slide.label, 1)}${lead ? '' : title}</header>
    ${lead ? shape('lead-rule', 'rule lead-rule') : ''}
    <main style="--n:${items?.length ?? 1}">${body}</main>
    ${lead ? '' : shape('note-mark', 'note-mark') + '<div class="note">' + text('note', '', slide.note, 2) + '</div>'}
    ${shape('footer-rule', 'rule foot-rule')}
    <footer>${text('source', 'source-note', source, 1)}${text('page', 'page-num', folio, 1)}</footer>
  </section>`;
}

// Freeze the actual CSS line breaks so the PPTX and Slides renderers can
// position native lines independently. Never truncate or rasterize copy.
async function freezeLines() {
  await document.fonts.ready;
  const problems = [];
  const adaptive = document.documentElement.dataset.design === 'adaptive';
  function freezeText(el, tolerance = 1) {
    const node = el.firstChild;
    const range = document.createRange();
    const lines = [];
    let top;
    // Word boundaries avoid splitting a Korean syllable cluster or a
    // currency value. The style uses keep-all and collapsed whitespace.
    for (const match of node.data.matchAll(/\S+/gu)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const y = range.getBoundingClientRect().top;
      if (!lines.length || Math.abs(y - top) > parseFloat(getComputedStyle(el).fontSize) / 2) {
        lines.push([]);
        top = y;
      }
      lines.at(-1).push(match[0]);
    }
    el.replaceChildren(...lines.map((words) => {
      const span = document.createElement('span');
      span.setAttribute('data-pptx-line', '');
      span.textContent = words.join(' ');
      return span;
    }));
    return lines.length > Number(el.dataset.limit) || el.scrollWidth > el.clientWidth + tolerance;
  }

  function overflows(el, tolerance = 0) {
    const original = el.firstChild;
    const overflow = freezeText(el, tolerance);
    el.replaceChildren(original);
    return overflow;
  }

  function fitLead(slide, value, floor) {
    const title = slide.querySelector('h1');
    if (!overflows(title, 1)) return;
    const grid = slide.querySelector('main');
    const body = slide.querySelector('.body');
    const caption = slide.querySelector('.caption');
    let low = title.clientWidth;
    let high = low + value.clientWidth;
    while (high - low > 1) {
      const width = Math.floor((low + high) / 2);
      grid.style.setProperty('--lead-width', width + 'px');
      if (overflows(title) || overflows(body)) low = width;
      else high = width;
    }
    grid.style.setProperty('--lead-width', high + 'px');
    value.style.fontSize = floor + 'px';
    if (overflows(caption) || overflows(value)) grid.style.removeProperty('--lead-width');
    value.style.removeProperty('font-size');
  }
  for (const [i, slide] of document.querySelectorAll('.slide').entries()) {
    const report = (el, reason, field) => {
      const id = el.dataset.deckId;
      if (!field) {
        field = id.slice(id.indexOf('-') + 1);
        const item = /^item-(\d+)-/.exec(field);
        if (item) {
          const cells = [...el.parentElement.querySelectorAll('[data-limit]')];
          field = `items[${item[1] - 1}][${cells.indexOf(el)}]`;
        }
      }
      problems.push({ index: i, message: `${id}: ${reason}`, field: `slide ${i + 1}.${field}` });
    };
    // In the shared evidence layouts, flex items otherwise expand to the
    // longest token and can hide overflow from the per-field measurements.
    for (const el of slide.querySelectorAll('.vz-summary-stack .vz-num, aside .vz-note')) {
      el.style.minWidth = '0';
    }
    for (const el of slide.querySelectorAll('.vz-num,.vz-amount')) {
      let size = parseFloat(getComputedStyle(el).fontSize);
      const min = el.classList.contains('vz-num') ? 56 : 26;
      while (size > min && overflows(el)) el.style.fontSize = (size -= 2) + 'px';
    }
    const values = [...slide.querySelectorAll('.value')];
    if (values.length) {
      const lead = slide.classList.contains('lead');
      const floor = lead ? 72 : 52;
      if (lead) fitLead(slide, values[0], floor);
      let size = parseFloat(getComputedStyle(values[0]).fontSize);
      while (size > floor && values.some((el) => el.scrollWidth > el.clientWidth)) {
        size -= 2;
        values.forEach((el) => { el.style.fontSize = size + 'px'; });
      }
    }
    for (const el of slide.querySelectorAll('[data-limit]')) {
      el.setAttribute('data-pptx-text-mode', 'lines');
      if (freezeText(el)) {
        report(el, `shorten "${el.innerText.slice(0, 60)}" to fit ${el.dataset.limit} line(s).`);
      }
      if (document.documentElement.dataset.design) {
        // Preserve browser line breaks. Never round native type up past its box.
        const pt = parseFloat(getComputedStyle(el).fontSize) * 0.75;
        const nativePt = Math.floor(pt * 2) / 2;
        if (nativePt !== pt) {
          for (const line of el.children) line.dataset.pptxFontScale = String(nativePt / pt);
        }
      }
    }
    if (adaptive) {
      // A grid or flex item can grow past the slide without overflowing itself.
      const bounds = slide.getBoundingClientRect();
      const range = document.createRange();
      for (const el of slide.querySelectorAll('[data-limit]')) {
        range.selectNodeContents(el);
        const box = range.getBoundingClientRect();
        if (box.left < bounds.left - 1 || box.right > bounds.right + 1 ||
            box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1) {
          report(el, 'text extends beyond the slide. Shorten the copy or choose a wider layout.');
        }
      }
    }
    const main = slide.querySelector('main').getBoundingClientRect();
    for (const el of slide.querySelectorAll('main [data-limit], main table')) {
      const box = el.getBoundingClientRect();
      const unit = el.closest('.ad-reading-rail .ad-unit')?.getBoundingClientRect();
      if (unit && (box.top < unit.top + 7 || box.bottom > unit.bottom - 7)) {
        report(el, 'copy too close to a dividing line. Use a wider layout or shorten the item.');
      } else if (box.top < main.top - 1 || box.bottom > main.bottom + 1) {
        report(el, 'content exceeds its region. Shorten the copy or reorganize this slide.');
      }
    }
    const oversized = [...slide.querySelectorAll('th, td')].filter(cell => {
      if (cell.scrollWidth > cell.clientWidth + 1) return true;
      if (cell.clientHeight <= main.height) return false;
      const range = document.createRange();
      range.selectNodeContents(cell);
      return range.getBoundingClientRect().height > main.height;
    });
    if (oversized.length === 1) {
      const [cell] = oversized;
      report(cell.closest('table'), `shorten cell "${cell.innerText.slice(0, 60)}".`, `rows[${cell.parentElement.rowIndex}][${cell.cellIndex}]`);
    } else if (oversized.length > 1) {
      report(oversized[0].closest('table'), 'shorten the overflowing cells or reorganize this slide.');
    }
  }
  return problems;
}

// The public JS API defaults to the original fixed grid. The lower-level
// command selects its historical theme explicitly, as does create-presentation.
export async function buildBrief(brief, { sourceText, expectedSlides, design = 'classic' } = {}) {
  if (!['classic', 'kakaopay', 'kakaopay-yellow', 'training', 'adaptive'].includes(design)) {
    throw new Error('Choose --design=adaptive, --design=kakaopay, --design=kakaopay-yellow, --design=training or --design=classic.');
  }
  validateBrief(brief, { sourceText, expectedSlides });
  if (brief.slides[0].kind==='cover') throw Error('Use create-presentation.mjs --design=reference for a standalone cover.');
  let css = await readFile(new URL('./brief.css', import.meta.url), 'utf8');
  if (design !== 'training' && brief.slides.some(s => s.kind === 'architecture')) {
    css += await readFile(new URL('./architecture.css', import.meta.url), 'utf8');
  }
  let renderer;
  if (design === 'adaptive') {
    renderer = (await import('./adaptive.mjs')).renderAdaptive;
    for (const sheet of ['evidence-layout', 'training', 'adaptive']) {
      css += await readFile(new URL('./' + sheet + '.css', import.meta.url), 'utf8');
    }
  } else if (design === 'training') {
    renderer = (await import('./training.mjs')).renderTraining;
    css += await readFile(new URL('./training.css', import.meta.url), 'utf8');
  } else if (design !== 'classic') {
    renderer = (await import('./evidence-layout.mjs')).renderEvidence;
    css += await readFile(new URL('./evidence-layout.css', import.meta.url), 'utf8');
  }
  css += '\n[data-limit]:not(:has([data-pptx-line])) { white-space: pre-line; }';
  const preset = design === 'classic' ? '' : ` data-design="${design}"`;
  const choices = brief.slides.map((s, i) => [renderSlide(s, i, brief, design, renderer)].flat());
  const markup = () => `<!doctype html><html lang="${brief.lang}"${preset}><head><meta charset="utf-8">
<title>${escape(brief.slides[0].title)}</title><style>${css}</style></head>
<body>${choices.map(([html]) => html).join('\n')}</body></html>`;
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    // A layout change can free space without changing the evidence. Retry only
    // affected pages, then report the original schema field if none can fit.
    let problems;
    while (true) {
      await page.setContent(markup());
      problems = await page.evaluate(freezeLines);
      const retry = new Set(problems.map(p => p.index).filter(i => choices[i].length > 1));
      if (!retry.size) break;
      for (const i of retry) choices[i].shift();
    }
    if (problems.length) {
      const first = problems.find(problem => !problem.field.endsWith('.table')) ?? problems[0];
      throw Object.assign(new Error(problems.map(p => p.message).join('\n')),
        { briefField: first.field, fieldError: first.message });
    }
    return (await page.content()).replace(/[ \t]+$/gm, '') + '\n';
  } finally {
    await browser.close();
  }
}

export async function runCli(args = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    source: { type: 'string' }, 'expected-slides': { type: 'string' }, design: { type: 'string' }, help: { type: 'boolean' },
    'repair-command': { type: 'string' }, 'repaired-brief': { type: 'string' }, 'repair-include-source': { type: 'boolean' },
  } });
  const usage = 'node scripts/build-brief.mjs brief.json deck.html [--source=notes.txt] [--expected-slides=4] ' +
    '[--design=adaptive|kakaopay|kakaopay-yellow|training|classic] [--repair-command=PATH [--repair-include-source] [--repaired-brief=new.json]]';
  if (values.help) return console.log(usage);
  const [input, output] = positionals;
  if (positionals.length !== 2 || !/\.html?$/i.test(output)) throw new Error(usage);
  const { 'repair-command': command, 'repaired-brief': repaired, 'repair-include-source': includeSource } = values;
  if (command === '' || (repaired !== undefined && (!command || !/\.json$/i.test(repaired))) ||
      (includeSource && (!command || !values.source))) throw new Error(usage);
  const canonical = file => path.resolve(file).toLowerCase();
  const inputs = [input, values.source, command].filter(Boolean).map(canonical);
  for (const file of [output, repaired].filter(Boolean)) {
    if (inputs.includes(canonical(file))) throw new Error('Choose an output file separate from the inputs.');
    if (command && lstatSync(file, { throwIfNoEntry: false })) throw new Error(`Choose a new output file for repair. ${file} exists.`);
  }
  const brief = JSON.parse((await readFile(input, 'utf8')).replace(/^\uFEFF/, ''));
  const sourceText = values.source === undefined ? undefined : await readFile(values.source, 'utf8');
  const expectedSlides = values['expected-slides'] === undefined ? undefined : Number(values['expected-slides']);
  let html;
  for (let attempt = 1; ; attempt++) {
    try {
      html = await buildBrief(brief, { sourceText, expectedSlides, design: values.design ?? 'kakaopay' });
      break;
    } catch (error) {
      if (!command || attempt > 3 || !error.briefField) throw error;
      repairField(brief, error, command, attempt, includeSource ? sourceText : undefined);
    }
  }
  for (const message of reviewBrief(brief, { sourceText })) console.warn(`[review] ${message}`);
  await mkdir(path.dirname(output), { recursive: true });
  if (repaired) {
    await mkdir(path.dirname(repaired), { recursive: true });
    await writeFile(repaired, JSON.stringify(brief, null, 2) + '\n', { flag: 'wx' });
  }
  await writeFile(output, html, { flag: command ? 'wx' : 'w' });
  if (!sourceText) console.warn('No --source input. Numeric grounding was not checked.');
  console.log(`Built ${output} (${brief.slides.length} slides). Review the claims and run qa-html-deck.mjs with --strict and --screenshots.`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  runCli().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
