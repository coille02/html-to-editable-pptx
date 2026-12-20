#!/usr/bin/env node
// Static, self-contained HTML only. Check measured content, not decorative shapes.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { launchChromium } from './browser-options.mjs';

const usage = 'node scripts/qa-layout.mjs deck.html [--compare=other.html] [--json]';

async function inspect() {
  await document.fonts.ready;
  const native = kind => ['data-deck-native', 'data-pptx-native', 'data-pptx-native-auto']
    .map(attr => `[${attr}~="${kind}"]`).join(',');
  const text = native('text');
  const table = native('table');
  const chart = native('chart') + ',[data-pptx-chart]';
  const group = table + ',' + chart;
  const foot = 'footer,.source-note,.page-num,.folio,[role="doc-footnote"]';
  const exempt = '[data-qa-overlap-ok="true"],[data-pptx-overlap-ok="true"]';
  const visible = el => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const id = el => el.dataset.deckId || el.id || el.textContent.trim().slice(0, 40) || el.localName;
  // Solid, opaque native cells only. Artwork and transparent fills need a rendered review.
  function luminance(color) {
    const parts = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
    if (!parts) return null;
    return parts.slice(1).reduce((value,channel,i)=>{
      const v=Number(channel)/255;
      return value + [0.2126,0.7152,0.0722][i] * (v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    },0);
  }
  const slides = document.querySelectorAll('[data-pptx-slide]');
  return [...slides].map(slide => {
    const frame = slide.getBoundingClientRect();
    const errors = [], boxes = [], geometry = [], headers = [];
    // Keep the exact signatures for --compare. For flow review, separate the
    // recurring masthead from the evidence, even in flat h1+p markup.
    const area = el => {
      const r = el.getBoundingClientRect();
      return [(r.x - frame.x) / frame.width, (r.y - frame.y) / frame.height,
        r.width / frame.width, r.height / frame.height];
    };
    const title = slide.querySelector('h1,header h2,[data-slide-title]');
    const sub = title?.nextElementSibling;
    let heading;
    if (sub?.matches('p,.subtitle,[data-subtitle]') && !sub.closest(foot) && visible(title) && visible(sub)) {
      const [x,y,,height] = area(title), [sx,sy] = area(sub);
      const gap = sy - y - height;
      if (y < .23 && gap >= -.01 && gap < .06 && Math.abs(x - sx) < .06 &&
          parseFloat(getComputedStyle(sub).fontSize) < parseFloat(getComputedStyle(title).fontSize)) {
        heading = [[getComputedStyle(title).textAlign,x,y], [getComputedStyle(sub).textAlign,sx,sy]];
      }
    }
    const body = [];
    let hasText = false;
    function check(el, rect, from) {
      // Use actual glyph runs for text. CSS columns and line boxes often intentionally touch.
      for (let node = from; node; node = node.parentElement) {
        const css = getComputedStyle(node);
        const r = node.getBoundingClientRect();
        if (((node === slide || css.overflowX !== 'visible') && (rect.left < r.left - 2 || rect.right > r.right + 2)) ||
            ((node === slide || css.overflowY !== 'visible') && (rect.top < r.top - 3 || rect.bottom > r.bottom + 3))) {
          errors.push({ code: 'cropped', item: id(el), by: node === slide ? 'slide' : id(node) });
          break;
        }
        if (node === slide) break;
      }
      // A table is one obstacle. Check its cell runs for clipping but never compare
      // them again to the table itself, nested content or unrelated labels.
      if (el.closest(exempt) || (el.matches(table) && from !== el.parentElement)) return;
      for (const [other, r] of boxes) {
        if (el.contains(other) || other.contains(el)) continue;
        const w = Math.min(rect.right, r.right) - Math.max(rect.left, r.left);
        const h = Math.min(rect.bottom, r.bottom) - Math.max(rect.top, r.top);
        if (w > 3 && h > 3 && w * h > 0.15 * Math.min(rect.width * rect.height, r.width * r.height)) {
          errors.push({ code: 'overlap', item: id(el), with: id(other) });
        }
      }
      boxes.push([el, rect]);
    }
    for (const el of slide.querySelectorAll(text + ',' + group)) {
      if (el.parentElement.closest(group + ',' + text) || el.closest('[data-speaker-notes],.speaker-notes')) continue;
      if (!visible(el)) {
        if (el.matches(text) && el.matches('[data-deck-editability="required"],[data-pptx-editability="required"]')) {
          errors.push({ code: 'hidden-text', item: id(el) });
        }
        continue;
      }
      const type = el.matches(table) ? 'table' : el.matches(chart) ? 'chart' : 'text';
      const r = el.getBoundingClientRect();
      if (!el.closest(foot)) {
        // Quantize coordinates on a 100 × 100 grid. Colors, DOM order and labels do not count as layout.
        const q = x => Math.round(100 * x);
        const positions = el.closest('header') ? headers : geometry;
        positions.push([type, q((r.x - frame.x) / frame.width), q((r.y - frame.y) / frame.height),
          q(r.width / frame.width), q(r.height / frame.height)]);
        const [x,y,w,h] = area(el);
        if (positions === geometry && el !== title && !(heading && el === sub) &&
            !(type === 'text' && (y >= .90 || (y < .09 && title)))) {
          body.push([type,x,y,w,h]);
        }
      }
      if (type !== 'text') check(el, r, el.parentElement);
      if (type === 'chart') continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let painted = false;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const value = node.data.trim();
        if (!value || !visible(node.parentElement) || node.parentElement.closest(chart)) continue;
        const cell = node.parentElement.closest('th,td');
        if (type==='table' && cell && getComputedStyle(cell).backgroundImage==='none') {
          const fg=luminance(getComputedStyle(node.parentElement).color);
          const bg=luminance(getComputedStyle(cell).backgroundColor);
          if (fg!==null && bg!==null && (Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05)<3) {
            errors.push({code:'cell-contrast', item:id(el), row:cell.parentElement.rowIndex+1,column:cell.cellIndex+1});
          }
        }
        const range = document.createRange();
        const start = node.data.indexOf(value);
        range.setStart(node, start);
        range.setEnd(node, start + value.length);
        for (const rect of range.getClientRects()) {
          if (!rect.width || !rect.height) continue;
          painted = true;
          if (!el.closest(foot)) hasText = true;
          // Korean font ascenders and descenders may span 1.45 em. Discard the
          // surplus leading to avoid marking tight, legible headlines as collisions.
          const em = parseFloat(getComputedStyle(node.parentElement).fontSize);
          const pad = Math.max(0, (rect.height - em) / 2);
          check(el, new DOMRect(rect.x, rect.y + pad, rect.width, rect.height - 2 * pad), node.parentElement);
        }
      }
      if (!painted) errors.push({ code: 'empty-text', item: id(el) });
    }
    if (!hasText && !slide.matches('[data-pptx-decorative="true"],[aria-hidden="true"]')) {
      errors.push({ code: 'missing-text', item: 'no visible native text or table content' });
    }
    const signature = JSON.stringify((geometry.length ? geometry : headers).sort());
    const layout = slide.dataset.layout || signature;
    // A panel needs a visible surface and evidence inside. This also finds
    // background rectangles with sibling text in absolute-position layouts.
    const panels = [];
    for (const el of slide.querySelectorAll('div,article,aside,li,[data-card]')) {
      if (el.closest(foot + ',' + group + ',header') || !visible(el)) continue;
      const [x,y,w,h] = area(el);
      if (w < .13 || w > .49 || h < .12 || h > .73) continue;
      const css = getComputedStyle(el);
      if (css.backgroundColor === 'rgba(0, 0, 0, 0)' && parseFloat(css.borderWidth) === 0) continue;
      if (body.some(([,a,b,c,d]) => a >= x-.01 && b >= y-.01 && a+c <= x+w+.01 && b+d <= y+h+.01)) {
        panels.push(['panel',x,y,w,h]);
      }
    }
    return { layout, signature, heading, body, panels, errors: [...new Map(errors.map(e => [JSON.stringify(e), e])).values()] };
  });
}

