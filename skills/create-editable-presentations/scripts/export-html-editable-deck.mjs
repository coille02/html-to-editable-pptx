#!/usr/bin/env node
import pptxgen from 'pptxgenjs';
import JSZip from 'jszip';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEVICE_SCALE_FACTORS, launchChromium, parseDeviceScaleFactor } from './browser-options.mjs';
import {
  DEFAULT_PPTX_SIZE, addPdfPreviewCss, createLineInspector, prepareDeckPage,
  readDeckText, scopeSelector, splitOption, waitForDeckRender,
} from './deck-page.mjs';

const DEFAULT_VIEWPORT = { width: 1280, height: 720 };
const DEFAULT_SELECTOR = 'section.slide, [data-pptx-slide], body > .reveal > .slides > section';
const NATIVE_SELECTOR = '[data-deck-native], [data-pptx-native], [data-pptx-native-auto]';
const HIDE_NATIVE_SELECTOR = '[data-deck-native]:not([data-pptx-bg-keep="true"]):not([data-pptx-raster-fallback="true"]):not([data-deck-native~="raster"]):not([data-deck-native~="ignore"]):not([data-deck-native~="background-only"]), [data-pptx-native]:not([data-pptx-bg-keep="true"]):not([data-pptx-raster-fallback="true"]):not([data-pptx-native~="raster"]):not([data-pptx-native~="ignore"]):not([data-pptx-native~="background-only"]), [data-pptx-native-auto]:not([data-pptx-bg-keep="true"]):not([data-pptx-raster-fallback="true"])';

const SLIDE_XML_PATH = /^ppt\/slides\/slide\d+\.xml$/;
const CNVPR_TAG = /<p:cNvPr\b[^>]*>/g;
const TABLE_GRAPHIC_FRAME = /<p:graphicFrame\b[\s\S]*?<\/p:graphicFrame>/g;

function cNvPrIds(xml) {
  return Array.from(xml.matchAll(CNVPR_TAG), (match) => Number(match[0].match(/\bid="(\d+)"/)?.[1]))
    .filter(Number.isFinite);
}

function duplicateValues(values) {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  return Array.from(counts.entries()).filter(([, count]) => count > 1).map(([value]) => value);
}

// Preserve native series references while applying chart styles that
// PptxGenJS 4 cannot express directly.
async function styleNativeCharts(zip, charts) {
  let changed = false;
  for (const [i, spec] of charts.entries()) {
    // A chart with pre-checked label widths may opt out of the default
    // wrap that separates Korean price units. Leave axis text untouched.
    if (spec.type === 'bar' && spec.singleLineValues === true) {
      const file = zip.file('ppt/charts/chart' + (i+1) + '.xml');
      const xml = await file.async('string');
      const updated = xml.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g, labels =>
        labels.replace('<a:bodyPr/>','<a:bodyPr wrap="none"/>'));
      if (updated === xml) throw Error('Unexpected native data labels in ' + file.name);
      zip.file(file.name, updated);
      changed = true;
      continue;
    }
    // PptxGenJS sets a single marker for the entire line.
    const colors = spec.markerColors;
    if (spec.type !== 'line' || spec.series.length !== 1 || !Array.isArray(colors) ||
        colors.length !== spec.labels.length || !colors.every(c => typeof c === 'string' && /^[0-9a-f]{6}$/i.test(c))) continue;
    const file = zip.file('ppt/charts/chart' + (i+1) + '.xml');
    const xml = await file.async('string');
    const points = colors.map((color, index) =>
      '<c:dPt><c:idx val="' + index + '"/><c:marker>' +
      (color === spec.markerAccent ? '<c:symbol val="diamond"/><c:size val="23"/>' :
        '<c:symbol val="circle"/><c:size val="12"/>') + '<c:spPr><a:solidFill><a:srgbClr val="' + color +
      '"/></a:solidFill><a:ln w="25400"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln>' +
      '</c:spPr></c:marker></c:dPt>').join('');
    // Order the marker and point overrides before the labels, as CT_LineSer requires.
    const updated = xml.replace('<c:lineChart><c:varyColors', '<c:lineChart><c:grouping val="standard"/><c:varyColors')
      .replace(/<c:invertIfNegative val="0"\/>\s*(<c:dLbls>[\s\S]*?<\/c:dLbls>)\s*(<c:marker>[\s\S]*?<\/c:marker>)/,
        (_, labels, marker) => marker + points + labels);
    if (!updated.includes(points)) throw Error('Unexpected native line series in ' + file.name);
    zip.file(file.name, updated);
    changed = true;
  }
  return changed;
}

async function writeCheckedPptx(pptx, pptxPath, charts) {
  // PptxGenJS 4.0.1 numbers table graphic frames independently from other
  // slide objects, which can duplicate p:cNvPr ids and trigger PowerPoint's
  // repair dialog. Move only colliding table ids above the slide's current
  // maximum, preserving every other id (including media ids with special
  // relationship semantics), then enforce uniqueness as an export invariant.
  const source = await pptx.write({ outputType: 'nodebuffer' });
  const zip = await JSZip.loadAsync(source);
  const styledCharts = await styleNativeCharts(zip, charts);
  const slidePaths = Object.keys(zip.files).filter((name) => SLIDE_XML_PATH.test(name));
  let repairedTableIds = 0;
  let removedMissingMasterOverrides = 0;

  for (const slidePath of slidePaths) {
    const file = zip.file(slidePath);
    if (!file) continue;
    const originalXml = await file.async('string');
    const originalIds = cNvPrIds(originalXml);
    const counts = new Map();
    originalIds.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
    let nextId = Math.max(1, ...originalIds) + 1;

    const repairedXml = originalXml.replace(TABLE_GRAPHIC_FRAME, (frame) => {
      if (!/<a:graphicData\b[^>]*\buri="[^"]*\/table"/.test(frame)) return frame;
      const cNvPr = frame.match(/<p:cNvPr\b[^>]*>/)?.[0] || '';
      const currentId = Number(cNvPr.match(/\bid="(\d+)"/)?.[1]);
      if (!Number.isFinite(currentId) || (counts.get(currentId) || 0) <= 1) return frame;
      while (counts.has(nextId)) nextId += 1;
      const replacementId = nextId;
      nextId += 1;
      counts.set(currentId, (counts.get(currentId) || 1) - 1);
      counts.set(replacementId, 1);
      repairedTableIds += 1;
      return frame.replace(cNvPr, cNvPr.replace(/\bid="\d+"/, `id="${replacementId}"`));
    });

    const duplicates = duplicateValues(cNvPrIds(repairedXml));
    if (duplicates.length) {
      throw new Error(`PPTX object id integrity failed in ${slidePath}: duplicate p:cNvPr id(s) ${duplicates.join(', ')}`);
    }
    if (repairedXml !== originalXml) zip.file(slidePath, repairedXml);
  }

  // PptxGenJS can also emit one slideMaster Override per slide even when the
  // package contains only slideMaster1.xml. An Override must point to a real
  // OPC part; discard only declarations whose target is absent, and verify the
  // invariant again before writing the package.
  const contentTypesFile = zip.file('[Content_Types].xml');
  if (!contentTypesFile) throw new Error('PPTX package integrity failed: [Content_Types].xml is missing.');
  const originalContentTypes = await contentTypesFile.async('string');
  const repairedContentTypes = originalContentTypes.replace(/<Override\b[^>]*\/>/g, (tag) => {
    const partName = tag.match(/\bPartName="\/([^"]+)"/)?.[1] || '';
    if (!partName || zip.file(partName)) return tag;
    if (/^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(partName)) {
      removedMissingMasterOverrides += 1;
      return '';
    }
    return tag;
  });
  const unresolvedOverrides = Array.from(repairedContentTypes.matchAll(/<Override\b[^>]*\bPartName="\/([^"]+)"[^>]*\/>/g), (match) => match[1])
    .filter((partName) => !zip.file(partName));
  if (unresolvedOverrides.length) {
    throw new Error(`PPTX content-type integrity failed: missing part(s) ${unresolvedOverrides.join(', ')}`);
  }
  if (repairedContentTypes !== originalContentTypes) zip.file('[Content_Types].xml', repairedContentTypes);

  if (!styledCharts && !repairedTableIds && !removedMissingMasterOverrides) return writeFile(pptxPath, source);
  const repairedPackage = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  await writeFile(pptxPath, repairedPackage);
  console.warn(`Sanitized ${path.basename(pptxPath)}: repaired ${repairedTableIds} duplicate native-table object id(s); removed ${removedMissingMasterOverrides} phantom slide-master override(s).`);
}

function usage(message = '') {
  if (message) console.error(`\n${message}\n`);
  console.error(`Usage:
  node scripts/export-html-editable-deck.mjs <input.html> <out-dir> [options]

Options:
  --format=all|pdf|pptx           Default: all
  --mode=image|hybrid|native       Default: hybrid
                                  image  = full-slide PNG per PPTX slide
                                  hybrid = raster CSS background + editable native overlay
                                  native = editable native objects only; lowest visual fidelity
  --native=annotated|auto-text     Default: annotated
  --fallback=balanced|strict|editable
                                  Default: balanced
                                  balanced = rasterize CSS effects PowerPoint commonly mismatches
                                  strict   = maximize visual fidelity; more shapes stay in background
                                  editable = keep more native shapes, accepting approximations
  --bg-native=hide|keep            Default: hide
                                   hide = remove native objects from hybrid raster background
                                   keep = keep HTML content in the raster background for viewer compatibility
  --profile=powerpoint-editable|preview-fidelity
                                  Default: powerpoint-editable
                                  powerpoint-editable = preview-safe false unless explicitly overridden
                                  preview-fidelity    = preview-safe true unless explicitly overridden
                                  Profiles describe hybrid deliverables; image/native modes are recorded
                                  as diagnostic-image or diagnostic-native in the manifest
  --preview-safe=true|false        Default: supplied by --profile
                                   Skip native chart/table objects that some previewers cannot render
  --table-mode=auto|native|boxy|raster
                                  Default: auto
                                  auto = native table unless CSS/layout risk favors editable cell boxes
                                  native = PowerPoint table object
                                  boxy = editable cell shapes/text boxes with DOMRect positions
                                  raster = keep table in CSS background only
  --theme=keep|light|dark          Default: keep
  --selector="CSS"                Default: ${DEFAULT_SELECTOR}
  --width=1280                     Chromium CSS-px viewport width
  --height=720                     Chromium CSS-px viewport height
  --device-scale-factor=1|2|3      PNG pixels per CSS pixel. Default: 1
  --pptx-width=13.333333           PPTX width in inches
  --pptx-height=7.5                PPTX height in inches
  --text-mode=box|lines            Default text mode for native text. Per-element override: data-pptx-text-mode
  --manifest=true|false            Write DOMRect manifest JSON. Default: true
  --debug=true|false               Save debug information. Default: false

Examples:
  node scripts/export-html-editable-deck.mjs deck.html dist --mode=hybrid --theme=light
  node scripts/export-html-editable-deck.mjs deck.html dist --mode=hybrid --native=auto-text --text-mode=lines
  node scripts/export-html-editable-deck.mjs deck.html dist --format=pptx --mode=native
`);
  process.exit(message ? 1 : 0);
}

function parseBool(raw, name) {
  if (raw === true || raw === 'true') return true;
  if (raw === false || raw === 'false') return false;
  usage(`--${name} must be true or false.`);
}

function parseArgs(argv) {
  const positional = [];
  const opts = {
    format: 'all',
    mode: 'hybrid',
    native: 'annotated',
    fallback: 'balanced',
    bgNative: 'hide',
    profile: 'powerpoint-editable',
    previewSafe: undefined,
    tableMode: 'auto',
    theme: 'keep',
    selector: DEFAULT_SELECTOR,
    width: DEFAULT_VIEWPORT.width,
    height: DEFAULT_VIEWPORT.height,
    deviceScaleFactor: 1,
    pptxWidth: DEFAULT_PPTX_SIZE.width,
    pptxHeight: DEFAULT_PPTX_SIZE.height,
    textMode: 'box',
    manifest: true,
    debug: false,
    modeExplicit: false,
    profileExplicit: false,
    previewSafeExplicit: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') usage();
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const [key, rawValue] = splitOption(arg);
    if (key === 'format') opts.format = rawValue;
    else if (key === 'mode') { opts.mode = rawValue; opts.modeExplicit = true; }
    else if (key === 'native') opts.native = rawValue;
    else if (key === 'fallback') opts.fallback = rawValue;
    else if (key === 'bg-native') opts.bgNative = rawValue;
    else if (key === 'profile') { opts.profile = rawValue; opts.profileExplicit = true; }
    else if (key === 'preview-safe') { opts.previewSafe = parseBool(rawValue, key); opts.previewSafeExplicit = true; }
    else if (key === 'table-mode') opts.tableMode = rawValue;
    else if (key === 'theme') opts.theme = rawValue;
    else if (key === 'selector') opts.selector = rawValue;
    else if (key === 'width') opts.width = Number(rawValue);
    else if (key === 'height') opts.height = Number(rawValue);
    else if (key === 'device-scale-factor') opts.deviceScaleFactor = parseDeviceScaleFactor(rawValue, usage);
    else if (key === 'pptx-width') opts.pptxWidth = Number(rawValue);
    else if (key === 'pptx-height') opts.pptxHeight = Number(rawValue);
    else if (key === 'text-mode') opts.textMode = rawValue;
    else if (key === 'manifest') opts.manifest = parseBool(rawValue, key);
    else if (key === 'debug') opts.debug = parseBool(rawValue, key);
    else usage(`Unknown option: --${key}`);
  }

  if (positional.length < 2) usage('Missing <input.html> or <out-dir>.');
  if (!['all', 'pdf', 'pptx'].includes(opts.format)) usage('--format must be all, pdf, or pptx.');
  if (!['image', 'hybrid', 'native'].includes(opts.mode)) usage('--mode must be image, hybrid, or native.');
  if (!['annotated', 'auto-text'].includes(opts.native)) usage('--native must be annotated or auto-text.');
  if (!['balanced', 'strict', 'editable'].includes(opts.fallback)) usage('--fallback must be balanced, strict, or editable.');
  if (!['hide', 'keep'].includes(opts.bgNative)) usage('--bg-native must be hide or keep.');
  if (!['powerpoint-editable', 'preview-fidelity'].includes(opts.profile)) usage('--profile must be powerpoint-editable or preview-fidelity.');
  if (!['auto', 'native', 'boxy', 'raster'].includes(opts.tableMode)) usage('--table-mode must be auto, native, boxy, or raster.');
  if (!['keep', 'light', 'dark'].includes(opts.theme)) usage('--theme must be keep, light, or dark.');
  if (!['box', 'lines'].includes(opts.textMode)) usage('--text-mode must be box or lines.');
  for (const numeric of ['width', 'height', 'pptxWidth', 'pptxHeight']) {
    if (!Number.isFinite(opts[numeric]) || opts[numeric] <= 0) usage(`--${numeric.replace(/[A-Z]/g, m => '-' + m.toLowerCase())} must be positive.`);
  }
  const requestedProfile = opts.profile;
  if (opts.previewSafe === undefined) {
    // Preview-safe skipping only makes sense when a hybrid raster background can
    // preserve the skipped chart/table. Diagnostic modes default to no skipping.
    opts.previewSafe = opts.mode === 'hybrid' && requestedProfile === 'preview-fidelity';
  }
  opts.profile = opts.mode === 'hybrid' ? requestedProfile : `diagnostic-${opts.mode}`;

  return {
    inputHtml: path.resolve(positional[0]),
    outDir: path.resolve(positional[1]),
    requestedProfile,
    ...opts,
  };
}

