#!/usr/bin/env node
import { chromium } from 'playwright';
import pptxgen from 'pptxgenjs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_VIEWPORT = { width: 1280, height: 720 };
const DEFAULT_PPTX_SIZE = { width: 13.333333, height: 7.5 }; // 1280/96 × 720/96
const DEFAULT_SELECTOR = 'section.slide, [data-pptx-slide], .reveal .slides > section';
const NATIVE_SELECTOR = '[data-pptx-native], [data-pptx-native-auto]';
const HIDE_NATIVE_SELECTOR = '[data-pptx-native]:not([data-pptx-bg-keep="true"]):not([data-pptx-raster-fallback="true"]):not([data-pptx-native~="raster"]):not([data-pptx-native~="ignore"]):not([data-pptx-native~="background-only"]), [data-pptx-native-auto]:not([data-pptx-bg-keep="true"]):not([data-pptx-raster-fallback="true"])';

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
  --preview-safe=true|false        Default: false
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
    previewSafe: false,
    tableMode: 'auto',
    theme: 'keep',
    selector: DEFAULT_SELECTOR,
    width: DEFAULT_VIEWPORT.width,
    height: DEFAULT_VIEWPORT.height,
    pptxWidth: DEFAULT_PPTX_SIZE.width,
    pptxHeight: DEFAULT_PPTX_SIZE.height,
    textMode: 'box',
    manifest: true,
    debug: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') usage();
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const [key, rawValue = 'true'] = arg.slice(2).split('=');
    if (key === 'format') opts.format = rawValue;
    else if (key === 'mode') opts.mode = rawValue;
    else if (key === 'native') opts.native = rawValue;
    else if (key === 'fallback') opts.fallback = rawValue;
    else if (key === 'bg-native') opts.bgNative = rawValue;
    else if (key === 'preview-safe') opts.previewSafe = parseBool(rawValue, key);
    else if (key === 'table-mode') opts.tableMode = rawValue;
    else if (key === 'theme') opts.theme = rawValue;
    else if (key === 'selector') opts.selector = rawValue;
    else if (key === 'width') opts.width = Number(rawValue);
    else if (key === 'height') opts.height = Number(rawValue);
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
  if (!['auto', 'native', 'boxy', 'raster'].includes(opts.tableMode)) usage('--table-mode must be auto, native, boxy, or raster.');
  if (!['keep', 'light', 'dark'].includes(opts.theme)) usage('--theme must be keep, light, or dark.');
  if (!['box', 'lines'].includes(opts.textMode)) usage('--text-mode must be box or lines.');
  for (const numeric of ['width', 'height', 'pptxWidth', 'pptxHeight']) {
    if (!Number.isFinite(opts[numeric]) || opts[numeric] <= 0) usage(`--${numeric.replace(/[A-Z]/g, m => '-' + m.toLowerCase())} must be positive.`);
  }

  return {
    inputHtml: path.resolve(positional[0]),
    outDir: path.resolve(positional[1]),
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

function scopeSelector(selector, prefix, suffix = '') {
  return selector
    .split(',')
    .map((part) => `${prefix} ${part.trim()}${suffix}`)
    .join(', ');
}

async function assertReadable(filePath) {
  try {
    const s = await stat(filePath);
    if (!s.isFile()) throw new Error('not a regular file');
  } catch (error) {
    throw new Error(`Input HTML file not found or unreadable: ${filePath}`);
  }
}

async function loadPage(browser, opts) {
  const page = await browser.newPage({
    viewport: { width: opts.width, height: opts.height },
    deviceScaleFactor: 1,
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') console.warn(`[browser] ${msg.text()}`);
  });

  await page.goto(pathToFileURL(opts.inputHtml).href, { waitUntil: 'load' });

  await page.evaluate(async ({ theme }) => {
    if (theme !== 'keep') {
      document.documentElement.classList.remove('theme-light', 'theme-dark');
      document.documentElement.classList.add(`theme-${theme}`);
      try { localStorage.setItem('viz-theme', theme); } catch {}
      if (typeof window.applyTheme === 'function') {
        try { window.applyTheme(theme); } catch {}
      }
      if (typeof window.onThemeChange === 'function') {
        try { window.onThemeChange(); } catch {}
      }
    }

    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch {}
    }

    await Promise.all(Array.from(document.images).map((img) => {
      if (img.complete) return true;
      return new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
      });
    }));
  }, { theme: opts.theme });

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
    html.pptx-export .reveal,
    html.pptx-export .reveal .slides {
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
    html.pptx-bg-capture ${HIDE_NATIVE_SELECTOR} {
      visibility: hidden !important;
      opacity: 0 !important;
    }
    html.pptx-bg-capture [data-pptx-bg-hide="true"] {
      visibility: hidden !important;
      opacity: 0 !important;
    }
    html.pptx-bg-capture [data-pptx-native="text"][data-pptx-hide-mode="paint"],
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
  await page.waitForTimeout(150);
  return page;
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
  await page.waitForTimeout(100);
}