// Compare one-to-one against each family's first example. Small shifts,
// different labels and a single added caption can still read as one layout.
function similar(a,b) {
  const pending = b.slice();
  let hits = 0;
  for (const [kind,x,y,w,h] of a) {
    const index = pending.findIndex(([type,u,v,width,height]) => type === kind &&
      Math.abs(x-u) < .03 && Math.abs(y-v) < .03 && (w === undefined ||
      ((kind === 'text' || Math.abs(w-width) < .06) && Math.abs(h-height) < .05)));
    if (index >= 0) { pending.splice(index,1); hits++; }
  }
  return hits >= .8 * Math.max(a.length,b.length);
}

function reviewFlow(slides, file, report) {
  const seen = new Set();
  for (const [key, code] of [['heading','uniform-heading'], ['panels','recurring-panels'], ['body','recurring-body']]) {
    const families = [];
    slides.forEach((slide,i) => {
      const items = slide[key];
      if (!items || (key !== 'heading' && items.length < 3)) return;
      const found = families.find(f => similar(f.items,items));
      if (found) found.pages.push(i+1);
      else families.push({items,pages:[i+1]});
    });
    for (const {pages} of families) {
      if (key === 'heading') {
        if (pages.length < 5 || pages.length < slides.length * .7) continue;
      } else {
        // A single comparison sequence can benefit from stable coordinates.
        if (pages.length < 3 || pages.at(-1) - pages[0] === pages.length - 1) continue;
        if (seen.has(String(pages))) continue;
        seen.add(String(pages));
      }
      report.warnings.push({ file, code, pages });
    }
  }
}