function safeBaseName(filePath) {
  const base = path.basename(filePath, path.extname(filePath));
  return base
    .replace(/[^a-z0-9\uac00-\ud7a3_-]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'slides';
}

async function assertReadable(filePath) {
  try {
    const s = await stat(filePath);
    if (!s.isFile()) throw new Error('not a regular file');
  } catch (error) {
    throw new Error(`Input HTML file not found or unreadable: ${filePath}`);
  }
}

async function loadPage(page, opts) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.warn(`[browser] ${msg.text()}`);
  });

  await page.goto(pathToFileURL(opts.inputHtml).href, { waitUntil: 'load' });

  await prepareDeckPage(page, opts.theme);

  await page.addStyleTag({ content: `
    html.pptx-export,
    html.pptx-export body {
      margin: 0 !important;
      padding: 0 !important;
      width: ${opts.width}px !important;
      height: ${opts.height}px !important;
      min-width: ${opts.width}px !important;
      min-height: ${opts.height}px !important;
      overflow: hidden !important;
      background: var(--bg, #ffffff) !important;
    }
    html.pptx-export .viz-menu,
    html.pptx-export .slide-nav,
    html.pptx-export .theme-toggle,
    html.pptx-export .progress-bar,
    html.pptx-export .keyboard-hint,
    html.pptx-export [data-export-hide] {
      display: none !important;
    }
    html.pptx-export .slides-container,
    html.pptx-export body > .reveal,
    html.pptx-export body > .reveal > .slides {
      position: relative !important;
      width: ${opts.width}px !important;
      height: ${opts.height}px !important;
      overflow: hidden !important;
      transform: none !important;
      zoom: 1 !important;
    }
    ${scopeSelector(opts.selector, 'html.pptx-export')} {
      position: absolute !important;
      inset: 0 !important;
      width: ${opts.width}px !important;
      height: ${opts.height}px !important;
      min-width: ${opts.width}px !important;
      min-height: ${opts.height}px !important;
      max-width: ${opts.width}px !important;
      max-height: ${opts.height}px !important;
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
      overflow: hidden !important;
      transform: none !important;
      zoom: 1 !important;
      transition: none !important;
      animation: none !important;
    }
    ${scopeSelector(opts.selector, 'html.pptx-export', '.export-current')} {
      opacity: 1 !important;
      visibility: visible !important;
      pointer-events: auto !important;
    }
    ${scopeSelector(HIDE_NATIVE_SELECTOR, 'html.pptx-bg-capture')} {
      visibility: hidden !important;
      opacity: 0 !important;
    }
    html.pptx-bg-capture [data-pptx-bg-hide="true"] {
      visibility: hidden !important;
      opacity: 0 !important;
    }
    html.pptx-bg-capture [data-deck-native~="text"][data-pptx-hide-mode="paint"],
    html.pptx-bg-capture [data-pptx-native~="text"][data-pptx-hide-mode="paint"],
    html.pptx-bg-capture [data-pptx-native-auto="text"][data-pptx-hide-mode="paint"] {
      visibility: visible !important;
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
      text-shadow: none !important;
    }
    html.pptx-export * {
      animation: none !important;
      transition: none !important;
      caret-color: transparent !important;
    }
  ` });

  await page.evaluate(() => document.documentElement.classList.add('pptx-export'));
  await waitForDeckRender(page, 150);
}

async function countSlides(page, selector) {
  const count = await page.locator(selector).count();
  if (count < 1) throw new Error(`No slides found with selector: ${selector}`);
  return count;
}

