#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, posix } from 'node:path';
import { reviewKoreanSlide } from './korean-slide-copy.mjs';

const help = `Usage: node qa-korean-copy.mjs <brief.json|deck.pptx> [--json]
  Review Korean slide text, excluding speaker notes. No files are changed.
  JSON accepts a slides array or { "slides": [...] }. Each slide can contain
  title, subtitle, body, labels, items, rows, metrics and other visible fields.
  PPTX requires jszip. Images and unlinked or uncached content are not read.
  --json       Print a machine-readable report.
  -h, --help   Show this help.
  Exit 0 for a completed review, including warnings. Exit 1 for input errors.`;

function emptySlide() {
  return { title: '', subtitle: '', body: [], labels: [] };
}

// In a guided brief, "note" is displayed on the slide, while "notes" and
// "speakerNotes" are not. Only walk known visible fields, never raw metadata.
const bodyFields = new Set('body bullets paragraphs text content description detail note takeaway summary'.split(' '));
const labelFields = new Set(('title subtitle heading subheading headline label labels caption kicker name value unit ' +
  'period action topic items cards steps columns headers rows cells table tables metrics chart charts series ' +
  'categories legend axis diagram diagrams nodes edges').split(' '));

function fromBrief(slide, index) {
  if (!slide || typeof slide !== 'object' || Array.isArray(slide)) {
    throw new Error('Expected a slide object at slide ' + (index + 1));
  }
  const out = emptySlide();
  function collect(value, field) {
    if (typeof value === 'string' && value.trim()) {
      if (Array.isArray(out[field])) out[field].push(value);
      else out[field] = value;
    } else if (Array.isArray(value)) {
      for (const item of value) collect(item, field);
    } else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) {
        if (bodyFields.has(key)) collect(item, 'body');
        else if (labelFields.has(key)) collect(item, 'labels');
      }
    }
  }
  for (const [key, item] of Object.entries(slide)) {
    if (key === 'title' || key === 'subtitle') {
      if (item != null && typeof item !== 'string') throw new Error('Invalid ' + key + ' on slide ' + (index + 1));
      collect(item, key);
    } else if (bodyFields.has(key)) collect(item, 'body');
    else if (labelFields.has(key)) collect(item, 'labels');
  }
  if (!hasText(out)) throw new Error('No recognized slide text on slide ' + (index + 1));
  return out;
}

function readBrief(bytes) {
  const data = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/u, ''));
  const slides = Array.isArray(data) ? data : data?.slides;
  if (!Array.isArray(slides) || !slides.length) throw new Error('Expected a nonempty slides array.');
  return slides.map(fromBrief);
}

function decode(text) {
  const named = { amp: '&', lt: '<', gt: '>', apos: "'", quot: '"' };
  return text.replace(/&(amp|lt|gt|apos|quot|#x[\da-fA-F]+|#\d+);/g, (_, key) =>
    named[key] ?? String.fromCodePoint(key.startsWith('#x') ? parseInt(key.slice(2), 16) : Number(key.slice(1))));
}

function attr(tag, key) {
  const value = tag.match(new RegExp('\\s' + key + '\\s*=\\s*(["\\x27])(.*?)\\1'))?.[2];
  return value ? decode(value) : '';
}

function paragraphs(xml) {
  const lines = [];
  for (const [p] of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
    let line = '';
    for (const [, run] of p.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>|<a:br\b[^>]*>/g)) {
      line += run === undefined ? ' ' : decode(run);
    }
    if (line.trim()) lines.push(line.trim());
  }
  return lines;
}

function shapeText(slide, xml) {
  const wrapped = new Map();
  for (const [shape] of xml.matchAll(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/g)) {
    const props = shape.match(/<p:cNvPr\b[^>]*>/)?.[0] || '';
    if (/^(1|true)$/i.test(attr(props, 'hidden'))) continue;
    const name = attr(props, 'name');
    const type = attr(shape.match(/<p:ph\b[^>]*>/)?.[0] || '', 'type');
    // A running source credit can legitimately repeat the deck title.
    if (/^(?:ftr|sldNum|dt|hdr)$/i.test(type) ||
        /^(?:s\d+-)?(?:source|footer|page|folio|slide number|출처|바닥글|슬라이드 번호)(?: \d+)?$/i.test(name)) continue;
    const lines = paragraphs(shape);
    if (!lines.length) continue;
    if (/^(title|ctrTitle)$/i.test(type) || /^(?:s\d+-)?(?:title|headline|제목)(?: \d+)?$/i.test(name)) {
      slide.title += ' ' + lines.join(' ');
    } else if (/^subTitle$/i.test(type) || /^(?:s\d+-)?(?:subtitle|부제목)(?: \d+)?$/i.test(name)) {
      slide.subtitle += ' ' + lines.join(' ');
    } else if (/^s\d+-/.test(name) && lines.length === 1 && !/<a:bu(?:Char|AutoNum|Blip)\b/.test(shape)) {
      // The HTML exporter wraps a single block into several named text boxes.
      const parts = wrapped.get(name) || [];
      parts.push(lines[0]);
      wrapped.set(name, parts);
    } else {
      slide.body.push(...lines);
    }
  }
  slide.title = slide.title.trim();
  slide.subtitle = slide.subtitle.trim();
  for (const [name, parts] of wrapped) {
    const target = /-(?:body|note|detail|summary)$/.test(name) ? slide.body : slide.labels;
    target.push(parts.join(' '));
  }
  for (const [cell] of xml.matchAll(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/g)) slide.labels.push(...paragraphs(cell));
}

