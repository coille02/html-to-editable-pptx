#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseDeviceScaleFactor } from './browser-options.mjs';
import { harvestHtmlDeckForTarget } from './export-html-editable-deck.mjs';
import { splitOption } from './deck-page.mjs';

const DEFAULT_SELECTOR = 'section.slide, [data-pptx-slide], body > .reveal > .slides > section';
const DEFAULT_VIEWPORT = { width: 1280, height: 720 };
const DEFAULT_SLIDES_PAGE = { widthPt: 720, heightPt: 405 };
const GOOGLE_SLIDES_MIME = 'application/vnd.google-apps.presentation';
const VALID_OBJECT_ID = /^[A-Za-z0-9_][A-Za-z0-9_\-:]{4,49}$/;

function usage(message = '') {
  if (message) console.error(`\n${message}\n`);
  console.error(`Usage:
  node scripts/export-html-google-slides-plan.mjs <input.html> <out-dir> [options]

Options:
  --profile=google-slides-native   Direct native Slides plan. Default: google-slides-native
  --theme=keep|light|dark          Default: keep
  --native=annotated|auto-text     Default: annotated
  --fallback=balanced|strict|editable
                                    Default: balanced
  --table-mode=auto|native|boxy|raster
                                    Default: boxy
  --text-mode=box|lines            Default: box
  --font-policy=google-safe|source Default: google-safe
  --allow-linked-sheets-charts=true|false
                                    Require true plus explicit chart source attributes. Default: false
  --page-width-pt=720               Target Slides page width in points. Set with --page-height-pt
  --page-height-pt=405              Target Slides page height in points. Set with --page-width-pt
  --device-scale-factor=1|2|3      PNG pixels per CSS pixel. Default: 1
  --title="Deck title"             Default: input filename
  --selector="CSS"                 Default: ${DEFAULT_SELECTOR}
  --max-requests=40                Maximum raw Slides requests per planned batch

This command writes connector-ready Google Slides batchUpdate requests and local
PNG assets. It does not create, upload, import, or emit a PPTX.
`);
  process.exit(message ? 1 : 0);
}

function parseArgs(argv) {
  const positional = [];
  const opts = {
    profile: 'google-slides-native',
    theme: 'keep',
    native: 'annotated',
    fallback: 'balanced',
    tableMode: 'boxy',
    textMode: 'box',
    fontPolicy: 'google-safe',
    allowLinkedSheetsCharts: false,
    pageWidthPt: null,
    pageHeightPt: null,
    title: '',
    selector: DEFAULT_SELECTOR,
    width: DEFAULT_VIEWPORT.width,
    height: DEFAULT_VIEWPORT.height,
    maxRequests: 40,
  };
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') usage();
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const [key, rawValue] = splitOption(arg);
    if (key === 'profile') opts.profile = rawValue;
    else if (key === 'theme') opts.theme = rawValue;
    else if (key === 'native') opts.native = rawValue;
    else if (key === 'fallback') opts.fallback = rawValue;
    else if (key === 'table-mode') opts.tableMode = rawValue;
    else if (key === 'text-mode') opts.textMode = rawValue;
    else if (key === 'font-policy') opts.fontPolicy = rawValue;
    else if (key === 'allow-linked-sheets-charts') {
      if (!['true', 'false'].includes(rawValue)) usage('--allow-linked-sheets-charts must be true or false.');
      opts.allowLinkedSheetsCharts = rawValue === 'true';
    }
    else if (key === 'page-width-pt') opts.pageWidthPt = Number(rawValue);
    else if (key === 'page-height-pt') opts.pageHeightPt = Number(rawValue);
    else if (key === 'device-scale-factor') opts.deviceScaleFactor = parseDeviceScaleFactor(rawValue, usage);
    else if (key === 'title') opts.title = rawValue;
    else if (key === 'selector') opts.selector = rawValue;
    else if (key === 'max-requests') opts.maxRequests = Number(rawValue);
    else usage(`Unknown option: --${key}`);
  }
  if (positional.length < 2) usage('Missing <input.html> or <out-dir>.');
  if (opts.profile !== 'google-slides-native') usage('--profile must be google-slides-native.');
  if (!['keep', 'light', 'dark'].includes(opts.theme)) usage('--theme must be keep, light, or dark.');
  if (!['annotated', 'auto-text'].includes(opts.native)) usage('--native must be annotated or auto-text.');
  if (!['balanced', 'strict', 'editable'].includes(opts.fallback)) usage('--fallback must be balanced, strict, or editable.');
  if (!['auto', 'native', 'boxy', 'raster'].includes(opts.tableMode)) usage('--table-mode must be auto, native, boxy, or raster.');
  if (!['box', 'lines'].includes(opts.textMode)) usage('--text-mode must be box or lines.');
  if (!['google-safe', 'source'].includes(opts.fontPolicy)) usage('--font-policy must be google-safe or source.');
  try {
    validateMaxRequests(opts.maxRequests);
    resolveSlidesPage(opts);
  } catch (error) {
    usage(error instanceof Error ? error.message : String(error));
  }
  return {
    ...opts,
    inputHtml: path.resolve(positional[0]),
    outDir: path.resolve(positional[1]),
  };
}

function safeBaseName(filePath) {
  return path.basename(filePath, path.extname(filePath))
    .replace(/[^a-z0-9\uac00-\ud7a3_-]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'slides';
}

function round(value, places = 3) {
  const factor = 10 ** places;
  return Math.round(Number(value) * factor) / factor;
}

function resolveSlidesPage(opts = {}) {
  const hasWidth = opts.pageWidthPt !== null && opts.pageWidthPt !== undefined;
  const hasHeight = opts.pageHeightPt !== null && opts.pageHeightPt !== undefined;
  if (hasWidth !== hasHeight) {
    throw new Error('--page-width-pt and --page-height-pt must be provided together.');
  }
  const widthPt = Number(hasWidth ? opts.pageWidthPt : DEFAULT_SLIDES_PAGE.widthPt);
  const heightPt = Number(hasHeight ? opts.pageHeightPt : DEFAULT_SLIDES_PAGE.heightPt);
  if (![widthPt, heightPt].every((value) => Number.isFinite(value) && value > 0)) {
    throw new Error('--page-width-pt and --page-height-pt must be finite positive numbers.');
  }
  const viewportWidth = Number(opts.width ?? DEFAULT_VIEWPORT.width);
  const viewportHeight = Number(opts.height ?? DEFAULT_VIEWPORT.height);
  if (![viewportWidth, viewportHeight].every((value) => Number.isFinite(value) && value > 0)) {
    throw new Error('The canonical HTML viewport must have finite positive width and height.');
  }
  const pageAspect = widthPt / heightPt;
  const viewportAspect = viewportWidth / viewportHeight;
  const relativeAspectDelta = Math.abs(pageAspect - viewportAspect) / viewportAspect;
  if (relativeAspectDelta > 0.000001) {
    throw new Error('--page-width-pt and --page-height-pt must match the canonical HTML viewport aspect ratio; redesign or letterbox instead of stretching.');
  }
  return { widthPt: round(widthPt), heightPt: round(heightPt) };
}

function hash8(value) {
  return createHash('sha1').update(String(value)).digest('hex').slice(0, 8);
}

function makeObjectId(prefix, raw, used) {
  const ascii = String(raw || '')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9_\-:]+/g, '_')
    .replace(/^([^A-Za-z0-9_])/, '_$1')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '') || prefix;
  const base = `g_${prefix}_${ascii}`;
  let id = `${base.slice(0, 40)}_${hash8(`${prefix}:${raw}`)}`.slice(0, 50);
  if (id.length < 5) id = `${id}_${hash8(raw)}`.slice(0, 5);
  let ordinal = 2;
  while (used.has(id)) {
    const suffix = `_${ordinal}`;
    id = `${base.slice(0, 50 - suffix.length)}${suffix}`;
    ordinal += 1;
  }
  if (!VALID_OBJECT_ID.test(id)) throw new Error(`Could not create a valid Google Slides object id for ${raw}.`);
  used.add(id);
  return id;
}