async function setCurrentSlide(page, selector, index) {
  await page.evaluate(({ selector, index }) => {
    const slides = Array.from(document.querySelectorAll(selector));
    slides.forEach((slide, i) => {
      const active = i === index;
      slide.classList.toggle('active', active);
      slide.classList.toggle('export-current', active);
      slide.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    if (window.Reveal && typeof window.Reveal.slide === 'function') {
      try { window.Reveal.slide(index, 0, 0); } catch {}
    }
    if (typeof window.onThemeChange === 'function') {
      try { window.onThemeChange(); } catch {}
    }
    window.dispatchEvent(new Event('resize'));
  }, { selector, index });
  await waitForDeckRender(page, 100);
}

async function exportPdf(browser, opts, outPdf) {
  const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(opts.inputHtml).href, { waitUntil: 'load' });

  await prepareDeckPage(page, opts.theme);

  const slideCount = await countSlides(page, opts.selector);
  await addPdfPreviewCss(page, opts);
  await page.pdf({
    path: outPdf,
    width: `${opts.pptxWidth}in`,
    height: `${opts.pptxHeight}in`,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    printBackground: true,
    preferCSSPageSize: true,
  });
  await page.close();
  return slideCount;
}

async function harvestManifest(page, opts, index, inspectLines, auditText = false) {
  return readDeckText(page, ({ selector, nativeSelector, index, nativeStrategy, defaultTextMode, inspectLines, auditText, fallbackStrategy, exportMode, previewSafe, tableMode: defaultTableMode, pptxW, pptxH, captureRasterTypes = [], failClosedTransforms = false }) => {
    const warnings = [];
    const rasterCaptureTypeSet = new Set(captureRasterTypes.map((value) => String(value).trim().toLowerCase()).filter(Boolean));
    const slides = Array.from(document.querySelectorAll(selector));
    const slide = slides[index];
    if (!slide) throw new Error(`Slide not found at index ${index}`);

    document.querySelectorAll('[data-pptx-native-auto]').forEach((el) => el.removeAttribute('data-pptx-native-auto'));
    document.querySelectorAll('[data-pptx-auto-fallback="true"]').forEach((el) => {
      el.removeAttribute('data-pptx-raster-fallback');
      el.removeAttribute('data-pptx-bg-keep');
      el.removeAttribute('data-pptx-auto-fallback');
    });

    function getRect(el) { return el.getBoundingClientRect(); }
    function getStyle(el) { return window.getComputedStyle(el); }

    const { visibleBox, textOf } = inspectLines;

    if (nativeStrategy === 'auto-text') {
      const autoSelector = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,small,strong,em,span,[data-pptx-auto-text]';
      const raw = Array.from(slide.querySelectorAll(autoSelector))
        .filter((el) => !el.closest('[data-deck-native], [data-pptx-native]'))
        .filter((el) => !el.closest('[aria-hidden="true"]'))
        .filter(visibleBox)
        .filter((el) => textOf(el).length > 0);
      const owners = [];
      raw.forEach((el) => {
        // Keep a semantic parent when it owns direct text so mixed inline
        // content such as "prefix <strong>value</strong> suffix" is not reduced
        // to the emphasized fragment. When a parent is only a wrapper, defer to
        // its visible semantic/span descendants. A selected owner suppresses its
        // descendants to avoid duplicate native text.
        if (owners.some((owner) => owner.contains(el))) return;
        const hasDirectText = Array.from(el.childNodes)
          .some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        const hasRawDescendant = raw.some((other) => other !== el && el.contains(other));
        if (el.hasAttribute('data-pptx-auto-text') || hasDirectText || !hasRawDescendant) owners.push(el);
      });
      owners.forEach((el) => el.setAttribute('data-pptx-native-auto', 'text'));
    }

    const slideRect = getRect(slide);
    const slideStyle = getStyle(slide);

    function round(n, places = 4) {
      const m = 10 ** places;
      return Math.round(n * m) / m;
    }

    function cssNum(value, fallback = 0) {
      const n = parseFloat(value);
      return Number.isFinite(n) ? n : fallback;
    }

    function readNumAttr(el, names, fallback = 0) {
      for (const name of names) {
        const raw = el.getAttribute(name);
        if (raw !== null && raw !== '') {
          const n = Number(raw);
          if (Number.isFinite(n)) return n;
        }
      }
      return fallback;
    }

    function pxToPt(value) {
      const n = parseFloat(value);
      if (!Number.isFinite(n)) return undefined;
      return round(n * 0.75, 3);
    }

    function pxToIn(value) {
      const n = parseFloat(value);
      if (!Number.isFinite(n)) return 0;
      return round(n / 96, 4);
    }

    function relBox(el) {
      const r = getRect(el);
      const px = {
        x: r.left - slideRect.left,
        y: r.top - slideRect.top,
        w: r.width,
        h: r.height,
      };
      px.x += readNumAttr(el, ['data-pptx-dx-px', 'data-pptx-x-offset-px'], 0);
      px.y += readNumAttr(el, ['data-pptx-dy-px', 'data-pptx-y-offset-px'], 0);
      px.w += readNumAttr(el, ['data-pptx-dw-px', 'data-pptx-w-offset-px'], 0);
      px.h += readNumAttr(el, ['data-pptx-dh-px', 'data-pptx-h-offset-px'], 0);
      return {
        x: round((px.x / slideRect.width) * pptxW),
        y: round((px.y / slideRect.height) * pptxH),
        w: round((px.w / slideRect.width) * pptxW),
        h: round((px.h / slideRect.height) * pptxH),
        px: { x: round(px.x, 3), y: round(px.y, 3), w: round(px.w, 3), h: round(px.h, 3) },
      };
    }

    function parseColor(value) {
      if (!value || value === 'transparent') return null;
      const hex = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
      if (hex) {
        let h = hex[1];
        if (h.length === 3) h = h.split('').map((c) => c + c).join('');
        return { hex: h.toUpperCase(), alpha: 1 };
      }
      const rgb = value.match(/rgba?\(([^)]+)\)/i);
      if (!rgb) return null;
      let body = rgb[1].trim();
      let alpha = 1;
      if (body.includes('/')) {
        const parts = body.split('/');
        body = parts[0].trim();
        const alphaRaw = parts[1].trim();
        alpha = alphaRaw.endsWith('%') ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
      }
      const parts = body.includes(',') ? body.split(',').map((p) => p.trim()) : body.split(/\s+/).filter(Boolean);
      if (parts.length < 3) return null;
      if (parts[3] !== undefined) alpha = parseFloat(parts[3]);
      const channels = parts.slice(0, 3).map((p) => {
        if (p.endsWith('%')) return Math.round((parseFloat(p) / 100) * 255);
        return Math.round(parseFloat(p));
      });
      if (channels.some((n) => !Number.isFinite(n)) || !Number.isFinite(alpha) || alpha <= 0) return null;
      const hexValue = channels
        .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
      return { hex: hexValue, alpha: Math.max(0, Math.min(1, alpha)) };
    }

    function firstFont(fontFamily) {
      const first = (fontFamily || '').split(',')[0] || 'Aptos';
      return first.trim().replace(/^['"]|['"]$/g, '') || 'Aptos';
    }

    function opacityToTransparency(opacity, alpha = 1) {
      const effective = Math.max(0, Math.min(1, Number(opacity || '1') * alpha));
      return round((1 - effective) * 100, 2);
    }

    function paddingPt(cs) {
      return {
        topPt: pxToPt(cs.paddingTop) || 0,
        rightPt: pxToPt(cs.paddingRight) || 0,
        bottomPt: pxToPt(cs.paddingBottom) || 0,
        leftPt: pxToPt(cs.paddingLeft) || 0,
      };
    }

    function explicitMarginAttr(el) {
      const direct = el.getAttribute('data-pptx-margin-pt');
      if (direct !== null) return direct;
      if (el.matches?.('th,td')) {
        const tableMargin = el.closest('table')?.getAttribute('data-pptx-cell-margin-pt');
        if (tableMargin !== null && tableMargin !== undefined) return tableMargin;
      }
      return null;
    }

    function styleOf(el) {
      const cs = getStyle(el);
      const color = parseColor(inspectLines.textColor(el));
      const background = parseColor(cs.backgroundColor);
      const borderColor = parseColor(cs.borderTopColor);
      const weightRaw = cs.fontWeight || '400';
      const weightNum = Number(weightRaw);
      const fontScale = readNumAttr(el, ['data-pptx-font-scale'], 1);
      const explicitMargin = explicitMarginAttr(el);
      const marginPt = explicitMargin !== null ? Number(explicitMargin) : 0;
      const borderWidthPx = cssNum(cs.borderTopWidth, 0);
      const zAttr = readNumAttr(el, ['data-pptx-z'], 0);
      const zCss = cs.zIndex === 'auto' ? 0 : Number(cs.zIndex) || 0;
      const transform = cs.transform && cs.transform !== 'none' ? cs.transform : '';
      if (transform) warnings.push(`Element with text "${textOf(el).slice(0, 40)}" has CSS transform; DOMRect includes it but PPTX font metrics may differ.`);
      return {
        display: cs.display,
        position: cs.position,
        zIndex: zCss + zAttr,
        opacity: Number(cs.opacity || '1'),
        boxSizing: cs.boxSizing,
        fontFace: firstFont(cs.fontFamily),
        fontSizePt: pxToPt(cssNum(cs.fontSize, 16) * fontScale),
        lineHeightPt: pxToPt(cs.lineHeight === 'normal' ? cssNum(cs.fontSize, 16) * 1.2 : cssNum(cs.lineHeight, cssNum(cs.fontSize, 16) * 1.2)),
        color: color ? color.hex : undefined,
        colorAlpha: color ? color.alpha : 1,
        background: background ? background.hex : undefined,
        backgroundAlpha: background ? background.alpha : 0,
        borderColor: borderColor ? borderColor.hex : undefined,
        borderAlpha: borderColor ? borderColor.alpha : 0,
        borderWidthPt: round(borderWidthPx * 0.75, 3),
        radiusIn: pxToIn(cs.borderTopLeftRadius),
        textAlign: cs.textAlign,
        justifyContent: cs.justifyContent,
        alignItems: cs.alignItems,
        justifyItems: cs.justifyItems,
        alignContent: cs.alignContent,
        flexDirection: cs.flexDirection,
        placeItems: cs.placeItems,
        pptxAlign: el.getAttribute('data-pptx-align') || '',
        pptxValign: el.getAttribute('data-pptx-valign') || '',
        bold: weightRaw === 'bold' || (Number.isFinite(weightNum) && weightNum >= 600),
        italic: cs.fontStyle === 'italic',
        underline: cs.textDecorationLine && cs.textDecorationLine.includes('underline'),
        letterSpacingPt: pxToPt(cs.letterSpacing === 'normal' ? 0 : cssNum(cs.letterSpacing, 0)),
        marginPt: Number.isFinite(marginPt) ? marginPt : 0,
        marginExplicit: explicitMargin !== null,
        padding: paddingPt(cs),
        backgroundImage: cs.backgroundImage,
        backgroundBlendMode: cs.backgroundBlendMode,
        boxShadow: cs.boxShadow,
        filter: cs.filter,
        backdropFilter: cs.backdropFilter || cs.webkitBackdropFilter || 'none',
        clipPath: cs.clipPath,
        maskImage: cs.maskImage || cs.webkitMaskImage || 'none',
        mixBlendMode: cs.mixBlendMode,
        objectFit: cs.objectFit,
        objectPosition: cs.objectPosition,
        transform,
      };
    }

    function attrTokens(el, attr = '') {
      const raw = attr
        ? el.getAttribute(attr)
        : (el.getAttribute('data-deck-native') || el.getAttribute('data-pptx-native') || '');
      return String(raw || '')
        .trim()
        .toLowerCase()
        .split(/[\s,|]+/)
        .filter(Boolean);
    }

    function editPriority(el) {
      const raw = String(el.getAttribute('data-deck-editability') || el.getAttribute('data-pptx-priority') || '').trim().toLowerCase();
      if (['required', 'preferred', 'visual'].includes(raw)) return raw;
      const tokens = attrTokens(el);
      const legacyPolicy = String(el.getAttribute('data-pptx-editability') || '').trim().toLowerCase();
      if (tokens.some((token) => ['raster', 'ignore', 'background-only'].includes(token))) return 'visual';
      if (['background-only', 'raster'].includes(legacyPolicy)) return 'visual';
      return 'preferred';
    }

    function explicitEditability(el) {
      if (editPriority(el) === 'visual') return 'background-only';
      const value = String(el.getAttribute('data-pptx-editability') || '').trim().toLowerCase();
      if (['native', 'background-only', 'raster-fallback', 'raster'].includes(value)) return value;
      if (el.getAttribute('data-pptx-raster-fallback') === 'true') return 'raster';
      const tokens = attrTokens(el);
      if (tokens.includes('background-only')) return 'background-only';
      if (tokens.includes('raster')) return 'raster';
      if (tokens.includes('ignore')) return 'ignore';
      return '';
    }

    function complexShapeReasons(style) {
      const reasons = [];
      const bgImage = String(style.backgroundImage || 'none');
      if (bgImage && bgImage !== 'none') reasons.push(bgImage.includes('gradient(') ? 'gradient background' : 'background image');
      if (String(style.filter || 'none') !== 'none') reasons.push('filter');
      if (String(style.backdropFilter || 'none') !== 'none') reasons.push('backdrop-filter');
      if (String(style.clipPath || 'none') !== 'none') reasons.push('clip-path');
      if (String(style.maskImage || 'none') !== 'none') reasons.push('mask');
      if (String(style.mixBlendMode || 'normal') !== 'normal') reasons.push('mix-blend-mode');
      if (String(style.backgroundBlendMode || 'normal') !== 'normal') reasons.push('background-blend-mode');
      const shadow = String(style.boxShadow || 'none');
      if (shadow !== 'none') reasons.push('box shadow');
      const complexShadow = shadow !== 'none' && (shadow.split('),').length > 1 || shadow.includes('inset'));
      if (complexShadow) reasons.push('complex shadow');
      const translucentPanel = (style.backgroundAlpha || 0) > 0 && (style.backgroundAlpha || 1) < 0.98 && shadow !== 'none';
      if (translucentPanel) reasons.push('translucent fill with shadow');
      if ((style.opacity || 1) < 0.98 && fallbackStrategy !== 'editable') reasons.push('element opacity');
      return reasons;
    }

    function transformFidelityReasons(style) {
      const transform = String(style?.transform || '').trim();
      if (!transform || transform === 'none') return [];
      const matrix = transform.match(/^matrix\(([^)]+)\)$/i);
      if (!matrix) return ['CSS transform cannot be reproduced by the direct native target'];
      const values = matrix[1].split(',').map((value) => Number(value.trim()));
      if (values.length !== 6 || values.some((value) => !Number.isFinite(value))) {
        return ['CSS transform cannot be reproduced by the direct native target'];
      }
      const [scaleX, skewY, skewX, scaleY] = values;
      const tolerance = 0.0001;
      const translationOnly = Math.abs(scaleX - 1) <= tolerance
        && Math.abs(scaleY - 1) <= tolerance
        && Math.abs(skewX) <= tolerance
        && Math.abs(skewY) <= tolerance;
      return translationOnly ? [] : ['CSS scale, rotation, or skew transform cannot be reproduced faithfully by the direct native target'];
    }

    function shouldFallbackShape(el, style) {
      const policy = explicitEditability(el);
      if (policy === 'native') return { fallback: false, reasons: [] };
      if (['background-only', 'raster'].includes(policy)) return { fallback: true, reasons: [`explicit ${policy}`] };
      if (policy === 'ignore') return { fallback: true, ignored: true, reasons: ['explicit ignore'] };
      if (exportMode !== 'hybrid') return { fallback: false, reasons: [] };
      if (fallbackStrategy === 'editable') return { fallback: false, reasons: [] };
      const reasons = complexShapeReasons(style);
      if (fallbackStrategy === 'strict') return { fallback: reasons.length > 0, reasons };
      const hardReasons = reasons.filter((reason) => !['complex shadow', 'element opacity'].includes(reason));
      return { fallback: hardReasons.length > 0, reasons: hardReasons };
    }

    function markRasterFallback(el, reasons) {
      el.setAttribute('data-pptx-raster-fallback', 'true');
      el.setAttribute('data-pptx-bg-keep', 'true');
      el.setAttribute('data-pptx-auto-fallback', 'true');
      const label = el.getAttribute('aria-label') || el.getAttribute('data-pptx-role') || el.className || el.id || el.tagName.toLowerCase();
      warnings.push(`Background-only fallback for ${String(label).trim()}: ${reasons.join(', ')}.`);
    }

    function keepInBackground(el, reasons) {
      el.setAttribute('data-pptx-bg-keep', 'true');
      el.setAttribute('data-pptx-auto-fallback', 'true');
      const label = el.getAttribute('aria-label') || el.getAttribute('data-pptx-role') || el.className || el.id || el.tagName.toLowerCase();
      warnings.push(`Kept in raster background for ${String(label).trim()}: ${reasons.join(', ')}.`);
    }

    function warnTextFit(entry) {
      const text = (entry.text || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length < 18) return;
      const style = entry.style || {};
      const boxPx = entry.box?.px || {};
      const fontPx = ((style.fontSizePt || 12) / 0.75) || 16;
      const linePx = ((style.lineHeightPt || style.fontSizePt * 1.2 || 14.4) / 0.75) || fontPx * 1.2;
      const charsPerLine = Math.max(6, Math.floor((boxPx.w || 1) / Math.max(4, fontPx * 0.55)));
      const estimatedLines = Math.max(1, Math.ceil(text.length / charsPerLine));
      const allowedLines = Math.max(1, Math.floor(((boxPx.h || 0) + 1) / Math.max(1, linePx * 0.9)));
      const hasExplicitLines = entry.notes.includes('line-mode') || entry.tag === 'span';
      if (estimatedLines > allowedLines && !hasExplicitLines) {
        warnings.push(`Text may rewrap or overlap in PPTX: "${text.slice(0, 48)}" estimates ${estimatedLines} lines in a box that fits about ${allowedLines}. Use data-pptx-text-mode="lines", resize the box, or rasterize it.`);
      }
      const pad = style.padding || {};
      const hasPadding = (pad.topPt || 0) + (pad.rightPt || 0) + (pad.bottomPt || 0) + (pad.leftPt || 0) > 0.1;
      if (hasPadding && !style.marginExplicit) {
        warnings.push(`Native text "${text.slice(0, 40)}" has CSS padding; PowerPoint text margins may differ. Prefer a separate native shape plus native text child, or set data-pptx-margin-pt.`);
      }
    }

    function inferType(el, raw) {
      const tag = el.tagName.toLowerCase();
      const normalized = String(raw || '').trim().toLowerCase();
      if (normalized && !['true', 'auto'].includes(normalized)) return normalized;
      if (tag === 'img' || tag === 'svg') return 'image';
      if (tag === 'canvas' || el.hasAttribute('data-pptx-chart')) return 'chart';
      if (tag === 'table') return 'table';
      return textOf(el) ? 'text' : 'shape';
    }

    function parseTypes(el) {
      const raw = el.getAttribute('data-deck-native') || el.getAttribute('data-pptx-native') || el.getAttribute('data-pptx-native-auto') || 'auto';
      const normalized = raw.trim().toLowerCase();
      if (!normalized || normalized === 'auto' || normalized === 'true') return [inferType(el, normalized)];
      return Array.from(new Set(normalized.split(/[\s,|]+/).filter(Boolean).map((part) => {
        if (part === 'auto') return inferType(el, part);
        if (part === 'line') return 'shape';
        return part;
      })));
    }

    function inlineSvgDataUri(el) {
      try {
        const clone = el.cloneNode(true);
        if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const source = new XMLSerializer().serializeToString(clone);
        const bytes = new TextEncoder().encode(source);
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        return `data:image/svg+xml;base64,${btoa(binary)}`;
      } catch (error) {
        warnings.push(`Could not serialize inline SVG for native image output: ${String(error)}`);
        return '';
      }
    }

    function readImageCandidate(el) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'svg') {
        const forceNative = String(el.getAttribute('data-pptx-editability') || '').trim().toLowerCase() === 'native' ||
          String(el.getAttribute('data-pptx-svg-native') || '').trim().toLowerCase() === 'true';
        if (!forceNative) return { src: '', reasons: ['inline SVG preserved in raster background for cross-viewer fidelity'] };
        const src = inlineSvgDataUri(el);
        const viewBox = el.viewBox?.baseVal;
        const rect = el.getBoundingClientRect();
        const naturalWidth = Number(viewBox?.width) || Number(el.width?.baseVal?.value) || Number(rect.width) || 0;
        const naturalHeight = Number(viewBox?.height) || Number(el.height?.baseVal?.value) || Number(rect.height) || 0;
        return src
          ? { src, naturalWidth, naturalHeight, reasons: [] }
          : { src: '', naturalWidth, naturalHeight, reasons: ['inline SVG serialization failed'] };
      }
      if (tag !== 'img') return { src: '', reasons: [`unsupported native image element <${tag}>`] };
      const src = el.currentSrc || el.src || '';
      if (!src) return { src: '', reasons: ['missing image source'] };
      const naturalWidth = Number(el.naturalWidth) || 0;
      const naturalHeight = Number(el.naturalHeight) || 0;
      if (!el.complete || !(naturalWidth > 0) || !(naturalHeight > 0)) {
        return { src, naturalWidth, naturalHeight, reasons: ['image source did not load'] };
      }
      if (/^https?:/i.test(src)) return { src, naturalWidth, naturalHeight, reasons: ['remote image source is not embedded'] };
      if (/^data:image\/[a-z0-9+.-]+;base64,/i.test(src) || /^file:/i.test(src)) {
        return { src, naturalWidth, naturalHeight, reasons: [] };
      }
      return {
        src,
        naturalWidth,
        naturalHeight,
        reasons: [`unsupported image source protocol: ${String(src).split(':')[0] || 'relative'}`],
      };
    }

    function wantsPreviewNative(el) {
      const raw = String(el.getAttribute('data-pptx-preview-native') || '').trim().toLowerCase();
      const mode = String(el.getAttribute('data-pptx-preview-safe') || '').trim().toLowerCase();
      return raw === 'true' || raw === '1' || raw === 'yes' || mode === 'native';
    }

    function readChartSpec(el) {
      const direct = el.getAttribute('data-pptx-chart');
      const ref = el.getAttribute('data-pptx-chart-ref');
      let raw = direct || '';
      if (!raw && ref) {
        const node = document.getElementById(ref);
        raw = node ? node.textContent || '' : '';
      }
      if (!raw.trim()) return null;
      try { return JSON.parse(raw); } catch (error) {
        warnings.push(`Invalid data-pptx-chart JSON: ${String(error)}`);
        return { error: String(error), raw };
      }
    }

    function chartSpecReasons(spec) {
      if (!spec) return ['missing data-pptx-chart spec'];
      if (spec.error) return ['invalid data-pptx-chart spec'];
      if (!Array.isArray(spec.labels) || !spec.labels.length) return ['chart spec has no labels'];
      if (!Array.isArray(spec.series) || !spec.series.length) return ['chart spec has no series'];
      if (spec.series.some((series) => !Array.isArray(series?.values))) return ['chart series has missing values'];
      return [];
    }

    function spanValue(cell, attr, rowIndex, rowCount) {
      const prop = attr === 'rowspan' ? cell.rowSpan : cell.colSpan;
      const raw = Number(cell.getAttribute(attr) || prop || 1);
      if (attr === 'rowspan' && raw === 0) return Math.max(1, rowCount - rowIndex);
      return Math.max(1, Math.floor(Number.isFinite(raw) ? raw : 1));
    }

    function median(values) {
      const nums = values.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
      if (!nums.length) return null;
      return nums[Math.floor(nums.length / 2)];
    }

    function fillBoundaries(samples, count, totalPx) {
      const out = Array.from({ length: count + 1 }, (_, i) => median(samples[i] || []));
      if (!Number.isFinite(out[0])) out[0] = 0;
      if (!Number.isFinite(out[count])) out[count] = totalPx;
      let left = 0;
      while (left < count) {
        let right = left + 1;
        while (right <= count && !Number.isFinite(out[right])) right += 1;
        if (right > count) {
          for (let i = left + 1; i <= count; i += 1) out[i] = out[left] + ((totalPx - out[left]) * (i - left)) / (count - left);
          break;
        }
        const step = (out[right] - out[left]) / (right - left);
        for (let i = left + 1; i < right; i += 1) out[i] = out[left] + step * (i - left);
        left = right;
      }
      for (let i = 1; i <= count; i += 1) {
        if (out[i] < out[i - 1]) out[i] = out[i - 1];
      }
      return out;
    }

    function normalizedLengths(boundaries, totalIn) {
      const px = [];
      for (let i = 0; i < boundaries.length - 1; i += 1) px.push(Math.max(0, boundaries[i + 1] - boundaries[i]));
      const totalPx = px.reduce((sum, n) => sum + n, 0);
      if (!totalPx || !totalIn) return undefined;
      const values = px.map((n) => round((n / totalPx) * totalIn, 4));
      const used = values.slice(0, -1).reduce((sum, n) => sum + n, 0);
      values[values.length - 1] = round(Math.max(0, totalIn - used), 4);
      return values;
    }

    function buildTableGrid(rows) {
      const grid = [];
      const owners = [];
      rows.forEach((tr, row) => {
        grid[row] ||= [];
        let col = 0;
        Array.from(tr.cells || []).forEach((cell) => {
          while (grid[row][col]) col += 1;
          const colSpan = spanValue(cell, 'colspan', row, rows.length);
          const rowSpan = spanValue(cell, 'rowspan', row, rows.length);
          const owner = { cell, row, col, rowSpan, colSpan };
          owners.push(owner);
          for (let r = row; r < Math.min(rows.length, row + rowSpan); r += 1) {
            grid[r] ||= [];
            for (let c = col; c < col + colSpan; c += 1) grid[r][c] = owner;
          }
          col += colSpan;
        });
      });
      const colCount = Math.max(0, ...grid.map((row) => row.length));
      return { grid, owners, colCount };
    }

    function borderSide(cs, side) {
      const cap = side[0].toUpperCase() + side.slice(1);
      const widthPt = pxToPt(cs[`border${cap}Width`]) || 0;
      const style = String(cs[`border${cap}Style`] || 'none').toLowerCase();
      const color = parseColor(cs[`border${cap}Color`]);
      if (widthPt <= 0 || ['none', 'hidden'].includes(style) || !color) return { type: 'none' };
      const type = style.includes('dash') || style === 'dotted' ? 'dash' : 'solid';
      return {
        type,
        pt: Math.max(0.25, round(widthPt, 3)),
        color: color.hex,
        transparency: opacityToTransparency(cs.opacity, color.alpha),
      };
    }

    function tableCellValign(cs) {
      const value = String(cs.verticalAlign || '').toLowerCase();
      if (value === 'middle') return 'middle';
      if (value === 'bottom') return 'bottom';
      return 'top';
    }

    function tableCellStyle(cell, text) {
      const style = styleOf(cell);
      // An absorbed text marker can supply the font for the entire cell.
      // A partial highlight must never style its siblings.
      const marker = text && Array.from(cell.querySelectorAll(nativeSelector)).findLast(
        node => visibleBox(node) && parseTypes(node).includes('text') && textOf(node) === text);
      if (marker) {
        const emphasis = styleOf(marker);
        for (const key of ['bold', 'italic', 'fontFace', 'fontSizePt', 'lineHeightPt', 'color', 'colorAlpha', 'letterSpacingPt']) {
          style[key] = emphasis[key];
        }
        style.underline ||= emphasis.underline;
      }
      return style;
    }

    function makeSelectable(el, originals) {
      if (getStyle(el).userSelect !== 'none' || originals.has(el)) return;
      const style = el.getAttribute('style');
      originals.set(el, style);
      el.setAttribute('style', (style || '') + ';user-select:text !important');
    }

    function restoreSelectionStyles(originals) {
      for (const [el, style] of originals) {
        if (style === null) el.removeAttribute('style');
        else el.setAttribute('style', style);
      }
    }

    function tableCellRuns(cell, text, base) {
      if (!text || !cell.childElementCount) return;
      const runs = [];
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      const keys = ['bold', 'italic', 'underline', 'fontFace', 'fontSizePt', 'color'];
      const same = (a, b) => keys.every(key => a[key] === b[key]);
      let cursor = 0;
      function append(end, style) {
        if (cursor === end) return;
        const part = text.slice(cursor, end);
        const last = runs.at(-1);
        if (last && same(last, style)) last.text += part;
        else runs.push({ text: part, ...Object.fromEntries(keys.map(key => [key, style[key]])) });
        cursor = end;
      }
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        if (!node.data.trim() || !inspectLines.rendered(parent)) continue;
        let content = node.data;
        if (getStyle(parent).textTransform !== 'none') {
          const selection = window.getSelection();
          const saved = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
          const range = document.createRange();
          range.selectNodeContents(node);
          const originals = new Map();
          try {
            makeSelectable(parent, originals);
            selection.removeAllRanges();
            selection.addRange(range);
            content = selection.toString() || content;
          } finally {
            selection.removeAllRanges();
            restoreSelectionStyles(originals);
            if (saved) selection.addRange(saved);
          }
        }
        const style = parent === cell ? base : styleOf(parent);
        const start = cursor + text.slice(cursor).search(/\S/);
        if (start < cursor) return;
        let end = start;
        for (const word of content.match(/\S+/g) || []) {
          while (/\s/.test(text[end])) end++;
          if (!text.startsWith(word, end)) return;
          end += word.length;
        }
        append(start, base);
        append(end, style);
      }
      if (cursor === text.length && runs.some(run => !same(run, base))) return runs;
    }

    function tableCellOptions(cell, style) {
      const cs = getStyle(cell);
      const fill = parseColor(cs.backgroundColor);
      const pad = paddingPt(cs);
      const explicitMargin = explicitMarginAttr(cell);
      const explicitMarginPt = explicitMargin !== null ? Number(explicitMargin) : NaN;
      const margin = Number.isFinite(explicitMarginPt)
        ? [explicitMarginPt, explicitMarginPt, explicitMarginPt, explicitMarginPt].map((n) => round(n, 3))
        : [pad.topPt, pad.rightPt, pad.bottomPt, pad.leftPt].map((n) => round(n || 0, 3));
      return {
        bold: cell.tagName.toLowerCase() === 'th' || style.bold,
        italic: style.italic,
        underline: style.underline,
        fontFace: style.fontFace,
        fontSize: style.fontSizePt,
        color: style.color,
        fill: fill ? { color: fill.hex, transparency: opacityToTransparency(cs.opacity, fill.alpha) } : undefined,
        border: ['top', 'right', 'bottom', 'left'].map((side) => borderSide(cs, side)),
        align: ['center', 'right', 'justify'].includes(cs.textAlign) ? cs.textAlign : 'left',
        valign: tableCellValign(cs),
        margin,
        fit: 'shrink',
      };
    }

    function tableModeRequest(el) {
      const raw = String(el.getAttribute('data-pptx-table-mode') || defaultTableMode || 'auto').trim().toLowerCase();
      return ['auto', 'native', 'boxy', 'raster'].includes(raw) ? raw : 'auto';
    }

    function tableRiskReasons(el) {
      const reasons = [];
      const cs = getStyle(el);
      const spacing = cssNum(String(cs.borderSpacing || '').split(/\s+/)[0], 0);
      if (cs.borderCollapse && cs.borderCollapse !== 'collapse') reasons.push(`border-collapse:${cs.borderCollapse}`);
      if (spacing > 0.1 && cs.borderCollapse !== 'collapse') reasons.push('border-spacing');
      const cells = Array.from(el.querySelectorAll('th,td'));
      if (cells.some((cell) => cell.querySelector('table'))) reasons.push('nested table');
      if (cells.some((cell) => Array.from(cell.children).some((child) => {
        const childStyle = getStyle(child);
        return ['absolute', 'fixed', 'sticky'].includes(childStyle.position) || childStyle.transform !== 'none';
      }))) reasons.push('positioned or transformed cell content');
      if (cells.some((cell) => {
        const cellStyle = getStyle(cell);
        const bg = String(cellStyle.backgroundImage || 'none');
        return bg !== 'none' || String(cellStyle.filter || 'none') !== 'none' || String(cellStyle.clipPath || 'none') !== 'none' || String(cellStyle.maskImage || cellStyle.webkitMaskImage || 'none') !== 'none';
      })) reasons.push('complex cell visual effect');
      return reasons;
    }

    function resolveTableMode(el, reasons) {
      const requested = tableModeRequest(el);
      if (requested !== 'auto') return requested;
      if (!reasons.length) return 'native';
      const rasterReasons = ['nested table', 'positioned or transformed cell content', 'complex cell visual effect'];
      if (fallbackStrategy === 'strict') return 'raster';
      if (fallbackStrategy !== 'editable' && reasons.some((reason) => rasterReasons.includes(reason))) return 'raster';
      return 'boxy';
    }

    function readTable(el, tableBox) {
      const rows = Array.from(el.rows || []);
      const tableRect = getRect(el);
      // Chromium includes the caption in the table's bounding rectangle.
      // Its own text box must not overlap or stretch the native rows.
      let gridTop = tableRect.top;
      let gridHeight = tableRect.height;
      if (el.caption && getRect(el.caption).height && rows.length) {
        gridTop = getRect(rows[0]).top;
        gridHeight = getRect(rows.at(-1)).bottom - gridTop;
        const offset = gridTop - tableRect.top;
        tableBox.px.y += offset;
        tableBox.px.h -= tableRect.height - gridHeight;
        tableBox.y = round(tableBox.px.y * pptxH / slideRect.height);
        tableBox.h = round(tableBox.px.h * pptxH / slideRect.height);
      }
      const { owners, colCount } = buildTableGrid(rows);
      const colSamples = Array.from({ length: colCount + 1 }, () => []);
      const rowSamples = Array.from({ length: rows.length + 1 }, () => []);
      colSamples[0].push(0);
      colSamples[colCount]?.push(tableRect.width);
      rowSamples[0].push(0);
      rowSamples[rows.length]?.push(gridHeight);

      owners.forEach(({ cell, col, colSpan }) => {
        const rect = getRect(cell);
        colSamples[col]?.push(rect.left - tableRect.left);
        colSamples[col + colSpan]?.push(rect.right - tableRect.left);
      });
      rows.forEach((tr, row) => {
        const rect = getRect(tr);
        rowSamples[row]?.push(rect.top - gridTop);
        rowSamples[row + 1]?.push(rect.bottom - gridTop);
      });

      const colBoundaries = fillBoundaries(colSamples, colCount, tableRect.width);
      const rowBoundaries = fillBoundaries(rowSamples, rows.length, gridHeight);
      const colW = normalizedLengths(colBoundaries, tableBox.w);
      const rowH = normalizedLengths(rowBoundaries, tableBox.h);
      const ownerByCell = new Map(owners.map((owner) => [owner.cell, owner]));

      const contentByCell = new Map();
      const data = rows.map((tr) => Array.from(tr.cells || []).map((cell) => {
        const placement = ownerByCell.get(cell) || { rowSpan: spanValue(cell, 'rowspan', 0, rows.length), colSpan: spanValue(cell, 'colspan', 0, rows.length) };
        const text = textOf(cell);
        const style = tableCellStyle(cell, text);
        const options = tableCellOptions(cell, style);
        contentByCell.set(cell, { text, options, style });
        if (placement.colSpan > 1) options.colspan = placement.colSpan;
        if (placement.rowSpan > 1) options.rowspan = placement.rowSpan;
        return {
          text,
          options,
        };
      }));

      const cells = owners.map((owner) => {
        const { text, options, style } = contentByCell.get(owner.cell);
        style.pptxAlign = options.align;
        style.pptxValign = options.valign;
        style.borderSides = options.border;
        return {
          row: owner.row,
          col: owner.col,
          rowSpan: owner.rowSpan,
          colSpan: owner.colSpan,
          box: relBox(owner.cell),
          text,
          runs: tableCellRuns(owner.cell, text, style),
          tag: owner.cell.tagName.toLowerCase(),
          style,
        };
      });

      return {
        mode: el.getAttribute('data-pptx-table-resolved-mode') || tableModeRequest(el),
        rows: data,
        colW,
        rowH,
        grid: {
          rows: rows.length,
          cols: colCount,
          colBoundariesPx: colBoundaries.map((n) => round(n, 3)),
          rowBoundariesPx: rowBoundaries.map((n) => round(n, 3)),
        },
        cells,
      };
    }

    function readSlidesLinkedChart(el) {
      const spreadsheetId = String(
        el.getAttribute('data-deck-slides-spreadsheet-id')
        || el.getAttribute('data-google-slides-spreadsheet-id')
        || '',
      ).trim();
      const chartIdRaw = String(
        el.getAttribute('data-deck-slides-chart-id')
        || el.getAttribute('data-google-slides-chart-id')
        || '',
      ).trim();
      const linkingModeRaw = String(
        el.getAttribute('data-deck-slides-chart-linking-mode')
        || el.getAttribute('data-google-slides-chart-linking-mode')
        || 'LINKED',
      ).trim().toUpperCase();
      if (!spreadsheetId && !chartIdRaw) return null;
      const chartId = Number(chartIdRaw);
      const reasons = [];
      if (!spreadsheetId) reasons.push('missing spreadsheet id');
      if (!Number.isInteger(chartId) || chartId < 0) reasons.push('chart id must be a non-negative integer');
      if (!['LINKED', 'NOT_LINKED_IMAGE'].includes(linkingModeRaw)) reasons.push(`unsupported linking mode:${linkingModeRaw}`);
      return {
        spreadsheetId,
        chartId: Number.isInteger(chartId) ? chartId : null,
        linkingMode: linkingModeRaw,
        valid: reasons.length === 0,
        reasons,
      };
    }

    function baseEntry(el, type, order, owner = el, styleOverride = null, metadata = {}) {
      const tag = el.tagName.toLowerCase();
      const style = styleOverride || styleOf(el);
      const image = type === 'image' ? (metadata.image || readImageCandidate(el)) : null;
      const entry = {
        objectId: metadata.objectId || '',
        ancestorObjectIds: Array.isArray(metadata.ancestorObjectIds) ? metadata.ancestorObjectIds : [],
        partId: metadata.partId || `${type}-1`,
        partIndex: Number.isInteger(metadata.partIndex) ? metadata.partIndex : 0,
        partCount: Number.isInteger(metadata.partCount) ? metadata.partCount : 1,
        order,
        type,
        tag,
        id: el.id || '',
        className: el.className || '',
        role: el.getAttribute('data-pptx-role') || el.getAttribute('role') || '',
        box: relBox(el),
        style,
        text: type === 'text' ? textOf(el) : '',
        href: el.getAttribute('href') || '',
        src: image?.src || '',
        imageSize: image ? {
          width: Number(image.naturalWidth) || 0,
          height: Number(image.naturalHeight) || 0,
        } : null,
        alt: tag === 'img' || tag === 'svg' ? el.getAttribute('alt') || el.getAttribute('aria-label') || '' : '',
        shape: el.getAttribute('data-pptx-shape') || (attrTokens(owner).includes('line') ? 'line' : ''),
        chart: type === 'chart' ? (metadata.chartSpec ?? readChartSpec(owner) ?? readChartSpec(el)) : null,
        slidesLinkedChart: type === 'chart' ? (metadata.slidesLinkedChart ?? readSlidesLinkedChart(owner) ?? readSlidesLinkedChart(el)) : null,
        table: null,
        notes: el.getAttribute('data-pptx-notes') || '',
        previewNative: wantsPreviewNative(el),
        nativeDecision: 'native',
        reasons: [],
        emitted: false,
        emissionReason: 'pending',
      };
      if (type === 'table') {
        entry.table = readTable(el, entry.box);
        entry.nativeDecision = entry.table.mode === 'boxy' ? 'boxy-table' : entry.table.mode === 'raster' ? 'background-only' : 'native-table';
      }
      if (type === 'text') warnTextFit(entry);
      return entry;
    }

    function lineEntries(el, order, inheritedType, objectId, ancestorObjectIds = []) {
      const { lines: lineNodes, issue } = inspectLines(el);
      if (lineNodes.length > 0) {
        return lineNodes.map((line, i) => {
          const entry = baseEntry(line, inheritedType, order + (i / 1000), el, null, {
            objectId,
            ancestorObjectIds,
            partId: `${inheritedType}-line-${i + 1}`,
            partIndex: i,
            partCount: lineNodes.length,
          });
          entry.notes = [entry.notes, 'line-mode'].filter(Boolean).join('; ');
          return entry;
        });
      }
      warnings.push(`data-pptx-text-mode="lines" requested but ${issue || 'no [data-pptx-line] children found'}; falling back to one text box for "${objectId}".`);
      return [baseEntry(el, inheritedType, order, el, null, { objectId, ancestorObjectIds })];
    }

    const candidates = Array.from(slide.querySelectorAll(nativeSelector))
      .filter(visibleBox);

    const entries = [];
    const objects = [];
    const usedObjectIds = new Map();
    function objectIdentityFor(el, order) {
      const deckId = String(el.getAttribute('data-deck-id') || '').trim();
      const pptxId = String(el.getAttribute('data-pptx-id') || '').trim();
      const domId = String(el.id || '').trim();
      const requested = deckId || pptxId || domId;
      const idSource = deckId ? 'data-deck-id' : pptxId ? 'data-pptx-id' : domId ? 'id' : 'generated';
      const base = requested || `slide-${index + 1}-object-${order + 1}`;
      const seen = usedObjectIds.get(base) || 0;
      usedObjectIds.set(base, seen + 1);
      return {
        id: seen ? `${base}#${seen + 1}` : base,
        authoredId: requested,
        idSource,
        generated: !requested,
        duplicateOrdinal: seen + 1,
      };
    }
    function addObjectReasons(object, reasons) {
      for (const reason of reasons || []) {
        if (reason && !object.reasons.includes(reason)) object.reasons.push(reason);
      }
    }
    function fallbackObject(object, el, reasons) {
      object.fallback = true;
      object.decision = 'background-only';
      object.backgroundPreserved = true;
      addObjectReasons(object, reasons);
      markRasterFallback(el, reasons);
    }

    const objectByElement = new Map();
    const editableTables = new Map();
    // Read Chromium's rendered selections independently of textOf and the emitted entries.
    // An element with display:contents has no box to which opacity can apply.
    function browserTextSnapshot() {
      const groups = new Map();
      const selection = window.getSelection();
      const saved = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
      const selectionStyles = new Map();
      const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let previous;
      try {
        nodes: for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!inspectLines.rendered(node.parentElement)) continue;
          let owner, cell;
          for (let el = node.parentElement; el && el !== slide; el = el.parentElement) {
            if (!owner && objectByElement.has(el)) {
              const types = objectByElement.get(el).requestedTypes;
              if (types.includes('chart')) continue nodes;
              if (types.includes('table')) cell = node.parentElement.closest('td,th');
              if (types.includes('text') || types.includes('table')) owner = el;
            }
          }
          // A visible space between inline spans can separate two numbers.
          if (!owner && !node.data.trim()) continue;
          range.selectNodeContents(node);
          if (![...range.getClientRects()].some(r => r.width > 0 && r.height > 0)) continue;
          // Selection includes the browser's text-transform result, even for
          // locale-specific mappings. Make unselectable labels readable first.
          makeSelectable(node.parentElement, selectionStyles);
          selection.removeAllRanges();
          selection.addRange(range);
          let text = selection.toString() || node.data;
          // <br> and block boundaries are not Text nodes. Read only the
          // separator from the gap, never the text of a masked sibling.
          if (owner && previous?.owner === owner && previous.cell === cell &&
            (owner.getAttribute('data-pptx-text-mode') || defaultTextMode) !== 'lines') {
            selection.removeAllRanges();
            range.setStart(previous.node, previous.node.length);
            range.setEnd(node, 0);
            selection.addRange(range);
            if (selection.toString().includes('\n')) text = '\n' + text;
          }
          previous = { node, owner, cell };
          if (!groups.has(owner)) groups.set(owner, new Map());
          const parts = groups.get(owner);
          parts.set(cell, (parts.get(cell) || '') + text);
        }
      } finally {
        selection.removeAllRanges();
        restoreSelectionStyles(selectionStyles);
        if (saved) selection.addRange(saved);
      }
      return Array.from(groups, ([owner, parts]) => {
        const id = objectByElement.get(owner)?.id ?? null;
        if (parts.has(undefined)) return { id, text: parts.get(undefined) };
        const { owners } = buildTableGrid(Array.from(owner.rows));
        const cells = owners.map(({ cell, row, col }) => {
          const { x, y } = relBox(cell);
          return { row, col, x, y, text: parts.get(cell) ?? '' };
        });
        // Non-cell text (typically a caption with units) must also be audited.
        return { id, cells, caption: parts.get(null) };
      });
    }
    function ancestorObjectIdsFor(el) {
      const ids = [];
      for (let ancestor = el.parentElement; ancestor && ancestor !== slide; ancestor = ancestor.parentElement) {
        const ancestorObjectId = objectByElement.get(ancestor)?.id;
        if (ancestorObjectId) ids.push(ancestorObjectId);
      }
      return ids;
    }

    candidates.forEach((el, order) => {
      const identity = objectIdentityFor(el, order);
      let types = parseTypes(el);
      const priority = editPriority(el);
      // The table already paints the cell fill behind its text. A second
      // filled shape would cover the text. Keep independent graphics.
      const cellFill = types.includes('shape') && el.matches('td,th') && parseColor(getStyle(el).backgroundColor)?.alpha > 0;
      const table = (types.includes('text') || cellFill) && editableTables.get(el.closest('table'));
      if (table && el.localName !== 'caption') {
        const caption = objectByElement.get(el.closest('caption'));
        const owner = caption?.requestedTypes.includes('text') ? caption : table;
        if (priority === 'required') owner.priority = 'required';
        addObjectReasons(owner, [`Includes ${cellFill ? 'cell styling' : 'text'} from ${identity.id}.`]);
        types = types.filter(type => type !== 'text' && !(cellFill && type === 'shape'));
        if (!types.length) return;
      }
      const style = styleOf(el);
      const objectId = identity.id;
      const ancestorObjectIds = ancestorObjectIdsFor(el);
      const textMode = el.getAttribute('data-pptx-text-mode') || defaultTextMode;
      const object = {
        id: objectId,
        authoredId: identity.authoredId,
        idSource: identity.idSource,
        idGenerated: identity.generated,
        duplicateOrdinal: identity.duplicateOrdinal,
        priority,
        requestedTypes: types,
        decision: 'native-candidate',
        reasons: [],
        emittedTypes: [],
        text: textOf(el),
        box: relBox(el),
        fallback: false,
        previewSkipped: false,
        backgroundPreserved: false,
        ancestorObjectIds,
      };
      objects.push(object);
      objectByElement.set(el, object);
      el.setAttribute('data-target-capture-index', String(order));
      const policy = explicitEditability(el);
      if (priority === 'visual') {
        object.decision = 'background-only';
        object.backgroundPreserved = true;
        addObjectReasons(object, ['visual priority']);
        keepInBackground(el, ['visual priority']);
        return;
      }
      if (policy === 'ignore') {
        object.decision = 'background-only';
        object.backgroundPreserved = true;
        addObjectReasons(object, ['explicit ignore']);
        keepInBackground(el, ['explicit ignore']);
        return;
      }
      const explicitBackgroundOnly = ['background-only', 'raster'].includes(policy);
      const tableReasons = types.includes('table') ? tableRiskReasons(el) : [];
      const resolvedTableMode = types.includes('table') ? resolveTableMode(el, tableReasons) : '';
      const chartSpec = types.includes('chart') ? readChartSpec(el) : null;
      const slidesLinkedChart = types.includes('chart') ? readSlidesLinkedChart(el) : null;
      const chartReasons = types.includes('chart') && !slidesLinkedChart ? chartSpecReasons(chartSpec) : [];
      const image = types.includes('image') ? readImageCandidate(el) : null;
      const imageReasons = image?.reasons || [];
      if (types.includes('table')) {
        el.setAttribute('data-pptx-table-resolved-mode', resolvedTableMode);
        if (tableReasons.length) {
          warnings.push(`Table uses ${tableReasons.join(', ')}; resolved table mode: ${resolvedTableMode}.`);
        }
      }
      const previewNative = wantsPreviewNative(el);
      const previewSafeBackground = previewSafe && !previewNative && (types.includes('chart') || (types.includes('table') && resolvedTableMode !== 'boxy'));
      if (previewSafeBackground) {
        object.previewSkipped = true;
        object.backgroundPreserved = true;
        addObjectReasons(object, ['preview-safe skips native chart/table']);
        keepInBackground(el, ['preview-safe skips native chart/table']);
      }
      const shapeDecision = types.includes('shape') ? shouldFallbackShape(el, style) : { fallback: false, reasons: [] };
      const transformReasons = transformFidelityReasons(style);
      if (shapeDecision.ignored) {
        object.decision = 'background-only';
        object.backgroundPreserved = true;
        addObjectReasons(object, shapeDecision.reasons);
        keepInBackground(el, shapeDecision.reasons);
        return;
      }
      if (shapeDecision.fallback) fallbackObject(object, el, shapeDecision.reasons);
      if (failClosedTransforms && transformReasons.length && !object.fallback) {
        fallbackObject(object, el, transformReasons);
      }
      if (explicitBackgroundOnly && !shapeDecision.fallback) {
        fallbackObject(object, el, [`explicit ${policy}`]);
        return;
      }
      if (types.includes('table') && resolvedTableMode === 'raster') {
        fallbackObject(object, el, tableReasons.length ? tableReasons : ['table-mode:raster']);
      }
      if (chartReasons.length) fallbackObject(object, el, chartReasons);
      if (imageReasons.length) fallbackObject(object, el, imageReasons);
      const entryStart = entries.length;
      if (object.fallback) {
        types.forEach((type, typeIdx) => {
          if (!rasterCaptureTypeSet.has(type)) return;
          entries.push(baseEntry(el, type, order + (typeIdx / 100), el, style, {
            objectId,
            ancestorObjectIds,
            image,
            chartSpec,
            slidesLinkedChart,
            partId: `${type}-raster-capture`,
          }));
        });
      }
      types.forEach((type, typeIdx) => {
        if (object.fallback) return;
        if (type === 'ignore' || type === 'raster' || type === 'background-only') return;
        if (type === 'shape' && shapeDecision.fallback) return;
        if (type === 'table' && (resolvedTableMode === 'raster' || explicitBackgroundOnly)) return;
        if (type === 'chart' && chartReasons.length) return;
        if (type === 'image' && imageReasons.length) return;
        if (type === 'text' && shapeDecision.fallback && types.includes('shape')) {
          warnings.push(`Skipped same-element native text for fallback shape "${textOf(el).slice(0, 40)}"; use a child with data-pptx-native="text" to keep text editable over a raster panel.`);
          return;
        }
        if (type === 'text' && textMode === 'lines') {
          entries.push(...lineEntries(el, order + (typeIdx / 100), type, objectId, ancestorObjectIds));
        } else {
          if (type === 'table' && !previewSafeBackground) {
            editableTables.set(el, object);
            const caption = el.caption;
            if (caption && visibleBox(caption) && textOf(caption)
              && !(caption.matches(nativeSelector) && parseTypes(caption).includes('text'))) {
              entries.push(baseEntry(caption, 'text', order, el, null, {
                objectId, ancestorObjectIds, partId: 'table-caption',
              }));
            }
          }
          entries.push(baseEntry(el, type, order + (typeIdx / 100), el, style, {
            objectId,
            ancestorObjectIds,
            image,
            chartSpec,
            slidesLinkedChart,
            partId: `${type}-1`,
          }));
        }
      });
      if (entries.length === entryStart && object.decision === 'native-candidate') {
        object.decision = 'background-only';
        object.backgroundPreserved = true;
        addObjectReasons(object, ['no emit-capable native entry']);
        keepInBackground(el, ['no emit-capable native entry']);
      }
    });

    const compareEntries = (a, b) => {
      const rank = { shape: 0, image: 1, chart: 2, table: 2, text: 3 };
      return (a.style.zIndex - b.style.zIndex) || ((rank[a.type] ?? 5) - (rank[b.type] ?? 5)) || (a.order - b.order);
    };

    // PowerPoint has one flat drawing stack, while CSS descendants are painted on top
    // of their ancestor's background/border. Preserve the normal global z-index order,
    // but add the minimum ancestor-geometry -> descendant constraints needed to flatten
    // that CSS relationship safely.
    function sortEntriesAncestorAware(items) {
      const geometryTypes = new Set(['shape', 'image', 'chart', 'table']);
      const baseOrder = items
        .map((entry, index) => ({ entry, index }))
        .sort((a, b) => compareEntries(a.entry, b.entry) || (a.index - b.index));
      if (!items.some((entry) => entry.ancestorObjectIds?.length)) {
        return baseOrder.map(({ entry }) => entry);
      }
      const basePosition = new Map(baseOrder.map(({ index }, position) => [index, position]));
      const entriesByObjectId = new Map();
      items.forEach((entry, index) => {
        if (!entry.objectId) return;
        if (!entriesByObjectId.has(entry.objectId)) entriesByObjectId.set(entry.objectId, []);
        entriesByObjectId.get(entry.objectId).push(index);
      });

      const outgoing = Array.from({ length: items.length }, () => new Set());
      const indegree = Array(items.length).fill(0);
      let needsReorder = false;
      items.forEach((entry, descendantIndex) => {
        for (const ancestorObjectId of entry.ancestorObjectIds || []) {
          for (const ancestorIndex of entriesByObjectId.get(ancestorObjectId) || []) {
            if (!geometryTypes.has(items[ancestorIndex].type) || outgoing[ancestorIndex].has(descendantIndex)) continue;
            if (basePosition.get(ancestorIndex) >= basePosition.get(descendantIndex)) needsReorder = true;
            outgoing[ancestorIndex].add(descendantIndex);
            indegree[descendantIndex] += 1;
          }
        }
      });

      // If the base order is already topological, the priority queue below
      // would emit exactly that order. Avoid repeatedly sorting it.
      if (!needsReorder) return baseOrder.map(({ entry }) => entry);
      const ready = [];
      const enqueue = (index) => {
        ready.push(index);
        ready.sort((a, b) => basePosition.get(a) - basePosition.get(b));
      };
      indegree.forEach((count, index) => {
        if (count === 0) enqueue(index);
      });

      const sorted = [];
      while (ready.length) {
        const index = ready.shift();
        sorted.push(items[index]);
        for (const descendantIndex of outgoing[index]) {
          indegree[descendantIndex] -= 1;
          if (indegree[descendantIndex] === 0) enqueue(descendantIndex);
        }
      }
      if (sorted.length !== items.length) {
        warnings.push('Could not resolve native ancestor layering constraints; used global z-index order.');
        return baseOrder.map(({ entry }) => entry);
      }
      return sorted;
    }

    entries.splice(0, entries.length, ...sortEntriesAncestorAware(entries));

    const theme = {};
    ['--bg', '--surface', '--surface-hover', '--border', '--text', '--text-secondary', '--accent', '--accent-secondary', '--positive', '--negative', '--warning'].forEach((name) => {
      theme[name] = getStyle(document.documentElement).getPropertyValue(name).trim();
    });

    return {
      index,
      label: slide.getAttribute('aria-label') || slide.getAttribute('data-title') || `Slide ${index + 1}`,
      slide: {
        widthPx: slideRect.width,
        heightPx: slideRect.height,
        rectPx: { x: slideRect.left, y: slideRect.top, w: slideRect.width, h: slideRect.height },
        background: parseColor(slideStyle.backgroundColor),
      },
      theme,
      browserText: auditText ? browserTextSnapshot() : undefined,
      objects,
      entries,
      warnings,
    };
  }, {
    selector: opts.selector,
    nativeSelector: NATIVE_SELECTOR,
    index,
    nativeStrategy: opts.native,
    defaultTextMode: opts.textMode,
    inspectLines,
    auditText,
    fallbackStrategy: opts.fallback,
    exportMode: opts.mode,
    previewSafe: opts.previewSafe,
    tableMode: opts.tableMode,
    pptxW: opts.pptxWidth,
    pptxH: opts.pptxHeight,
    captureRasterTypes: opts.captureRasterTypes,
    failClosedTransforms: opts.failClosedTransforms,
  });
}