async function exportPdf(browser, opts, outPdf) {
  const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(opts.inputHtml).href, { waitUntil: 'load' });

  await page.evaluate(async ({ theme }) => {
    if (theme !== 'keep') {
      document.documentElement.classList.remove('theme-light', 'theme-dark');
      document.documentElement.classList.add(`theme-${theme}`);
      try { localStorage.setItem('viz-theme', theme); } catch {}
      if (typeof window.applyTheme === 'function') {
        try { window.applyTheme(theme); } catch {}
      }
      if (typeof window.onThemeChange === 'function') {
        try { window.onThemeChange(); } catch {}
      }
    }
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch {}
    }
  }, { theme: opts.theme });

  const slideCount = await countSlides(page, opts.selector);
  const scoped = scopeSelector(opts.selector, 'html.pdf-export');
  await page.addStyleTag({ content: `
    @page { size: ${opts.pptxWidth}in ${opts.pptxHeight}in; margin: 0; }
    @media print {
      html.pdf-export,
      html.pdf-export body {
        margin: 0 !important;
        padding: 0 !important;
        width: ${opts.pptxWidth}in !important;
        min-height: ${opts.pptxHeight}in !important;
        overflow: visible !important;
        background: var(--bg, #ffffff) !important;
      }
      html.pdf-export .viz-menu,
      html.pdf-export .slide-nav,
      html.pdf-export .theme-toggle,
      html.pdf-export .progress-bar,
      html.pdf-export .keyboard-hint,
      html.pdf-export [data-export-hide] { display: none !important; }
      html.pdf-export .slides-container,
      html.pdf-export .reveal,
      html.pdf-export .reveal .slides {
        position: static !important;
        transform: none !important;
        zoom: 1 !important;
        width: ${opts.pptxWidth}in !important;
        height: auto !important;
        overflow: visible !important;
      }
      ${scoped} {
        position: relative !important;
        inset: auto !important;
        left: auto !important;
        top: auto !important;
        width: ${opts.pptxWidth}in !important;
        height: ${opts.pptxHeight}in !important;
        min-height: ${opts.pptxHeight}in !important;
        max-height: ${opts.pptxHeight}in !important;
        transform: none !important;
        zoom: 1 !important;
        opacity: 1 !important;
        visibility: visible !important;
        pointer-events: auto !important;
        overflow: hidden !important;
        break-after: page;
        page-break-after: always;
      }
      ${scopeSelector(opts.selector, 'html.pdf-export', ':last-child')} { break-after: auto; page-break-after: auto; }
      html.pdf-export * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        animation: none !important;
        transition: none !important;
      }
    }
  ` });

  await page.evaluate(() => document.documentElement.classList.add('pdf-export'));
  await page.emulateMedia({ media: 'print' });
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