function dimension(magnitude) {
  return { magnitude: round(Math.max(0, Number(magnitude) || 0), 3), unit: 'PT' };
}

function normalizedBox(boxPx, viewport) {
  return {
    x: round(Number(boxPx?.x || 0) / viewport.width, 6),
    y: round(Number(boxPx?.y || 0) / viewport.height, 6),
    w: round(Number(boxPx?.w || 0) / viewport.width, 6),
    h: round(Number(boxPx?.h || 0) / viewport.height, 6),
  };
}

function boxToPt(boxPx, viewport, page = DEFAULT_SLIDES_PAGE) {
  return {
    x: round(Number(boxPx?.x || 0) * page.widthPt / viewport.width),
    y: round(Number(boxPx?.y || 0) * page.heightPt / viewport.height),
    w: round(Number(boxPx?.w || 0) * page.widthPt / viewport.width),
    h: round(Number(boxPx?.h || 0) * page.heightPt / viewport.height),
  };
}

function elementProperties(slideObjectId, box, { allowZeroSize = false } = {}) {
  const minimum = allowZeroSize ? 0 : 0.01;
  return {
    pageObjectId: slideObjectId,
    size: {
      width: dimension(Math.max(minimum, box.w)),
      height: dimension(Math.max(minimum, box.h)),
    },
    transform: {
      scaleX: 1,
      scaleY: 1,
      translateX: round(box.x),
      translateY: round(box.y),
      unit: 'PT',
      shearX: 0,
      shearY: 0,
    },
  };
}