export async function harvestHtmlDeckForTarget(rawOpts, {
  browser: sharedBrowser,
  imageDir,
  keepTypesInBackground = [],
  captureNativeImages = false,
  captureRasterTypes = [],
  transparentBackground = false,
  failClosedTransforms = false,
} = {}) {
  const opts = {
    inputHtml: '',
    selector: DEFAULT_SELECTOR,
    native: 'annotated',
    fallback: 'balanced',
    tableMode: 'auto',
    theme: 'keep',
    width: DEFAULT_VIEWPORT.width,
    height: DEFAULT_VIEWPORT.height,
    pptxWidth: DEFAULT_PPTX_SIZE.width,
    pptxHeight: DEFAULT_PPTX_SIZE.height,
    textMode: 'box',
    mode: 'hybrid',
    previewSafe: false,
    ...rawOpts,
  };
  const { deviceScaleFactor = 1 } = opts;
  if (!DEVICE_SCALE_FACTORS.includes(deviceScaleFactor)) throw new Error('deviceScaleFactor must be 1, 2, or 3.');
  opts.inputHtml = path.resolve(opts.inputHtml);
  await assertReadable(opts.inputHtml);
  if (!imageDir) throw new Error('harvestHtmlDeckForTarget requires imageDir.');
  const resolvedImageDir = path.resolve(imageDir);
  await mkdir(resolvedImageDir, { recursive: true });

  const keepTypes = new Set(keepTypesInBackground.map((value) => String(value).trim().toLowerCase()).filter(Boolean));
  const rasterTypes = new Set(captureRasterTypes.map((value) => String(value).trim().toLowerCase()).filter(Boolean));
  opts.captureRasterTypes = Array.from(rasterTypes);
  opts.failClosedTransforms = failClosedTransforms === true;
  // Matrix and batch callers may reuse Chromium, but each deck owns an
  // isolated page/context, including on navigation or preparation failure.
  const browser = sharedBrowser ?? await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor });
    try {
      await loadPage(page, opts);
      if (transparentBackground) {
        await page.addStyleTag({ content: `
          html.google-slides-overlay,
          html.google-slides-overlay body,
          html.google-slides-overlay .slides-container,
          html.google-slides-overlay body > .reveal,
          html.google-slides-overlay body > .reveal > .slides {
            background-color: transparent !important;
          }
          ${scopeSelector(opts.selector, 'html.google-slides-overlay')} {
            background-color: transparent !important;
          }
        ` });
      }
      if (captureNativeImages || rasterTypes.size) {
        await page.addStyleTag({ content: `
          [data-target-capture-hidden="true"] {
            visibility: hidden !important;
            opacity: 0 !important;
          }
          [data-target-capture-ancestor="true"] {
            background-color: transparent !important;
            background-image: none !important;
            border-color: transparent !important;
            box-shadow: none !important;
            filter: none !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
          }
        ` });
      }
      const slideCount = await countSlides(page, opts.selector);
      const inspectLines = await createLineInspector(page);
      const slides = [];
      for (let index = 0; index < slideCount; index += 1) {
        await setCurrentSlide(page, opts.selector, index);
        const manifest = await harvestManifest(page, opts, index, inspectLines);

        const keepAuthoredIds = manifest.objects
          .filter((object) => object.requestedTypes?.some((type) => keepTypes.has(String(type).toLowerCase())))
          .map((object) => object.authoredId)
          .filter(Boolean);
        if (keepAuthoredIds.length) {
          await page.evaluate(({ selector, index, keepAuthoredIds }) => {
            const slide = Array.from(document.querySelectorAll(selector))[index];
            if (!slide) return;
            const keep = new Set(keepAuthoredIds);
            slide.querySelectorAll('[data-deck-id], [data-pptx-id]').forEach((element) => {
              const authoredId = element.getAttribute('data-deck-id') || element.getAttribute('data-pptx-id') || '';
              if (!keep.has(authoredId)) return;
              [element, ...element.querySelectorAll('[data-deck-native], [data-pptx-native], [data-pptx-native-auto]')]
                .forEach((node) => {
                  node.setAttribute('data-pptx-bg-keep', 'true');
                  node.setAttribute('data-pptx-raster-fallback', 'true');
                });
            });
          }, { selector: opts.selector, index, keepAuthoredIds });
        }

        const captureEntries = manifest.entries.filter((entry) => (
          (captureNativeImages && entry.type === 'image') || rasterTypes.has(String(entry.type).toLowerCase())
        ));
        for (const entry of captureEntries) {
          const captureIndex = Math.floor(Number(entry.order));
          const prepared = await page.evaluate(({ selector, index, captureIndex }) => {
            const slide = Array.from(document.querySelectorAll(selector))[index];
            const target = slide?.querySelector(`[data-target-capture-index="${captureIndex}"]`);
            if (!slide || !target) return false;
            slide.querySelectorAll('*').forEach((element) => {
              if (element === target || target.contains(element) || element.contains(target)) return;
              element.setAttribute('data-target-capture-hidden', 'true');
            });
            slide.setAttribute('data-target-capture-ancestor', 'true');
            for (let ancestor = target.parentElement; ancestor && ancestor !== slide; ancestor = ancestor.parentElement) {
              ancestor.setAttribute('data-target-capture-ancestor', 'true');
            }
            target.setAttribute('data-target-capture-active', 'true');
            return true;
          }, { selector: opts.selector, index, captureIndex });
          if (!prepared) continue;
          const assetName = `${String(index + 1).padStart(2, '0')}-${safeBaseName(`${entry.objectId}-${entry.partId || entry.type}`)}-${entry.type}.png`;
          const assetPath = path.join(resolvedImageDir, assetName);
          try {
            const png = await page.locator('[data-target-capture-active="true"]').screenshot({
              path: assetPath,
              animations: 'disabled',
              omitBackground: true,
            });
            entry.targetAsset = assetPath;
            // Playwright rounds fractional element edges before applying the device scale.
            entry.pixelSize = { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
            entry.targetAssetRole = entry.type === 'image' ? 'native-image' : `${entry.type}-raster-fallback`;
            if (rasterTypes.has(String(entry.type).toLowerCase())) {
              await page.evaluate(({ selector, index, captureIndex }) => {
                const slide = Array.from(document.querySelectorAll(selector))[index];
                const target = slide?.querySelector(`[data-target-capture-index="${captureIndex}"]`);
                if (!target || target.getAttribute('data-pptx-auto-fallback') !== 'true') return;
                target.removeAttribute('data-pptx-bg-keep');
                target.removeAttribute('data-pptx-raster-fallback');
                target.removeAttribute('data-pptx-auto-fallback');
              }, { selector: opts.selector, index, captureIndex });
            }
          } finally {
            await page.evaluate(() => {
              document.querySelectorAll('[data-target-capture-hidden], [data-target-capture-ancestor], [data-target-capture-active]')
                .forEach((element) => {
                  element.removeAttribute('data-target-capture-hidden');
                  element.removeAttribute('data-target-capture-ancestor');
                  element.removeAttribute('data-target-capture-active');
                });
            });
          }
        }

        const backgroundPath = path.join(resolvedImageDir, `${String(index + 1).padStart(2, '0')}-background.png`);
        await page.evaluate(({ transparentBackground }) => {
          document.documentElement.classList.add('pptx-bg-capture');
          document.documentElement.classList.toggle('google-slides-overlay', transparentBackground);
        }, { transparentBackground });
        await waitForDeckRender(page, 40);
        const backgroundCaptureAudit = await page.evaluate(({ selector, index, nativeSelector }) => {
          const slide = Array.from(document.querySelectorAll(selector))[index];
          if (!slide) return { checked: 0, hidden: 0, paintHidden: 0, kept: 0, violations: ['slide missing during background capture'] };
          const alphaOf = (value) => {
            const raw = String(value || '').trim().toLowerCase();
            if (raw === 'transparent') return 0;
            const rgba = raw.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/);
            return rgba ? Number(rgba[1]) : 1;
          };
          const nodes = Array.from(slide.querySelectorAll('[data-target-capture-index]'));
          const audit = { checked: nodes.length, hidden: 0, paintHidden: 0, kept: 0, violations: [] };
          nodes.forEach((element, nodeIndex) => {
            const tokens = `${element.getAttribute('data-deck-native') || ''} ${element.getAttribute('data-pptx-native') || ''}`
              .toLowerCase()
              .split(/[\s,|]+/)
              .filter(Boolean);
            const kept = element.getAttribute('data-pptx-bg-keep') === 'true'
              || element.getAttribute('data-pptx-raster-fallback') === 'true'
              || tokens.some((token) => ['raster', 'ignore', 'background-only'].includes(token));
            if (kept) {
              audit.kept += 1;
              return;
            }
            const style = getComputedStyle(element);
            const opacity = Number(style.opacity || '1');
            if (style.visibility === 'hidden' || opacity <= 0.001) {
              audit.hidden += 1;
              return;
            }
            const paintMode = element.getAttribute('data-pptx-hide-mode') === 'paint';
            const fillAlpha = alphaOf(style.webkitTextFillColor || style.color);
            const colorAlpha = alphaOf(style.color);
            if (paintMode && fillAlpha <= 0.001 && colorAlpha <= 0.001) {
              audit.paintHidden += 1;
              return;
            }
            const label = element.getAttribute('data-deck-id')
              || element.getAttribute('data-pptx-id')
              || element.id
              || `${element.tagName.toLowerCase()}#${nodeIndex + 1}`;
            audit.violations.push(label);
          });
          return audit;
        }, { selector: opts.selector, index, nativeSelector: NATIVE_SELECTOR });
        await page.screenshot({ path: backgroundPath, fullPage: false, animations: 'disabled', omitBackground: transparentBackground });
        await page.evaluate(() => document.documentElement.classList.remove('pptx-bg-capture', 'google-slides-overlay'));

        slides.push({
          ...manifest,
          backgroundAsset: backgroundPath,
          backgroundCaptureAudit,
        });
      }
      return {
        input: opts.inputHtml,
        viewport: { width: opts.width, height: opts.height },
        deviceScaleFactor,
        sourcePage: { widthIn: opts.pptxWidth, heightIn: opts.pptxHeight },
        slides,
      };
    } finally {
      await page.close();
    }
  } finally {
    if (!sharedBrowser) await browser.close();
  }
}

