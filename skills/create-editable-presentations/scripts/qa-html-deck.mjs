#!/usr/bin/env node
import { access, readFile } from 'node:fs/promises';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { reviewKoreanSlide } from './korean-slide-copy.mjs';
import { launchChromium, parseDeviceScaleFactor } from './browser-options.mjs';
import { createLineInspector, prepareDeckPage, readDeckText, splitOption } from './deck-page.mjs';

const DEFAULTS = {
  selector: '[data-pptx-slide]',
  width: 1280,
  height: 720,
  deviceScaleFactor: 1,
  maxWords: 130,
  strict: false,
  expectedSlides: null,
  minContainerInset: 16,
  screenshotDir: '',
  pdfScreenshotDir: '',
};

function usage(message = '') {
  if (message) console.error(`\n${message}\n`);
  console.error(`Usage:
  node scripts/qa-html-deck.mjs <input.html> [options]

Options:
  --selector="[data-pptx-slide]"  Slide selector. Default: [data-pptx-slide]
  --width=1280                    Expected slide width in CSS px
  --height=720                    Expected slide height in CSS px
  --device-scale-factor=1|2|3     PNG pixels per CSS pixel. Default: 1
  --max-words=130                 Warn when a slide exceeds this word count
  --strict                        Fail on layout errors, missing native IDs, wrapped
                                  line spans, empty or undersized main text (<18px)
  --expected-slides=N             Require the exact requested slide count
  --min-container-inset=16         Warn when repeated card groups are too close to a parent panel edge
  --screenshots=dir               Save full-render slide screenshots to dir
  --pdf-screenshots=dir            Save PDF-export-style slide screenshots to dir

Examples:
  node scripts/qa-html-deck.mjs examples/source-to-board-brief.html
  node scripts/qa-html-deck.mjs deck.html --max-words=160
  node scripts/qa-html-deck.mjs deck.html --strict --expected-slides=6
  node scripts/qa-html-deck.mjs deck.html --screenshots=dist/full-render
  node scripts/qa-html-deck.mjs deck.html --pdf-screenshots=dist/pdf-render-check
`);
  process.exit(message ? 1 : 0);
}

function parseArgs(argv) {
  const positional = [];
  const opts = { ...DEFAULTS };

  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') usage();
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }

    const [rawKey, rawValue] = splitOption(arg);
    const key = rawKey.trim();
    const value = rawValue.trim();

    if (key === 'selector') opts.selector = value;
    else if (key === 'width') opts.width = Number(value);
    else if (key === 'height') opts.height = Number(value);
    else if (key === 'device-scale-factor') opts.deviceScaleFactor = parseDeviceScaleFactor(value, usage);
    else if (key === 'strict') {
      if (!['true', 'false'].includes(value)) usage('--strict must be true or false.');
      opts.strict = value === 'true';
    } else if (key === 'expected-slides') {
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1) {
        usage('--expected-slides must be a positive integer.');
      }
      opts.expectedSlides = Number(value);
    } else if (key === 'max-words') opts.maxWords = Number(value);
    else if (key === 'min-container-inset') opts.minContainerInset = Number(value);
    else if (key === 'screenshots') opts.screenshotDir = value;
    else if (key === 'pdf-screenshots') opts.pdfScreenshotDir = value;
    else usage(`Unknown option: --${key}`);
  }

  if (positional.length !== 1) usage('Expected exactly one HTML file path.');
  if (!Number.isFinite(opts.width) || opts.width <= 0) usage('--width must be a positive number.');
  if (!Number.isFinite(opts.height) || opts.height <= 0) usage('--height must be a positive number.');
  if (!Number.isFinite(opts.maxWords) || opts.maxWords <= 0) usage('--max-words must be a positive number.');
  if (!Number.isFinite(opts.minContainerInset) || opts.minContainerInset < 0) usage('--min-container-inset must be a non-negative number.');

  return { input: positional[0], opts };
}

function pushIssue(list, code, message, detail = '') {
  list.push({ code, message, detail });
}

function formatIssue(issue) {
  return issue.detail ? `${issue.code}: ${issue.message} (${issue.detail})` : `${issue.code}: ${issue.message}`;
}

function hasPlaceholderText(html) {
  return /\blorem ipsum\b/i.test(html) || /\bTODO\b/i.test(html);
}

function hasPageRule(html) {
  return /@page\s*\{[\s\S]*?\}/i.test(html);
}

function scopeSelector(selector, prefix, suffix = '') {
  return selector
    .split(',')
    .map((part) => `${prefix} ${part.trim()}${suffix}`)
    .join(',\n      ');
}

