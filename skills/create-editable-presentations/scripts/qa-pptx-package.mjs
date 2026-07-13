#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';

function usage(message = '') {
  if (message) console.error(`\n${message}\n`);
  console.error(`Usage:
  node scripts/qa-pptx-package.mjs <deck.pptx>

Checks:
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
  const unknown = argv.filter((arg) => arg.startsWith('--'));
  if (unknown.length) usage(`Unknown option: ${unknown[0]}`);
  if (positional.length !== 1) usage('Expected exactly one PPTX path.');
  return positional[0];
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

async function main() {
  const input = path.resolve(parseArgs(process.argv.slice(2)));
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

  let numericIdCount = 0;
  for (const slidePath of slidePaths) {
    const xml = await zip.file(slidePath).async('string');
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
  console.log(`  slides=${slidePaths.length} cNvPr=${numericIdCount} overrides=${overrideCount} internalRels=${internalRelationshipCount} editableCharts=${editableChartCount} chartWorkbooks=${chartWorkbookCount}`);
}

await main();