function normalizeHex(value, fallback = '000000') {
  const hex = String(value || '').replace(/^#/, '').slice(0, 6);
  return /^[0-9a-f]{6}$/i.test(hex) ? hex.toUpperCase() : fallback;
}

function rgbColor(value, fallback = '000000') {
  const hex = normalizeHex(value, fallback);
  return {
    red: round(parseInt(hex.slice(0, 2), 16) / 255, 6),
    green: round(parseInt(hex.slice(2, 4), 16) / 255, 6),
    blue: round(parseInt(hex.slice(4, 6), 16) / 255, 6),
  };
}

function solidFill(color, alpha = 1) {
  return {
    color: { rgbColor: rgbColor(color) },
    alpha: round(Math.max(0, Math.min(1, Number(alpha ?? 1))), 4),
  };
}

function effectiveAlpha(alpha = 1, opacity = 1) {
  return Math.max(0, Math.min(1, Number(alpha ?? 1) * Number(opacity ?? 1)));
}

function targetScale(viewport, page = DEFAULT_SLIDES_PAGE) {
  return page.heightPt / (viewport.height * 0.75);
}

function fontFamilyFor(source, policy) {
  const family = String(source || 'Arial').trim() || 'Arial';
  if (policy === 'source') return family;
  const koreanSafe = new Map([
    ['pretendard', 'Noto Sans KR'],
    ['apple sd gothic neo', 'Noto Sans KR'],
    ['malgun gothic', 'Noto Sans KR'],
    ['맑은 고딕', 'Noto Sans KR'],
    ['nanumgothic', 'Noto Sans KR'],
    ['noto sans cjk kr', 'Noto Sans KR'],
    ['aptos', 'Arial'],
    ['calibri', 'Arial'],
  ]);
  return koreanSafe.get(family.toLowerCase()) || family;
}

function textAlign(style = {}) {
  const explicit = String(style.pptxAlign || '').toLowerCase();
  if (['center', 'right', 'justify', 'left'].includes(explicit)) return explicit;
  const display = String(style.display || '');
  const flexDirection = String(style.flexDirection || 'row');
  if (display.includes('flex')) {
    const mainAxis = flexDirection.includes('column') ? style.alignItems : style.justifyContent;
    if (String(mainAxis || '').includes('center')) return 'center';
    if (/end|right/.test(String(mainAxis || ''))) return 'right';
  }
  if (display.includes('grid')) {
    const inlineAxis = `${style.justifyItems || ''} ${style.placeItems || ''}`;
    if (inlineAxis.includes('center')) return 'center';
    if (/end|right/.test(inlineAxis)) return 'right';
  }
  return ['center', 'right', 'justify'].includes(String(style.textAlign || '').toLowerCase())
    ? String(style.textAlign).toLowerCase()
    : 'left';
}

function paragraphAlignment(style = {}) {
  return { left: 'START', center: 'CENTER', right: 'END', justify: 'JUSTIFIED' }[textAlign(style)] || 'START';
}

function verticalAlignment(style = {}) {
  const explicit = String(style.pptxValign || '').toLowerCase();
  if (['mid', 'middle', 'center'].includes(explicit)) return 'MIDDLE';
  if (explicit === 'bottom') return 'BOTTOM';
  const display = String(style.display || '');
  const flexDirection = String(style.flexDirection || 'row');
  if (display.includes('flex')) {
    const crossAxis = flexDirection.includes('column') ? style.justifyContent : style.alignItems;
    if (String(crossAxis || '').includes('center')) return 'MIDDLE';
    if (/end|bottom/.test(String(crossAxis || ''))) return 'BOTTOM';
  }
  if (display.includes('grid')) {
    const blockAxis = `${style.alignItems || ''} ${style.alignContent || ''} ${style.placeItems || ''}`;
    if (blockAxis.includes('center')) return 'MIDDLE';
    if (/end|bottom/.test(blockAxis)) return 'BOTTOM';
  }
  return 'TOP';
}

function textInsets(style = {}, scale = 1) {
  if (style.marginExplicit && Number.isFinite(Number(style.marginPt))) {
    const margin = Math.max(0, Number(style.marginPt) * scale);
    return { top: margin, right: margin, bottom: margin, left: margin };
  }
  const padding = style.padding || {};
  return {
    top: Math.max(0, Number(padding.topPt || 0) * scale),
    right: Math.max(0, Number(padding.rightPt || 0) * scale),
    bottom: Math.max(0, Number(padding.bottomPt || 0) * scale),
    left: Math.max(0, Number(padding.leftPt || 0) * scale),
  };
}

function insetBox(box, insets) {
  return {
    x: round(box.x + insets.left),
    y: round(box.y + insets.top),
    w: round(Math.max(0.01, box.w - insets.left - insets.right)),
    h: round(Math.max(0.01, box.h - insets.top - insets.bottom)),
  };
}

function shapeType(entry) {
  const hint = String(entry.shape || entry.role || '').toLowerCase();
  if (['ellipse', 'circle'].includes(hint)) return 'ELLIPSE';
  if (hint === 'arc') return 'ARC';
  if ((entry.style?.radiusIn || 0) > 0.03) return 'ROUND_RECTANGLE';
  return 'RECTANGLE';
}

function shapeFillProperties(style = {}, scale = 1) {
  const fillAlpha = effectiveAlpha(style.backgroundAlpha ?? 0, style.opacity ?? 1);
  const background = style.background && fillAlpha > 0.001
    ? { solidFill: solidFill(style.background, fillAlpha) }
    : { propertyState: 'NOT_RENDERED' };
  const borderAlpha = effectiveAlpha(style.borderAlpha ?? 0, style.opacity ?? 1);
  const hasOutline = style.borderColor && Number(style.borderWidthPt || 0) > 0 && borderAlpha > 0.001;
  const outline = hasOutline
    ? {
        outlineFill: { solidFill: solidFill(style.borderColor, borderAlpha) },
        weight: dimension(Math.max(0.25, Number(style.borderWidthPt || 0) * scale)),
        dashStyle: 'SOLID',
      }
    : { propertyState: 'NOT_RENDERED' };
  return { shapeBackgroundFill: background, outline };
}

function textRequests(entry, context, rawSuffix = '') {
  const { slideObjectId, viewport, page, fontPolicy, usedIds, warnings } = context;
  const rawBox = boxToPt(entry.box?.px, viewport, page);
  const scale = targetScale(viewport, page);
  const insets = textInsets(entry.style, scale);
  const box = Object.values(insets).some((value) => value > 0.01) ? insetBox(rawBox, insets) : rawBox;
  const objectId = makeObjectId('txt', `${slideObjectId}:${entry.objectId}:${entry.partId}:${rawSuffix}`, usedIds);
  const requests = [
    {
      createShape: {
        objectId,
        shapeType: 'TEXT_BOX',
        elementProperties: elementProperties(slideObjectId, box),
      },
    },
    {
      updateShapeProperties: {
        objectId,
        shapeProperties: {
          shapeBackgroundFill: { propertyState: 'NOT_RENDERED' },
          outline: { propertyState: 'NOT_RENDERED' },
          contentAlignment: verticalAlignment(entry.style),
        },
        fields: 'shapeBackgroundFill,outline,contentAlignment',
      },
    },
  ];
  const text = String(entry.text || '').replace(/\u00a0/g, ' ').trim();
  if (text) {
    requests.push({ insertText: { objectId, insertionIndex: 0, text } });
    const style = entry.style || {};
    const scaledFontSize = Math.max(1, Number(style.fontSizePt || 18) * scale);
    const textStyle = {
      fontFamily: fontFamilyFor(style.fontFace, fontPolicy),
      fontSize: dimension(scaledFontSize),
      foregroundColor: { opaqueColor: { rgbColor: rgbColor(style.color, '000000') } },
      bold: !!style.bold,
      italic: !!style.italic,
      underline: !!style.underline,
    };
    if (entry.href) textStyle.link = { url: entry.href };
    requests.push({
      updateTextStyle: {
        objectId,
        textRange: { type: 'ALL' },
        style: textStyle,
        fields: `fontFamily,fontSize,foregroundColor,bold,italic,underline${entry.href ? ',link' : ''}`,
      },
    });
    const paragraphStyle = { alignment: paragraphAlignment(style) };
    const paragraphFields = ['alignment'];
    if (Number(style.lineHeightPt) > 0 && Number(style.fontSizePt) > 0) {
      paragraphStyle.lineSpacing = round(Number(style.lineHeightPt) / Number(style.fontSizePt) * 100, 2);
      paragraphFields.push('lineSpacing');
    }
    requests.push({
      updateParagraphStyle: {
        objectId,
        textRange: { type: 'ALL' },
        style: paragraphStyle,
        fields: paragraphFields.join(','),
      },
    });
    if (entry.tag === 'li' || entry.role === 'bullet') {
      requests.push({
        createParagraphBullets: {
          objectId,
          textRange: { type: 'ALL' },
          bulletPreset: 'BULLET_DISC_CIRCLE_SQUARE',
        },
      });
    }
    if (Math.abs(Number(style.letterSpacingPt || 0)) > 0.05) {
      warnings.push(`Slides text ${entry.objectId} cannot reproduce CSS letter spacing; verify the fresh thumbnail.`);
    }
    if (effectiveAlpha(style.colorAlpha ?? 1, style.opacity ?? 1) < 0.999) {
      warnings.push(`Slides text ${entry.objectId} uses translucent text; the direct native plan uses an opaque text color.`);
    }
    if (fontFamilyFor(style.fontFace, fontPolicy) !== String(style.fontFace || '')) {
      warnings.push(`Mapped font ${style.fontFace || 'unknown'} to ${fontFamilyFor(style.fontFace, fontPolicy)} for Slides availability; verify Korean wrapping.`);
    }
  }
  return { requests, apiObjectIds: [objectId], nativeTypes: ['text'], box, normalizedBox: normalizedBox(entry.box?.px, viewport) };
}

function lineRequests(entry, context) {
  const { slideObjectId, viewport, page, usedIds } = context;
  const sourceBox = boxToPt(entry.box?.px, viewport, page);
  const horizontal = sourceBox.h <= Math.max(2.5, sourceBox.w * 0.02);
  const vertical = sourceBox.w <= Math.max(2.5, sourceBox.h * 0.02);
  const lineBox = { ...sourceBox };
  if (horizontal) {
    lineBox.y += sourceBox.h / 2;
    lineBox.h = 0;
  } else if (vertical) {
    lineBox.x += sourceBox.w / 2;
    lineBox.w = 0;
  }
  const objectId = makeObjectId('line', `${slideObjectId}:${entry.objectId}:${entry.partId}`, usedIds);
  const style = entry.style || {};
  const color = style.borderColor || style.background || 'D9D9D9';
  const alpha = style.borderColor
    ? effectiveAlpha(style.borderAlpha ?? 1, style.opacity ?? 1)
    : effectiveAlpha(style.backgroundAlpha ?? 1, style.opacity ?? 1);
  const scale = targetScale(viewport, page);
  const width = Number(style.borderWidthPt || 0) > 0
    ? Number(style.borderWidthPt) * scale
    : Math.max(0.5, (horizontal ? sourceBox.h : vertical ? sourceBox.w : 1));
  return {
    requests: [
      {
        createLine: {
          objectId,
          category: 'STRAIGHT',
          elementProperties: elementProperties(slideObjectId, lineBox, { allowZeroSize: true }),
        },
      },
      {
        updateLineProperties: {
          objectId,
          lineProperties: {
            lineFill: { solidFill: solidFill(color, alpha) },
            weight: dimension(Math.max(0.25, Math.min(12, width))),
            dashStyle: style.dashStyle === 'dash' ? 'DASH' : 'SOLID',
          },
          fields: 'lineFill,weight,dashStyle',
        },
      },
    ],
    apiObjectIds: [objectId],
    nativeTypes: ['line'],
    box: lineBox,
    normalizedBox: normalizedBox(entry.box?.px, viewport),
  };
}

function shapeRequests(entry, context, rawSuffix = '') {
  if (String(entry.shape || '').toLowerCase() === 'line') return lineRequests(entry, context);
  const { slideObjectId, viewport, page, usedIds, warnings } = context;
  const box = boxToPt(entry.box?.px, viewport, page);
  const scale = targetScale(viewport, page);
  const objectId = makeObjectId('shape', `${slideObjectId}:${entry.objectId}:${entry.partId}:${rawSuffix}`, usedIds);
  const requests = [
    {
      createShape: {
        objectId,
        shapeType: shapeType(entry),
        elementProperties: elementProperties(slideObjectId, box),
      },
    },
    {
      updateShapeProperties: {
        objectId,
        shapeProperties: shapeFillProperties(entry.style, scale),
        fields: 'shapeBackgroundFill,outline',
      },
    },
  ];
  if (entry.style?.boxShadow && entry.style.boxShadow !== 'none') {
    warnings.push(`Slides shape ${entry.objectId} was forced native even though Slides cannot reproduce its CSS box-shadow; treat a thumbnail mismatch as failure or reclassify the shape as a fidelity fallback.`);
  }
  return { requests, apiObjectIds: [objectId], nativeTypes: ['shape'], box, normalizedBox: normalizedBox(entry.box?.px, viewport) };
}

function imageRequests(entry, context) {
  const { slideObjectId, viewport, page, usedIds } = context;
  const assetPath = entry.targetAsset || entry.src;
  if (!assetPath) return { requests: [], apiObjectIds: [], nativeTypes: [], reason: 'image asset unavailable' };
  const box = boxToPt(entry.box?.px, viewport, page);
  const objectId = makeObjectId('image', `${slideObjectId}:${entry.objectId}:${entry.partId}`, usedIds);
  return {
    requests: [
      {
        createImage: {
          objectId,
          url: assetPath,
          elementProperties: elementProperties(slideObjectId, box),
        },
      },
    ],
    apiObjectIds: [objectId],
    nativeTypes: ['image'],
    imageUris: assetPath,
    assetPath,
    box,
    normalizedBox: normalizedBox(entry.box?.px, viewport),
  };
}

function rasterImageRequests(entry, context, role = 'raster-fallback') {
  const { slideObjectId, viewport, page, usedIds } = context;
  const assetPath = entry.targetAsset;
  if (!assetPath) return { requests: [], apiObjectIds: [], visualApiObjectIds: [], nativeTypes: [], rasterFallback: true, reason: `${role} asset unavailable` };
  const box = boxToPt(entry.box?.px, viewport, page);
  const objectId = makeObjectId('raster', `${slideObjectId}:${entry.objectId}:${entry.partId}:${role}`, usedIds);
  return {
    requests: [{
      createImage: {
        objectId,
        url: assetPath,
        elementProperties: elementProperties(slideObjectId, box),
      },
    }],
    apiObjectIds: [],
    visualApiObjectIds: [objectId],
    nativeTypes: [],
    rasterFallback: true,
    imageUris: assetPath,
    assetPath,
    assetRole: role,
    box,
    normalizedBox: normalizedBox(entry.box?.px, viewport),
    reason: 'Direct Slides cannot create a data-editable chart without a Google Sheets chart; preserved as an isolated canonical raster region.',
  };
}

function tableCellStyle(entry, cell) {
  const rowCell = entry.table?.rows?.[cell.row]?.[cell.col];
  const options = rowCell?.options || {};
  const fill = options.fill || {};
  const style = { ...(cell.style || {}) };
  if (fill.color) {
    style.background = fill.color;
    style.backgroundAlpha = 1 - (Number(fill.transparency || 0) / 100);
  }
  if (options.color) style.color = options.color;
  if (options.fontFace) style.fontFace = options.fontFace;
  if (Number(options.fontSize) > 0) style.fontSizePt = options.fontSize;
  if (typeof options.bold === 'boolean') style.bold = options.bold;
  if (typeof options.italic === 'boolean') style.italic = options.italic;
  if (typeof options.underline === 'boolean') style.underline = options.underline;
  if (options.align) style.pptxAlign = options.align;
  if (options.valign) style.pptxValign = options.valign;
  if (Array.isArray(options.margin)) {
    const [top, right, bottom, left] = options.margin.map((value) => Number(value) || 0);
    style.marginExplicit = false;
    style.padding = { topPt: top, rightPt: right, bottomPt: bottom, leftPt: left };
  }
  if (Array.isArray(options.border) && options.border[0]) {
    style.borderColor = options.border[0].color;
    style.borderWidthPt = options.border[0].pt;
    style.borderAlpha = 1;
    style.borderSides = options.border.map((border) => ({
      type: border?.type || 'solid',
      pt: Number(border?.pt || 0),
      color: border?.color,
      transparency: Number(border?.transparency || 0),
    }));
  }
  return style;
}

function boxyTableRequests(entry, context) {
  const requests = [];
  const apiObjectIds = [];
  const cells = Array.isArray(entry.table?.cells) ? entry.table.cells : [];
  for (const cell of cells) {
    const style = tableCellStyle(entry, cell);
    const synthesized = {
      ...entry,
      objectId: `${entry.objectId}-r${cell.row + 1}c${cell.col + 1}`,
      partId: `cell-${cell.row + 1}-${cell.col + 1}`,
      box: cell.box,
      style: { ...style, radiusIn: 0, borderWidthPt: 0 },
      shape: 'rect',
      tag: cell.tag || 'td',
      text: cell.text,
      role: 'table-cell',
    };
    const shape = shapeRequests(synthesized, context, 'cell-bg');
    requests.push(...shape.requests);
    apiObjectIds.push(...shape.apiObjectIds);
    const sides = Array.isArray(style.borderSides) ? style.borderSides : [];
    const boxPx = cell.box?.px || {};
    const sideBoxes = [
      { name: 'top', px: { x: boxPx.x, y: boxPx.y, w: boxPx.w, h: 0 } },
      { name: 'right', px: { x: Number(boxPx.x) + Number(boxPx.w), y: boxPx.y, w: 0, h: boxPx.h } },
      { name: 'bottom', px: { x: boxPx.x, y: Number(boxPx.y) + Number(boxPx.h), w: boxPx.w, h: 0 } },
      { name: 'left', px: { x: boxPx.x, y: boxPx.y, w: 0, h: boxPx.h } },
    ];
    sides.slice(0, 4).forEach((side, sideIndex) => {
      if (!side || side.type === 'none' || !side.color || !(Number(side.pt) > 0)) return;
      const borderEntry = {
        ...synthesized,
        objectId: `${synthesized.objectId}-${sideBoxes[sideIndex].name}`,
        partId: `cell-${cell.row + 1}-${cell.col + 1}-border-${sideBoxes[sideIndex].name}`,
        box: { px: sideBoxes[sideIndex].px },
        style: {
          borderColor: side.color,
          borderWidthPt: Number(side.pt),
          borderAlpha: 1 - (Number(side.transparency || 0) / 100),
          opacity: 1,
          dashStyle: side.type === 'dash' ? 'dash' : 'solid',
        },
        shape: 'line',
      };
      const border = lineRequests(borderEntry, context);
      requests.push(...border.requests);
      apiObjectIds.push(...border.apiObjectIds);
    });
    if (String(cell.text || '').trim()) {
      const text = textRequests(synthesized, context, 'cell-text');
      requests.push(...text.requests);
      apiObjectIds.push(...text.apiObjectIds);
    }
  }
  return {
    requests,
    apiObjectIds,
    nativeTypes: ['table-boxy'],
    box: boxToPt(entry.box?.px, context.viewport, context.page),
    normalizedBox: normalizedBox(entry.box?.px, context.viewport),
    reason: 'boxy native cells preserve Chromium cell geometry',
  };
}

function cellLocation(cell) {
  return { rowIndex: Number(cell.row), columnIndex: Number(cell.col) };
}

function tableRange(cell) {
  return {
    location: cellLocation(cell),
    rowSpan: Number(cell.rowSpan || 1),
    columnSpan: Number(cell.colSpan || 1),
  };
}

function nativeTableRequests(entry, context) {
  const { slideObjectId, viewport, page, usedIds, fontPolicy, warnings } = context;
  const cells = Array.isArray(entry.table?.cells) ? entry.table.cells : [];
  if (!cells.length) return { requests: [], apiObjectIds: [], nativeTypes: [], reason: 'table cells unavailable' };
  const rowCount = Math.max(...cells.map((cell) => Number(cell.row) + Number(cell.rowSpan || 1)));
  const columnCount = Math.max(...cells.map((cell) => Number(cell.col) + Number(cell.colSpan || 1)));
  const box = boxToPt(entry.box?.px, viewport, page);
  const objectId = makeObjectId('table', `${slideObjectId}:${entry.objectId}`, usedIds);
  const requests = [
    {
      createTable: {
        objectId,
        rows: rowCount,
        columns: columnCount,
        elementProperties: elementProperties(slideObjectId, box),
      },
    },
  ];
  for (const cell of cells.filter((candidate) => Number(candidate.rowSpan || 1) > 1 || Number(candidate.colSpan || 1) > 1)) {
    requests.push({ mergeTableCells: { objectId, tableRange: tableRange(cell) } });
  }
  const scale = targetScale(viewport, page);
  (entry.table?.colW || []).forEach((widthIn, index) => {
    const widthPt = Number(widthIn) * 72 * scale;
    if (widthPt < 32) warnings.push(`Native Slides table ${entry.objectId} column ${index + 1} is below the 32pt practical minimum; prefer boxy mode if it drifts.`);
    requests.push({
      updateTableColumnProperties: {
        objectId,
        columnIndices: [index],
        tableColumnProperties: { columnWidth: dimension(widthPt) },
        fields: 'columnWidth',
      },
    });
  });
  (entry.table?.rowH || []).forEach((heightIn, index) => {
    requests.push({
      updateTableRowProperties: {
        objectId,
        rowIndices: [index],
        tableRowProperties: { minRowHeight: dimension(Math.max(1, Number(heightIn) * 72 * scale)) },
        fields: 'minRowHeight',
      },
    });
  });
  for (const cell of cells) {
    const style = tableCellStyle(entry, cell);
    const location = cellLocation(cell);
    const text = String(cell.text || '').replace(/\u00a0/g, ' ').trim();
    if (text) {
      requests.push({ insertText: { objectId, cellLocation: location, insertionIndex: 0, text } });
    }
    const fillAlpha = effectiveAlpha(style.backgroundAlpha ?? 0, style.opacity ?? 1);
    requests.push({
      updateTableCellProperties: {
        objectId,
        tableRange: { location, rowSpan: 1, columnSpan: 1 },
        tableCellProperties: {
          tableCellBackgroundFill: style.background && fillAlpha > 0.001
            ? { solidFill: solidFill(style.background, fillAlpha) }
            : { propertyState: 'NOT_RENDERED' },
          contentAlignment: verticalAlignment(style),
        },
        fields: 'tableCellBackgroundFill,contentAlignment',
      },
    });
    if (text) {
      requests.push({
        updateTextStyle: {
          objectId,
          cellLocation: location,
          textRange: { type: 'ALL' },
          style: {
            fontFamily: fontFamilyFor(style.fontFace, fontPolicy),
            fontSize: dimension(Math.max(1, Number(style.fontSizePt || 11) * scale)),
            foregroundColor: { opaqueColor: { rgbColor: rgbColor(style.color, '000000') } },
            bold: !!style.bold,
            italic: !!style.italic,
            underline: !!style.underline,
          },
          fields: 'fontFamily,fontSize,foregroundColor,bold,italic,underline',
        },
      });
      requests.push({
        updateParagraphStyle: {
          objectId,
          cellLocation: location,
          textRange: { type: 'ALL' },
          style: { alignment: paragraphAlignment(style) },
          fields: 'alignment',
        },
      });
    }
    if (style.borderColor && Number(style.borderWidthPt || 0) > 0) {
      requests.push({
        updateTableBorderProperties: {
          objectId,
          tableRange: { location, rowSpan: 1, columnSpan: 1 },
          borderPosition: 'ALL',
          tableBorderProperties: {
            tableBorderFill: { solidFill: solidFill(style.borderColor, effectiveAlpha(style.borderAlpha ?? 1, style.opacity ?? 1)) },
            weight: dimension(Math.max(0.25, Number(style.borderWidthPt) * scale)),
            dashStyle: 'SOLID',
          },
          fields: 'tableBorderFill,weight,dashStyle',
        },
      });
    }
  }
  warnings.push(`Native Slides table ${entry.objectId} cannot set exact cell padding or shrink-to-fit; verify row growth and switch to boxy mode if fidelity fails.`);
  return {
    requests,
    apiObjectIds: [objectId],
    nativeTypes: ['table'],
    box,
    normalizedBox: normalizedBox(entry.box?.px, viewport),
  };
}

function tableRequests(entry, context) {
  if (entry.table?.mode === 'raster') return { requests: [], apiObjectIds: [], nativeTypes: [], reason: 'table-mode:raster' };
  if (entry.table?.mode === 'boxy') return boxyTableRequests(entry, context);
  const scale = targetScale(context.viewport, context.page);
  if ((entry.table?.colW || []).some((widthIn) => Number(widthIn) * 72 * scale < 32)) {
    context.warnings.push(`Slides table ${entry.objectId} has a column below the 32pt API minimum; resolved to editable boxy cells to preserve proportions.`);
    const result = boxyTableRequests(entry, context);
    result.reason = 'native Slides table column below 32pt; boxy cells preserve canonical proportions';
    return result;
  }
  return nativeTableRequests(entry, context);
}

function sheetsChartRequests(entry, context) {
  const source = entry.slidesLinkedChart;
  const rasterFallback = (reason) => {
    const result = rasterImageRequests(entry, context, 'chart-raster-fallback');
    result.reason = reason;
    return result;
  };
  if (!source) {
    return rasterFallback('Direct Slides cannot create a data-editable chart without an explicitly linked Google Sheets chart; preserved as an isolated canonical raster region.');
  }
  if (!context.allowLinkedSheetsCharts) {
    return rasterFallback('Linked Google Sheets chart source was declared, but --allow-linked-sheets-charts=true was not authorized; preserved as an isolated canonical raster region.');
  }
  if (!source.valid || !source.spreadsheetId || !Number.isInteger(source.chartId)) {
    return rasterFallback(`Invalid linked Google Sheets chart metadata: ${(source.reasons || []).join(', ') || 'unknown error'}.`);
  }
  if (source.linkingMode !== 'LINKED') {
    return rasterFallback('NOT_LINKED_IMAGE is not data-editable; use LINKED or keep the canonical isolated raster chart.');
  }
  const canonical = entry.chart;
  const canonicalSeriesValid = Array.isArray(canonical?.series)
    && canonical.series.length > 0
    && canonical.series.every((series) => Array.isArray(series?.values));
  if (!Array.isArray(canonical?.labels) || !canonical.labels.length || !canonicalSeriesValid) {
    return rasterFallback('Linked Sheets chart requires a valid canonical chart JSON with labels and series for fidelity comparison.');
  }
  const { slideObjectId, viewport, page, usedIds } = context;
  const box = boxToPt(entry.box?.px, viewport, page);
  const objectId = makeObjectId('sheetschart', `${slideObjectId}:${entry.objectId}:${entry.partId}`, usedIds);
  return {
    requests: [{
      createSheetsChart: {
        objectId,
        elementProperties: elementProperties(slideObjectId, box),
        spreadsheetId: source.spreadsheetId,
        chartId: source.chartId,
        linkingMode: 'LINKED',
      },
    }],
    apiObjectIds: [objectId],
    nativeTypes: ['sheets-chart'],
    editSurface: {
      application: 'google-sheets',
      mode: 'linked',
      spreadsheetId: source.spreadsheetId,
      chartId: source.chartId,
    },
    box,
    normalizedBox: normalizedBox(entry.box?.px, viewport),
    reason: 'Explicitly authorized linked Google Sheets chart.',
  };
}

function requestsForEntry(entry, context) {
  if (entry.type === 'text') return textRequests(entry, context);
  if (entry.type === 'shape') return shapeRequests(entry, context);
  if (entry.type === 'image') return imageRequests(entry, context);
  if (entry.type === 'table') return tableRequests(entry, context);
  if (entry.type === 'chart') return sheetsChartRequests(entry, context);
  return { requests: [], apiObjectIds: [], nativeTypes: [], reason: `unsupported entry type:${entry.type}` };
}

function isSemanticConnector(entry) {
  if (!(entry.type === 'shape' && String(entry.shape || '').toLowerCase() === 'line')) return false;
  const hint = `${entry.role || ''} ${entry.className || ''}`.toLowerCase();
  return /connector|(?:^|[\s_-])rail(?:$|[\s_-])|flow[\s_-]?line|timeline[\s_-]?line|link[\s_-]?line/.test(hint);
}

function validateMaxRequests(value) {
  if (!Number.isInteger(value) || value < 5 || value > 200) {
    throw new Error('--max-requests must be an integer from 5 to 200.');
  }
}

function makeBatches(units, maxRequests, slideIndex) {
  const batches = [];
  let pending = [];
  let pendingPhase = '';
  const flush = () => {
    if (!pending.length) return;
    batches.push({
      id: `s${String(slideIndex + 1).padStart(2, '0')}-batch-${String(batches.length + 1).padStart(2, '0')}`,
      phase: pendingPhase || 'native-objects',
      requests: pending,
    });
    pending = [];
    pendingPhase = '';
  };
  for (const unit of units) {
    if (!unit.requests?.length) continue;
    if (unit.imageUris) {
      flush();
      batches.push({
        id: `s${String(slideIndex + 1).padStart(2, '0')}-batch-${String(batches.length + 1).padStart(2, '0')}`,
        phase: unit.phase || 'image',
        requests: unit.requests,
        image_uris: unit.imageUris,
      });
      continue;
    }
    let offset = 0;
    while (offset < unit.requests.length) {
      const phase = unit.phase || 'native-objects';
      if (pending.length && (pendingPhase !== phase || pending.length >= maxRequests)) flush();
      pendingPhase = phase;
      const capacity = maxRequests - pending.length;
      pending.push(...unit.requests.slice(offset, offset + capacity));
      offset += capacity;
      if (pending.length >= maxRequests) flush();
    }
  }
  flush();
  return batches;
}

function coverageSummary(objectPlans) {
  const semantic = objectPlans.filter((object) => object.authored.priority !== 'visual');
  const count = (priority) => semantic.filter((object) => object.authored.priority === priority).length;
  const nativeCount = (priority) => semantic.filter((object) => object.authored.priority === priority && object.planned.decision === 'native').length;
  const partialCount = (priority) => semantic.filter((object) => object.authored.priority === priority && object.planned.decision === 'partial-native').length;
  const required = count('required');
  const preferred = count('preferred');
  const requiredNative = nativeCount('required');
  const preferredNative = nativeCount('preferred');
  const requiredTextChars = semantic
    .filter((object) => object.authored.priority === 'required' && object.authored.requestedTypes.includes('text'))
    .reduce((sum, object) => sum + String(object.authored.text || '').length, 0);
  const plannedRequiredTextChars = semantic
    .filter((object) => object.authored.priority === 'required' && object.authored.requestedTypes.includes('text') && object.planned.nativeTypes.includes('text'))
    .reduce((sum, object) => sum + String(object.authored.text || '').length, 0);
  return {
    semanticObjects: {
      total: objectPlans.length,
      editableTotal: semantic.length,
      required,
      preferred,
      visual: objectPlans.filter((object) => object.authored.priority === 'visual').length,
    },
    plannedNativeObjects: {
      total: requiredNative + preferredNative,
      required: requiredNative,
      preferred: preferredNative,
      linkedSheetsCharts: semantic.filter((object) => object.planned.decision === 'native' && object.planned.nativeTypes.includes('sheets-chart')).length,
    },
    partialNativeObjects: {
      total: partialCount('required') + partialCount('preferred'),
      required: partialCount('required'),
      preferred: partialCount('preferred'),
    },
    coverage: {
      required: required ? round(requiredNative / required, 4) : 1,
      preferred: preferred ? round(preferredNative / preferred, 4) : 1,
      weighted: required + preferred ? round((requiredNative * 2 + preferredNative) / (required * 2 + preferred), 4) : 1,
      requiredTextCharacters: requiredTextChars ? round(plannedRequiredTextChars / requiredTextChars, 4) : 1,
    },
    rasterFallbackObjects: objectPlans.filter((object) => object.planned.decision === 'raster-background' && object.authored.priority !== 'visual').length,
    remoteVerifiedObjects: 0,
  };
}

const NON_NATIVE_REQUEST_TYPES = new Set(['raster', 'ignore', 'background-only']);
const NATIVE_TYPE_EQUIVALENTS = new Map([
  ['text', new Set(['text'])],
  ['shape', new Set(['shape', 'line'])],
  ['line', new Set(['line'])],
  ['image', new Set(['image'])],
  ['table', new Set(['table', 'table-boxy'])],
  ['chart', new Set(['chart', 'sheets-chart'])],
]);

function nativeTypeStatus(requestedTypes = [], nativeTypes = []) {
  const requested = Array.from(new Set(requestedTypes.map((type) => String(type).trim().toLowerCase()).filter((type) => type && !NON_NATIVE_REQUEST_TYPES.has(type))));
  const native = new Set(nativeTypes.map((type) => String(type).trim().toLowerCase()).filter(Boolean));
  const covered = requested.filter((type) => {
    const equivalents = NATIVE_TYPE_EQUIVALENTS.get(type) || new Set([type]);
    return Array.from(equivalents).some((candidate) => native.has(candidate));
  });
  const missing = requested.filter((type) => !covered.includes(type));
  return {
    requested,
    covered,
    missing,
    complete: requested.length ? missing.length === 0 : native.size > 0,
  };
}

function normalizedRectangleUnionArea(objects = []) {
  const rectangles = objects.map((object) => {
    const box = object.authored?.normalizedBox || object.normalizedBox || {};
    const rawX = Number(box.x) || 0;
    const rawY = Number(box.y) || 0;
    const rawW = Math.max(0, Number(box.w) || 0);
    const rawH = Math.max(0, Number(box.h) || 0);
    const x1 = Math.max(0, Math.min(1, rawX));
    const y1 = Math.max(0, Math.min(1, rawY));
    const x2 = Math.max(0, Math.min(1, rawX + rawW));
    const y2 = Math.max(0, Math.min(1, rawY + rawH));
    return { x1, y1, x2, y2 };
  }).filter((rect) => rect.x2 > rect.x1 && rect.y2 > rect.y1);
  const xs = Array.from(new Set(rectangles.flatMap((rect) => [rect.x1, rect.x2]))).sort((a, b) => a - b);
  let area = 0;
  for (let index = 0; index < xs.length - 1; index += 1) {
    const left = xs[index];
    const right = xs[index + 1];
    if (!(right > left)) continue;
    const intervals = rectangles
      .filter((rect) => rect.x1 < right && rect.x2 > left)
      .map((rect) => [rect.y1, rect.y2])
      .sort((a, b) => a[0] - b[0]);
    let coveredY = 0;
    let start = null;
    let end = null;
    for (const [nextStart, nextEnd] of intervals) {
      if (start === null) {
        start = nextStart;
        end = nextEnd;
      } else if (nextStart > end) {
        coveredY += end - start;
        start = nextStart;
        end = nextEnd;
      } else {
        end = Math.max(end, nextEnd);
      }
    }
    if (start !== null) coveredY += end - start;
    area += (right - left) * coveredY;
  }
  return Math.max(0, Math.min(1, area));
}

function buildSlidePlan(slide, harvest, opts, usedIds, assets, globalWarnings, globalErrors) {
  const page = opts.page || resolveSlidesPage(opts);
  const viewport = harvest.viewport;
  const slideObjectId = makeObjectId('slide', `s${String(slide.index + 1).padStart(2, '0')}:${slide.label}`, usedIds);
  const warnings = [...(slide.warnings || [])];
  const context = {
    slideObjectId,
    viewport,
    page,
    fontPolicy: opts.fontPolicy,
    allowLinkedSheetsCharts: opts.allowLinkedSheetsCharts === true,
    usedIds,
    warnings,
  };
  const chartObjectIds = new Set(
    (slide.objects || [])
      .filter((object) => object.requestedTypes?.includes('chart'))
      .map((object) => object.id),
  );
  const units = [];
  const backgroundObjectId = makeObjectId('bg', `${slideObjectId}:visual-underlay`, usedIds);
  const backgroundBox = { x: 0, y: 0, w: page.widthPt, h: page.heightPt };
  const backgroundColor = slide.slide?.background?.hex || 'FFFFFF';
  units.push({
    phase: 'background-and-underlay',
    imageUris: slide.backgroundAsset,
    requests: [
      {
        updatePageProperties: {
          objectId: slideObjectId,
          pageProperties: { pageBackgroundFill: { solidFill: solidFill(backgroundColor, slide.slide?.background?.alpha ?? 1) } },
          fields: 'pageBackgroundFill',
        },
      },
      {
        createImage: {
          objectId: backgroundObjectId,
          url: slide.backgroundAsset,
          elementProperties: elementProperties(slideObjectId, backgroundBox),
        },
      },
    ],
  });
  assets.push({
    id: backgroundObjectId,
    slideObjectId,
    role: 'transparent-visual-underlay',
    path: slide.backgroundAsset,
    mimeType: 'image/png',
  });

  const plannedIdsByDeckObject = new Map();
  const plannedVisualIdsByDeckObject = new Map();
  const plannedTypesByDeckObject = new Map();
  const editSurfaceByDeckObject = new Map();
  const reasonsByDeckObject = new Map();
  const addMapping = (deckObjectId, result) => {
    if (!plannedIdsByDeckObject.has(deckObjectId)) plannedIdsByDeckObject.set(deckObjectId, []);
    if (!plannedVisualIdsByDeckObject.has(deckObjectId)) plannedVisualIdsByDeckObject.set(deckObjectId, []);
    if (!plannedTypesByDeckObject.has(deckObjectId)) plannedTypesByDeckObject.set(deckObjectId, new Set());
    plannedIdsByDeckObject.get(deckObjectId).push(...(result.apiObjectIds || []));
    plannedVisualIdsByDeckObject.get(deckObjectId).push(...(result.visualApiObjectIds || []));
    (result.nativeTypes || []).forEach((type) => plannedTypesByDeckObject.get(deckObjectId).add(type));
    if (result.editSurface) editSurfaceByDeckObject.set(deckObjectId, result.editSurface);
    if (result.reason) {
      if (!reasonsByDeckObject.has(deckObjectId)) reasonsByDeckObject.set(deckObjectId, []);
      reasonsByDeckObject.get(deckObjectId).push(result.reason);
    }
  };

  const harvestedEntries = [...(slide.entries || [])];
  const entries = [
    ...harvestedEntries.filter(isSemanticConnector),
    ...harvestedEntries.filter((entry) => !isSemanticConnector(entry)),
  ];
  for (const entry of entries) {
    const insideRasterChart = (entry.ancestorObjectIds || []).some((id) => chartObjectIds.has(id));
    if (insideRasterChart) {
      addMapping(entry.objectId, { reason: 'contained in isolated chart raster image' });
      continue;
    }
    const result = requestsForEntry(entry, context);
    addMapping(entry.objectId, result);
    if (result.assetPath) {
      assets.push({
        id: result.apiObjectIds[0] || result.visualApiObjectIds?.[0],
        slideObjectId,
        role: result.assetRole || 'native-image',
        path: result.assetPath,
        mimeType: 'image/png',
        pixelSize: entry.pixelSize,
        deckId: entry.objectId,
      });
    }
    if (result.requests?.length) {
      units.push({
        phase: isSemanticConnector(entry)
          ? 'lines-before-nodes'
          : entry.type === 'shape' && String(entry.shape || '').toLowerCase() === 'line'
            ? 'line-or-divider'
          : entry.type === 'table'
            ? 'tables'
            : entry.type === 'text'
              ? 'text'
              : entry.type,
        requests: result.requests,
        imageUris: result.imageUris,
      });
    }
  }

  const objectPlans = (slide.objects || []).map((object) => {
    const apiObjectIds = Array.from(new Set(plannedIdsByDeckObject.get(object.id) || []));
    const visualApiObjectIds = Array.from(new Set(plannedVisualIdsByDeckObject.get(object.id) || []));
    const nativeTypes = Array.from(plannedTypesByDeckObject.get(object.id) || []);
    const editSurface = editSurfaceByDeckObject.get(object.id) || null;
    const chartFallback = object.requestedTypes?.includes('chart')
      && !nativeTypes.includes('chart')
      && !nativeTypes.includes('sheets-chart');
    const typeStatus = nativeTypeStatus(object.requestedTypes || [], nativeTypes);
    let decision = 'raster-background';
    if (apiObjectIds.length && typeStatus.complete) decision = 'native';
    else if (apiObjectIds.length && typeStatus.covered.length) decision = 'partial-native';
    const reasons = Array.from(new Set([
      ...(object.reasons || []),
      ...(reasonsByDeckObject.get(object.id) || []),
      ...(typeStatus.missing.length && apiObjectIds.length ? [`missing native types:${typeStatus.missing.join(',')}`] : []),
      ...(chartFallback && visualApiObjectIds.length
        ? ['Direct Slides cannot create a data-editable chart without a Google Sheets chart; canonical chart is preserved as an isolated raster image object.']
        : chartFallback
          ? ['Direct Slides chart fallback has no isolated raster image asset.']
          : []),
    ]));
    if (chartFallback && !visualApiObjectIds.length) {
      globalErrors.push(`Slide ${slide.index + 1} chart object ${object.id} has no isolated raster fallback asset.`);
    }
    if (object.priority === 'required' && typeStatus.requested.length && decision !== 'native') {
      globalErrors.push(`Slide ${slide.index + 1} required object ${object.id} is ${decision}; missing native types: ${typeStatus.missing.join(',') || 'all'}.`);
    } else if (object.priority === 'preferred' && typeStatus.requested.length && decision !== 'native') {
      globalWarnings.push(`Slide ${slide.index + 1} preferred object ${object.id} is ${decision}; missing native types: ${typeStatus.missing.join(',') || 'all'}.`);
    }
    return {
      deckId: object.id,
      authored: {
        id: object.authoredId || object.id,
        idSource: object.idSource,
        priority: object.priority,
        requestedTypes: object.requestedTypes || [],
        text: object.text || '',
        normalizedBox: normalizedBox(object.box?.px, viewport),
      },
      planned: {
        decision,
        nativeTypes,
        editSurface,
        apiObjectIds,
        visualApiObjectIds,
        backgroundPreserved: decision === 'raster-background' || chartFallback || !!object.backgroundPreserved,
        reasons,
      },
      remote: {
        status: 'unverified',
        verifiedObjectIds: [],
        thumbnailVerified: false,
      },
    };
  });
  const opacityExceptionObjects = objectPlans.filter((object) => {
    if (object.authored.priority !== 'visual' || object.planned.decision !== 'raster-background') return false;
    const box = object.authored.normalizedBox || {};
    return Number(box.w) > 0 && Number(box.h) > 0;
  });
  const declaredVisualCoverage = normalizedRectangleUnionArea(opacityExceptionObjects);
  const lowTransparencyException = declaredVisualCoverage >= 0.5
    ? {
        allowed: true,
        mode: 'declared-visual-regions',
        reason: 'Authored visual-priority raster regions intentionally cover at least half of the canonical slide.',
        deckIds: opacityExceptionObjects.map((object) => object.deckId),
        declaredVisualCoverage: round(declaredVisualCoverage, 4),
      }
    : opts.native === 'auto-text'
      ? {
          allowed: true,
          mode: 'auto-text-compatibility',
          reason: 'The explicitly selected auto-text compatibility mode keeps unannotated non-text design in the visual underlay.',
          deckIds: [],
          declaredVisualCoverage: null,
        }
    : { allowed: false, reason: 'No large authored visual-priority raster region declares an opaque underlay.' };
  globalWarnings.push(...warnings.map((warning) => `Slide ${slide.index + 1}: ${warning}`));

  return {
    index: slide.index,
    label: slide.label,
    slideObjectId,
    page: {
      backgroundColor: normalizeHex(backgroundColor, 'FFFFFF'),
      expectedSizePt: page,
    },
    underlay: {
      objectId: backgroundObjectId,
      assetPath: slide.backgroundAsset,
      transparent: true,
      lowTransparencyException,
      captureAudit: slide.backgroundCaptureAudit || null,
      purpose: 'CSS-only decoration and fidelity fallbacks; native candidates are hidden from this PNG',
    },
    batches: makeBatches(units, opts.maxRequests, slide.index),
    objects: objectPlans,
    summary: coverageSummary(objectPlans),
  };
}

export async function buildGoogleSlidesPlan(opts, { browser } = {}) {
  const { maxRequests = 40 } = opts;
  validateMaxRequests(maxRequests);
  const page = resolveSlidesPage(opts);
  await mkdir(opts.outDir, { recursive: true });
  const baseName = safeBaseName(opts.inputHtml);
  const assetDir = path.join(opts.outDir, `${baseName}-google-slides-assets`);
  await mkdir(assetDir, { recursive: true });
  const harvest = await harvestHtmlDeckForTarget({
    inputHtml: opts.inputHtml,
    selector: opts.selector,
    native: opts.native,
    fallback: opts.fallback,
    tableMode: opts.tableMode,
    theme: opts.theme,
    width: opts.width,
    height: opts.height,
    deviceScaleFactor: opts.deviceScaleFactor,
    pptxWidth: 13.333333,
    pptxHeight: 7.5,
    textMode: opts.textMode,
    mode: 'hybrid',
    previewSafe: false,
  }, {
    browser,
    imageDir: assetDir,
    keepTypesInBackground: [],
    captureNativeImages: true,
    captureRasterTypes: ['chart'],
    transparentBackground: true,
    failClosedTransforms: true,
  });

  const usedIds = new Set();
  const assets = [];
  const warnings = [];
  const errors = [];
  const slideOpts = { ...opts, maxRequests, page };
  const slides = harvest.slides.map((slide) => buildSlidePlan(slide, harvest, slideOpts, usedIds, assets, warnings, errors));
  const allObjectPlans = slides.flatMap((slide) => slide.objects);
  const setupRequests = slides.map((slide, index) => ({
    createSlide: {
      objectId: slide.slideObjectId,
      insertionIndex: index + 1,
      slideLayoutReference: { predefinedLayout: 'BLANK' },
    },
  }));
  const setupBatches = [];
  for (let index = 0; index < setupRequests.length; index += maxRequests) {
    setupBatches.push({
      id: index === 0 ? 'deck-create-slides' : `deck-create-slides-${setupBatches.length + 1}`,
      phase: 'create-slides',
      requests: setupRequests.slice(index, index + maxRequests),
    });
  }
  const title = opts.title || baseName;
  const plan = {
    schemaVersion: '1.0',
    kind: 'google-slides-native-build-plan',
    target: 'google-slides-direct',
    profile: opts.profile,
    input: opts.inputHtml,
    title,
    canonicalDesign: {
      renderer: 'Chromium',
      viewport: harvest.viewport,
      deviceScaleFactor: harvest.deviceScaleFactor,
      nativeStrategy: opts.native,
      fallbackStrategy: opts.fallback,
      htmlIsSourceOfTruth: true,
      fidelityGateBeforeNativeCoverage: true,
    },
    pageSizeBinding: {
      strategy: 'read-target-before-write',
      expected: { width: dimension(page.widthPt), height: dimension(page.heightPt), aspectRatio: round(page.widthPt / page.heightPt, 6) },
      geometrySource: 'normalized DOMRect coordinates from canonical 1280x720 HTML',
      onMismatch: `stop before content writes and regenerate with --page-width-pt=${page.widthPt} and --page-height-pt=${page.heightPt} replaced by the live same-aspect page size; this plan is materialized only for ${page.widthPt}x${page.heightPt}pt`,
    },
    connector: {
      createFile: {
        method: 'mcp__codex_apps__google_drive_create_file',
        arguments: { title, mime_type: GOOGLE_SLIDES_MIME },
      },
      batchUpdateMethod: 'mcp__codex_apps__google_drive_batch_update_presentation',
      readMethods: [
        'mcp__codex_apps__google_drive_get_presentation',
        'mcp__codex_apps__google_drive_get_slide',
        'mcp__codex_apps__google_drive_get_slide_thumbnail',
      ],
      prohibitedRoutes: ['PPTX upload', 'PPTX import', 'Drive conversion from PowerPoint'],
    },
    externalDataPolicy: {
      linkedSheetsChartsAuthorized: opts.allowLinkedSheetsCharts === true,
      rule: 'createSheetsChart requires both explicit source attributes and --allow-linked-sheets-charts=true.',
      requiredScopes: ['spreadsheets.readonly or another Google-documented Sheets/Drive scope'],
    },
    execution: {
      setupBatches,
      bootstrapSlideCleanup: {
        status: 'runtime-bound',
        timing: 'after create-slides and before content batches',
        bindFrom: 'the original slide objectId returned by the first get_presentation read',
        requestTemplate: { deleteObject: { objectId: '$bootstrapSlideObjectId' } },
        action: 'read the blank presentation, then delete only the original bootstrap slide by its live objectId',
      },
      slideOrder: slides.map((slide) => slide.slideObjectId),
      phases: [
        'create native Slides file',
        'read pageSize and bootstrap slide id',
        'create planned blank slides',
        'delete bootstrap slide',
        'background-and-underlay',
        'lines-before-nodes',
        'shape/image/text/table batches in order',
        'connector readback',
        'fresh LARGE thumbnail verification for every slide',
      ],
      writeControl: 'Use the latest requiredRevisionId when available; re-read before retries.',
      idempotency: 'Stable object IDs make a clean first execution deterministic. On retry, read live IDs and skip or repair already-created objects; never replay blindly.',
    },
    assets,
    slides,
    summary: coverageSummary(allObjectPlans),
    qa: {
      localStatus: errors.length ? 'failed' : 'planned',
      remoteStatus: 'unverified',
      warnings: Array.from(new Set(warnings)),
      errors: Array.from(new Set(errors)),
      requiredRemoteChecks: [
        'presentation id, title, slide count, and pageSize',
        'all required planned apiObjectIds exist as editable Slides objects',
        'no unresolved layout placeholders or bootstrap slide remains',
        'fresh LARGE thumbnail for every slide compared with canonical HTML',
        'Korean wrapping, font substitution, table growth, image crop, and duplicate text',
        ...(allObjectPlans.some((object) => object.planned.nativeTypes.includes('sheets-chart'))
          ? ['linked Sheet access, source chartId, LINKED mode, edit-surface disclosure, and chart aspect-ratio fidelity']
          : []),
      ],
    },
  };
  const planPath = path.join(opts.outDir, `${baseName}.google-slides.plan.json`);
  await writeFile(planPath, JSON.stringify(plan, null, 2), 'utf8');
  return { planPath, plan };
}

export async function runCli(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const { planPath, plan } = await buildGoogleSlidesPlan(opts);
  console.log(`Google Slides direct plan: ${planPath}`);
  console.log(`Slides: ${plan.slides.length}`);
  console.log(`Required planned native coverage: ${(plan.summary.coverage.required * 100).toFixed(1)}%`);
  console.log(`Preferred planned native coverage: ${(plan.summary.coverage.preferred * 100).toFixed(1)}%`);
  console.log(`Linked Sheets charts: ${plan.summary.plannedNativeObjects.linkedSheetsCharts}`);
  console.log(`Remote status: ${plan.qa.remoteStatus}`);
  if (plan.qa.errors.length) {
    plan.qa.errors.forEach((error) => console.error(`[error] ${error}`));
    process.exitCode = 1;
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  runCli().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exit(1);
  });
}
