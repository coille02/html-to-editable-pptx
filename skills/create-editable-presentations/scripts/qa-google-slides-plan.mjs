#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { DEVICE_SCALE_FACTORS } from './browser-options.mjs';

const VALID_OBJECT_ID = /^[A-Za-z0-9_][A-Za-z0-9_\-:]{4,49}$/;
const GOOGLE_SLIDES_MIME = 'application/vnd.google-apps.presentation';
const SUPPORTED_REQUEST_KEYS = new Set([
  'createSlide',
  'deleteObject',
  'updatePageProperties',
  'createImage',
  'createSheetsChart',
  'createLine',
  'updateLineProperties',
  'createShape',
  'updateShapeProperties',
  'insertText',
  'updateTextStyle',
  'updateParagraphStyle',
  'createParagraphBullets',
  'createTable',
  'mergeTableCells',
  'updateTableColumnProperties',
  'updateTableRowProperties',
  'updateTableCellProperties',
  'updateTableBorderProperties',
]);
const FIELD_MASK_REQUESTS = new Set([
  'updatePageProperties',
  'updateLineProperties',
  'updateShapeProperties',
  'updateTextStyle',
  'updateParagraphStyle',
  'updateTableColumnProperties',
  'updateTableRowProperties',
  'updateTableCellProperties',
  'updateTableBorderProperties',
]);
const CREATE_KEYS = new Map([
  ['createSlide', (request) => request.createSlide?.objectId],
  ['createShape', (request) => request.createShape?.objectId],
  ['createLine', (request) => request.createLine?.objectId],
  ['createImage', (request) => request.createImage?.objectId],
  ['createTable', (request) => request.createTable?.objectId],
  ['createSheetsChart', (request) => request.createSheetsChart?.objectId],
]);
const NON_NATIVE_REQUEST_TYPES = new Set(['raster', 'ignore', 'background-only']);
const NATIVE_TYPE_EQUIVALENTS = new Map([
  ['text', new Set(['text'])],
  ['shape', new Set(['shape', 'line'])],
  ['line', new Set(['line'])],
  ['image', new Set(['image'])],
  ['table', new Set(['table', 'table-boxy'])],
  ['chart', new Set(['chart', 'sheets-chart'])],
]);

function usage(message = '') {
  if (message) console.error(`\n${message}\n`);
  console.error('Usage: node scripts/qa-google-slides-plan.mjs path/to/deck.google-slides.plan.json');
  process.exit(message ? 1 : 0);
}

function magnitude(value) {
  if (value === null || value === undefined) return NaN;
  if (typeof value === 'number') return value;
  if (typeof value.magnitude === 'number') return value.magnitude;
  return Number(value.magnitude);
}

function requestObjectId(key, payload) {
  if (!payload || typeof payload !== 'object') return '';
  if (CREATE_KEYS.has(key)) return CREATE_KEYS.get(key)({ [key]: payload }) || '';
  return payload.objectId || '';
}

function elementPropertiesFor(key, payload) {
  if (['createShape', 'createLine', 'createImage', 'createTable', 'createSheetsChart'].includes(key)) {
    return payload.elementProperties || null;
  }
  return null;
}

function expectedPage(plan) {
  const expected = plan.pageSizeBinding?.expected || {};
  return {
    width: magnitude(expected.width),
    height: magnitude(expected.height),
  };
}

