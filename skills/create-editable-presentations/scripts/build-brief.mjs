#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { launchChromium } from './browser-options.mjs';
import { compareRows, reviewBrief, validateBrief } from './brief-validation.mjs';

const escape = (s) => s.trim().replace(/\s+/g, ' ').replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function renderSlide(slide, index, brief) {
  const { kind, items } = slide;
  const prefix = `s${index + 1}-`;
  const attrs = (id, type = 'text') => `data-deck-id="${prefix}${id}" data-deck-native="${type}" data-deck-editability="${type === 'shape' ? 'preferred' : 'required'}"`;
  const text = (id, cls, content, lines, tag = 'p') =>
    `<${tag} class="${cls}" ${attrs(id)} data-pptx-margin-pt="0" data-limit="${lines}">${escape(content)}</${tag}>`;
  const shape = (id, cls = 'rule', hint = '') => `<div class="${cls}" ${attrs(id, 'shape')}${hint}></div>`;
  const lead = kind === 'lead';
  const closing = kind === 'actions' && index === brief.slides.length - 1 && items.length <= 3;
  const title = text('title', 'title', slide.title, closing ? 5 : lead ? 3 : 2, 'h1');
  const source = slide.source ?? brief.source;
  const folio = String(index + 1).padStart(2, '0') + ' / ' + String(brief.slides.length).padStart(2, '0');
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
    <header>${text('label', 'label', slide.label, 1)}${lead ? '' : title}</header>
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
  for (const slide of document.querySelectorAll('.slide')) {
    const values = [...slide.querySelectorAll('.value')];
    if (values.length) {
      const floor = slide.classList.contains('lead') ? 72 : 52;
      let size = parseFloat(getComputedStyle(values[0]).fontSize);
      while (size > floor && values.some((el) => el.scrollWidth > el.clientWidth)) {
        size -= 2;
        values.forEach((el) => { el.style.fontSize = size + 'px'; });
      }
    }
    for (const el of slide.querySelectorAll('[data-limit]')) {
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
      el.setAttribute('data-pptx-text-mode', 'lines');
      el.replaceChildren(...lines.map((words) => {
        const span = document.createElement('span');
        span.setAttribute('data-pptx-line', '');
        span.textContent = words.join(' ');
        return span;
      }));
      if (lines.length > Number(el.dataset.limit) || el.scrollWidth > el.clientWidth + 1) {
        problems.push(`${el.dataset.deckId}: shorten "${el.innerText.slice(0, 60)}" to fit ${el.dataset.limit} line(s).`);
      }
    }
    const main = slide.querySelector('main').getBoundingClientRect();
    for (const el of slide.querySelectorAll('main [data-limit], main table')) {
      const box = el.getBoundingClientRect();
      if (box.top < main.top - 1 || box.bottom > main.bottom + 1) {
        problems.push(`${el.dataset.deckId}: content exceeds its region. Shorten the copy or reorganize this slide.`);
      }
    }
    for (const cell of slide.querySelectorAll('th, td')) {
      if (cell.scrollWidth > cell.clientWidth + 1) {
        problems.push(`${cell.closest('table').dataset.deckId}: shorten cell "${cell.innerText}".`);
      }
    }
  }
  return problems;
}

export async function buildBrief(brief, { sourceText, expectedSlides } = {}) {
  validateBrief(brief, { sourceText, expectedSlides });
  const css = await readFile(new URL('./brief.css', import.meta.url), 'utf8');
  const markup = `<!doctype html><html lang="${brief.lang}"><head><meta charset="utf-8">
<title>${escape(brief.slides[0].title)}</title><style>${css}</style></head>
<body>${brief.slides.map((s, i) => renderSlide(s, i, brief)).join('\n')}</body></html>`;
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.setContent(markup);
    const problems = await page.evaluate(freezeLines);
    if (problems.length) throw new Error(problems.join('\n'));
    return (await page.content()).replace(/[ \t]+$/gm, '') + '\n';
  } finally {
    await browser.close();
  }
}

export async function runCli(args = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    source: { type: 'string' }, 'expected-slides': { type: 'string' }, help: { type: 'boolean' },
  } });
  const usage = 'node scripts/build-brief.mjs brief.json deck.html [--source=notes.txt] [--expected-slides=4]';
  if (values.help) return console.log(usage);
  const [input, output] = positionals;
  if (positionals.length !== 2 || !/\.html?$/i.test(output)) throw new Error(usage);
  if ([input, values.source].some((f) => f !== undefined && path.resolve(f).toLowerCase() === path.resolve(output).toLowerCase())) {
    throw new Error('Choose an output file separate from the inputs.');
  }
  const brief = JSON.parse((await readFile(input, 'utf8')).replace(/^\uFEFF/, ''));
  const sourceText = values.source === undefined ? undefined : await readFile(values.source, 'utf8');
  const expectedSlides = values['expected-slides'] === undefined ? undefined : Number(values['expected-slides']);
  const html = await buildBrief(brief, { sourceText, expectedSlides });
  for (const message of reviewBrief(brief, { sourceText })) console.warn(`[review] ${message}`);
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, html, 'utf8');
  if (!sourceText) console.warn('No --source input. Numeric grounding was not checked.');
  console.log(`Built ${output} (${brief.slides.length} slides). Review the claims and run qa-html-deck.mjs with --strict and --screenshots.`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  runCli().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
