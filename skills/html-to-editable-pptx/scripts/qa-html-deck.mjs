#!/usr/bin/env node
import { access, readFile } from 'node:fs/promises';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const DEFAULTS = {
  selector: '[data-pptx-slide]',
  width: 1280,
  height: 720,
  maxWords: 130,
  minContainerInset: 16,
  screenshotDir: '',
};

function usage(message = '') {
  if (message) console.error(`\n${message}\n`);
  console.error(`Usage:
  node scripts/qa-html-deck.mjs <input.html> [options]

Options:
  --selector="[data-pptx-slide]"  Slide selector. Default: [data-pptx-slide]
  --width=1280                    Expected slide width in CSS px
  --height=720                    Expected slide height in CSS px
  --max-words=130                 Warn when a slide exceeds this word count
  --min-container-inset=16         Warn when repeated card groups are too close to a parent panel edge
  --screenshots=dir               Save full-render slide screenshots to dir

Examples:
  node scripts/qa-html-deck.mjs examples/source-to-board-brief.html
  node scripts/qa-html-deck.mjs deck.html --max-words=160
  node scripts/qa-html-deck.mjs deck.html --screenshots=dist/full-render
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

    const [rawKey, rawValue = 'true'] = arg.slice(2).split('=');
    const key = rawKey.trim();
    const value = rawValue.trim();

    if (key === 'selector') opts.selector = value;
    else if (key === 'width') opts.width = Number(value);
    else if (key === 'height') opts.height = Number(value);
    else if (key === 'max-words') opts.maxWords = Number(value);
    else if (key === 'min-container-inset') opts.minContainerInset = Number(value);
    else if (key === 'screenshots') opts.screenshotDir = value;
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

async function inspectHtml(inputPath, opts) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height } });
    await page.goto(pathToFileURL(inputPath).href, { waitUntil: 'load' });
    await page.evaluate(async () => {
      if (document.fonts?.ready) await document.fonts.ready;
    });

    const reportData = await page.evaluate(({ selector, expectedWidth, expectedHeight, maxWords, minContainerInset }) => {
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
      const nativeTokens = (el) => String(el.getAttribute('data-pptx-native') || el.getAttribute('data-pptx-native-auto') || '')
        .trim()
        .toLowerCase()
        .split(/[\s,|]+/)
        .filter(Boolean);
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
      const slideReports = slides.map((slide, index) => {
        const rect = slide.getBoundingClientRect();
        const text = (slide.innerText || '').trim();
        const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
        const nativeText = slide.querySelectorAll('[data-pptx-native~="text"]').length;
        const nativeAll = slide.querySelectorAll('[data-pptx-native], [data-pptx-native-auto]').length;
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
        const tableAlignmentIssues = [];
        const tableEditabilityIssues = [];
        const tablePreviewIssues = [];

        const elements = Array.from(slide.querySelectorAll('*'));
        for (const el of elements) {
          const style = getComputedStyle(el);
          const hidden = style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0;
          if (hidden) continue;
          const tokens = nativeTokens(el);
          const textOnlyNative =
            tokens.includes('text') &&
            !tokens.includes('shape') &&
            !tokens.includes('raster') &&
            !tokens.includes('ignore') &&
            !tokens.includes('background-only') &&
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

          const directText = Array.from(el.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
          if (!directText) continue;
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
          const width = box.width;
          const height = box.height;
          const textValue = (el.textContent || '').trim().replace(/\s+/g, ' ');
          if (width >= 8 && height >= 8 && textValue) {
            textBoxes.push({
              element: el,
              tag: el.tagName.toLowerCase(),
              className: typeof el.className === 'string' ? el.className : '',
              text: textValue.slice(0, 80),
              left: box.left - slideBox.left,
              top: box.top - slideBox.top,
              right: box.right - slideBox.left,
              bottom: box.bottom - slideBox.top,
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

        for (const table of Array.from(slide.querySelectorAll('table[data-pptx-native~="table"]'))) {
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
          const editability = String(table.getAttribute('data-pptx-editability') || '').trim().toLowerCase();
          const tableMode = String(table.getAttribute('data-pptx-table-mode') || '').trim().toLowerCase();
          const previewNative = ['true', '1', 'yes'].includes(String(table.getAttribute('data-pptx-preview-native') || '').trim().toLowerCase()) ||
            String(table.getAttribute('data-pptx-preview-safe') || '').trim().toLowerCase() === 'native';
          const rasterOnly =
            tokens.includes('raster') ||
            tokens.includes('background-only') ||
            editability === 'background-only' ||
            tableMode === 'raster';
          if (rasterOnly) {
            tableEditabilityIssues.push({
              table: elementLabel(table),
              detail: 'HTML table is raster/background-only and will not be editable as a table in PPTX',
            });
          }
          if (tokens.includes('table') && !['boxy', 'raster'].includes(tableMode) && !previewNative) {
            tablePreviewIssues.push({
              table: elementLabel(table),
              detail: 'native table may be skipped under the default --preview-safe=true export',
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
            if (a.element.contains(b.element) || b.element.contains(a.element)) continue;
            const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
            const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
            const area = x * y;
            if (area <= 0) continue;
            const smaller = Math.max(1, Math.min(a.area, b.area));
            const ratio = area / smaller;
            if (area >= 72 && ratio >= 0.12) {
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
          tableAlignmentIssues,
          tableEditabilityIssues,
          tablePreviewIssues,
        };
      });

      for (const table of document.querySelectorAll('[data-pptx-native~="table"]')) {
        if (table.tagName.toLowerCase() !== 'table') {
          tableIssues.push({
            tag: table.tagName.toLowerCase(),
            className: typeof table.className === 'string' ? table.className : '',
            text: (table.textContent || '').trim().slice(0, 80),
          });
        }
      }

      for (const chart of document.querySelectorAll('[data-pptx-native~="chart"]')) {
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
        slideReports,
        tableIssues,
        chartIssues,
      };
    }, {
      selector: opts.selector,
      expectedWidth: opts.width,
      expectedHeight: opts.height,
      maxWords: opts.maxWords,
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

  for (const slide of reportData.slideReports) {
    const label = slide.ariaLabel ? `slide ${slide.index} "${slide.ariaLabel}"` : `slide ${slide.index}`;
    if (slide.width !== opts.width || slide.height !== opts.height) {
      pushIssue(errors, 'slides.size', `${label} is not ${opts.width}x${opts.height}`, `${slide.width}x${slide.height}`);
    }
    if (slide.empty) pushIssue(errors, 'slides.empty', `${label} is empty`);
    if (!slide.decorative && slide.nativeText < 1) {
      pushIssue(errors, 'pptx.native-text', `${label} has no native text element`);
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

  if (reportData.nativeTextTotal < reportData.slideCount) {
    pushIssue(warnings, 'pptx.native-low', 'Native text object count is suspiciously low', `${reportData.nativeTextTotal} text objects for ${reportData.slideCount} slides`);
  }
  if (reportData.nativeAllTotal < reportData.slideCount * 2) {
    pushIssue(warnings, 'pptx.native-low', 'Native object count is suspiciously low', `${reportData.nativeAllTotal} native objects for ${reportData.slideCount} slides`);
  }

  report(inputPath, reportData, errors, warnings);
  process.exit(errors.length ? 1 : 0);
}

function report(inputPath, reportData, errors, warnings) {
  console.log('HTML deck QA');
  console.log(`Input: ${inputPath}`);
  if (reportData) {
    console.log(`Slides: ${reportData.slideCount}`);
    console.log(`Native objects: ${reportData.nativeAllTotal} total, ${reportData.nativeTextTotal} text`);
    if (reportData.screenshotDir) console.log(`Full-render screenshots: ${reportData.screenshotDir}`);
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