async function scan(browser, file, report) {
  const html = await readFile(file, 'utf8');
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, javaScriptEnabled: false, serviceWorkers: 'block' });
  try {
    await page.route('**/*', route => route.abort());
    const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'">`;
    await page.setContent('<!doctype html>' + csp + html, { timeout: 15000 });
    const slides = await page.evaluate(inspect);
    if (!slides.length) report.errors.push({ file, code: 'no-slides', item: 'expected [data-pptx-slide]' });
    let start = 0;
    slides.forEach(({ layout, errors }, i) => {
      report.errors.push(...errors.map(e => ({ file, slide: i + 1, ...e })));
      if (layout !== slides[i - 1]?.layout) start = i;
      if (layout !== slides[i + 1]?.layout && i - start >= 2) {
        report.warnings.push({ file, code: 'repeated-layout', from: start + 1, to: i + 1 });
      }
    });
    reviewFlow(slides, file, report);
    return slides;
  } finally {
    await page.close();
  }
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    compare: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return console.log(usage);
  if (positionals.length !== 1 || values.compare === '') throw new Error(usage);
  const [file] = positionals;
  const report = { file, slides: 0, errors: [], warnings: [] };
  const browser = await launchChromium();
  try {
    const slides = await scan(browser, file, report);
    report.slides = slides.length;
    if (values.compare) {
      const other = await scan(browser, values.compare, report);
      const start = slides.length > 1 ? 1 : 0; // A new cover alone does not constitute a new theme.
      const same = slides.flatMap(({ signature }, i) => i >= start && signature === other[i]?.signature ? [i + 1] : []);
      report.comparison = { file: values.compare, slides: other.length, matchingBodySlides: same };
      if (slides.length !== other.length) report.errors.push({ code: 'slide-count-mismatch' });
      else if (same.length && same.length === slides.length - start) report.errors.push({ code: 'identical-body-layouts' });
    }
  } finally {
    await browser.close();
  }
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`${file} · ${report.slides} slides · ${report.errors.length} errors · ${report.warnings.length} warnings`);
    for (const key of ['errors', 'warnings']) for (const issue of report[key]) {
      const { code, ...detail } = issue;
      console.log(`${code} ${JSON.stringify(detail)}`);
    }
  }
  if (report.errors.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