function normalizeHex(hex, fallback = '000000') {
  if (!hex) return fallback;
  return String(hex).replace(/^#/, '').slice(0, 6).toUpperCase() || fallback;
}

function transparencyFromAlpha(alpha = 1, opacity = 1) {
  const effective = Math.max(0, Math.min(1, Number(alpha || 1) * Number(opacity || 1)));
  return Math.round((1 - effective) * 10000) / 100;
}

function imageSource(src) {
  if (!src) return null;
  const dataMatch = src.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (dataMatch) return { data: `data:${dataMatch[1]};base64,${dataMatch[2]}` };
  try {
    const url = new URL(src);
    if (url.protocol === 'file:') return { path: fileURLToPath(url) };
    return null;
  } catch {
    return path.isAbsolute(src) ? { path: src } : null;
  }
}

function cleanText(text) {
  if (!text) return ' ';
  return String(text).replace(/\u00a0/g, ' ').trim() || ' ';
}

function pptxAlign(value) {
  if (['center', 'right', 'justify'].includes(value)) return value;
  return 'left';
}

function pptxTextAlign(style) {
  const explicit = String(style.pptxAlign || '').toLowerCase();
  if (['center', 'right', 'justify', 'left'].includes(explicit)) return explicit;
  const display = String(style.display || '');
  const flexDirection = String(style.flexDirection || 'row');
  if (display.includes('flex')) {
    const mainAxis = flexDirection.includes('column') ? style.alignItems : style.justifyContent;
    if (String(mainAxis || '').includes('center')) return 'center';
    if (String(mainAxis || '').includes('end') || String(mainAxis || '').includes('right')) return 'right';
  }
  if (display.includes('grid')) {
    const inlineAxis = `${style.justifyItems || ''} ${style.placeItems || ''}`;
    if (inlineAxis.includes('center')) return 'center';
    if (inlineAxis.includes('end') || inlineAxis.includes('right')) return 'right';
  }
  return pptxAlign(style.textAlign);
}

function pptxTextValign(style) {
  const explicit = String(style.pptxValign || '').toLowerCase();
  if (['mid', 'middle', 'center'].includes(explicit)) return 'mid';
  if (['top', 'bottom'].includes(explicit)) return explicit;
  const display = String(style.display || '');
  const flexDirection = String(style.flexDirection || 'row');
  if (display.includes('flex')) {
    const crossAxis = flexDirection.includes('column') ? style.justifyContent : style.alignItems;
    if (String(crossAxis || '').includes('center')) return 'mid';
    if (String(crossAxis || '').includes('end') || String(crossAxis || '').includes('bottom')) return 'bottom';
  }
  if (display.includes('grid')) {
    const blockAxis = `${style.alignItems || ''} ${style.alignContent || ''} ${style.placeItems || ''}`;
    if (blockAxis.includes('center')) return 'mid';
    if (blockAxis.includes('end') || blockAxis.includes('bottom')) return 'bottom';
  }
  return 'top';
}

function textMargin(style) {
  if (style.marginExplicit && Number.isFinite(style.marginPt)) return Math.max(0, Math.min(36, style.marginPt));
  const pad = style.padding || {};
  const margin = [pad.topPt, pad.rightPt, pad.bottomPt, pad.leftPt].map((n) => Math.max(0, Math.min(36, Number(n) || 0)));
  return margin.some((n) => n > 0.01) ? margin : 0;
}

// PptxGenJS escapes shape and table names differently. Encode only XML
// metacharacters and the escape prefix, keeping Korean names readable.
function pptxObjectName(id) {
  return id?.replace(/[%&<>"']/g, c => '%' + c.charCodeAt(0).toString(16));
}

function pptxCellRuns(runs, options) {
  // PptxGenJS treats false as inheritance for these flags.
  options.bold = options.italic = options.underline = false;
  const parts = [];
  for (const { text, fontSizePt, ...style } of runs) {
    const lines = text.replace(/\u00a0/g, ' ').split('\n');
    for (const [i, line] of lines.entries()) {
      if (i) parts.at(-1).options.breakLine = true;
      if (line || (i && i < lines.length - 1)) parts.push({ text: line, options: { ...style, fontSize: fontSizePt } });
    }
  }
  return parts;
}

function addNativeText(slide, entry, cell) {
  const s = entry.style || {};
  const align = pptxTextAlign(s);
  // An explicit CSS line is already positioned by its own measured box.
  // Reapplying its entire height as fixed paragraph spacing can trigger
  // aggressive shrink-to-fit in PPTX viewers, even with ample horizontal room.
  const measuredLine = entry.partId?.startsWith('text-line-') &&
    !String(entry.text || '').includes('\n') &&
    Math.abs(entry.box.h * 72 - s.lineHeightPt) < 0.2;
  const valign = measuredLine && !s.pptxValign ? 'mid' : pptxTextValign(s);
  const opts = {
    ...entry.box,
    // A literal % in the id is escaped, so the coordinate suffix is unambiguous.
    objectName: pptxObjectName(entry.objectId) + (cell ? `%r${cell.row}c${cell.col}` : ''),
    fontFace: s.fontFace || 'Aptos',
    fontSize: s.fontSizePt || 18,
    color: normalizeHex(s.color, '000000'),
    bold: !!s.bold,
    italic: !!s.italic,
    underline: !!s.underline,
    align,
    valign,
    margin: textMargin(s),
    fit: 'shrink',
    breakLine: false,
    isTextBox: true,
    transparency: transparencyFromAlpha(s.colorAlpha ?? 1, s.opacity ?? 1),
  };
  const singleLineMid = !String(entry.text || '').includes('\n') && valign === 'mid';
  if (s.lineHeightPt && !singleLineMid) opts.lineSpacing = s.lineHeightPt;
  if (s.letterSpacingPt && Math.abs(s.letterSpacingPt) > 0.05) opts.charSpacing = s.letterSpacingPt;
  if (entry.tag === 'li' || entry.role === 'bullet') opts.bullet = true;
  if (entry.href) opts.hyperlink = { url: entry.href };
  slide.addText(cell?.runs ? pptxCellRuns(cell.runs, opts) : cleanText(entry.text), opts);
  return true;
}

function shapeTypeFor(pptx, entry) {
  const hint = String(entry.shape || entry.role || '').toLowerCase();
  if (hint === 'ellipse' || hint === 'circle') return pptx.ShapeType.ellipse;
  if (hint === 'line') return pptx.ShapeType.line;
  if (hint === 'diamond') return pptx.ShapeType.diamond;
  if (hint === 'rightarrow') return pptx.ShapeType.rightArrow;
  if (hint === 'arc') return pptx.ShapeType.arc || pptx.ShapeType.rect;
  if ((entry.style?.radiusIn || 0) > 0.03 && pptx.ShapeType.roundRect) return pptx.ShapeType.roundRect;
  return pptx.ShapeType.rect;
}

function addNativeShape(slide, pptx, entry) {
  const s = entry.style || {};
  const shapeType = shapeTypeFor(pptx, entry);
  const isLine = shapeType === pptx.ShapeType.line;
  const hasBorder = !!(s.borderWidthPt && s.borderWidthPt > 0 && s.borderColor);
  const opts = {
    ...entry.box,
    fill: s.background
      ? { color: normalizeHex(s.background, 'FFFFFF'), transparency: transparencyFromAlpha(s.backgroundAlpha ?? 1, s.opacity ?? 1) }
      : { color: 'FFFFFF', transparency: 100 },
    line: hasBorder
      ? { color: normalizeHex(s.borderColor, 'D9D9D9'), width: Math.max(0.25, s.borderWidthPt), transparency: transparencyFromAlpha(s.borderAlpha ?? 1, s.opacity ?? 1) }
      : { color: 'FFFFFF', transparency: 100 },
  };
  if (isLine) {
    const horizontal = Number(entry.box?.h) <= 0.08 && Number(entry.box?.w) > Number(entry.box?.h) * 2;
    const vertical = Number(entry.box?.w) <= 0.08 && Number(entry.box?.h) > Number(entry.box?.w) * 2;
    const backgroundWidth = Math.max(0.25, Math.min(12, (horizontal ? Number(entry.box?.h) : vertical ? Number(entry.box?.w) : 1 / 72) * 72));
    opts.fill = { color: 'FFFFFF', transparency: 100 };
    opts.line = hasBorder
      ? opts.line
      : s.background
        ? {
            color: normalizeHex(s.background, 'D9D9D9'),
            width: backgroundWidth,
            transparency: transparencyFromAlpha(s.backgroundAlpha ?? 1, s.opacity ?? 1),
          }
        : { color: 'D9D9D9', width: 1, transparency: 0 };
    if (horizontal) {
      opts.y = Number(entry.box.y) + (Number(entry.box.h) / 2);
      opts.h = 0;
    } else if (vertical) {
      opts.x = Number(entry.box.x) + (Number(entry.box.w) / 2);
      opts.w = 0;
    }
  }
  if (s.boxShadow && s.boxShadow !== 'none') {
    opts.shadow = { type: 'outer', color: '000000', opacity: 0.16, blur: 1.5, angle: 45, distance: 1 };
  }
  slide.addShape(shapeType, opts);
  return true;
}

function imageObjectPosition(value) {
  const tokens = String(value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  let xToken = '50%';
  let yToken = '50%';
  let xAssigned = false;
  let yAssigned = false;

  for (const token of tokens.slice(0, 2)) {
    if (token === 'left' || token === 'right') {
      xToken = token;
      xAssigned = true;
    } else if (token === 'top' || token === 'bottom') {
      yToken = token;
      yAssigned = true;
    } else if (!xAssigned) {
      xToken = token;
      xAssigned = true;
    } else if (!yAssigned) {
      yToken = token;
      yAssigned = true;
    }
  }

  const fraction = (token, axis) => {
    const keywords = axis === 'x'
      ? { left: 0, center: 0.5, right: 1 }
      : { top: 0, center: 0.5, bottom: 1 };
    if (Object.hasOwn(keywords, token)) return keywords[token];
    if (/^-?(?:\d+\.?\d*|\.\d+)%$/.test(token)) {
      return Math.max(0, Math.min(1, Number.parseFloat(token) / 100));
    }
    return 0.5;
  };

  return { x: fraction(xToken, 'x'), y: fraction(yToken, 'y') };
}

function addNativeImage(slide, entry) {
  const src = imageSource(entry.src);
  if (!src) return false;
  const box = entry.box || {};
  const opts = {
    ...src,
    ...box,
    altText: entry.alt || entry.role || 'Image',
  };
  const fit = String(entry.style?.objectFit || '').toLowerCase();
  const naturalWidth = Number(entry.imageSize?.width) || 0;
  const naturalHeight = Number(entry.imageSize?.height) || 0;
  if ((fit === 'cover' || fit === 'contain') && naturalWidth > 0 && naturalHeight > 0) {
    const position = imageObjectPosition(entry.style?.objectPosition);
    if (fit === 'cover') {
      // Scale the intrinsic image to cover the destination and express the
      // visible window as a crop. This preserves both the source ratio and CSS
      // object-position; feeding the destination box to PptxGenJS's cover
      // helper loses the intrinsic ratio and silently produces a zero crop.
      const scale = Math.max(Number(box.w) / naturalWidth, Number(box.h) / naturalHeight);
      const sourceWidth = naturalWidth * scale;
      const sourceHeight = naturalHeight * scale;
      const cropX = Math.max(0, sourceWidth - Number(box.w)) * position.x;
      const cropY = Math.max(0, sourceHeight - Number(box.h)) * position.y;
      opts.w = sourceWidth;
      opts.h = sourceHeight;
      opts.sizing = {
        type: 'crop',
        x: cropX,
        y: cropY,
        w: Number(box.w),
        h: Number(box.h),
      };
    } else {
      // Keep the full image editable and position it inside the CSS content
      // box. Direct geometry avoids the negative srcRect values generated by
      // PptxGenJS's contain helper.
      const scale = Math.min(Number(box.w) / naturalWidth, Number(box.h) / naturalHeight);
      const width = naturalWidth * scale;
      const height = naturalHeight * scale;
      opts.x = Number(box.x) + ((Number(box.w) - width) * position.x);
      opts.y = Number(box.y) + ((Number(box.h) - height) * position.y);
      opts.w = width;
      opts.h = height;
    }
  }
  slide.addImage(opts);
  return true;
}

function chartTypeFor(pptx, type) {
  const t = String(type || 'bar').toLowerCase();
  const map = {
    area: pptx.ChartType.area,
    bar: pptx.ChartType.bar,
    bubble: pptx.ChartType.bubble,
    doughnut: pptx.ChartType.doughnut,
    line: pptx.ChartType.line,
    pie: pptx.ChartType.pie,
    radar: pptx.ChartType.radar,
    scatter: pptx.ChartType.scatter,
  };
  return map[t] || pptx.ChartType.bar;
}

function cssColorToHex(value) {
  if (!value) return null;
  const hex = value.match(/#([0-9a-f]{6})/i);
  if (hex) return hex[1].toUpperCase();
  const rgb = value.match(/rgba?\(([^)]+)\)/i);
  if (!rgb) return null;
  const body = rgb[1].includes('/') ? rgb[1].split('/')[0] : rgb[1];
  const parts = body.includes(',') ? body.split(',') : body.trim().split(/\s+/);
  if (parts.length < 3) return null;
  const nums = parts.slice(0, 3).map((p) => Math.round(parseFloat(p.trim())));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  return nums.map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function themeColors(manifest) {
  return ['--accent', '--accent-secondary', '--positive', '--warning', '--negative']
    .map((name) => cssColorToHex(manifest.theme?.[name]))
    .filter(Boolean);
}

function addNativeChart(slide, pptx, entry, manifest) {
  const spec = entry.chart;
  if (!spec || spec.error) {
    console.warn(`Skipping chart on slide ${manifest.index + 1}: missing or invalid data-pptx-chart.`);
    return false;
  }
  const labels = Array.isArray(spec.labels) ? spec.labels : [];
  const series = Array.isArray(spec.series) ? spec.series : [];
  if (!labels.length || !series.length) {
    console.warn(`Skipping chart on slide ${manifest.index + 1}: chart spec needs labels and series.`);
    return false;
  }
  const data = series.map((s, i) => ({
    name: s.name || `Series ${i + 1}`,
    labels: Array.isArray(s.labels) && s.labels.length ? s.labels : labels,
    values: Array.isArray(s.values) ? s.values : [],
  }));
  const textColor = normalizeHex(entry.style?.color, '000000');
  slide.addChart(chartTypeFor(pptx, spec.type), data, {
    ...entry.box,
    showLegend: spec.showLegend ?? true,
    showTitle: !!spec.title,
    title: spec.title || undefined,
    showValue: spec.showValue ?? false,
    showCategoryName: spec.showCategoryName ?? false,
    valAxisLabelColor: textColor,
    catAxisLabelColor: textColor,
    valAxisLineColor: 'D9D9D9',
    catAxisLineColor: 'D9D9D9',
    legendColor: textColor,
    chartColors: Array.isArray(spec.chartColors) ? spec.chartColors.map((c) => normalizeHex(c)) : themeColors(manifest),
    ...(spec.options || {}),
  });
  return true;
}

function addBoxyCellBorders(slide, pptx, cell) {
  const sides = Array.isArray(cell.style?.borderSides) ? cell.style.borderSides : [];
  const [top, right, bottom, left] = sides;
  const box = cell.box || {};
  const lineFor = (side) => {
    if (!side || side.type === 'none' || !side.color || !(side.pt > 0)) return null;
    return {
      color: normalizeHex(side.color, 'D9D9D9'),
      width: Math.max(0.25, side.pt),
      transparency: Number.isFinite(side.transparency) ? side.transparency : 0,
      ...(side.type === 'dash' ? { dash: 'dash' } : {}),
    };
  };
  const lines = [
    { side: top, x: box.x, y: box.y, w: box.w, h: 0 },
    { side: right, x: box.x + box.w, y: box.y, w: 0, h: box.h },
    { side: bottom, x: box.x, y: box.y + box.h, w: box.w, h: 0 },
    { side: left, x: box.x, y: box.y, w: 0, h: box.h },
  ];
  let emitted = false;
  lines.forEach((item) => {
    const line = lineFor(item.side);
    if (line) {
      slide.addShape(pptx.ShapeType.line, { x: item.x, y: item.y, w: item.w, h: item.h, line });
      emitted = true;
    }
  });
  return emitted;
}

function addBoxyTable(slide, pptx, entry) {
  const cells = Array.isArray(entry.table?.cells) ? entry.table.cells : [];
  if (!cells.length) return false;
  let emitted = false;
  cells.forEach((cell, index) => {
    const style = cell.style || {};
    const hasFill = !!style.background && (style.backgroundAlpha ?? 1) > 0;
    if (hasFill) {
      emitted = addNativeShape(slide, pptx, {
        order: entry.order + (index / 1000),
        type: 'shape',
        tag: cell.tag || 'td',
        role: 'table-cell',
        box: cell.box,
        style: { ...style, borderWidthPt: 0, radiusIn: 0 },
        shape: 'rect',
      }) || emitted;
    }
    emitted = addBoxyCellBorders(slide, pptx, cell) || emitted;
    if (String(cell.text || '').trim()) {
      emitted = addNativeText(slide, {
        objectId: entry.objectId,
        order: entry.order + (index / 1000) + 0.0001,
        type: 'text',
        tag: cell.tag || 'td',
        role: 'table-cell-text',
        box: cell.box,
        style,
        text: cell.text,
      }, cell) || emitted;
    }
  });
  return emitted;
}

function addNativeTable(slide, pptx, entry) {
  const tableRows = Array.isArray(entry.table) ? entry.table : entry.table?.rows;
  if (!Array.isArray(tableRows) || !tableRows.length) return false;
  if (entry.table?.mode === 'boxy') {
    return addBoxyTable(slide, pptx, entry);
  }
  const colW = Array.isArray(entry.table?.colW) ? entry.table.colW : undefined;
  const rowH = Array.isArray(entry.table?.rowH) ? entry.table.rowH : undefined;
  const owners = entry.table?.cells?.values();
  const rows = tableRows.map(row => row.map(cell => {
    const runs = owners?.next().value?.runs;
    if (!runs) return cell;
    const options = { ...cell.options };
    return { text: pptxCellRuns(runs, options), options };
  }));
  slide.addTable(rows, {
    ...entry.box,
    objectName: pptxObjectName(entry.objectId),
    ...(colW ? { colW } : {}),
    ...(rowH ? { rowH } : {}),
    border: { color: normalizeHex(entry.style?.borderColor, 'D9D9D9'), pt: Math.max(0.25, entry.style?.borderWidthPt || 0.25) },
    margin: 0.04,
    fontFace: entry.style?.fontFace || 'Aptos',
    fontSize: entry.style?.fontSizePt || 11,
    color: normalizeHex(entry.style?.color, '000000'),
  });
  return true;
}

function markEntryEmission(entry, emitted, reason) {
  entry.emitted = !!emitted;
  entry.emissionReason = reason;
  return entry.emitted;
}

function addEntry(slide, pptx, entry, manifest) {
  if (!entry.box || entry.box.w <= 0 || entry.box.h <= 0) return markEntryEmission(entry, false, 'invalid-or-empty-box');
  try {
    let emitted = false;
    if (entry.type === 'shape') emitted = addNativeShape(slide, pptx, entry);
    else if (entry.type === 'image') emitted = addNativeImage(slide, entry);
    else if (entry.type === 'chart') emitted = addNativeChart(slide, pptx, entry, manifest);
    else if (entry.type === 'table') emitted = addNativeTable(slide, pptx, entry);
    else if (entry.type === 'text') emitted = addNativeText(slide, entry);
    else if (entry.text) emitted = addNativeText(slide, entry);
    const failureReason = entry.type === 'image'
      ? 'missing-or-unsupported-image-source'
      : entry.type === 'chart'
        ? 'missing-or-invalid-chart-spec'
        : entry.type === 'table'
          ? 'empty-or-unsupported-table'
          : `unsupported-entry-type:${entry.type}`;
    return markEntryEmission(entry, emitted, emitted ? 'emitted' : failureReason);
  } catch (error) {
    console.warn(`Failed to emit ${entry.type} on slide ${manifest.index + 1}: ${String(error)}`);
    return markEntryEmission(entry, false, `emission-error:${error instanceof Error ? error.message : String(error)}`);
  }
}

function shouldSkipForPreview(entry, opts) {
  if (!opts.previewSafe) return false;
  if (entry.previewNative) return false;
  if (entry.type === 'chart') return true;
  if (entry.type === 'table') return entry.table?.mode !== 'boxy';
  return false;
}

const EMIT_CAPABLE_TYPES = new Set(['shape', 'image', 'chart', 'table', 'text']);

function reconcileObjectEntries(object, objectEntries = []) {
  const requestedTypes = (object.requestedTypes || []).filter((type) => EMIT_CAPABLE_TYPES.has(type));
  const byType = requestedTypes.map((type) => {
    const entries = objectEntries.filter((entry) => entry.type === type);
    const declaredPartCount = Math.max(0, ...entries.map((entry) => Number(entry.partCount) || 0));
    const expectedParts = Math.max(1, entries.length, declaredPartCount);
    const parts = entries.map((entry, index) => ({
      id: entry.partId || `${type}-${index + 1}`,
      index: Number.isInteger(entry.partIndex) ? entry.partIndex : index,
      emitted: !!entry.emitted,
      reason: entry.emissionReason || 'unknown',
    }));
    const emittedParts = parts.filter((part) => part.emitted).length;
    return {
      type,
      expectedParts,
      emittedParts,
      failedParts: expectedParts - emittedParts,
      complete: parts.length === expectedParts && parts.every((part) => part.emitted),
      parts,
    };
  });
  const emittedTypes = Array.from(new Set(objectEntries.filter((entry) => entry.emitted).map((entry) => entry.type)));
  const completeTypes = byType.filter((item) => item.complete).map((item) => item.type);
  return {
    requestedTypes,
    emittedTypes,
    completeTypes,
    byType,
    complete: requestedTypes.length > 0 && byType.every((item) => item.complete),
    anyEmitted: objectEntries.some((entry) => entry.emitted),
  };
}

function objectEmissionComplete(object) {
  if (object.emitted && typeof object.emitted === 'object' && typeof object.emitted.complete === 'boolean') {
    return object.emitted.complete;
  }
  const requested = (object.requestedTypes || []).filter((type) => EMIT_CAPABLE_TYPES.has(type));
  const emitted = new Set(object.emittedTypes || []);
  return requested.length > 0 && requested.every((type) => emitted.has(type));
}

function objectTypeComplete(object, type) {
  const detail = object.emitted && typeof object.emitted === 'object' && Array.isArray(object.emitted.byType)
    ? object.emitted.byType.find((item) => item.type === type)
    : null;
  if (detail) return !!detail.complete;
  return (object.emittedTypes || []).includes(type);
}

function summarizeObjects(objects = []) {
  const semanticObjects = { total: objects.length, required: 0, preferred: 0, visual: 0 };
  const emittedObjects = { total: 0, required: 0, preferred: 0 };
  let totalTextCharacters = 0;
  let nativeTextCharacters = 0;
  objects.forEach((object) => {
    const priority = ['required', 'preferred', 'visual'].includes(object.priority) ? object.priority : 'preferred';
    semanticObjects[priority] += 1;
    const complete = objectEmissionComplete(object);
    if (priority !== 'visual' && complete) {
      emittedObjects[priority] += 1;
      emittedObjects.total += 1;
    }
    if (priority !== 'visual' && (object.requestedTypes || []).some((type) => type === 'text' || type === 'table')) {
      const chars = String(object.text || '').replace(/\s/g, '').length;
      totalTextCharacters += chars;
      if (objectTypeComplete(object, 'text') || objectTypeComplete(object, 'table')) nativeTextCharacters += chars;
    }
  });
  const requiredCoverage = semanticObjects.required ? emittedObjects.required / semanticObjects.required : 1;
  const preferredCoverage = semanticObjects.preferred ? emittedObjects.preferred / semanticObjects.preferred : 1;
  const weightedDenominator = (semanticObjects.required * 2) + semanticObjects.preferred;
  const weightedNumerator = (emittedObjects.required * 2) + emittedObjects.preferred;
  const ratio = (value) => Math.round(value * 10000) / 10000;
  return {
    semanticObjects,
    emittedObjects,
    coverage: {
      required: ratio(requiredCoverage),
      preferred: ratio(preferredCoverage),
      weighted: ratio(weightedDenominator ? weightedNumerator / weightedDenominator : 1),
      nativeTextCharacters: ratio(totalTextCharacters ? nativeTextCharacters / totalTextCharacters : 1),
    },
    fallbackObjects: objects.filter((object) => object.priority !== 'visual' && ['partial-native', 'background-only'].includes(object.decision)).length,
    previewSkippedObjects: objects.filter((object) => object.decision === 'preview-skipped' || object.decision === 'preview-skip').length,
    droppedObjects: objects.filter((object) => object.decision === 'dropped').length,
  };
}

function finalizeManifestObjects(manifest, opts) {
  const entriesById = new Map();
  for (const entry of manifest.entries) {
    if (!entriesById.has(entry.objectId)) entriesById.set(entry.objectId, []);
    entriesById.get(entry.objectId).push(entry);
  }
  for (const object of manifest.objects || []) {
    const objectEntries = entriesById.get(object.id) || [];
    const reconciliation = reconcileObjectEntries(object, objectEntries);
    object.emittedTypes = reconciliation.emittedTypes;
    const previewSkipped = object.previewSkipped || objectEntries.some((entry) => entry.emissionReason === 'preview-safe');
    object.previewSkipped = previewSkipped;
    for (const entry of objectEntries.filter((item) => !item.emitted && item.emissionReason && item.emissionReason !== 'pending')) {
      if (!object.reasons.includes(entry.emissionReason)) object.reasons.push(entry.emissionReason);
    }
    const resolvedDecision = object.fallback
      ? 'background-only'
      : previewSkipped
        ? 'preview-skip'
        : object.decision === 'background-only'
          ? 'background-only'
          : 'native';
    const backgroundPreserved = opts.mode === 'image' || (
      opts.mode === 'hybrid' && (opts.bgNative === 'keep' || object.backgroundPreserved)
    );

    if (opts.mode === 'image') object.decision = 'image-mode';
    else if (reconciliation.complete) object.decision = 'complete-native';
    else if (reconciliation.anyEmitted) object.decision = 'partial-native';
    else if (object.fallback) object.decision = backgroundPreserved ? 'background-only' : 'dropped';
    else if (previewSkipped) object.decision = backgroundPreserved ? 'preview-skipped' : 'dropped';
    else if (resolvedDecision === 'background-only') object.decision = backgroundPreserved ? 'background-only' : 'dropped';
    else if (backgroundPreserved) object.decision = 'background-only';
    else object.decision = 'dropped';

    object.authored = {
      id: object.authoredId || object.id,
      manifestId: object.id,
      idSource: object.idSource || 'unknown',
      idGenerated: !!object.idGenerated,
      duplicateOrdinal: object.duplicateOrdinal || 1,
      priority: object.priority,
      requestedTypes: object.requestedTypes || [],
      expectedPartsByType: reconciliation.byType.map(({ type, expectedParts }) => ({ type, expectedParts })),
    };
    object.resolved = {
      decision: object.decision,
      plannedDecision: resolvedDecision,
      backgroundPreserved,
      fallback: !!object.fallback,
      previewSkipped,
      reasons: object.reasons || [],
    };
    object.emitted = {
      outcome: object.decision,
      // `types` contains only fully emitted semantic types so summary QA cannot
      // mistake one successful line/part for a complete text object.
      types: reconciliation.completeTypes,
      anyTypes: reconciliation.emittedTypes,
      partialTypes: reconciliation.emittedTypes.filter((type) => !reconciliation.completeTypes.includes(type)),
      completeTypes: reconciliation.completeTypes,
      complete: reconciliation.complete,
      byType: reconciliation.byType,
    };
  }
  manifest.summary = summarizeObjects(manifest.objects);
  if (opts.mode !== 'image' && manifest.summary.semanticObjects.required > 0 && manifest.summary.coverage.required < 1) {
    manifest.warnings.push(`Required native coverage is ${(manifest.summary.coverage.required * 100).toFixed(1)}%; repair required objects or explicitly change their priority.`);
  }
}

// PptxGenJS 4 on Node emits a broken-image glyph as the SVG preview. Keep
// the native SVG relationship and fill its paired PNG from the same artwork.
async function svgPreviews(slide, page) {
  for (const rel of slide._relsMedia) {
    if (!rel.isSvgPng || !rel.data?.startsWith('data:image/svg+xml;base64,')) continue;
    rel.data=await page.evaluate(async src=>{
      const img=new Image();
      img.src=src;
      await img.decode();
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/png');
    },rel.data);
    rel.isSvgPng=false;
  }
}

async function exportPptx(browser, opts, baseName, outPptx, imageDir, manifestPath) {
  const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: opts.deviceScaleFactor });
  await loadPage(page, opts);
  const slideCount = await countSlides(page, opts.selector);
  await mkdir(imageDir, { recursive: true });

  const pptx = new pptxgen();
  pptx.defineLayout({ name: 'HTML_DOMRECT', width: opts.pptxWidth, height: opts.pptxHeight });
  pptx.layout = 'HTML_DOMRECT';
  pptx.author = 'create-editable-presentations';
  pptx.company = 'create-editable-presentations';
  pptx.subject = `Exported from HTML/CSS via Chromium DOMRect using ${opts.mode} mode`;
  pptx.title = baseName;
  pptx.lang = 'ko-KR';
  pptx.theme = { headFontFace: 'Noto Sans KR', bodyFontFace: 'Noto Sans KR', lang: 'ko-KR' };

  const manifests = [];
  const inspectLines = await createLineInspector(page);

  for (let i = 0; i < slideCount; i += 1) {
    await setCurrentSlide(page, opts.selector, i);
    const manifest = await harvestManifest(page, opts, i, inspectLines,
      opts.profile === 'powerpoint-editable' && !opts.previewSafe && opts.manifest);
    manifests.push(manifest);

    const slide = pptx.addSlide();
    const bg = manifest.slide.background;
    slide.background = { color: bg ? normalizeHex(bg.hex, 'FFFFFF') : 'FFFFFF' };

    const pngPath = path.join(imageDir, `${String(i + 1).padStart(2, '0')}.png`);

    if (opts.mode === 'image') {
      await page.screenshot({ path: pngPath, fullPage: false, animations: 'disabled' });
      slide.addImage({ path: pngPath, x: 0, y: 0, w: opts.pptxWidth, h: opts.pptxHeight, altText: `Slide ${i + 1}` });
      manifest.entries.forEach((entry) => markEntryEmission(entry, false, 'image-mode'));
    } else if (opts.mode === 'hybrid') {
      if (opts.bgNative === 'hide') {
        await page.evaluate(() => document.documentElement.classList.add('pptx-bg-capture'));
        await waitForDeckRender(page, 40);
      }
      await page.screenshot({ path: pngPath, fullPage: false, animations: 'disabled' });
      if (opts.bgNative === 'hide') {
        await page.evaluate(() => document.documentElement.classList.remove('pptx-bg-capture'));
      }
      slide.addImage({ path: pngPath, x: 0, y: 0, w: opts.pptxWidth, h: opts.pptxHeight, altText: `Slide ${i + 1} background` });
      manifest.entries.forEach((entry) => {
        if (shouldSkipForPreview(entry, opts)) {
          markEntryEmission(entry, false, 'preview-safe');
          return;
        }
        addEntry(slide, pptx, entry, manifest);
      });
    } else {
      manifest.entries.forEach((entry) => {
        if (shouldSkipForPreview(entry, opts)) {
          markEntryEmission(entry, false, 'preview-safe');
          return;
        }
        addEntry(slide, pptx, entry, manifest);
      });
    }

    await svgPreviews(slide,page);
    finalizeManifestObjects(manifest, opts);
    if (manifest.warnings.length) manifest.warnings.forEach((warning) => console.warn(`[slide ${i + 1}] ${warning}`));

    slide.addNotes(`Source HTML: ${path.basename(opts.inputHtml)}\nSlide: ${i + 1}\nMode: ${opts.mode}\nCoordinates: Chromium getBoundingClientRect() normalized from CSS px to PPTX inches.`);
  }

  const charts = manifests.flatMap(m => m.entries.filter(e => e.type === 'chart' && e.emitted).map(e => e.chart));
  await writeCheckedPptx(pptx, outPptx, charts);
  if (opts.manifest) {
    await writeFile(manifestPath, JSON.stringify({
      input: opts.inputHtml,
      mode: opts.mode,
      profile: opts.profile,
      requestedProfile: opts.requestedProfile,
      profileKind: opts.mode === 'hybrid' ? 'deliverable' : 'diagnostic',
      native: opts.native,
      fallback: opts.fallback,
      tableMode: opts.tableMode,
      bgNative: opts.bgNative,
      previewSafe: opts.previewSafe,
      viewport: { width: opts.width, height: opts.height },
      deviceScaleFactor: opts.deviceScaleFactor,
      pptx: { width: opts.pptxWidth, height: opts.pptxHeight },
      coordinateModel: 'xIn=(elementRect.left-slideRect.left)/slideRect.width*pptxWidth; yIn=(elementRect.top-slideRect.top)/slideRect.height*pptxHeight',
      summary: summarizeObjects(manifests.flatMap((manifest) => manifest.objects || [])),
      slides: manifests,
    }, null, 2), 'utf8');
  }
  await page.close();
  return slideCount;
}

export async function runCli(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  if (opts.profile !== opts.requestedProfile) {
    console.warn(`Profile ${opts.requestedProfile} describes hybrid delivery; recording this ${opts.mode} run as ${opts.profile}.`);
  }
  if (opts.mode === 'native' && opts.previewSafe) {
    console.warn('preview-safe=true in native diagnostic mode can drop chart/table content because no raster background exists; dropped objects will be reported as such.');
  }
  await assertReadable(opts.inputHtml);
  await mkdir(opts.outDir, { recursive: true });

  const baseName = safeBaseName(opts.inputHtml);
  const outPdf = path.join(opts.outDir, `${baseName}.pdf`);
  const outPptx = path.join(opts.outDir, `${baseName}.${opts.mode}.pptx`);
  const imageDir = path.join(opts.outDir, `${baseName}-${opts.mode}-slides-png`);
  const manifestPath = path.join(opts.outDir, `${baseName}.${opts.mode}.manifest.json`);

  const browser = await launchChromium();
  try {
    if (opts.format === 'all' || opts.format === 'pdf') {
      const count = await exportPdf(browser, opts, outPdf);
      console.log(`PDF  exported: ${outPdf} (${count} slides)`);
    }
    if (opts.format === 'all' || opts.format === 'pptx') {
      const count = await exportPptx(browser, opts, baseName, outPptx, imageDir, manifestPath);
      console.log(`PPTX exported: ${outPptx} (${count} slides, mode=${opts.mode})`);
      if (opts.manifest) console.log(`Manifest: ${manifestPath}`);
      console.log(`Slide PNG directory: ${imageDir}`);
    }
  } finally {
    await browser.close();
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  runCli().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exit(1);
  });
}
