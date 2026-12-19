#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { decodeCapturePng } from './capture-png.mjs';
import { DEVICE_SCALE_FACTORS } from './browser-options.mjs';

function usage(message = '') {
  if (message) console.error(`\n${message}\n`);
  console.error(`Usage:
  node scripts/qa-pptx-package.mjs <deck.pptx> [--require-text-audit]

Checks:
  - slide text against a Chromium snapshot in the companion manifest when available
    --require-text-audit fails if that snapshot is missing
  - embedded full-slide PNG dimensions against the companion manifest for hybrid and image exports
  - duplicate numeric p:cNvPr ids within each slide
  - missing [Content_Types].xml Override parts
  - missing or unsafe internal relationship targets (External targets are ignored)
  - native chart parts are slide-referenced and linked to a valid embedded XLSX workbook
`);
  process.exit(message ? 1 : 0);
}

function parseArgs(argv) {
  if (argv.includes('-h') || argv.includes('--help')) usage();
  const positional = argv.filter((arg) => !arg.startsWith('--'));
  const unknown = argv.filter((arg) => arg.startsWith('--') && arg !== '--require-text-audit');
  if (unknown.length) usage(`Unknown option: ${unknown[0]}`);
  if (positional.length !== 1) usage('Expected exactly one PPTX path.');
  return { input: path.resolve(positional[0]), requireAudit: argv.includes('--require-text-audit') };
}

function xmlDecode(value = '') {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number.parseInt(decimal, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function attribute(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, 'i'));
  return match ? xmlDecode(match[2]) : null;
}

function canonicalPartName(value) {
  if (typeof value !== 'string') return null;
  const withoutSuffix = value.split('#', 1)[0].split('?', 1)[0].replace(/\\/g, '/');
  let decoded = withoutSuffix;
  try {
    decoded = decodeURIComponent(withoutSuffix);
  } catch {
    // Keep the literal package path when it is not valid percent-encoded text.
  }
  const normalized = path.posix.normalize(decoded.replace(/^\/+/, ''));
  if (!normalized || normalized === '.' || normalized === '..' || normalized.startsWith('../')) return null;
  return normalized;
}

function relationshipBase(relPath) {
  if (relPath === '_rels/.rels') return '';
  const marker = '/_rels/';
  const markerIndex = relPath.lastIndexOf(marker);
  if (markerIndex < 0 || !relPath.endsWith('.rels')) return null;
  const ownerDir = relPath.slice(0, markerIndex);
  const ownerName = path.posix.basename(relPath).slice(0, -'.rels'.length);
  return path.posix.dirname(path.posix.join(ownerDir, ownerName));
}

function resolveRelationshipTarget(relPath, target) {
  const base = relationshipBase(relPath);
  if (base === null || typeof target !== 'string' || !target.trim()) return null;
  const cleanTarget = target.split('#', 1)[0].split('?', 1)[0].replace(/\\/g, '/');
  const joined = cleanTarget.startsWith('/')
    ? cleanTarget.replace(/^\/+/, '')
    : path.posix.join(base, cleanTarget);
  return canonicalPartName(joined);
}

function addError(errors, code, location, message) {
  errors.push({ code, location, message });
}

function formatError(error) {
  return `  [${error.code}] ${error.location}: ${error.message}`;
}