async function relationships(zip, part) {
  const dir = posix.dirname(part);
  const rels = await zip.file(posix.join(dir, '_rels', posix.basename(part) + '.rels'))?.async('string');
  const paths = new Map();
  for (const [rel] of (rels || '').matchAll(/<Relationship\b[^>]*>/g)) {
    if (attr(rel, 'TargetMode').toLowerCase() === 'external') continue;
    const target = attr(rel, 'Target');
    if (target) paths.set(attr(rel, 'Id'), posix.resolve('/', dir, target).slice(1));
  }
  return paths;
}

async function readPart(zip, path) {
  const item = path && zip.file(path);
  if (!item) throw new Error('Missing PPTX part or relationship: ' + (path || 'unresolved'));
  return item.async('string');
}

async function readPptx(bytes) {
  const JSZip = createRequire(import.meta.url)('jszip');
  const zip = await JSZip.loadAsync(bytes);
  const presentation = await readPart(zip, 'ppt/presentation.xml');
  const order = await relationships(zip, 'ppt/presentation.xml');
  const slides = [];
  // Follow the presentation order. Notes, unused parts and unrelated charts
  // must never contribute to a slide's visible text.
  for (const [ref] of presentation.matchAll(/<p:sldId\b[^>]*>/g)) {
    const path = order.get(attr(ref, 'r:id'));
    const xml = await readPart(zip, path);
    if (!/<p:sld\b[^>]*>[\s\S]*<\/p:sld>/.test(xml)) throw new Error('Invalid slide XML in ' + path);
    const slide = emptySlide();
    shapeText(slide, xml);
    const rels = await relationships(zip, path);
    for (const [tag] of xml.matchAll(/<(?:c:chart|dgm:relIds)\b[^>]*>/g)) {
      const id = attr(tag, tag.startsWith('<c:') ? 'r:id' : 'r:dm');
      const part = await readPart(zip, rels.get(id));
      slide.labels.push(...paragraphs(part));
      // Series often repeat a single axis's category cache.
      const cached = new Set();
      for (const [, text] of part.matchAll(/<c:v\b[^>]*>([^<]+)<\/c:v>/g)) {
        if (text.trim()) cached.add(decode(text));
      }
      slide.labels.push(...cached);
    }
    slides.push(slide);
  }
  if (!slides.length) throw new Error('No slides in the presentation.');
  return slides;
}

function hasText({ title, subtitle, body, labels }) {
  return Boolean(title || subtitle || body.length || labels.length);
}

async function main(args) {
  if (args.includes('--help') || args.includes('-h')) return console.log(help);
  const paths = args.filter(arg => arg !== '--json');
  if (paths.length !== 1 || paths[0].startsWith('-')) throw new Error(help);
  const [file] = paths;
  const extension = extname(file).toLowerCase();
  if (!['.pptx', '.json'].includes(extension)) throw new Error('Expected a .json or .pptx file.');
  const bytes = await readFile(file);
  const slides = extension === '.json' ? readBrief(bytes) : await readPptx(bytes);
  const warnings = slides.flatMap((slide, i) => {
    const items = hasText(slide) ? reviewKoreanSlide(slide) : [{
      code: 'copy.noText', field: 'slide', text: '', message: '추출한 텍스트가 없어 직접 검토가 필요합니다.',
    }];
    return items.map(item => ({ slide: i + 1, ...item }));
  });
  const report = { file, slides: slides.length, warningCount: warnings.length, warnings };
  if (args.includes('--json')) return console.log(JSON.stringify(report, null, 2));
  for (const { slide, code, field, text, message } of warnings) {
    console.log('[' + code + '] slide ' + slide + ' ' + field + ' ' + text + '\n  ' + message);
  }
  console.log(file + ' — ' + slides.length + ' slides, ' + warnings.length + ' warnings');
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