async function addPdfPreviewCss(page, opts) {
  const slideWidthIn = 13.333333;
  const slideHeightIn = 7.5;
  const scoped = scopeSelector(opts.selector, 'html.pdf-export');
  await page.addStyleTag({ content: `
    @page { size: ${slideWidthIn}in ${slideHeightIn}in; margin: 0; }
    @media print {
      html.pdf-export,
      html.pdf-export body {
        margin: 0 !important;
        padding: 0 !important;
        width: ${slideWidthIn}in !important;
        min-height: ${slideHeightIn}in !important;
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
      html.pdf-export body > .reveal,
      html.pdf-export body > .reveal > .slides {
        position: static !important;
        transform: none !important;
        zoom: 1 !important;
        width: ${slideWidthIn}in !important;
        height: auto !important;
        overflow: visible !important;
      }
      ${scoped} {
        position: relative !important;
        inset: auto !important;
        left: auto !important;
        top: auto !important;
        width: ${slideWidthIn}in !important;
        height: ${slideHeightIn}in !important;
        min-height: ${slideHeightIn}in !important;
        max-height: ${slideHeightIn}in !important;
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
}

async function inspectHtml(inputPath, opts) {
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: opts.deviceScaleFactor });
    await page.goto(pathToFileURL(inputPath).href, { waitUntil: 'load' });
    await prepareDeckPage(page);

    const reportData = await readDeckText(page, ({ selector, expectedWidth, expectedHeight, maxWords, minContainerInset, strict, inspectLines }) => {
      const elementClass = (el) => (typeof el.className === 'string' ? el.className : '');
      const elementLabel = (el) => {
        const className = elementClass(el).trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
        return className ? `${el.tagName.toLowerCase()}.${className}` : el.tagName.toLowerCase();
      };
      const hasVisibleBox = (el) => {
        const style = getComputedStyle(el);
        const background = style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent';
        const backgroundImage = style.backgroundImage && style.backgroundImage !== 'none';
        const border =
          parseFloat(style.borderTopWidth) > 0 ||
          parseFloat(style.borderRightWidth) > 0 ||
          parseFloat(style.borderBottomWidth) > 0 ||
          parseFloat(style.borderLeftWidth) > 0;
        const radius = parseFloat(style.borderTopLeftRadius) > 0 || parseFloat(style.borderTopRightRadius) > 0;
        return background || backgroundImage || border || radius;
      };
      const visibleBoxReasons = (el) => {
        const style = getComputedStyle(el);
        const reasons = [];
        const background = style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent';
        const backgroundImage = style.backgroundImage && style.backgroundImage !== 'none';
        const border =
          parseFloat(style.borderTopWidth) > 0 ||
          parseFloat(style.borderRightWidth) > 0 ||
          parseFloat(style.borderBottomWidth) > 0 ||
          parseFloat(style.borderLeftWidth) > 0;
        const radius = parseFloat(style.borderTopLeftRadius) > 0 || parseFloat(style.borderTopRightRadius) > 0;
        if (background) reasons.push('background');
        if (backgroundImage) reasons.push('background-image');
        if (border) reasons.push('border');
        if (radius) reasons.push('radius');
        return reasons;
      };
      const nativeSelector = '[data-deck-native], [data-pptx-native], [data-pptx-native-auto]';
      const semanticSelector = `${nativeSelector}, [data-deck-editability], [data-pptx-editability]`;
      // An inspection is synchronous and read-only. Parse each element once.
      const tokensByElement = new WeakMap();
      const nativeTokens = (el) => {
        if (!tokensByElement.has(el)) {
          const tokens = ['data-deck-native', 'data-pptx-native', 'data-pptx-native-auto']
            .map((name) => el.getAttribute(name))
            .filter(Boolean)
            .flatMap((value) => value.toLowerCase().split(/[\s,|]+/).filter(Boolean));
          tokensByElement.set(el, Array.from(new Set(tokens)));
        }
        return tokensByElement.get(el);
      };
      const editabilityClass = (el) => {
        const raw = String(el.getAttribute('data-deck-editability') || el.getAttribute('data-pptx-priority') || el.getAttribute('data-pptx-editability') || '')
          .trim()
          .toLowerCase();
        if (['required', 'preferred', 'visual'].includes(raw)) return raw;
        if (['background-only', 'raster', 'ignore'].includes(raw)) return 'visual';
        const tokens = nativeTokens(el);
        if (tokens.some((token) => ['raster', 'ignore', 'background-only', 'visual'].includes(token))) return 'visual';
        return tokens.length ? 'preferred' : '';
      };
      const isSemanticNativeCandidate = (el) => {
        const tokens = nativeTokens(el);
        if (!tokens.length || editabilityClass(el) === 'visual') return false;
        if (tokens.some((token) => ['raster', 'ignore', 'background-only', 'visual'].includes(token))) return false;
        if (el.getAttribute('data-pptx-raster-fallback') === 'true') return false;
        return true;
      };
      const cssPx = (value) => {
        const n = parseFloat(value);
        return Number.isFinite(n) ? n : 0;
      };
      const normalizeAlign = (style) => {
        const align = String(style.textAlign || '').toLowerCase();
        if (align === 'start') return style.direction === 'rtl' ? 'right' : 'left';
        if (align === 'end') return style.direction === 'rtl' ? 'left' : 'right';
        return align || 'left';
      };
      const cellPadding = (style) => ({
        top: cssPx(style.paddingTop),
        right: cssPx(style.paddingRight),
        bottom: cssPx(style.paddingBottom),
        left: cssPx(style.paddingLeft),
      });
      const visibleElement = (el) => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0 && rect.width >= 8 && rect.height >= 8;
      };
      const rectUnion = (rects) => {
        const left = Math.min(...rects.map((rect) => rect.left));
        const top = Math.min(...rects.map((rect) => rect.top));
        const right = Math.max(...rects.map((rect) => rect.right));
        const bottom = Math.max(...rects.map((rect) => rect.bottom));
        return { left, top, right, bottom, width: right - left, height: bottom - top };
      };
      const outsideEdges = (inner, outer, tolerance = 2) => {
        const edges = [];
        if (inner.left < outer.left - tolerance) edges.push(`left ${Math.round(outer.left - inner.left)}px`);
        if (inner.top < outer.top - tolerance) edges.push(`top ${Math.round(outer.top - inner.top)}px`);
        if (inner.right > outer.right + tolerance) edges.push(`right ${Math.round(inner.right - outer.right)}px`);
        if (inner.bottom > outer.bottom + tolerance) edges.push(`bottom ${Math.round(inner.bottom - outer.bottom)}px`);
        return edges;
      };
      // Footers, source citations, page numbers and data labels use a separate
      // type scale. They still get the clipping, collision and line checks.
      const smallPrint = [
        'footer', '.footer', '.foot', '.source', '.source-note', '.footnote', '.page-num', '.page-number',
        '[data-deck-role="source"]', '[data-deck-role="footer"]', '[data-deck-role="page"]',
        '[data-deck-id$="-source"]', '[data-deck-id$="-page"]', '[data-deck-id$="-footnote"]',
        'table', '.chart-label', '.axis-label', '.chart-legend', '[data-deck-native~="chart"]',
        '[data-pptx-native~="chart"]', '[data-deck-native~="table"]', '[data-pptx-native~="table"]',
      ].join(', ');
      const describe = (el) => {
        const owner = el.closest('[data-deck-id], [data-pptx-id]');
        const id = owner?.getAttribute('data-deck-id') || owner?.getAttribute('data-pptx-id');
        const value = inspectLines.textOf(el).trim().replace(/\s+/g, ' ').slice(0, 52);
        return `${id || elementLabel(el)}${value ? ` "${value}"` : ''}`;
      };
      const rendered = inspectLines?.rendered;
      // Chromium's range boxes can be 1.5 em tall for Korean fallback fonts.
      // Trim vertical leading to avoid reporting adjacent lines as colliding.
      const textBounds = (r, size) => {
        const height = Math.min(r.height, size);
        const top = r.top + (r.height - height) / 2;
        return { left: r.left, right: r.right, top, bottom: top + height, height };
      };
      const overlapsText = (a, b) => a.some((r) => b.some((s) => {
        const x = Math.min(r.right, s.right) - Math.max(r.left, s.left);
        const y = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
        return x > 2 && y > Math.max(2, Math.min(r.height, s.height) * 0.15);
      }));
      const findVisualContainer = (group, slide) => {
        const groupRect = group.getBoundingClientRect();
        for (let parent = group.parentElement; parent && parent !== slide; parent = parent.parentElement) {
          if (!visibleElement(parent) || !hasVisibleBox(parent)) continue;
          const parentRect = parent.getBoundingClientRect();
          const widthPadding = parentRect.width - groupRect.width;
          const heightPadding = parentRect.height - groupRect.height;
          if (widthPadding >= 24 && heightPadding >= 24) return parent;
        }
        return null;
      };

      const slides = Array.from(document.querySelectorAll(selector));
      const tableIssues = [];
      const chartIssues = [];
      const duplicateIdIssues = [];
      const idOwners = new Map();
      for (const el of document.querySelectorAll('[data-deck-id], [data-pptx-id]')) {
        const ids = [
          ['data-deck-id', el.getAttribute('data-deck-id')],
          ['data-pptx-id', el.getAttribute('data-pptx-id')],
        ].filter(([, value]) => String(value || '').trim());
        for (const [attribute, rawId] of ids) {
          const id = String(rawId).trim();
          const previous = idOwners.get(id);
          if (!previous) {
            idOwners.set(id, { element: el, attribute, label: elementLabel(el) });
          } else if (previous.element !== el) {
            duplicateIdIssues.push({
              id,
              first: `${previous.label} (${previous.attribute})`,
              duplicate: `${elementLabel(el)} (${attribute})`,
            });
          }
        }
      }
      const slideReports = slides.map((slide, index) => {
        const rect = slide.getBoundingClientRect();
        const text = (slide.innerText || '').trim();
        const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
        const semanticElements = Array.from(slide.querySelectorAll(semanticSelector));
        const nativeCandidates = semanticElements.filter(isSemanticNativeCandidate);
        const nativeText = nativeCandidates.filter((el) => nativeTokens(el).includes('text')).length;
        const nativeAll = nativeCandidates.length;
        const required = nativeCandidates.filter((el) => editabilityClass(el) === 'required').length;
        const preferred = nativeCandidates.filter((el) => editabilityClass(el) === 'preferred').length;
        const visual = semanticElements.filter((el) => editabilityClass(el) === 'visual').length;
        const hasStableId = (el) => String(el.getAttribute('data-deck-id') || el.getAttribute('data-pptx-id') || '').trim().length > 0;
        const missingRequiredIds = nativeCandidates.filter((el) => editabilityClass(el) === 'required' && !hasStableId(el)).map(strict ? describe : elementLabel);
        const missingPreferredIds = nativeCandidates.filter((el) => editabilityClass(el) === 'preferred' && !hasStableId(el)).map(strict ? describe : elementLabel);
        const decorative = slide.matches('[data-pptx-decorative="true"], [aria-hidden="true"]');
        const empty = text.length === 0 && slide.children.length === 0;
        const overflow = [];
        const visibleOverflow = [];
        const textBoxes = [];
        const collisions = [];
        const spacingIssues = [];
        const childOverflowIssues = [];
        const svgOverflowIssues = [];
        const chartLabelIssues = [];
        const nativeVisualLoss = [];
        const nativeContainerVisualLoss = [];
        const tableAlignmentIssues = [];
        const tableEditabilityIssues = [];
        const tablePreviewIssues = [];
        const chartPreviewIssues = [];
        const uneditableTextIssues = [];
        const strictIssues = [];
        const lineRects = new Map();
        let hasMainText = false;

        const elements = Array.from(slide.querySelectorAll('*'));
        if (strict) {
          for (const el of elements) {
            const line = el.matches('[data-pptx-line], .pptx-line');
            const nativeTextOwner = nativeTokens(el).includes('text') && isSemanticNativeCandidate(el);
            if (!line && !nativeTextOwner) continue;
            if (!rendered(el)) continue;
            if (line) lineRects.set(el, []);
            if (nativeTextOwner && el.getAttribute('data-pptx-text-mode') === 'lines') {
              const { issue } = inspectLines(el);
              if (issue) strictIssues.push({ code: 'pptx.line-coverage', detail: `${describe(el)} has ${issue}. Wrap each visible phrase in exactly one data-pptx-line.` });
            }
            if (!el.textContent.trim() && !el.closest(smallPrint)) {
              strictIssues.push({ code: 'content.empty-text', detail: `${describe(el)} is blank. Supply the missing text or remove the empty object.` });
            }
          }
        }
        const editableTextTypes = new Set(['text', 'table', 'chart']);
        const hasEditableTextAncestor = (element) => {
          for (let current = element; current && current !== slide; current = current.parentElement) {
            if (!current.matches(semanticSelector) || !isSemanticNativeCandidate(current)) continue;
            if (strict && getComputedStyle(current).display === 'contents') continue;
            if (nativeTokens(current).some((token) => editableTextTypes.has(token))) return true;
          }
          return false;
        };
        // Collect each visible text node once. Join manual line breaks and rich
        // runs within the same logical block before checking Korean slide copy.
        const copyBlocks = new Map();
        const textWalker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
        for (let node = textWalker.nextNode(); node; node = textWalker.nextNode()) {
          const value = String(node.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (!value) continue;
          const parent = node.parentElement;
          if (!parent || parent.matches('script, style, noscript, template') || !(strict ? rendered(parent) : visibleElement(parent))) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const visibleRects = Array.from(range.getClientRects()).filter((nodeRect) => nodeRect.width >= 1 && nodeRect.height >= 1);
          range.detach?.();
          if (!visibleRects.length) continue;
          if (!parent.closest('pre, code, kbd, samp, [data-speaker-notes], .speaker-notes, .notes, footer, .footer, .source, .folio, [role="doc-footnote"]')) {
            const block = parent.closest('th, td, svg text, h1, h2, h3, h4, p, li, figcaption, [data-deck-native~="text"], [data-pptx-native~="text"], .title, .subtitle, [data-pptx-line], .pptx-line') || parent;
            const owner = block.matches('[data-pptx-line], .pptx-line') ? block.parentElement : block;
            if (!copyBlocks.has(owner)) copyBlocks.set(owner, []);
            copyBlocks.get(owner).push(value);
          }
          if (strict) {
            const size = cssPx(getComputedStyle(parent).fontSize);
            const line = parent.closest('[data-pptx-line], .pptx-line');
            if (line) lineRects.get(line)?.push(...visibleRects);
            const folio = parent.matches('.page') && /^\d+(?:\s*\/\s*\d+)?$/.test(value);
            if (!folio && !parent.closest(smallPrint)) {
              hasMainText = true;
              if (size < 18) strictIssues.push({ code: 'type.too-small', detail: `${describe(parent)} is ${size}px. Use at least 18px for main text and shorten or split the copy.` });
            }
            // scrollHeight on a child cannot reveal clipping by the slide or
            // another ancestor, especially for absolutely positioned content.
            const ink = rectUnion(visibleRects.map((r) => textBounds(r, size)));
            for (let box = parent; box; box = box.parentElement) {
              const css = getComputedStyle(box);
              const clipX = box === slide || css.overflowX !== 'visible';
              const clipY = box === slide || css.overflowY !== 'visible';
              if (!clipX && !clipY) continue;
              const edges = outsideEdges(ink, box.getBoundingClientRect(), 3)
                .filter((edge) => /^(left|right)/.test(edge) ? clipX : clipY);
              if (edges.length) {
                strictIssues.push({ code: 'layout.clipped', detail: `${describe(parent)} extends beyond ${elementLabel(box)} (${edges.join(', ')}). Resize or reposition the text.` });
                break;
              }
              if (box === slide) break;
            }
          }
          if (hasEditableTextAncestor(parent)) continue;
          uneditableTextIssues.push({
            element: elementLabel(parent),
            text: value.slice(0, 100),
          });
        }
        if (strict && !decorative && !hasMainText && !strictIssues.some((issue) => issue.code === 'content.empty-text')) {
          strictIssues.push({ code: 'content.empty-text', detail: 'No visible main text. Add a headline or takeaway outside the footer and labels.' });
        }
        for (const [line, rects] of lineRects) {
          if (rects.length < 2) continue;
          // Inline emphasis and bidi can split a row into several rects.
          // Tight rows can be closer than a glyph box, but reuse the same x range.
          const centers = rects.map((r) => (r.top + r.bottom) / 2);
          const stacked = rects.some((r, i) => rects.some((s, j) =>
            j < i && Math.abs(centers[i] - centers[j]) > 1 && Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1));
          if (stacked || Math.max(...centers) - Math.min(...centers) > Math.max(...rects.map((r) => r.height)) * 0.65) {
            strictIssues.push({ code: 'layout.line-wrap', detail: `${describe(line)} spans multiple rows. Shorten it or use a separate data-pptx-line for each row.` });
          }
        }
        for (const el of elements) {
          const style = getComputedStyle(el);
          const hidden = style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0;
          if (hidden) continue;
          const tokens = nativeTokens(el);
          const textOnlyNative =
            isSemanticNativeCandidate(el) &&
            tokens.includes('text') &&
            !tokens.includes('shape') &&
            el.getAttribute('data-pptx-bg-keep') !== 'true' &&
            el.getAttribute('data-pptx-raster-fallback') !== 'true';
          const visualReasons = visibleBoxReasons(el);
          if (textOnlyNative && visualReasons.length && !el.closest('[data-qa-native-visual-ok="true"]')) {
            nativeVisualLoss.push({
              element: elementLabel(el),
              text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
              visuals: visualReasons.join(', '),
            });
          }

          const containerNative =
            isSemanticNativeCandidate(el) &&
            (tokens.includes('shape') || tokens.includes('chart')) &&
            el.getAttribute('data-pptx-bg-keep') !== 'true' &&
            el.getAttribute('data-pptx-raster-fallback') !== 'true';
          if (containerNative && !el.closest('[data-qa-native-container-ok="true"]')) {
            const riskyChild = Array.from(el.querySelectorAll('*')).find((child) => {
              if (child.closest('[data-qa-native-container-ok="true"]')) return false;
              const childNativeHost = child.parentElement?.closest('[data-deck-native], [data-pptx-native], [data-pptx-native-auto]');
              if (childNativeHost && childNativeHost !== el) return false;
              if (nativeTokens(child).length) return false;
              const childRect = child.getBoundingClientRect();
              if (childRect.width < 8 || childRect.height < 4) return false;
              if (child.matches('svg, canvas, img, table')) return true;
              return visibleBoxReasons(child).length > 0;
            });
            if (riskyChild) {
              nativeContainerVisualLoss.push({
                element: elementLabel(el),
                child: elementLabel(riskyChild),
                text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
              });
            }
          }

          const directTextNodes = Array.from(el.childNodes)
            .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
          if (!directTextNodes.length) continue;
          if (strict && !rendered(el)) continue;
          if (el.closest('[data-qa-overlap-ok="true"], [data-pptx-overlap-ok="true"]')) continue;

          const rawOverX = el.scrollWidth > el.clientWidth + 3;
          const rawOverY = el.scrollHeight > el.clientHeight + 3;
          const clipsOverflowX = style.overflowX !== 'visible';
          const clipsOverflowY = style.overflowY !== 'visible';
          if (rawOverX || rawOverY) {
            const issue = {
              tag: el.tagName.toLowerCase(),
              className: typeof el.className === 'string' ? el.className : '',
              text: (el.textContent || '').trim().slice(0, 80),
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
              scrollHeight: el.scrollHeight,
              clientHeight: el.clientHeight,
              axes: [rawOverX ? 'x' : '', rawOverY ? 'y' : ''].filter(Boolean).join('/'),
            };
            if ((rawOverX && clipsOverflowX) || (rawOverY && clipsOverflowY)) {
              overflow.push(issue);
            } else if (hasVisibleBox(el) && !el.closest('[data-qa-visible-overflow-ok="true"]')) {
              visibleOverflow.push(issue);
            }
          }

          const box = el.getBoundingClientRect();
          const slideBox = slide.getBoundingClientRect();
          const paintedTextRects = directTextNodes.flatMap((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return Array.from(range.getClientRects());
          });
          const paintedBounds = paintedTextRects.length ? {
            left: Math.min(...paintedTextRects.map((rect) => rect.left)),
            top: Math.min(...paintedTextRects.map((rect) => rect.top)),
            right: Math.max(...paintedTextRects.map((rect) => rect.right)),
            bottom: Math.max(...paintedTextRects.map((rect) => rect.bottom)),
          } : box;
          const left = (style.overflowX === 'visible' ? Math.min(box.left, paintedBounds.left) : box.left) - slideBox.left;
          const top = (style.overflowY === 'visible' ? Math.min(box.top, paintedBounds.top) : box.top) - slideBox.top;
          const right = (style.overflowX === 'visible' ? Math.max(box.right, paintedBounds.right) : box.right) - slideBox.left;
          const bottom = (style.overflowY === 'visible' ? Math.max(box.bottom, paintedBounds.bottom) : box.bottom) - slideBox.top;
          const width = right - left;
          const height = bottom - top;
          const boxText = strict ? directTextNodes.map((node) => node.textContent).join(' ') : el.textContent;
          const textValue = boxText.trim().replace(/\s+/g, ' ');
          if ((strict || width >= 8) && height >= 8 && textValue) {
            textBoxes.push({
              paintedTextRects: strict ? paintedTextRects.map((r) => textBounds(r, cssPx(style.fontSize))) : null,
              element: el,
              tag: el.tagName.toLowerCase(),
              className: typeof el.className === 'string' ? el.className : '',
              text: textValue.slice(0, 80),
              left,
              top,
              right,
              bottom,
              width,
              height,
              area: width * height,
            });
          }
        }

        for (const parent of elements) {
          if (parent === slide || parent.closest('[data-qa-child-overflow-ok="true"]')) continue;
          if (!visibleElement(parent) || !hasVisibleBox(parent)) continue;
          const parentRect = parent.getBoundingClientRect();
          if (parentRect.width < 80 || parentRect.height < 60) continue;

          for (const child of Array.from(parent.children || [])) {
            if (!visibleElement(child)) continue;
            if (!hasVisibleBox(child) && !child.matches('svg, canvas, img, table')) continue;
            const childRect = child.getBoundingClientRect();
            if (childRect.width < 16 || childRect.height < 16) continue;
            const edges = outsideEdges(childRect, parentRect, 2);
            if (!edges.length) continue;
            childOverflowIssues.push({
              child: elementLabel(child),
              parent: elementLabel(parent),
              edges: edges.join(', '),
            });
          }
        }

        for (const svg of Array.from(slide.querySelectorAll('svg'))) {
          if (svg.closest('[data-qa-svg-overflow-ok="true"]')) continue;
          const svgRect = svg.getBoundingClientRect();
          if (svgRect.width < 80 || svgRect.height < 60) continue;
          const svgChildren = Array.from(svg.querySelectorAll('path, polyline, polygon, line, rect, circle, ellipse, text, image, g'));
          for (const child of svgChildren) {
            const childRect = child.getBoundingClientRect();
            if (!Number.isFinite(childRect.width) || !Number.isFinite(childRect.height)) continue;
            if (childRect.width < 1 && childRect.height < 1) continue;
            const edges = outsideEdges(childRect, svgRect, 2);
            if (!edges.length) continue;
            svgOverflowIssues.push({
              svg: elementLabel(svg),
              element: elementLabel(child),
              edges: edges.join(', '),
            });
          }
        }

        const chartSvgs = Array.from(slide.querySelectorAll('svg')).filter((svg) => {
          const rect = svg.getBoundingClientRect();
          return rect.width >= 160 && rect.height >= 120;
        });
        if (chartSvgs.length) {
          const chartRects = chartSvgs.map((svg) => svg.getBoundingClientRect());
          const markerLabels = elements.filter((el) => {
            const className = elementClass(el);
            return /(^|\s)(marker-label|chart-label|data-label)(\s|$)/i.test(className) || el.hasAttribute('data-qa-chart-label');
          });
          for (const label of markerLabels) {
            if (label.closest('[data-qa-chart-label-ok="true"]')) continue;
            if (!visibleElement(label)) continue;
            const labelRect = label.getBoundingClientRect();
            const insideAny = chartRects.some((chartRect) => outsideEdges(labelRect, chartRect, 2).length === 0);
            if (insideAny) continue;
            const nearest = chartRects
              .map((chartRect) => ({
                chartRect,
                distance: Math.abs((labelRect.left + labelRect.right) / 2 - (chartRect.left + chartRect.right) / 2) +
                  Math.abs((labelRect.top + labelRect.bottom) / 2 - (chartRect.top + chartRect.bottom) / 2),
              }))
              .sort((a, b) => a.distance - b.distance)[0]?.chartRect;
            chartLabelIssues.push({
              label: elementLabel(label),
              text: (label.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
              edges: nearest ? outsideEdges(labelRect, nearest, 2).join(', ') : 'outside chart area',
            });
          }
        }

        for (const table of semanticElements) {
          if (table.localName !== 'table' || !nativeTokens(table).includes('table')) continue;
          if (table.closest('[data-qa-table-alignment-ok="true"]')) continue;
          const rows = Array.from(table.rows || []);
          const headerRow = table.tHead?.rows?.[0] || rows.find((row) => row.querySelector('th'));
          if (!headerRow) continue;
          const headerIndex = rows.indexOf(headerRow);
          const bodyRows = Array.from(table.tBodies || []).flatMap((tbody) => Array.from(tbody.rows || []));
          const bodyRow = bodyRows.find((row) => row.cells.length) || rows.find((row, rowIndex) => rowIndex > headerIndex && row.cells.length);
          if (!bodyRow) continue;

          const headerCells = Array.from(headerRow.cells || []);
          const bodyCells = Array.from(bodyRow.cells || []);
          const tableLabel = elementLabel(table);
          const tableMode = String(table.getAttribute('data-pptx-table-mode') || 'auto').toLowerCase();
          const explicitCellMargin = table.hasAttribute('data-pptx-cell-margin-pt');
          const colCount = Math.min(headerCells.length, bodyCells.length);
          let maxVerticalPaddingDelta = 0;
          const styleMismatches = [];
          const logicalColCount = (cells) => cells.reduce((sum, cell) => sum + Math.max(1, Number(cell.colSpan) || 1), 0);

          if (headerCells.length !== bodyCells.length) {
            if (logicalColCount(headerCells) !== logicalColCount(bodyCells)) {
              tableAlignmentIssues.push({
                code: 'table.header-alignment',
                table: tableLabel,
                detail: `header spans ${logicalColCount(headerCells)} columns but first body row spans ${logicalColCount(bodyCells)}`,
              });
            }
            continue;
          }

          for (let col = 0; col < colCount; col++) {
            const header = headerCells[col];
            const body = bodyCells[col];
            if (header.colSpan !== body.colSpan) continue;
            const headerRect = header.getBoundingClientRect();
            const bodyRect = body.getBoundingClientRect();
            const leftDiff = Math.abs(headerRect.left - bodyRect.left);
            const widthDiff = Math.abs(headerRect.width - bodyRect.width);
            if (leftDiff > 2 || widthDiff > 3) {
              tableAlignmentIssues.push({
                code: 'table.header-alignment',
                table: tableLabel,
                column: col + 1,
                detail: `header/body cell geometry differs by left ${Math.round(leftDiff)}px, width ${Math.round(widthDiff)}px`,
              });
            }

            const headerStyle = getComputedStyle(header);
            const bodyStyle = getComputedStyle(body);
            const headerPadding = cellPadding(headerStyle);
            const bodyPadding = cellPadding(bodyStyle);
            const textLeftDiff = Math.abs((headerRect.left + headerPadding.left) - (bodyRect.left + bodyPadding.left));
            const textRightDiff = Math.abs((headerRect.right - headerPadding.right) - (bodyRect.right - bodyPadding.right));
            if (textLeftDiff > 2 || textRightDiff > 3) {
              styleMismatches.push(`col ${col + 1} text inset differs by left ${Math.round(textLeftDiff)}px/right ${Math.round(textRightDiff)}px`);
            }

            const headerAlign = normalizeAlign(headerStyle);
            const bodyAlign = normalizeAlign(bodyStyle);
            if (headerAlign !== bodyAlign) {
              styleMismatches.push(`col ${col + 1} align ${headerAlign}/${bodyAlign}`);
            }

            maxVerticalPaddingDelta = Math.max(
              maxVerticalPaddingDelta,
              Math.abs(headerPadding.top - bodyPadding.top),
              Math.abs(headerPadding.bottom - bodyPadding.bottom),
            );
          }

          if (styleMismatches.length) {
            tableAlignmentIssues.push({
              code: 'table.header-alignment',
              table: tableLabel,
              detail: styleMismatches.slice(0, 3).join('; '),
            });
          }
          if (tableMode === 'boxy' && !explicitCellMargin && maxVerticalPaddingDelta > 3) {
            tableAlignmentIssues.push({
              code: 'pptx.table-text-margin',
              table: tableLabel,
              detail: `boxy table header/body vertical padding differs by ${Math.round(maxVerticalPaddingDelta)}px; set data-pptx-cell-margin-pt or equalize th/td padding`,
            });
          }
        }

        for (const table of Array.from(slide.querySelectorAll('table'))) {
          if (table.closest('[data-qa-table-raster-ok="true"]')) continue;
          const tokens = nativeTokens(table);
          const editability = String(table.getAttribute('data-deck-editability') || table.getAttribute('data-pptx-editability') || '').trim().toLowerCase();
          const tableMode = String(table.getAttribute('data-pptx-table-mode') || '').trim().toLowerCase();
          const previewNative = ['true', '1', 'yes'].includes(String(table.getAttribute('data-pptx-preview-native') || '').trim().toLowerCase()) ||
            String(table.getAttribute('data-pptx-preview-safe') || '').trim().toLowerCase() === 'native';
          const rasterOnly =
            tokens.includes('raster') ||
            tokens.includes('background-only') ||
            tokens.includes('visual') ||
            editability === 'visual' ||
            editability === 'background-only' ||
            tableMode === 'raster';
          if (rasterOnly) {
            tableEditabilityIssues.push({
              table: elementLabel(table),
              detail: 'HTML table is raster/background-only and will not be editable as a table in PPTX',
            });
          }
          if (isSemanticNativeCandidate(table) && tokens.includes('table') && !['boxy', 'raster'].includes(tableMode) && !previewNative) {
            tablePreviewIssues.push({
              table: elementLabel(table),
              detail: 'native table may be skipped under --preview-safe=true export',
            });
          }
        }

        for (const chart of elements.filter((el) => isSemanticNativeCandidate(el) && nativeTokens(el).includes('chart'))) {
          const previewNative = ['true', '1', 'yes'].includes(String(chart.getAttribute('data-pptx-preview-native') || '').trim().toLowerCase()) ||
            String(chart.getAttribute('data-pptx-preview-safe') || '').trim().toLowerCase() === 'native';
          if (!previewNative) {
            chartPreviewIssues.push({
              chart: elementLabel(chart),
              detail: 'native chart will be skipped under --preview-safe=true export',
            });
          }
        }

        for (const group of elements) {
          if (group.closest('[data-qa-spacing-ok="true"]')) continue;
          const children = Array.from(group.children).filter((child) => visibleElement(child) && hasVisibleBox(child));
          if (children.length < 3) continue;

          const childRects = children.map((child) => child.getBoundingClientRect());
          const widths = childRects.map((rect) => rect.width);
          const heights = childRects.map((rect) => rect.height);
          const maxWidth = Math.max(...widths);
          const minWidth = Math.max(1, Math.min(...widths));
          const maxHeight = Math.max(...heights);
          const minHeight = Math.max(1, Math.min(...heights));
          const repeatedSize = maxWidth / minWidth <= 1.18 && maxHeight / minHeight <= 1.5;
          if (!repeatedSize) continue;

          const parent = findVisualContainer(group, slide);
          if (!parent) continue;

          const groupBox = rectUnion(childRects);
          const parentBox = parent.getBoundingClientRect();
          const insets = {
            left: groupBox.left - parentBox.left,
            right: parentBox.right - groupBox.right,
            bottom: parentBox.bottom - groupBox.bottom,
          };
          const tightEdges = Object.entries(insets)
            .filter(([, value]) => value < minContainerInset)
            .map(([edge, value]) => `${edge} ${Math.round(value)}px`);
          if (tightEdges.length) {
            spacingIssues.push({
              group: elementLabel(group),
              container: elementLabel(parent),
              count: children.length,
              minimum: minContainerInset,
              edges: tightEdges.join(', '),
            });
          }
        }

        for (let i = 0; i < textBoxes.length; i++) {
          for (let j = i + 1; j < textBoxes.length; j++) {
            const a = textBoxes[i];
            const b = textBoxes[j];
            if (a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top) continue;
            if (!strict && (a.element.contains(b.element) || b.element.contains(a.element))) continue;
            if (strict && !overlapsText(a.paintedTextRects, b.paintedTextRects)) continue;
            if (
              !strict &&
              a.element.matches('[data-pptx-line]') &&
              b.element.matches('[data-pptx-line]') &&
              a.element.parentElement === b.element.parentElement
            ) continue;
            const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
            const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
            const area = x * y;
            if (area <= 0) continue;
            const smaller = Math.max(1, Math.min(a.area, b.area));
            const ratio = area / smaller;
            if (strict || (area >= 72 && ratio >= 0.12)) {
              collisions.push({
                a: a.text,
                b: b.text,
                area: Math.round(area),
                ratio: Math.round(ratio * 100) / 100,
              });
            }
          }
        }

        return {
          index: index + 1,
          ariaLabel: slide.getAttribute('aria-label') || '',
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          expectedWidth,
          expectedHeight,
          words,
          nativeText,
          nativeAll,
          required,
          preferred,
          visual,
          missingRequiredIds,
          missingPreferredIds,
          decorative,
          empty,
          tooManyWords: words > maxWords,
          overflow,
          visibleOverflow,
          collisions,
          spacingIssues,
          childOverflowIssues,
          svgOverflowIssues,
          chartLabelIssues,
          nativeVisualLoss,
          nativeContainerVisualLoss,
          tableAlignmentIssues,
          tableEditabilityIssues,
          tablePreviewIssues,
          chartPreviewIssues,
          uneditableTextIssues,
          slideCopy: Array.from(copyBlocks).reduce((copy, [element, parts]) => {
            const text = parts.join(' ');
            if (!copy.title && element.matches('h1, h2, .title, [data-role="title"]')) copy.title = text;
            else if (!copy.subtitle && element.matches('.subtitle, [data-role="subtitle"]')) copy.subtitle = text;
            else if (element.closest('th, td, svg, figure, [data-deck-native~="chart"], [data-pptx-native~="chart"], .label, [data-copy-role="label"]')) copy.labels.push(text);
            else copy.body.push(text);
            return copy;
          }, { title: '', subtitle: '', body: [], labels: [] }),
          strictIssues,
        };
      });

      const candidates = Array.from(document.querySelectorAll(nativeSelector)).filter(isSemanticNativeCandidate);
      for (const table of candidates.filter((el) => nativeTokens(el).includes('table'))) {
        if (table.tagName.toLowerCase() !== 'table') {
          tableIssues.push({
            tag: table.tagName.toLowerCase(),
            className: typeof table.className === 'string' ? table.className : '',
            text: (table.textContent || '').trim().slice(0, 80),
          });
        }
      }

      for (const chart of candidates.filter((el) => nativeTokens(el).includes('chart'))) {
        const raw = chart.getAttribute('data-pptx-chart');
        if (!raw) {
          chartIssues.push({ reason: 'missing data-pptx-chart', text: (chart.textContent || '').trim().slice(0, 80) });
          continue;
        }
        try {
          const parsed = JSON.parse(raw);
          if (!parsed.type || !Array.isArray(parsed.series)) {
            chartIssues.push({ reason: 'chart JSON must include type and series[]', text: raw.slice(0, 120) });
          }
        } catch (error) {
          chartIssues.push({ reason: `invalid JSON: ${error.message}`, text: raw.slice(0, 120) });
        }
      }

      return {
        slideCount: slides.length,
        nativeTextTotal: slideReports.reduce((sum, slide) => sum + slide.nativeText, 0),
        nativeAllTotal: slideReports.reduce((sum, slide) => sum + slide.nativeAll, 0),
        requiredTotal: slideReports.reduce((sum, slide) => sum + slide.required, 0),
        preferredTotal: slideReports.reduce((sum, slide) => sum + slide.preferred, 0),
        visualTotal: slideReports.reduce((sum, slide) => sum + slide.visual, 0),
        slideReports,
        tableIssues,
        chartIssues,
        duplicateIdIssues,
      };
    }, {
      selector: opts.selector,
      expectedWidth: opts.width,
      expectedHeight: opts.height,
      maxWords: opts.maxWords,
      strict: opts.strict,
      inspectLines: opts.strict ? await createLineInspector(page) : null,
      minContainerInset: opts.minContainerInset,
    });

    if (opts.screenshotDir) {
      const screenshotDir = path.resolve(process.cwd(), opts.screenshotDir);
      await mkdir(screenshotDir, { recursive: true });
      const slides = page.locator(opts.selector);
      const count = await slides.count();
      for (let i = 0; i < count; i++) {
        await slides.nth(i).screenshot({
          path: path.join(screenshotDir, `${String(i + 1).padStart(2, '0')}.png`),
        });
      }
      reportData.screenshotDir = screenshotDir;
    }

    if (opts.pdfScreenshotDir) {
      const pdfScreenshotDir = path.resolve(process.cwd(), opts.pdfScreenshotDir);
      await mkdir(pdfScreenshotDir, { recursive: true });
      await addPdfPreviewCss(page, opts);
      const slides = page.locator(opts.selector);
      const count = await slides.count();
      for (let i = 0; i < count; i++) {
        await slides.nth(i).screenshot({
          path: path.join(pdfScreenshotDir, `${String(i + 1).padStart(2, '0')}.png`),
          animations: 'disabled',
        });
      }
      reportData.pdfScreenshotDir = pdfScreenshotDir;
    }

    return reportData;
  } finally {
    await browser.close();
  }
}

async function main() {
  const { input, opts } = parseArgs(process.argv.slice(2));
  const inputPath = path.resolve(process.cwd(), input);
  const errors = [];
  const warnings = [];

  try {
    await access(inputPath);
  } catch {
    pushIssue(errors, 'file.missing', 'HTML file does not exist', inputPath);
  }

  if (errors.length) {
    report(inputPath, null, errors, warnings);
    process.exit(1);
  }

  const html = await readFile(inputPath, 'utf8');
  if (!hasPageRule(html)) pushIssue(errors, 'css.page', 'Missing @page rule');
  if (hasPlaceholderText(html)) pushIssue(errors, 'content.placeholder', 'Placeholder text detected', 'Remove lorem ipsum or TODO text.');

  const reportData = await inspectHtml(inputPath, opts);
  if (reportData.slideCount < 1) pushIssue(errors, 'slides.missing', `No slides found with selector ${opts.selector}`);
  if (opts.expectedSlides !== null && opts.expectedSlides !== reportData.slideCount) {
    pushIssue(errors, 'slides.count', `Expected ${opts.expectedSlides} slides, found ${reportData.slideCount}. Match the requested total including title and appendix.`);
  }

  for (const slide of reportData.slideReports) {
    const label = slide.ariaLabel ? `slide ${slide.index} "${slide.ariaLabel}"` : `slide ${slide.index}`;
    for (const issue of reviewKoreanSlide(slide.slideCopy)) {
      pushIssue(warnings, issue.code, label, `${issue.field} “${issue.text}” ${issue.message}`);
    }
    for (const issue of slide.strictIssues.slice(0, 8)) {
      pushIssue(errors, issue.code, label, issue.detail);
    }
    if (slide.strictIssues.length > 8) pushIssue(errors, 'quality.more', `${label} has ${slide.strictIssues.length - 8} more issues. Fix the listed items and rerun.`);
    if (slide.width !== opts.width || slide.height !== opts.height) {
      pushIssue(errors, 'slides.size', `${label} is not ${opts.width}x${opts.height}`, `${slide.width}x${slide.height}`);
    }
    if (slide.empty) pushIssue(errors, 'slides.empty', `${label} is empty`);
    if (!slide.decorative && slide.nativeText < 1) {
      pushIssue(errors, 'pptx.native-text', `${label} has no native text element`);
    }
    if (!slide.decorative && slide.uneditableTextIssues.length) {
      for (const issue of slide.uneditableTextIssues.slice(0, 6)) {
        pushIssue(
          errors,
          'pptx.uneditable-text',
          `${label} has visible text without native text, table, or chart coverage`,
          `${issue.element}: "${issue.text}"; wrap it in a stable data-deck-native="text" object`,
        );
      }
      if (slide.uneditableTextIssues.length > 6) {
        pushIssue(
          errors,
          'pptx.uneditable-text',
          `${label} has additional visible text without native coverage`,
          `${slide.uneditableTextIssues.length - 6} more`,
        );
      }
    }
    if (slide.missingRequiredIds.length) {
      pushIssue(errors, 'deck.id-missing', `${label} has required objects without stable IDs`, slide.missingRequiredIds.slice(0, 6).join(', '));
    }
    if (slide.missingPreferredIds.length) {
      const detail = opts.strict ? `add data-deck-id to ${slide.missingPreferredIds.slice(0, 6).join(', ')}`
        : `${slide.missingPreferredIds.length} object(s); add data-deck-id for reliable manifest reconciliation`;
      pushIssue(opts.strict ? errors : warnings, 'deck.id-missing', `${label} has preferred objects without stable IDs`, detail);
    }
    if (slide.tooManyWords) {
      pushIssue(warnings, 'content.density', `${label} may be too text-heavy`, `${slide.words} words`);
    }
    for (const overflow of slide.overflow.slice(0, 4)) {
      pushIssue(
        warnings,
        'layout.overflow',
        `${label} has possible text overflow in <${overflow.tag}>`,
        overflow.text || overflow.className,
      );
    }
    if (slide.overflow.length > 4) {
      pushIssue(warnings, 'layout.overflow', `${label} has additional possible overflow elements`, `${slide.overflow.length - 4} more`);
    }
    for (const overflow of slide.visibleOverflow.slice(0, 4)) {
      pushIssue(
        warnings,
        'layout.visible-overflow',
        `${label} has text extending outside a visible box`,
        `${overflow.text || overflow.className}; ${overflow.axes} overflow ${overflow.scrollWidth}x${overflow.scrollHeight} > ${overflow.clientWidth}x${overflow.clientHeight}`,
      );
    }
    if (slide.visibleOverflow.length > 4) {
      pushIssue(warnings, 'layout.visible-overflow', `${label} has additional visible overflow elements`, `${slide.visibleOverflow.length - 4} more`);
    }
    for (const spacing of slide.spacingIssues.slice(0, 4)) {
      pushIssue(
        warnings,
        'layout.group-spacing',
        `${label} has a repeated card group too close to a parent panel edge`,
        `${spacing.group} in ${spacing.container}: ${spacing.edges}; min ${spacing.minimum}px`,
      );
    }
    if (slide.spacingIssues.length > 4) {
      pushIssue(warnings, 'layout.group-spacing', `${label} has additional repeated card spacing issues`, `${slide.spacingIssues.length - 4} more`);
    }
    for (const issue of slide.childOverflowIssues.slice(0, 4)) {
      pushIssue(
        warnings,
        'layout.child-overflow',
        `${label} has a visible child outside its parent panel/card`,
        `${issue.child} in ${issue.parent}: ${issue.edges}; reduce local size/padding or enlarge the parent`,
      );
    }
    if (slide.childOverflowIssues.length > 4) {
      pushIssue(warnings, 'layout.child-overflow', `${label} has additional child overflow issues`, `${slide.childOverflowIssues.length - 4} more`);
    }
    for (const issue of slide.svgOverflowIssues.slice(0, 4)) {
      pushIssue(
        warnings,
        'layout.svg-overflow',
        `${label} has SVG content outside the SVG viewport`,
        `${issue.element} in ${issue.svg}: ${issue.edges}; keep chart coordinates inside the viewBox or mark data-qa-svg-overflow-ok="true"`,
      );
    }
    if (slide.svgOverflowIssues.length > 4) {
      pushIssue(warnings, 'layout.svg-overflow', `${label} has additional SVG overflow issues`, `${slide.svgOverflowIssues.length - 4} more`);
    }
    for (const issue of slide.chartLabelIssues.slice(0, 4)) {
      pushIssue(
        warnings,
        'layout.chart-label',
        `${label} has a chart marker label outside the chart area`,
        `${issue.label}: "${issue.text}" (${issue.edges}); clamp marker labels to the chart panel`,
      );
    }
    if (slide.chartLabelIssues.length > 4) {
      pushIssue(warnings, 'layout.chart-label', `${label} has additional chart label placement issues`, `${slide.chartLabelIssues.length - 4} more`);
    }
    for (const issue of slide.nativeVisualLoss.slice(0, 6)) {
      pushIssue(
        warnings,
        'pptx.native-visual-loss',
        `${label} has text-only native elements with visible box styling`,
        `${issue.element}: "${issue.text}" has ${issue.visuals}; use data-pptx-native="shape text" or split box/text`,
      );
    }
    if (slide.nativeVisualLoss.length > 6) {
      pushIssue(warnings, 'pptx.native-visual-loss', `${label} has additional text-only native visual boxes`, `${slide.nativeVisualLoss.length - 6} more`);
    }
    for (const issue of slide.nativeContainerVisualLoss.slice(0, 4)) {
      pushIssue(
        warnings,
        'pptx.native-container-visual-loss',
        `${label} has a native container with CSS-only child visuals`,
        `${issue.element} contains ${issue.child}; keep the container background-only and make every user-visible child string native`,
      );
    }
    if (slide.nativeContainerVisualLoss.length > 4) {
      pushIssue(warnings, 'pptx.native-container-visual-loss', `${label} has additional native containers with CSS-only visuals`, `${slide.nativeContainerVisualLoss.length - 4} more`);
    }
    for (const issue of slide.tableAlignmentIssues.slice(0, 4)) {
      pushIssue(
        warnings,
        issue.code,
        `${label} has table header/body alignment risk`,
        `${issue.table}${issue.column ? ` col ${issue.column}` : ''}: ${issue.detail}`,
      );
    }
    if (slide.tableAlignmentIssues.length > 4) {
      pushIssue(warnings, 'table.header-alignment', `${label} has additional table alignment risks`, `${slide.tableAlignmentIssues.length - 4} more`);
    }
    for (const issue of slide.tableEditabilityIssues.slice(0, 4)) {
      pushIssue(
        warnings,
        'pptx.table-rasterized',
        `${label} has a rasterized HTML table`,
        `${issue.table}: ${issue.detail}; use data-pptx-native="table" for editable tables or mark data-qa-table-raster-ok="true"`,
      );
    }
    if (slide.tableEditabilityIssues.length > 4) {
      pushIssue(warnings, 'pptx.table-rasterized', `${label} has additional rasterized HTML tables`, `${slide.tableEditabilityIssues.length - 4} more`);
    }
    for (const issue of slide.tablePreviewIssues.slice(0, 4)) {
      pushIssue(
        warnings,
        'pptx.table-preview-skip',
        `${label} has a native table that preview-safe export may rasterize`,
        `${issue.table}: ${issue.detail}; add data-pptx-preview-native="true" when table editability matters`,
      );
    }
    if (slide.tablePreviewIssues.length > 4) {
      pushIssue(warnings, 'pptx.table-preview-skip', `${label} has additional preview-skipped native tables`, `${slide.tablePreviewIssues.length - 4} more`);
    }
    for (const issue of slide.chartPreviewIssues.slice(0, 4)) {
      pushIssue(
        warnings,
        'pptx.chart-preview-skip',
        `${label} has a native chart that preview-safe export will rasterize`,
        `${issue.chart}: ${issue.detail}; add data-pptx-preview-native="true" when chart editability matters`,
      );
    }
    if (slide.chartPreviewIssues.length > 4) {
      pushIssue(warnings, 'pptx.chart-preview-skip', `${label} has additional preview-skipped native charts`, `${slide.chartPreviewIssues.length - 4} more`);
    }
    for (const collision of slide.collisions.slice(0, 6)) {
      pushIssue(
        warnings,
        'layout.collision',
        `${label} has possible overlapping text boxes`,
        `"${collision.a}" overlaps "${collision.b}"`,
      );
    }
    if (slide.collisions.length > 6) {
      pushIssue(warnings, 'layout.collision', `${label} has additional possible text collisions`, `${slide.collisions.length - 6} more`);
    }
  }

  for (const table of reportData.tableIssues) {
    pushIssue(errors, 'pptx.table', 'data-pptx-native="table" must be on a real <table>', table.text || table.className || table.tag);
  }

  for (const chart of reportData.chartIssues) {
    pushIssue(errors, 'pptx.chart', 'Native chart contract failed', chart.reason);
  }

  for (const duplicate of reportData.duplicateIdIssues) {
    pushIssue(
      errors,
      'deck.id-duplicate',
      `Semantic object id "${duplicate.id}" is duplicated`,
      `${duplicate.first} and ${duplicate.duplicate}`,
    );
  }

  if (reportData.nativeTextTotal < reportData.slideCount) {
    pushIssue(warnings, 'pptx.native-low', 'Native text object count is suspiciously low', `${reportData.nativeTextTotal} text objects for ${reportData.slideCount} slides`);
  }
  if (reportData.nativeAllTotal < reportData.slideCount * 2) {
    pushIssue(warnings, 'pptx.native-low', 'Native object count is suspiciously low', `${reportData.nativeAllTotal} native objects for ${reportData.slideCount} slides`);
  }

  if (opts.strict) {
    const blockers = new Set(['layout.overflow', 'layout.visible-overflow', 'layout.child-overflow',
      'layout.svg-overflow', 'layout.chart-label', 'layout.collision']);
    errors.push(...warnings.filter((issue) => blockers.has(issue.code)));
    report(inputPath, reportData, errors, warnings.filter((issue) => !blockers.has(issue.code)));
  } else {
    report(inputPath, reportData, errors, warnings);
  }
  process.exit(errors.length ? 1 : 0);
}

function report(inputPath, reportData, errors, warnings) {
  console.log('HTML deck QA');
  console.log(`Input: ${inputPath}`);
  if (reportData) {
    console.log(`Slides: ${reportData.slideCount}`);
    console.log(`Native candidates: ${reportData.nativeAllTotal} total, ${reportData.nativeTextTotal} text`);
    console.log(`Editability: ${reportData.requiredTotal} required, ${reportData.preferredTotal} preferred, ${reportData.visualTotal} visual`);
    if (reportData.screenshotDir) console.log(`Full-render screenshots: ${reportData.screenshotDir}`);
    if (reportData.pdfScreenshotDir) console.log(`PDF-export screenshots: ${reportData.pdfScreenshotDir}`);
  }

  if (errors.length) {
    console.log('\nErrors');
    for (const error of errors) console.log(`- ${formatIssue(error)}`);
  }

  if (warnings.length) {
    console.log('\nWarnings');
    for (const warning of warnings) console.log(`- ${formatIssue(warning)}`);
  }

  if (!errors.length && !warnings.length) {
    console.log('\nPassed with no warnings.');
  } else if (!errors.length) {
    console.log('\nPassed with warnings.');
  } else {
    console.log('\nFailed.');
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