function nativeTypeStatus(object) {
  const requested = Array.from(new Set((object.authored?.requestedTypes || [])
    .map((type) => String(type).trim().toLowerCase())
    .filter((type) => type && !NON_NATIVE_REQUEST_TYPES.has(type))));
  const native = new Set((object.planned?.nativeTypes || []).map((type) => String(type).trim().toLowerCase()).filter(Boolean));
  const covered = requested.filter((type) => {
    const equivalents = NATIVE_TYPE_EQUIVALENTS.get(type) || new Set([type]);
    return Array.from(equivalents).some((candidate) => native.has(candidate));
  });
  const missing = requested.filter((type) => !covered.includes(type));
  return { requested, covered, missing, complete: requested.length ? missing.length === 0 : native.size > 0 };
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

function collectBatches(plan) {
  const setup = plan.execution?.setupBatches || [];
  const slides = (plan.slides || []).flatMap((slide) => slide.batches || []);
  return [...setup, ...slides];
}

function tableEdge(index, defaultSize, sizes) {
  let edge = index * defaultSize;
  for (const [i, size] of sizes) {
    if (i < index) edge += size - defaultSize;
  }
  return edge;
}

function validateTableText(tables, textBoxes, errors) {
  const normalize = (text) => text.trim().replace(/\s+/g, ' ');
  for (const box of textBoxes.values()) box.text = normalize(box.text);
  for (const [tableId, table] of tables) {
    const boxes = [...textBoxes].filter(([, box]) => box.pageObjectId === table.pageObjectId);
    if (!boxes.length) continue;
    const left = (index) => table.x + tableEdge(index, table.columnWidth, table.widths);
    const top = (index) => table.y + tableEdge(index, table.rowHeight, table.heights);
    for (const { rowIndex, columnIndex, text: rawText } of table.cells.values()) {
      const text = normalize(rawText);
      if (!text) continue;
      const span = table.merges.get(`${rowIndex},${columnIndex}`);
      const x1 = left(columnIndex);
      const x2 = left(columnIndex + (span?.columnSpan || 1));
      const y1 = top(rowIndex);
      const y2 = top(rowIndex + (span?.rowSpan || 1));
      for (const [boxId, box] of boxes) {
        if (box.text === text && box.centerX >= x1 && box.centerX < x2 && box.centerY >= y1 && box.centerY < y2) {
          errors.push(`Text box ${boxId} duplicates table ${tableId} cell [${rowIndex}, ${columnIndex}].`);
        }
      }
    }
  }
}

async function isFile(filePath) {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

function paethPredictor(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const leftDistance = Math.abs(estimate - left);
  const upDistance = Math.abs(estimate - up);
  const upLeftDistance = Math.abs(estimate - upLeft);
  if (leftDistance <= upDistance && leftDistance <= upLeftDistance) return left;
  if (upDistance <= upLeftDistance) return up;
  return upLeft;
}

export function countPngAlpha(raw, width, height, encodedWithAlpha) {
  const rowSize = 1 + width * (encodedWithAlpha ? 4 : 3);
  if (raw.length !== height * rowSize) throw new Error('unexpected PNG scanline length');
  // PNG predictors only use neighbors in the same channel. Keep one alpha
  // row in place, saving the old upper-left value before overwriting it.
  const previous = encodedWithAlpha ? Buffer.alloc(width) : null;
  let transparent = 0;
  let partial = 0;
  for (let row = 0; row < raw.length; row += rowSize) {
    const filter = raw[row];
    if (filter > 4) throw new Error(`unsupported PNG filter ${filter}`);
    if (!encodedWithAlpha) continue;
    let left = 0;
    let upLeft = 0;
    for (let x = 0, offset = row + 4; x < width; x += 1, offset += 4) {
      const up = previous[x];
      let alpha = raw[offset];
      if (filter === 1) alpha += left;
      else if (filter === 2) alpha += up;
      else if (filter === 3) alpha += Math.floor((left + up) / 2);
      else if (filter === 4) alpha += paethPredictor(left, up, upLeft);
      alpha &= 0xff;
      if (alpha === 0) transparent += 1;
      else if (alpha !== 255) partial += 1;
      upLeft = up;
      previous[x] = alpha;
      left = alpha;
    }
  }
  return { transparent, partial, opaque: width * height - transparent - partial };
}

async function inspectRgbaPng(filePath) {
  const buffer = await readFile(filePath);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(signature)) throw new Error('not a PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = -1;
  const compressed = [];
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') compressed.push(data);
    offset += length + 12;
    if (type === 'IEND') break;
  }
  if (!(width > 0) || !(height > 0)) throw new Error('PNG has no valid IHDR');
  if (bitDepth !== 8 || ![2, 6].includes(colorType) || interlace !== 0) {
    return { width, height, bitDepth, colorType, interlace, alphaSupported: false };
  }
  // Chromium may encode a visually valid fully opaque screenshot as RGB
  // (color type 2) even when omitBackground=true. Validate RGB scanlines
  // too, but they are fully opaque without any channel reconstruction.
  const encodedWithAlpha = colorType === 6;
  const raw = inflateSync(Buffer.concat(compressed));
  const { transparent, partial, opaque } = countPngAlpha(raw, width, height, encodedWithAlpha);
  const pixels = width * height;
  return {
    width,
    height,
    bitDepth,
    colorType,
    interlace,
    alphaSupported: true,
    encodedWithAlpha,
    transparent,
    partial,
    opaque,
    transparentRatio: transparent / pixels,
  };
}

function validateRequestPayload(key, payload, label, errors) {
  if (!SUPPORTED_REQUEST_KEYS.has(key)) {
    errors.push(`${label} uses unsupported request key ${key}.`);
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    errors.push(`${label} ${key} payload must be an object.`);
    return;
  }
  if (FIELD_MASK_REQUESTS.has(key) && !String(payload.fields || '').trim()) errors.push(`${label} ${key} is missing a field mask.`);
  if (key === 'createSlide' && (!payload.objectId || !Number.isInteger(payload.insertionIndex))) errors.push(`${label} createSlide needs objectId and integer insertionIndex.`);
  if (key === 'createShape' && (!payload.objectId || !payload.shapeType || !payload.elementProperties)) errors.push(`${label} createShape is incomplete.`);
  if (key === 'createLine' && (!payload.objectId || !payload.category || !payload.elementProperties)) errors.push(`${label} createLine is incomplete.`);
  if (key === 'createImage' && (!payload.objectId || !payload.url || !payload.elementProperties)) errors.push(`${label} createImage is incomplete.`);
  if (key === 'createSheetsChart') {
    if (!payload.objectId || !String(payload.spreadsheetId || '').trim() || !Number.isInteger(payload.chartId) || payload.chartId < 0 || !payload.elementProperties) {
      errors.push(`${label} createSheetsChart is incomplete.`);
    }
    if (payload.linkingMode !== 'LINKED') errors.push(`${label} createSheetsChart must use LINKED for data-editable chart coverage.`);
  }
  if (key === 'createTable' && (!payload.objectId || !(payload.rows > 0) || !(payload.columns > 0) || !payload.elementProperties)) errors.push(`${label} createTable is incomplete.`);
  if (key === 'insertText' && (!payload.objectId || typeof payload.text !== 'string' || !Number.isInteger(payload.insertionIndex))) errors.push(`${label} insertText is incomplete.`);
  if (key === 'deleteObject' && !payload.objectId) errors.push(`${label} deleteObject is missing objectId.`);
  if (key === 'createParagraphBullets' && (!payload.objectId || !payload.textRange || !payload.bulletPreset)) errors.push(`${label} createParagraphBullets is incomplete.`);
  if (key === 'mergeTableCells' && (!payload.objectId || !payload.tableRange)) errors.push(`${label} mergeTableCells is incomplete.`);
}

export async function inspectGoogleSlidesPlan(planPath) {
  const resolved = path.resolve(planPath);
  const plan = JSON.parse(await readFile(resolved, 'utf8'));
  const errors = [];
  const warnings = [];

  if (plan.kind !== 'google-slides-native-build-plan') errors.push(`Unexpected plan kind: ${plan.kind || '<missing>'}`);
  if (plan.target !== 'google-slides-direct') errors.push(`Unexpected target: ${plan.target || '<missing>'}`);
  if (plan.profile !== 'google-slides-native') errors.push(`Unexpected profile: ${plan.profile || '<missing>'}`);
  if (!plan.canonicalDesign?.htmlIsSourceOfTruth) errors.push('Plan does not declare canonical HTML as the source of truth.');
  if (!plan.canonicalDesign?.fidelityGateBeforeNativeCoverage) errors.push('Plan does not put the fidelity gate before native coverage.');

  const createFile = plan.connector?.createFile?.arguments || {};
  if (createFile.mime_type !== GOOGLE_SLIDES_MIME) errors.push(`Create-file MIME must be ${GOOGLE_SLIDES_MIME}.`);
  if (!String(createFile.title || '').trim()) errors.push('Create-file title is missing.');
  if (Object.hasOwn(createFile, 'name')) errors.push('Create-file wrapper uses title, not name.');
  if (plan.connector?.batchUpdateMethod !== 'mcp__codex_apps__google_drive_batch_update_presentation') {
    errors.push('Plan does not use the Google Slides batchUpdate connector.');
  }
  const connectorPayload = JSON.stringify({ createFile: plan.connector?.createFile, batches: collectBatches(plan) });
  if (/application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation|\.pptx["']/i.test(connectorPayload)) {
    errors.push('Connector payload contains a PPTX upload/import route.');
  }

  if (!Array.isArray(plan.slides) || !plan.slides.length) errors.push('Plan has no slides.');
  const page = expectedPage(plan);
  if (!(page.width > 0) || !(page.height > 0)) errors.push('Expected target page size is missing or invalid.');
  if (plan.pageSizeBinding?.expected?.width?.unit !== 'PT' || plan.pageSizeBinding?.expected?.height?.unit !== 'PT') {
    errors.push('Expected target page size must use PT units.');
  }
  const pageAspect = page.width / page.height;
  const declaredAspect = Number(plan.pageSizeBinding?.expected?.aspectRatio);
  if (!Number.isFinite(declaredAspect) || Math.abs(pageAspect - declaredAspect) > 0.000001) {
    errors.push(`Expected target page aspect ratio does not match ${page.width}x${page.height}pt.`);
  }
  const canonicalViewport = plan.canonicalDesign?.viewport || {};
  const { deviceScaleFactor = 1 } = plan.canonicalDesign || {};
  if (!DEVICE_SCALE_FACTORS.includes(deviceScaleFactor)) errors.push('canonicalDesign.deviceScaleFactor must be 1, 2, or 3.');
  if (![canonicalViewport.width, canonicalViewport.height].every((n) => Number.isInteger(n) && n > 0)) {
    errors.push('The canonical viewport must have positive integer dimensions in CSS pixels.');
  }
  const canonicalAspect = Number(canonicalViewport.width) / Number(canonicalViewport.height);
  if (Number.isFinite(canonicalAspect) && canonicalAspect > 0 && Math.abs(pageAspect - canonicalAspect) / canonicalAspect > 0.000001) {
    errors.push(`Materialized target page ${page.width}x${page.height}pt does not match the canonical HTML viewport aspect ratio.`);
  }
  if (!/stop before content writes/i.test(String(plan.pageSizeBinding?.onMismatch || ''))) {
    errors.push('Page-size mismatch policy must stop before content writes.');
  }
  for (const slide of plan.slides || []) {
    const slidePage = slide.page?.expectedSizePt || {};
    if (!Number.isFinite(slidePage.widthPt) || !Number.isFinite(slidePage.heightPt) ||
        Math.abs(slidePage.widthPt - page.width) > 0.001 || Math.abs(slidePage.heightPt - page.height) > 0.001) {
      errors.push(`Slide ${slide.index + 1} expected page size does not match the plan page-size binding.`);
    }
  }
  const bootstrapCleanup = plan.execution?.bootstrapSlideCleanup;
  if (bootstrapCleanup?.status !== 'runtime-bound' || bootstrapCleanup?.requestTemplate?.deleteObject?.objectId !== '$bootstrapSlideObjectId') {
    errors.push('Bootstrap-slide cleanup must be an explicit runtime-bound deleteObject request template.');
  }

  const created = new Set();
  const slideIds = new Set();
  const tables = new Map();
  const textBoxes = new Map();
  const batches = collectBatches(plan);
  const referencedLocalImages = new Map();
  let requestCount = 0;
  let imageRequestCount = 0;
  let sheetsChartCount = 0;
  const sheetsChartRequestsById = new Map();

  for (const [batchIndex, batch] of batches.entries()) {
    if (!Array.isArray(batch.requests) || !batch.requests.length) {
      errors.push(`Batch ${batch.id || batchIndex + 1} has no requests.`);
      continue;
    }
    if (batch.requests.length > 200) errors.push(`Batch ${batch.id || batchIndex + 1} exceeds 200 requests.`);
    const localImageUrls = [];
    for (const [requestIndex, request] of batch.requests.entries()) {
      requestCount += 1;
      if (!request || typeof request !== 'object' || Array.isArray(request)) {
        errors.push(`Batch ${batch.id || batchIndex + 1} request ${requestIndex + 1} is not an object.`);
        continue;
      }
      const keys = Object.keys(request);
      if (keys.length !== 1) {
        errors.push(`Batch ${batch.id || batchIndex + 1} request ${requestIndex + 1} must have exactly one request key.`);
        continue;
      }
      const key = keys[0];
      const payload = request[key];
      const requestLabel = `Batch ${batch.id || batchIndex + 1} request ${requestIndex + 1}`;
      validateRequestPayload(key, payload, requestLabel, errors);
      if (key === 'createSheetsChart') {
        sheetsChartCount += 1;
        if (payload?.objectId) sheetsChartRequestsById.set(payload.objectId, payload);
        if (plan.externalDataPolicy?.linkedSheetsChartsAuthorized !== true) {
          errors.push(`${requestLabel} creates a linked Sheets chart without explicit plan authorization.`);
        }
      }
      if (key === 'createImage') {
        imageRequestCount += 1;
        if (typeof payload?.url === 'string' && !/^https?:/i.test(payload.url)) {
          const resolvedUrl = path.resolve(payload.url);
          localImageUrls.push(resolvedUrl);
          referencedLocalImages.set(resolvedUrl, (referencedLocalImages.get(resolvedUrl) || 0) + 1);
        }
      }

      const id = requestObjectId(key, payload);
      if (id) {
        if (!VALID_OBJECT_ID.test(id)) errors.push(`Invalid Google Slides object id ${id} in ${key}.`);
        if (CREATE_KEYS.has(key)) {
          if (created.has(id)) errors.push(`Duplicate create object id: ${id}.`);
          created.add(id);
          if (key === 'createSlide') slideIds.add(id);
        } else if (!created.has(id)) {
          errors.push(`${key} references ${id} before it is created.`);
        }
      }

      const elementProperties = elementPropertiesFor(key, payload);
      if (elementProperties) {
        const pageObjectId = elementProperties.pageObjectId;
        if (!created.has(pageObjectId)) errors.push(`${key} references slide ${pageObjectId} before it is created.`);
        const width = magnitude(elementProperties.size?.width);
        const height = magnitude(elementProperties.size?.height);
        const transform = elementProperties.transform || {};
        const x = Number(transform.translateX);
        const y = Number(transform.translateY);
        if (key === 'createTable') {
          tables.set(id, {
            pageObjectId, x, y, columnWidth: width / payload.columns, rowHeight: height / payload.rows,
            widths: new Map(), heights: new Map(), merges: new Map(), cells: new Map(),
          });
        } else if (key === 'createShape' && payload.shapeType === 'TEXT_BOX') {
          textBoxes.set(id, { pageObjectId, centerX: x + width / 2, centerY: y + height / 2, text: '' });
        }
        if (elementProperties.size?.width?.unit !== 'PT' || elementProperties.size?.height?.unit !== 'PT') errors.push(`${key} ${id} size must use PT units.`);
        if (transform.unit !== 'PT') errors.push(`${key} ${id} transform must use PT units.`);
        if (![width, height, x, y].every(Number.isFinite)) errors.push(`${key} ${id} has non-finite geometry.`);
        if (!(width >= 0) || !(height >= 0)) errors.push(`${key} ${id} has negative size.`);
        const tolerance = 1;
        if (x < -tolerance || y < -tolerance || x + width > page.width + tolerance || y + height > page.height + tolerance) {
          errors.push(`${key} ${id} is outside the expected ${page.width}x${page.height}pt page.`);
        }
      }
      const table = tables.get(id);
      if (table && key === 'updateTableColumnProperties' && Array.isArray(payload.columnIndices)) {
        for (const i of payload.columnIndices) table.widths.set(i, magnitude(payload.tableColumnProperties?.columnWidth));
      } else if (table && key === 'updateTableRowProperties' && Array.isArray(payload.rowIndices)) {
        for (const i of payload.rowIndices) table.heights.set(i, magnitude(payload.tableRowProperties?.minRowHeight));
      } else if (table && key === 'mergeTableCells' && payload.tableRange?.location) {
        const { rowIndex, columnIndex } = payload.tableRange.location;
        table.merges.set(`${rowIndex},${columnIndex}`, payload.tableRange);
      } else if (key === 'insertText' && typeof payload?.text === 'string') {
        let target = textBoxes.get(id);
        if (table && payload.cellLocation) {
          const { rowIndex, columnIndex } = payload.cellLocation;
          const location = `${rowIndex},${columnIndex}`;
          if (!table.cells.has(location)) table.cells.set(location, { rowIndex, columnIndex, text: '' });
          target = table.cells.get(location);
        }
        if (target) {
          const i = payload.insertionIndex ?? 0;
          target.text = target.text.slice(0, i) + payload.text + target.text.slice(i);
        }
      }
    }
    if (localImageUrls.length) {
      if (!batch.image_uris) errors.push(`Batch ${batch.id || batchIndex + 1} has local createImage URLs but no image_uris sidecar.`);
      const sidecar = batch.image_uris ? path.resolve(batch.image_uris) : '';
      if (localImageUrls.some((url) => url !== sidecar)) errors.push(`Batch ${batch.id || batchIndex + 1} image_uris does not match its local createImage URL.`);
      if (localImageUrls.length > 1) warnings.push(`Batch ${batch.id || batchIndex + 1} has multiple local images; keep one local image per connector batch.`);
    } else if (batch.image_uris) {
      errors.push(`Batch ${batch.id || batchIndex + 1} has image_uris but no local createImage request.`);
    }
  }

  validateTableText(tables, textBoxes, errors);
  const plannedSlideIds = new Set((plan.slides || []).map((slide) => slide.slideObjectId));
  for (const id of plannedSlideIds) {
    if (!slideIds.has(id)) errors.push(`Planned slide ${id} is not created by setupBatches.`);
  }
  if (slideIds.size !== plannedSlideIds.size) errors.push('Setup slide count does not match the planned slide count.');

  const assetPaths = new Set();
  for (const asset of plan.assets || []) {
    if (!asset.path) {
      errors.push(`Asset ${asset.id || '<missing id>'} has no path.`);
      continue;
    }
    const assetPath = path.resolve(asset.path);
    if (assetPaths.has(assetPath) && asset.role !== 'native-image') warnings.push(`Asset path is repeated: ${assetPath}.`);
    assetPaths.add(assetPath);
    if (!await isFile(assetPath)) errors.push(`Asset file is missing: ${assetPath}.`);
    else if (asset.role !== 'transparent-visual-underlay' && (plan.canonicalDesign?.deviceScaleFactor !== undefined || asset.pixelSize !== undefined)) {
      const { width, height } = asset.pixelSize || {};
      if (![width, height].every((n) => Number.isInteger(n) && n > 0)) {
        errors.push(`Asset ${assetPath} has missing or invalid pixelSize.`);
      } else {
        try {
          const png = await inspectRgbaPng(assetPath);
          if (png.width !== width || png.height !== height) {
            errors.push(`Asset ${assetPath} is ${png.width}x${png.height}, expected ${width}x${height}.`);
          }
        } catch (error) {
          errors.push(`Could not inspect asset PNG ${assetPath}: ${error instanceof Error ? error.message : error}`);
        }
      }
    }
    if (!referencedLocalImages.has(assetPath)) errors.push(`Asset is not referenced by a local createImage request: ${assetPath}.`);
    if ((referencedLocalImages.get(assetPath) || 0) > 1) errors.push(`Asset is referenced by multiple local createImage requests: ${assetPath}.`);
  }
  for (const imagePath of referencedLocalImages.keys()) {
    if (!assetPaths.has(imagePath)) errors.push(`Local createImage URL has no asset ledger entry: ${imagePath}.`);
  }

  const underlays = (plan.assets || []).filter((asset) => asset.role === 'transparent-visual-underlay');
  if (underlays.length !== (plan.slides?.length || 0)) errors.push(`Expected one transparent visual underlay per slide; found ${underlays.length}.`);
  const underlaySlideIds = new Set();
  for (const underlay of underlays) {
    if (underlaySlideIds.has(underlay.slideObjectId)) errors.push(`Slide ${underlay.slideObjectId} has more than one visual underlay.`);
    underlaySlideIds.add(underlay.slideObjectId);
    const plannedSlide = (plan.slides || []).find((candidate) => candidate.slideObjectId === underlay.slideObjectId);
    const captureAudit = plannedSlide?.underlay?.captureAudit;
    if (!captureAudit) {
      errors.push(`Slide ${underlay.slideObjectId} has no native-candidate background capture audit.`);
    } else {
      const checked = Number(captureAudit.checked);
      const accounted = Number(captureAudit.hidden) + Number(captureAudit.paintHidden) + Number(captureAudit.kept);
      if (![checked, accounted].every(Number.isFinite) || checked !== accounted) {
        errors.push(`Slide ${underlay.slideObjectId} background capture audit does not account for every native candidate.`);
      }
      if (checked !== (plannedSlide?.objects?.length || 0)) {
        errors.push(`Slide ${underlay.slideObjectId} background capture audit checked ${checked} candidates but the semantic ledger has ${plannedSlide?.objects?.length || 0}.`);
      }
      if ((captureAudit.violations || []).length) {
        errors.push(`Slide ${underlay.slideObjectId} left native candidates visible in the underlay capture: ${captureAudit.violations.join(', ')}.`);
      }
    }
    if (!await isFile(path.resolve(underlay.path))) continue;
    try {
      const png = await inspectRgbaPng(path.resolve(underlay.path));
      const expectedWidth = canonicalViewport.width * deviceScaleFactor;
      const expectedHeight = canonicalViewport.height * deviceScaleFactor;
      if (png.width !== expectedWidth || png.height !== expectedHeight) {
        errors.push(`Underlay ${underlay.path} is ${png.width}x${png.height}, expected ${expectedWidth}x${expectedHeight}.`);
      }
      if (!png.alphaSupported) {
        errors.push(`Underlay ${underlay.path} must be a non-interlaced 8-bit RGB or RGBA PNG.`);
      } else if (png.transparentRatio < 0.5) {
        const exception = plannedSlide?.underlay?.lowTransparencyException;
        const declaredIds = new Set(exception?.deckIds || []);
        const declaredObjects = (plannedSlide?.objects || []).filter((object) => declaredIds.has(object.deckId));
        const declaredCoverage = normalizedRectangleUnionArea(declaredObjects);
        const declaredVisualException = exception?.allowed === true
          && exception?.mode === 'declared-visual-regions'
          && declaredIds.size > 0
          && declaredObjects.length === declaredIds.size
          && declaredObjects.every((object) => object.authored?.priority === 'visual' && object.planned?.decision === 'raster-background')
          && declaredCoverage >= 0.5
          && Math.abs(Number(exception.declaredVisualCoverage) - declaredCoverage) <= 0.0001;
        const autoTextException = exception?.allowed === true
          && exception?.mode === 'auto-text-compatibility'
          && plan.canonicalDesign?.nativeStrategy === 'auto-text'
          && declaredIds.size === 0;
        const validException = declaredVisualException || autoTextException;
        if (!validException) {
          errors.push(`Underlay ${underlay.path} is only ${(png.transparentRatio * 100).toFixed(1)}% fully transparent without a valid large visual-raster exception.`);
        } else {
          const explanation = declaredVisualException
            ? `declared visual raster regions ${Array.from(declaredIds).join(', ')}`
            : 'explicit auto-text compatibility mode';
          warnings.push(`Underlay ${underlay.path} is only ${(png.transparentRatio * 100).toFixed(1)}% fully transparent; accepted for ${explanation}.`);
        }
      }
    } catch (error) {
      errors.push(`Could not inspect underlay PNG ${underlay.path}: ${error instanceof Error ? error.message : error}`);
    }
  }

  const objects = (plan.slides || []).flatMap((slide) => slide.objects || []);
  const deckIds = new Set();
  for (const object of objects) {
    const compound = `${object.deckId}@${object.authored?.id}`;
    if (deckIds.has(compound)) warnings.push(`Repeated semantic object mapping: ${compound}.`);
    deckIds.add(compound);
    if (!['required', 'preferred', 'visual'].includes(object.authored?.priority)) errors.push(`Object ${object.deckId} has invalid priority.`);
    if (!['native', 'partial-native', 'raster-background'].includes(object.planned?.decision)) errors.push(`Object ${object.deckId} has invalid planned decision.`);
    const typeStatus = nativeTypeStatus(object);
    if (['native', 'partial-native'].includes(object.planned?.decision) && !(object.planned?.apiObjectIds || []).length) {
      errors.push(`Object ${object.deckId} claims ${object.planned.decision} without a native apiObjectId.`);
    }
    if (['native', 'partial-native'].includes(object.planned?.decision) && !(object.planned?.nativeTypes || []).length) {
      errors.push(`Object ${object.deckId} claims ${object.planned.decision} without a native type.`);
    }
    if (object.planned?.decision === 'native' && !typeStatus.complete) {
      errors.push(`Object ${object.deckId} claims native but is missing requested native types: ${typeStatus.missing.join(',') || 'all'}.`);
    }
    if (object.planned?.decision === 'partial-native' && (!typeStatus.covered.length || typeStatus.complete)) {
      errors.push(`Object ${object.deckId} has inconsistent partial-native type coverage.`);
    }
    if (object.planned?.decision === 'raster-background' && (object.planned?.apiObjectIds || []).length) {
      errors.push(`Raster fallback ${object.deckId} unexpectedly owns native apiObjectIds.`);
    }
    if (object.authored?.priority === 'required' && typeStatus.requested.length && object.planned?.decision !== 'native') {
      errors.push(`Required object ${object.deckId} is ${object.planned?.decision}; missing native types: ${typeStatus.missing.join(',') || 'all'}.`);
    }
    if (object.planned?.decision === 'raster-background' && !(object.planned?.reasons || []).length) {
      errors.push(`Raster fallback ${object.deckId} has no reason.`);
    }
    if (object.remote?.status !== 'unverified') errors.push(`Local plan must leave remote status unverified for ${object.deckId}.`);
    if (!Array.isArray(object.remote?.verifiedObjectIds) || object.remote.verifiedObjectIds.length) {
      errors.push(`Local plan must leave verifiedObjectIds empty for ${object.deckId}.`);
    }
    if (object.remote?.thumbnailVerified !== false) {
      errors.push(`Local plan must leave thumbnailVerified false for ${object.deckId}.`);
    }
    if (Object.hasOwn(object, 'emitted')) errors.push(`Object ${object.deckId} incorrectly claims emitted state before connector execution.`);
    for (const id of object.planned?.apiObjectIds || []) {
      if (!created.has(id)) errors.push(`Object mapping ${object.deckId} references uncreated API object ${id}.`);
    }
    for (const id of object.planned?.visualApiObjectIds || []) {
      if (!created.has(id)) errors.push(`Object mapping ${object.deckId} references uncreated visual API object ${id}.`);
    }
  }

  const chartObjects = objects.filter((object) => object.authored?.requestedTypes?.includes('chart'));
  const nativeSheetsChartObjects = chartObjects.filter((object) => object.planned?.nativeTypes?.includes('sheets-chart'));
  const assetsById = new Map((plan.assets || []).map((asset) => [asset.id, asset]));
  if (sheetsChartCount !== nativeSheetsChartObjects.length) {
    errors.push(`Linked Sheets chart request/object drift: ${sheetsChartCount} requests for ${nativeSheetsChartObjects.length} native chart objects.`);
  }
  for (const chart of chartObjects) {
    if (chart.authored?.priority !== 'visual' && chart.planned?.decision === 'raster-background') {
      const visualIds = chart.planned?.visualApiObjectIds || [];
      if (visualIds.length !== 1) {
        errors.push(`Chart ${chart.deckId} must own exactly one isolated raster fallback object.`);
      } else {
        const asset = assetsById.get(visualIds[0]);
        if (!asset || asset.role !== 'chart-raster-fallback') {
          errors.push(`Chart ${chart.deckId} isolated raster fallback is missing from the asset ledger.`);
        }
      }
    }
    if (chart.planned?.decision === 'native' && !chart.planned?.nativeTypes?.includes('sheets-chart')) {
      errors.push(`Chart ${chart.deckId} claims native without a linked Sheets chart type.`);
    } else if (chart.planned?.nativeTypes?.includes('sheets-chart')
      && (chart.planned?.editSurface?.application !== 'google-sheets'
        || chart.planned?.editSurface?.mode !== 'linked'
        || !String(chart.planned?.editSurface?.spreadsheetId || '').trim()
        || !Number.isInteger(chart.planned?.editSurface?.chartId))) {
      errors.push(`Linked chart ${chart.deckId} does not disclose that chart data is edited in Google Sheets.`);
    } else if (chart.planned?.nativeTypes?.includes('sheets-chart')) {
      const chartRequest = (chart.planned?.apiObjectIds || [])
        .map((id) => sheetsChartRequestsById.get(id))
        .find(Boolean);
      if (!chartRequest) {
        errors.push(`Linked chart ${chart.deckId} has no matching createSheetsChart request.`);
      } else if (chartRequest.spreadsheetId !== chart.planned.editSurface.spreadsheetId
        || chartRequest.chartId !== chart.planned.editSurface.chartId) {
        errors.push(`Linked chart ${chart.deckId} request and editSurface source IDs do not match.`);
      }
    } else if (chart.planned?.decision !== 'raster-background' && !chart.planned?.reasons?.some((reason) => /Sheets chart/i.test(reason))) {
      warnings.push(`Chart ${chart.deckId} is not clearly reconciled to a Sheets or raster path.`);
    }
  }

  const summary = plan.summary || {};
  const requiredObjects = objects.filter((object) => object.authored?.priority === 'required');
  const preferredObjects = objects.filter((object) => object.authored?.priority === 'preferred');
  const visualObjects = objects.filter((object) => object.authored?.priority === 'visual');
  const isNative = (object) => object.planned?.decision === 'native' && nativeTypeStatus(object).complete && (object.planned?.apiObjectIds || []).length > 0;
  const nativeRequired = requiredObjects.filter(isNative).length;
  const nativePreferred = preferredObjects.filter(isNative).length;
  const partialRequired = requiredObjects.filter((object) => object.planned?.decision === 'partial-native').length;
  const partialPreferred = preferredObjects.filter((object) => object.planned?.decision === 'partial-native').length;
  const requiredCoverage = requiredObjects.length ? nativeRequired / requiredObjects.length : 1;
  const preferredCoverage = preferredObjects.length ? nativePreferred / preferredObjects.length : 1;
  const expectedEditableTotal = requiredObjects.length + preferredObjects.length;
  const weightedCoverage = expectedEditableTotal
    ? ((nativeRequired * 2) + nativePreferred) / ((requiredObjects.length * 2) + preferredObjects.length)
    : 1;
  const requiredTextCharacters = requiredObjects
    .filter((object) => object.authored?.requestedTypes?.includes('text'))
    .reduce((sum, object) => sum + String(object.authored?.text || '').length, 0);
  const plannedRequiredTextCharacters = requiredObjects
    .filter((object) => object.authored?.requestedTypes?.includes('text') && object.planned?.nativeTypes?.includes('text'))
    .reduce((sum, object) => sum + String(object.authored?.text || '').length, 0);
  const requiredTextCoverage = requiredTextCharacters ? plannedRequiredTextCharacters / requiredTextCharacters : 1;
  const rasterFallbackObjects = objects.filter((object) => object.authored?.priority !== 'visual' && object.planned?.decision === 'raster-background').length;
  const compare = (actual, expected, label) => {
    const numeric = Number(actual);
    if (!Number.isFinite(numeric) || Math.abs(numeric - Number(expected)) > 0.0001) {
      errors.push(`${label} summary drift: expected ${expected}, found ${actual}.`);
    }
  };
  compare(summary.semanticObjects?.total, objects.length, 'semanticObjects.total');
  compare(summary.semanticObjects?.editableTotal, expectedEditableTotal, 'semanticObjects.editableTotal');
  compare(summary.semanticObjects?.required, requiredObjects.length, 'semanticObjects.required');
  compare(summary.semanticObjects?.preferred, preferredObjects.length, 'semanticObjects.preferred');
  compare(summary.semanticObjects?.visual, visualObjects.length, 'semanticObjects.visual');
  compare(summary.plannedNativeObjects?.required, nativeRequired, 'plannedNativeObjects.required');
  compare(summary.plannedNativeObjects?.preferred, nativePreferred, 'plannedNativeObjects.preferred');
  compare(summary.plannedNativeObjects?.total, nativeRequired + nativePreferred, 'plannedNativeObjects.total');
  compare(summary.plannedNativeObjects?.linkedSheetsCharts, nativeSheetsChartObjects.length, 'plannedNativeObjects.linkedSheetsCharts');
  compare(summary.partialNativeObjects?.required, partialRequired, 'partialNativeObjects.required');
  compare(summary.partialNativeObjects?.preferred, partialPreferred, 'partialNativeObjects.preferred');
  compare(summary.partialNativeObjects?.total, partialRequired + partialPreferred, 'partialNativeObjects.total');
  compare(summary.coverage?.required, requiredCoverage, 'coverage.required');
  compare(summary.coverage?.preferred, preferredCoverage, 'coverage.preferred');
  compare(summary.coverage?.weighted, weightedCoverage, 'coverage.weighted');
  compare(summary.coverage?.requiredTextCharacters, requiredTextCoverage, 'coverage.requiredTextCharacters');
  compare(summary.rasterFallbackObjects, rasterFallbackObjects, 'rasterFallbackObjects');
  compare(summary.remoteVerifiedObjects, 0, 'remoteVerifiedObjects');
  if (requiredCoverage < 1) errors.push(`Required planned native coverage is ${requiredCoverage.toFixed(4)}.`);
  if (plan.qa?.remoteStatus !== 'unverified') errors.push('Plan must not claim remote verification before connector execution.');
  for (const reported of plan.qa?.errors || []) errors.push(`Plan-reported error: ${reported}`);

  return {
    path: resolved,
    plan,
    errors: Array.from(new Set(errors)),
    warnings: Array.from(new Set([...(plan.qa?.warnings || []), ...warnings])),
    metrics: {
      slides: plan.slides?.length || 0,
      batches: batches.length,
      requests: requestCount,
      images: imageRequestCount,
      linkedSheetsCharts: sheetsChartCount,
      assets: plan.assets?.length || 0,
      objects: objects.length,
      requiredCoverage,
      preferredCoverage,
      remoteStatus: plan.qa?.remoteStatus,
    },
  };
}

export async function runCli(argv = process.argv.slice(2)) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) usage();
  const report = await inspectGoogleSlidesPlan(argv[0]);
  console.log(`Google Slides plan QA: ${report.path}`);
  console.log(`Slides=${report.metrics.slides} Objects=${report.metrics.objects} Requests=${report.metrics.requests} Batches=${report.metrics.batches} Assets=${report.metrics.assets}`);
  console.log(`Coverage required=${(Number(report.metrics.requiredCoverage || 0) * 100).toFixed(1)}% preferred=${(Number(report.metrics.preferredCoverage || 0) * 100).toFixed(1)}% remote=${report.metrics.remoteStatus}`);
  if (report.metrics.linkedSheetsCharts) console.log(`Linked Sheets charts=${report.metrics.linkedSheetsCharts}`);
  report.warnings.forEach((warning) => console.warn(`[warning] ${warning}`));
  if (report.errors.length) {
    report.errors.forEach((error) => console.error(`[error] ${error}`));
    process.exitCode = 1;
  } else {
    console.log('PASS: direct Google Slides plan is structurally valid and makes no PPTX upload/import request.');
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  runCli().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exit(1);
  });
}