async function harvestManifest(page, opts, index) {
  return page.evaluate(({ selector, nativeSelector, index, nativeStrategy, defaultTextMode, fallbackStrategy, exportMode, previewSafe, tableMode: defaultTableMode, pptxW, pptxH }) => {
    const warnings = [];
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

    function isActuallyVisible(el) {
      const cs = getStyle(el);
      const r = getRect(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity || '1') > 0 && r.width > 0.2 && r.height > 0.2;
    }

    if (nativeStrategy === 'auto-text') {
      const autoSelector = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,small,strong,em,[data-pptx-auto-text]';
      const raw = Array.from(slide.querySelectorAll(autoSelector))
        .filter((el) => !el.closest('[data-pptx-native]'))
        .filter((el) => isActuallyVisible(el))
        .filter((el) => (el.innerText || el.textContent || '').trim().length > 0);
      const leafs = raw.filter((el) => !raw.some((other) => other !== el && el.contains(other)));
      leafs.forEach((el) => el.setAttribute('data-pptx-native-auto', 'text'));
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
      const color = parseColor(cs.color);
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
      if (transform) warnings.push(`Element with text "${(el.innerText || el.textContent || '').trim().slice(0, 40)}" has CSS transform; DOMRect includes it but PPTX font metrics may differ.`);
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

    function attrTokens(el, attr = 'data-pptx-native') {
      return String(el.getAttribute(attr) || '')
        .trim()
        .toLowerCase()
        .split(/[\s,|]+/)
        .filter(Boolean);
    }

    function explicitEditability(el) {
      const value = String(el.getAttribute('data-pptx-editability') || '').trim().toLowerCase();
      if (['native', 'background-only', 'raster-fallback', 'raster'].includes(value)) return value;
      if (el.getAttribute('data-pptx-raster-fallback') === 'true') return 'raster-fallback';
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
      const complexShadow = shadow !== 'none' && (shadow.split('),').length > 1 || shadow.includes('inset'));
      if (complexShadow) reasons.push('complex shadow');
      const translucentPanel = (style.backgroundAlpha || 0) > 0 && (style.backgroundAlpha || 1) < 0.98 && shadow !== 'none';
      if (translucentPanel) reasons.push('translucent fill with shadow');
      if ((style.opacity || 1) < 0.98 && fallbackStrategy !== 'editable') reasons.push('element opacity');
      return reasons;
    }

    function shouldFallbackShape(el, style) {
      const policy = explicitEditability(el);
      if (policy === 'native') return { fallback: false, reasons: [] };
      if (['background-only', 'raster-fallback', 'raster'].includes(policy)) return { fallback: true, reasons: [`explicit ${policy}`] };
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
      const text = (el.innerText || el.textContent || '').trim();
      return text ? 'text' : 'shape';
    }

    function parseTypes(el) {
      const raw = el.getAttribute('data-pptx-native') || el.getAttribute('data-pptx-native-auto') || 'auto';
      const normalized = raw.trim().toLowerCase();
      if (!normalized || normalized === 'auto' || normalized === 'true') return [inferType(el, normalized)];
      return normalized.split(/[\s,|]+/).filter(Boolean).map((part) => part === 'auto' ? inferType(el, part) : part);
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

    function tableCellOptions(cell) {
      const cs = getStyle(cell);
      const fill = parseColor(cs.backgroundColor);
      const textColor = parseColor(cs.color);
      const weightRaw = cs.fontWeight || '400';
      const weightNum = Number(weightRaw);
      const pad = paddingPt(cs);
      const explicitMargin = explicitMarginAttr(cell);
      const explicitMarginPt = explicitMargin !== null ? Number(explicitMargin) : NaN;
      const margin = Number.isFinite(explicitMarginPt)
        ? [explicitMarginPt, explicitMarginPt, explicitMarginPt, explicitMarginPt].map((n) => round(n, 3))
        : [pad.topPt, pad.rightPt, pad.bottomPt, pad.leftPt].map((n) => round(n || 0, 3));
      return {
        bold: cell.tagName.toLowerCase() === 'th' || weightRaw === 'bold' || (Number.isFinite(weightNum) && weightNum >= 600),
        italic: cs.fontStyle === 'italic',
        underline: cs.textDecorationLine && cs.textDecorationLine.includes('underline'),
        fontFace: firstFont(cs.fontFamily),
        fontSize: pxToPt(cs.fontSize),
        color: textColor ? textColor.hex : undefined,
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

    function readTable(el) {
      const rows = Array.from(el.rows || []);
      const tableRect = getRect(el);
      const tableBox = relBox(el);
      const { owners, colCount } = buildTableGrid(rows);
      const colSamples = Array.from({ length: colCount + 1 }, () => []);
      const rowSamples = Array.from({ length: rows.length + 1 }, () => []);
      colSamples[0].push(0);
      colSamples[colCount]?.push(tableRect.width);
      rowSamples[0].push(0);
      rowSamples[rows.length]?.push(tableRect.height);

      owners.forEach(({ cell, col, colSpan }) => {
        const rect = getRect(cell);
        colSamples[col]?.push(rect.left - tableRect.left);
        colSamples[col + colSpan]?.push(rect.right - tableRect.left);
      });
      rows.forEach((tr, row) => {
        const rect = getRect(tr);
        rowSamples[row]?.push(rect.top - tableRect.top);
        rowSamples[row + 1]?.push(rect.bottom - tableRect.top);
      });

      const colBoundaries = fillBoundaries(colSamples, colCount, tableRect.width);
      const rowBoundaries = fillBoundaries(rowSamples, rows.length, tableRect.height);
      const colW = normalizedLengths(colBoundaries, tableBox.w);
      const rowH = normalizedLengths(rowBoundaries, tableBox.h);
      const ownerByCell = new Map(owners.map((owner) => [owner.cell, owner]));

      const data = rows.map((tr) => Array.from(tr.cells || []).map((cell) => {
        const placement = ownerByCell.get(cell) || { rowSpan: spanValue(cell, 'rowspan', 0, rows.length), colSpan: spanValue(cell, 'colspan', 0, rows.length) };
        const options = tableCellOptions(cell);
        if (placement.colSpan > 1) options.colspan = placement.colSpan;
        if (placement.rowSpan > 1) options.rowspan = placement.rowSpan;
        return {
          text: (cell.innerText || cell.textContent || '').trim(),
          options,
        };
      }));

      const cells = owners.map((owner) => {
        const options = tableCellOptions(owner.cell);
        const style = styleOf(owner.cell);
        style.pptxAlign = options.align;
        style.pptxValign = options.valign;
        style.borderSides = options.border;
        return {
          row: owner.row,
          col: owner.col,
          rowSpan: owner.rowSpan,
          colSpan: owner.colSpan,
          box: relBox(owner.cell),
          text: (owner.cell.innerText || owner.cell.textContent || '').trim(),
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

    function textOf(el) {
      return el.getAttribute('data-pptx-text') || (el.innerText || el.textContent || '').trim().replace(/\n{3,}/g, '\n\n');
    }

    function baseEntry(el, type, order, owner = el, styleOverride = null) {
      const tag = el.tagName.toLowerCase();
      const style = styleOverride || styleOf(el);
      const src = tag === 'img' ? el.currentSrc || el.src || '' : '';
      const entry = {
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
        src,
        alt: tag === 'img' ? el.getAttribute('alt') || '' : '',
        shape: el.getAttribute('data-pptx-shape') || '',
        chart: type === 'chart' ? readChartSpec(owner) || readChartSpec(el) : null,
        table: type === 'table' ? readTable(el) : null,
        notes: el.getAttribute('data-pptx-notes') || '',
        previewNative: wantsPreviewNative(el),
        nativeDecision: 'native',
        reasons: [],
      };
      if (type === 'table' && entry.table?.mode) {
        entry.nativeDecision = entry.table.mode === 'boxy' ? 'boxy-table' : entry.table.mode === 'raster' ? 'background-only' : 'native-table';
      }
      if (type === 'text') warnTextFit(entry);
      return entry;
    }

    function lineEntries(el, order, inheritedType) {
      const lineNodes = Array.from(el.querySelectorAll('[data-pptx-line], .pptx-line'))
        .filter((line) => isActuallyVisible(line) && textOf(line).trim());
      if (lineNodes.length > 0) {
        return lineNodes.map((line, i) => {
          const entry = baseEntry(line, inheritedType, order + (i / 1000), el);
          entry.notes = [entry.notes, 'line-mode'].filter(Boolean).join('; ');
          return entry;
        });
      }
      warnings.push(`data-pptx-text-mode="lines" requested but no [data-pptx-line] children found; falling back to one text box for "${textOf(el).slice(0, 40)}".`);
      return [baseEntry(el, inheritedType, order, el)];
    }

    const candidates = Array.from(slide.querySelectorAll(nativeSelector))
      .filter((el) => isActuallyVisible(el));

    const entries = [];
    candidates.forEach((el, order) => {
      const types = parseTypes(el);
      const style = styleOf(el);
      const policy = explicitEditability(el);
      if (policy === 'ignore') return;
      const explicitBackgroundOnly = ['background-only', 'raster-fallback', 'raster'].includes(policy);
      const tableReasons = types.includes('table') ? tableRiskReasons(el) : [];
      const resolvedTableMode = types.includes('table') ? resolveTableMode(el, tableReasons) : '';
      if (types.includes('table')) {
        el.setAttribute('data-pptx-table-resolved-mode', resolvedTableMode);
        if (tableReasons.length) {
          warnings.push(`Table uses ${tableReasons.join(', ')}; resolved table mode: ${resolvedTableMode}.`);
        }
      }
      const previewNative = wantsPreviewNative(el);
      const previewSafeBackground = previewSafe && !previewNative && (types.includes('chart') || (types.includes('table') && resolvedTableMode !== 'boxy'));
      if (previewSafeBackground) keepInBackground(el, ['preview-safe skips native chart/table']);
      const shapeDecision = types.includes('shape') ? shouldFallbackShape(el, style) : { fallback: false, reasons: [] };
      if (shapeDecision.ignored) return;
      if (shapeDecision.fallback) markRasterFallback(el, shapeDecision.reasons);
      if (explicitBackgroundOnly && !types.includes('shape')) {
        markRasterFallback(el, [`explicit ${policy}`]);
        return;
      }
      if (types.includes('table') && resolvedTableMode === 'raster') {
        markRasterFallback(el, tableReasons.length ? tableReasons : ['table-mode:raster']);
      }
      types.forEach((type, typeIdx) => {
        if (type === 'ignore' || type === 'raster' || type === 'background-only') return;
        if (type === 'shape' && shapeDecision.fallback) return;
        if (type === 'table' && (resolvedTableMode === 'raster' || explicitBackgroundOnly)) return;
        if (type === 'text' && shapeDecision.fallback && types.includes('shape')) {
          warnings.push(`Skipped same-element native text for fallback shape "${textOf(el).slice(0, 40)}"; use a child with data-pptx-native="text" to keep text editable over a raster panel.`);
          return;
        }
        const textMode = el.getAttribute('data-pptx-text-mode') || defaultTextMode;
        if (type === 'text' && textMode === 'lines') {
          entries.push(...lineEntries(el, order + (typeIdx / 100), type));
        } else {
          entries.push(baseEntry(el, type, order + (typeIdx / 100), el, style));
        }
      });
    });

    entries.sort((a, b) => {
      const rank = { shape: 0, image: 1, chart: 2, table: 2, text: 3 };
      return (a.style.zIndex - b.style.zIndex) || ((rank[a.type] ?? 5) - (rank[b.type] ?? 5)) || (a.order - b.order);
    });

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
      entries,
      warnings,
    };
  }, {
    selector: opts.selector,
    nativeSelector: NATIVE_SELECTOR,
    index,
    nativeStrategy: opts.native,
    defaultTextMode: opts.textMode,
    fallbackStrategy: opts.fallback,
    exportMode: opts.mode,
    previewSafe: opts.previewSafe,
    tableMode: opts.tableMode,
    pptxW: opts.pptxWidth,
    pptxH: opts.pptxHeight,
  });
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
    return { path: src };
  } catch {
    return { path: src };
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

function addNativeText(slide, entry) {
  const s = entry.style || {};
  const align = pptxTextAlign(s);
  const valign = pptxTextValign(s);
  const opts = {
    ...entry.box,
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
  slide.addText(cleanText(entry.text), opts);
}

function shapeTypeFor(pptx, entry) {
  const hint = String(entry.shape || entry.role || '').toLowerCase();
  if (hint === 'ellipse' || hint === 'circle') return pptx.ShapeType.ellipse;
  if (hint === 'line') return pptx.ShapeType.line;
  if (hint === 'arc') return pptx.ShapeType.arc || pptx.ShapeType.rect;
  if ((entry.style?.radiusIn || 0) > 0.03 && pptx.ShapeType.roundRect) return pptx.ShapeType.roundRect;
  return pptx.ShapeType.rect;
}

function addNativeShape(slide, pptx, entry) {
  const s = entry.style || {};
  const shapeType = shapeTypeFor(pptx, entry);
  const opts = {
    ...entry.box,
    fill: s.background
      ? { color: normalizeHex(s.background, 'FFFFFF'), transparency: transparencyFromAlpha(s.backgroundAlpha ?? 1, s.opacity ?? 1) }
      : { color: 'FFFFFF', transparency: 100 },
    line: (s.borderWidthPt && s.borderWidthPt > 0 && s.borderColor)
      ? { color: normalizeHex(s.borderColor, 'D9D9D9'), width: Math.max(0.25, s.borderWidthPt), transparency: transparencyFromAlpha(s.borderAlpha ?? 1, s.opacity ?? 1) }
      : { color: 'FFFFFF', transparency: 100 },
  };
  if (s.boxShadow && s.boxShadow !== 'none') {
    opts.shadow = { type: 'outer', color: '000000', opacity: 0.16, blur: 1.5, angle: 45, distance: 1 };
  }
  slide.addShape(shapeType, opts);
}

function addNativeImage(slide, entry) {
  const src = imageSource(entry.src);
  if (!src) return;
  const opts = {
    ...src,
    ...entry.box,
    altText: entry.alt || entry.role || 'Image',
  };
  const fit = String(entry.style?.objectFit || '').toLowerCase();
  if (fit === 'cover' || fit === 'contain') {
    opts.sizing = { type: fit, ...entry.box };
  }
  slide.addImage(opts);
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
    return;
  }
  const labels = Array.isArray(spec.labels) ? spec.labels : [];
  const series = Array.isArray(spec.series) ? spec.series : [];
  if (!labels.length || !series.length) {
    console.warn(`Skipping chart on slide ${manifest.index + 1}: chart spec needs labels and series.`);
    return;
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
  lines.forEach((item) => {
    const line = lineFor(item.side);
    if (line) slide.addShape(pptx.ShapeType.line, { x: item.x, y: item.y, w: item.w, h: item.h, line });
  });
}

function addBoxyTable(slide, pptx, entry) {
  const cells = Array.isArray(entry.table?.cells) ? entry.table.cells : [];
  cells.forEach((cell, index) => {
    const style = cell.style || {};
    const hasFill = !!style.background && (style.backgroundAlpha ?? 1) > 0;
    if (hasFill) {
      addNativeShape(slide, pptx, {
        order: entry.order + (index / 1000),
        type: 'shape',
        tag: cell.tag || 'td',
        role: 'table-cell',
        box: cell.box,
        style: { ...style, borderWidthPt: 0, radiusIn: 0 },
        shape: 'rect',
      });
    }
    addBoxyCellBorders(slide, pptx, cell);
    if (String(cell.text || '').trim()) {
      addNativeText(slide, {
        order: entry.order + (index / 1000) + 0.0001,
        type: 'text',
        tag: cell.tag || 'td',
        role: 'table-cell-text',
        box: cell.box,
        style,
        text: cell.text,
      });
    }
  });
}

function addNativeTable(slide, pptx, entry) {
  const tableRows = Array.isArray(entry.table) ? entry.table : entry.table?.rows;
  if (!Array.isArray(tableRows) || !tableRows.length) return;
  if (entry.table?.mode === 'boxy') {
    addBoxyTable(slide, pptx, entry);
    return;
  }
  const colW = Array.isArray(entry.table?.colW) ? entry.table.colW : undefined;
  const rowH = Array.isArray(entry.table?.rowH) ? entry.table.rowH : undefined;
  slide.addTable(tableRows, {
    ...entry.box,
    ...(colW ? { colW } : {}),
    ...(rowH ? { rowH } : {}),
    border: { color: normalizeHex(entry.style?.borderColor, 'D9D9D9'), pt: Math.max(0.25, entry.style?.borderWidthPt || 0.25) },
    margin: 0.04,
    fontFace: entry.style?.fontFace || 'Aptos',
    fontSize: entry.style?.fontSizePt || 11,
    color: normalizeHex(entry.style?.color, '000000'),
  });
}

function addEntry(slide, pptx, entry, manifest) {
  if (!entry.box || entry.box.w <= 0 || entry.box.h <= 0) return;
  if (entry.type === 'shape') addNativeShape(slide, pptx, entry);
  else if (entry.type === 'image') addNativeImage(slide, entry);
  else if (entry.type === 'chart') addNativeChart(slide, pptx, entry, manifest);
  else if (entry.type === 'table') addNativeTable(slide, pptx, entry);
  else if (entry.type === 'text') addNativeText(slide, entry);
  else if (entry.text) addNativeText(slide, entry);
}

function shouldSkipForPreview(entry, opts) {
  if (!opts.previewSafe) return false;
  if (entry.previewNative) return false;
  if (entry.type === 'chart') return true;
  if (entry.type === 'table') return entry.table?.mode !== 'boxy';
  return false;
}

async function exportPptx(browser, opts, baseName, outPptx, imageDir, manifestPath) {
  const page = await loadPage(browser, opts);
  const slideCount = await countSlides(page, opts.selector);
  await mkdir(imageDir, { recursive: true });

  const pptx = new pptxgen();
  pptx.defineLayout({ name: 'HTML_DOMRECT', width: opts.pptxWidth, height: opts.pptxHeight });
  pptx.layout = 'HTML_DOMRECT';
  pptx.author = 'html-to-editable-pptx';
  pptx.company = 'html-to-editable-pptx';
  pptx.subject = `Exported from HTML/CSS via Chromium DOMRect using ${opts.mode} mode`;
  pptx.title = baseName;
  pptx.lang = 'ko-KR';
  pptx.theme = { headFontFace: 'Noto Sans KR', bodyFontFace: 'Noto Sans KR', lang: 'ko-KR' };

  const manifests = [];

  for (let i = 0; i < slideCount; i += 1) {
    await setCurrentSlide(page, opts.selector, i);
    const manifest = await harvestManifest(page, opts, i);
    manifests.push(manifest);

    if (manifest.warnings.length) {
      manifest.warnings.forEach((w) => console.warn(`[slide ${i + 1}] ${w}`));
    }

    const slide = pptx.addSlide();
    const bg = manifest.slide.background;
    slide.background = { color: bg ? normalizeHex(bg.hex, 'FFFFFF') : 'FFFFFF' };

    const pngPath = path.join(imageDir, `${String(i + 1).padStart(2, '0')}.png`);

    if (opts.mode === 'image') {
      await page.screenshot({ path: pngPath, fullPage: false, animations: 'disabled' });
      slide.addImage({ path: pngPath, x: 0, y: 0, w: opts.pptxWidth, h: opts.pptxHeight, altText: `Slide ${i + 1}` });
    } else if (opts.mode === 'hybrid') {
      if (opts.bgNative === 'hide') {
        await page.evaluate(() => document.documentElement.classList.add('pptx-bg-capture'));
        await page.waitForTimeout(40);
      }
      await page.screenshot({ path: pngPath, fullPage: false, animations: 'disabled' });
      if (opts.bgNative === 'hide') {
        await page.evaluate(() => document.documentElement.classList.remove('pptx-bg-capture'));
      }
      slide.addImage({ path: pngPath, x: 0, y: 0, w: opts.pptxWidth, h: opts.pptxHeight, altText: `Slide ${i + 1} CSS raster background` });
      manifest.entries.forEach((entry) => {
        if (shouldSkipForPreview(entry, opts)) return;
        addEntry(slide, pptx, entry, manifest);
      });
    } else {
      manifest.entries.forEach((entry) => {
        if (shouldSkipForPreview(entry, opts)) return;
        addEntry(slide, pptx, entry, manifest);
      });
    }

    slide.addNotes(`Source HTML: ${path.basename(opts.inputHtml)}\nSlide: ${i + 1}\nMode: ${opts.mode}\nCoordinates: Chromium getBoundingClientRect() normalized from CSS px to PPTX inches.`);
  }

  await pptx.writeFile({ fileName: outPptx });
  if (opts.manifest) {
    await writeFile(manifestPath, JSON.stringify({
      input: opts.inputHtml,
      mode: opts.mode,
      native: opts.native,
      fallback: opts.fallback,
      tableMode: opts.tableMode,
      bgNative: opts.bgNative,
      previewSafe: opts.previewSafe,
      viewport: { width: opts.width, height: opts.height },
      pptx: { width: opts.pptxWidth, height: opts.pptxHeight },
      coordinateModel: 'xIn=(elementRect.left-slideRect.left)/slideRect.width*pptxWidth; yIn=(elementRect.top-slideRect.top)/slideRect.height*pptxHeight',
      slides: manifests,
    }, null, 2), 'utf8');
  }
  await page.close();
  return slideCount;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await assertReadable(opts.inputHtml);
  await mkdir(opts.outDir, { recursive: true });

  const baseName = safeBaseName(opts.inputHtml);
  const outPdf = path.join(opts.outDir, `${baseName}.pdf`);
  const outPptx = path.join(opts.outDir, `${baseName}.${opts.mode}.pptx`);
  const imageDir = path.join(opts.outDir, `${baseName}-${opts.mode}-slides-png`);
  const manifestPath = path.join(opts.outDir, `${baseName}.${opts.mode}.manifest.json`);

  const browser = await chromium.launch({ headless: true });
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

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exit(1);
});