async function readManifest(input) {
  const companion = path.join(path.dirname(input), path.parse(input).name + '.manifest.json');
  try {
    return JSON.parse(await readFile(companion, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function captureSize(manifest, errors) {
  if (!['hybrid', 'image'].includes(manifest?.mode)) return null;
  const { viewport, deviceScaleFactor = 1 } = manifest;
  if (!DEVICE_SCALE_FACTORS.includes(deviceScaleFactor)
      || ![viewport?.width, viewport?.height].every(n => Number.isInteger(n) && n > 0)) {
    addError(errors, 'capture.settings', 'manifest', 'Expected a positive integer viewport and deviceScaleFactor of 1, 2 or 3.');
    return null;
  }
  return { width: viewport.width * deviceScaleFactor, height: viewport.height * deviceScaleFactor };
}

async function checkCapture(zip, xml, slidePath, description, expected, errors) {
  const picture = (xml.match(/<p:pic\b[^>]*>[\s\S]*?<\/p:pic>/g) ?? []).find(pic =>
    attribute(pic.match(/<p:cNvPr\b[^>]*>/)?.[0] ?? '', 'descr') === description);
  const id = attribute(picture?.match(/<a:blip\b[^>]*>/)?.[0] ?? '', 'r:embed');
  const relPath = `ppt/slides/_rels/${path.posix.basename(slidePath)}.rels`;
  const rels = await zip.file(relPath)?.async('string');
  const relation = (rels?.match(/<(?:\w+:)?Relationship\b[^>]*>/gi) ?? []).find(tag =>
    id && attribute(tag, 'Id') === id && /\/image$/i.test(attribute(tag, 'Type')) &&
    attribute(tag, 'TargetMode')?.trim().toLowerCase() !== 'external');
  const target = relation && resolveRelationshipTarget(relPath, attribute(relation, 'Target'));
  const png = target && await zip.file(target)?.async('nodebuffer');
  if (!png) {
    addError(errors, 'capture.missing', slidePath, 'Missing embedded PNG for ' + description + '.');
    return;
  }
  try {
    const { width, height, raw } = decodeCapturePng(png, expected);
    if (width !== expected.width || height !== expected.height) {
      addError(errors, 'capture.size', target, `${description} is ${width}x${height}, expected ${expected.width}x${expected.height}.`);
    } else if (!raw) {
      addError(errors, 'capture.format', target, 'Expected a non-interlaced 8-bit RGB or RGBA PNG.');
    }
  } catch (error) {
    addError(errors, 'capture.format', target, 'Invalid PNG. ' + error.message);
  }
}

function slideText(xml) {
  // Runs can split a single word. Only line and paragraph breaks separate words.
  const tokens = xml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>|<\/a:p>|<a:br\b[^>]*>/g);
  return Array.from(tokens, m => m[1] === undefined ? '\n' : xmlDecode(m[1])).join('').trimEnd();
}

function sameCellPosition(cell, part) {
  if (cell.row !== part.row || cell.col !== part.col) return false;
  // Native tables carry their own grid. For boxy text also check the actual
  // translation, since moving a shape leaves its authored name unchanged.
  if (part.offset === undefined || cell.x === undefined || cell.y === undefined) return true;
  if (!part.offset) return false;
  return ['x', 'y'].every(axis => {
    const value = attribute(part.offset, axis);
    return value !== null && Math.abs(Number(value) - cell[axis] * 914400) <= 1;
  });
}

function checkBrowserText(xml, reference, slidePath, errors) {
  if (!Array.isArray(reference)) {
    addError(errors, 'text.snapshot', slidePath, 'Missing browser text for slide.');
    return;
  }
  const actual = new Map();
  const normalize = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ');
  for (const match of xml.matchAll(/<p:(sp|graphicFrame)\b[^>]*>([\s\S]*?)<\/p:\1>/g)) {
    const shape = match[2];
    const props = shape.match(/<p:cNvPr\b[^>]*>/)?.[0] ?? '';
    if (/^(1|true)$/i.test(attribute(props, 'hidden')?.trim())) continue;
    const name = attribute(props, 'name');
    const boxy = name?.match(/%r(\d+)c(\d+)$/);
    const encodedId = boxy ? name.slice(0, boxy.index) : name;
    const id = encodedId?.replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    const parts = actual.get(id) ?? [];
    if (/<a:tbl\b/.test(shape)) {
      // OOXML includes a slot for every covered cell in a merge.
      const rows = shape.match(/<a:tr\b[^>]*>[\s\S]*?<\/a:tr>/g) ?? [];
      for (const [row, tr] of rows.entries()) {
        const cells = tr.match(/<a:tc\b[^>]*?(?:\/>|>[\s\S]*?<\/a:tc>)/g) ?? [];
        for (const [col, tc] of cells.entries()) {
          const text = slideText(tc);
          if (text.trim()) parts.push({ row, col, text });
        }
      }
    } else {
      const text = slideText(shape);
      if (text.trim()) parts.push(boxy ? {
        row: Number(boxy[1]), col: Number(boxy[2]), text,
        offset: shape.match(/<a:off\b[^>]*>/)?.[0] ?? null,
      } : { text });
    }
    if (parts.length) actual.set(id, parts);
  }
  for (const { id, text, cells, caption } of reference) {
    const all = actual.get(id) ?? [];
    // Earlier manifests stored only the nonempty cell strings.
    const grid = cells && typeof cells[0] !== 'string';
    const parts = grid ? all.filter(part => part.row !== undefined) : all;
    const extra = grid ? all.filter(part => part.row === undefined).map(part => part.text).join('') : '';
    const expected = cells?.filter(cell => typeof cell === 'string' || cell.text.trim());
    const matches = expected
      ? normalize(caption ?? '') === normalize(extra)
      && expected.length === parts.length && expected.every((cell, i) => {
        const part = parts[i];
        if (typeof cell === 'string') return normalize(cell) === normalize(part.text);
        return sameCellPosition(cell, part) && normalize(cell.text) === normalize(part.text);
      })
      : normalize(parts.map(part => part.text).join('')) === normalize(text);
    if (!id || !matches) {
      addError(errors, 'text.mismatch', slidePath, 'Visible text differs for ' + (id || 'unannotated content') + '.');
    }
    actual.delete(id);
  }
  for (const id of actual.keys()) addError(errors, 'text.mismatch', slidePath, 'Unexpected text in ' + id + '.');
}

async function main() {
  const { input, requireAudit } = parseArgs(process.argv.slice(2));
  let zip;
  try {
    zip = await JSZip.loadAsync(await readFile(input));
  } catch (error) {
    console.error(`PPTX package QA failed: ${input}`);
    console.error(`  [package.open] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }

  const errors = [];
  const entryNames = new Set(Object.keys(zip.files).filter((name) => !zip.files[name].dir));
  const comparableEntryNames = new Set(
    [...entryNames].flatMap((name) => {
      const canonical = canonicalPartName(name);
      return canonical ? [name, canonical] : [name];
    }),
  );
  const slidePaths = [...entryNames]
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));

  const manifest = await readManifest(input);
  const capture = captureSize(manifest, errors);
  const browserText = manifest?.slides?.some(slide => Object.hasOwn(slide, 'browserText'))
    ? manifest.slides.map(slide => slide.browserText) : null;
  if (browserText && browserText.length !== slidePaths.length) {
    addError(errors, 'text.slide-count', 'presentation', 'Browser and PPTX slide counts differ.');
  }
  if (!browserText && requireAudit) {
    addError(errors, 'text.snapshot', 'presentation', 'Export again with the editable profile and keep the companion manifest.');
  }

  let numericIdCount = 0;
  for (const slidePath of slidePaths) {
    const xml = await zip.file(slidePath).async('string');
    const number = Number(slidePath.match(/slide(\d+)\.xml$/i)[1]);
    if (browserText) checkBrowserText(xml, browserText[number - 1], slidePath, errors);
    if (capture) {
      const description = manifest.mode === 'hybrid' ? `Slide ${number} background` : `Slide ${number}`;
      await checkCapture(zip, xml, slidePath, description, capture, errors);
    }
    const seen = new Map();
    const tags = xml.match(/<p:cNvPr\b[^>]*>/gi) ?? [];
    for (const tag of tags) {
      const rawId = attribute(tag, 'id');
      if (rawId === null || !/^\d+$/.test(rawId.trim())) continue;
      numericIdCount += 1;
      const id = BigInt(rawId.trim()).toString();
      const name = attribute(tag, 'name') || '(unnamed)';
      if (seen.has(id)) {
        addError(
          errors,
          'slide.cNvPr-id-duplicate',
          slidePath,
          `numeric id ${id} is used by both "${seen.get(id)}" and "${name}"`,
        );
      } else {
        seen.set(id, name);
      }
    }
  }

  let overrideCount = 0;
  const contentTypesPath = '[Content_Types].xml';
  const contentTypesEntry = zip.file(contentTypesPath);
  if (!contentTypesEntry) {
    addError(errors, 'content-types.missing', contentTypesPath, 'required package part is missing');
  } else {
    const xml = await contentTypesEntry.async('string');
    const tags = xml.match(/<(?:\w+:)?Override\b[^>]*>/gi) ?? [];
    for (const tag of tags) {
      overrideCount += 1;
      const partName = attribute(tag, 'PartName');
      const target = canonicalPartName(partName);
      if (!partName || !target) {
        addError(errors, 'content-types.override-invalid', contentTypesPath, `invalid Override PartName ${JSON.stringify(partName)}`);
      } else if (!comparableEntryNames.has(target)) {
        addError(errors, 'content-types.override-missing', contentTypesPath, `Override target does not exist: /${target}`);
      }
    }
  }

  let internalRelationshipCount = 0;
  const referencedChartParts = new Set();
  const relationshipPaths = [...entryNames].filter((name) => /(?:^|\/)\_rels\/[^/]+\.rels$/i.test(name));
  for (const relPath of relationshipPaths) {
    const xml = await zip.file(relPath).async('string');
    const tags = xml.match(/<(?:\w+:)?Relationship\b[^>]*>/gi) ?? [];
    for (const tag of tags) {
      const targetMode = attribute(tag, 'TargetMode');
      if (targetMode?.trim().toLowerCase() === 'external') continue;
      internalRelationshipCount += 1;
      const relationshipId = attribute(tag, 'Id') || '(unknown id)';
      const relationshipType = attribute(tag, 'Type') || '';
      const target = attribute(tag, 'Target');
      const resolved = resolveRelationshipTarget(relPath, target);
      if (!target || !resolved) {
        addError(
          errors,
          'relationship.target-invalid',
          relPath,
          `${relationshipId} has an empty or package-external internal target: ${JSON.stringify(target)}`,
        );
      } else if (!comparableEntryNames.has(resolved)) {
        addError(errors, 'relationship.target-missing', relPath, `${relationshipId} target does not exist: ${target} -> /${resolved}`);
      } else if (/\/chart$/i.test(relationshipType) && /^ppt\/charts\/chart\d+\.xml$/i.test(resolved)) {
        referencedChartParts.add(resolved);
      }
    }
  }

  const chartPaths = [...entryNames]
    .filter((name) => /^ppt\/charts\/chart\d+\.xml$/i.test(name))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  let editableChartCount = 0;
  let chartWorkbookCount = 0;
  for (const chartPath of chartPaths) {
    const chartXml = await zip.file(chartPath).async('string');
    if (!referencedChartParts.has(chartPath)) {
      addError(errors, 'chart.unreferenced', chartPath, 'chart part is not referenced by a slide relationship');
    }
    if (!(chartXml.match(/<(?:\w+:)?ser\b/gi) ?? []).length) {
      addError(errors, 'chart.series-missing', chartPath, 'native chart has no series data');
    }

    const externalDataTag = chartXml.match(/<(?:\w+:)?externalData\b[^>]*>/i)?.[0] || '';
    const relationshipId = attribute(externalDataTag, 'r:id');
    if (!externalDataTag || !relationshipId) {
      addError(errors, 'chart.external-data-missing', chartPath, 'native chart is not linked to editable externalData');
      continue;
    }

    const chartRelPath = path.posix.join(
      path.posix.dirname(chartPath),
      '_rels',
      `${path.posix.basename(chartPath)}.rels`,
    );
    const chartRelEntry = zip.file(chartRelPath);
    if (!chartRelEntry) {
      addError(errors, 'chart.relationships-missing', chartRelPath, `${chartPath} has no relationships part`);
      continue;
    }

    const chartRelXml = await chartRelEntry.async('string');
    const relation = (chartRelXml.match(/<(?:\w+:)?Relationship\b[^>]*>/gi) ?? [])
      .find((tag) => attribute(tag, 'Id') === relationshipId);
    if (!relation) {
      addError(errors, 'chart.external-data-relationship-missing', chartRelPath, `${relationshipId} referenced by ${chartPath} does not exist`);
      continue;
    }
    if (attribute(relation, 'TargetMode')?.trim().toLowerCase() === 'external') {
      addError(errors, 'chart.external-data-external', chartRelPath, `${relationshipId} points outside the PPTX package`);
      continue;
    }

    const workbookPath = resolveRelationshipTarget(chartRelPath, attribute(relation, 'Target'));
    if (!workbookPath || !/^ppt\/embeddings\/.*\.xlsx$/i.test(workbookPath)) {
      addError(errors, 'chart.workbook-target-invalid', chartRelPath, `${relationshipId} does not target an embedded XLSX workbook`);
      continue;
    }
    const workbookEntry = zip.file(workbookPath);
    if (!workbookEntry) {
      addError(errors, 'chart.workbook-missing', workbookPath, `embedded workbook for ${chartPath} is missing`);
      continue;
    }

    try {
      const workbookZip = await JSZip.loadAsync(await workbookEntry.async('nodebuffer'));
      const worksheets = Object.keys(workbookZip.files).filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
      if (!workbookZip.file('xl/workbook.xml') || !worksheets.length) {
        addError(errors, 'chart.workbook-invalid', workbookPath, 'embedded XLSX lacks xl/workbook.xml or worksheet data');
        continue;
      }
      chartWorkbookCount += 1;
      editableChartCount += 1;
    } catch (error) {
      addError(errors, 'chart.workbook-invalid', workbookPath, error instanceof Error ? error.message : String(error));
    }
  }

  if (errors.length) {
    console.error(`PPTX package QA failed: ${input}`);
    console.error(`  ${errors.length} error${errors.length === 1 ? '' : 's'}`);
    errors.forEach((error) => console.error(formatError(error)));
    process.exitCode = 1;
    return;
  }

  console.log(`PPTX package QA passed: ${input}`);
  if (capture) console.log(`  Embedded slide PNGs matched ${capture.width}x${capture.height} pixels.`);
  console.log(browserText ? '  Browser text matched on all slides (' + browserText.length + ').' : '  Browser text not checked (no snapshot).');
  console.log(`  slides=${slidePaths.length} cNvPr=${numericIdCount} overrides=${overrideCount} internalRels=${internalRelationshipCount} editableCharts=${editableChartCount} chartWorkbooks=${chartWorkbookCount}`);
}

await main();
