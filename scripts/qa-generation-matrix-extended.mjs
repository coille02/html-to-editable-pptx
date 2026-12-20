#!/usr/bin/env node

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const fixtureDir = path.join(repoRoot, 'examples', 'generation-matrix-extended');

function usage(message = '') {
  if (message) console.error(message);
  console.log(`Usage: node scripts/qa-generation-matrix-extended.mjs [--out-dir <path>]

Generates ten authored presentation fixtures as eleven PPTX outputs, then checks
HTML QA policy, manifest reconciliation, PPTX package integrity, and targeted
OOXML contracts. Visual inspection of rendered slides remains a separate gate.`);
  process.exit(message ? 1 : 0);
}

function parseArgs(argv) {
  let outDir = '';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') usage();
    if (arg === '--out-dir') {
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) usage('--out-dir requires a path.');
      outDir = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--out-dir=')) {
      outDir = arg.slice('--out-dir='.length);
      if (!outDir) usage('--out-dir requires a non-empty path.');
    } else {
      usage(`Unknown argument: ${arg}`);
    }
  }
  return {
    outDir: path.join(
      path.resolve(outDir || os.tmpdir()),
      `html-pptx-generation-matrix-extended-${Date.now()}-${process.pid}`,
    ),
  };
}

const { outDir: outputRoot } = parseArgs(process.argv.slice(2));

function tail(value, size = 6000) {
  const text = String(value || '');
  return text.length > size ? text.slice(-size) : text;
}

function count(text, needle) {
  if (needle instanceof RegExp) return (String(text).match(needle) || []).length;
  return String(text).split(String(needle)).length - 1;
}

function failRun(label, message, result, combined) {
  throw new Error(`${label}: ${message}\n--- subprocess output ---\n${tail(combined)}\n--- end output ---`);
}

function runNode(label, script, args = [], expected = {}) {
  const result = spawnSync(process.execPath, [path.join(repoRoot, script), ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: expected.timeoutMs ?? 240000,
    windowsHide: true,
  });
  const combined = `${result.stdout || ''}${result.stderr || ''}`;
  if (result.error) {
    throw new Error(`${label}: subprocess failed (${result.error.code || result.error.message})\n${tail(combined)}`);
  }
  if (result.status === null) {
    failRun(label, `subprocess ended without an exit status${result.signal ? ` (signal ${result.signal})` : ''}`, result, combined);
  }
  const expectedStatus = expected.status ?? 0;
  if (result.status !== expectedStatus) {
    failRun(label, `expected exit ${expectedStatus}, received ${result.status}`, result, combined);
  }
  for (const token of expected.includes || []) {
    if (!combined.includes(token)) failRun(label, `missing expected token ${JSON.stringify(token)}`, result, combined);
  }
  for (const token of expected.excludes || []) {
    if (combined.includes(token)) failRun(label, `found forbidden token ${JSON.stringify(token)}`, result, combined);
  }
  for (const exact of expected.counts || []) {
    const actual = count(combined, exact.token);
    if (actual !== exact.value) {
      failRun(label, `expected ${exact.value} occurrence(s) of ${JSON.stringify(exact.token)}, received ${actual}`, result, combined);
    }
  }
  console.log(`✓ ${label}`);
  return combined;
}

function fixture(name) {
  return path.relative(repoRoot, path.join(fixtureDir, name));
}

async function requireFile(filePath, label) {
  try {
    await access(filePath);
  } catch {
    throw new Error(`${label} is missing: ${filePath}`);
  }
}

function manifestObjects(manifest) {
  return (manifest.slides || []).flatMap((slide) => slide.objects || []);
}

function manifestCoverage(manifest) {
  const objects = manifestObjects(manifest);
  const required = objects.filter((object) => (object.authored?.priority || object.priority) === 'required');
  const preferred = objects.filter((object) => (object.authored?.priority || object.priority) === 'preferred');
  const visual = objects.filter((object) => (object.authored?.priority || object.priority) === 'visual');
  const emittedRequired = required.filter((object) => object.emitted?.complete).length;
  const emittedPreferred = preferred.filter((object) => object.emitted?.complete).length;
  const weightedDenominator = (required.length * 2) + preferred.length;
  return {
    required: required.length,
    preferred: preferred.length,
    visual: visual.length,
    emittedRequired,
    emittedPreferred,
    requiredCoverage: required.length ? emittedRequired / required.length : 1,
    preferredCoverage: preferred.length ? emittedPreferred / preferred.length : 1,
    weightedCoverage: weightedDenominator ? ((emittedRequired * 2) + emittedPreferred) / weightedDenominator : 1,
  };
}

function assertClose(actual, expected, label, epsilon = 0.0001) {
  assert.ok(Math.abs(Number(actual) - Number(expected)) <= epsilon, `${label}: expected ${expected}, received ${actual}`);
}

function assertManifestSummary(record) {
  const calculated = manifestCoverage(record.manifest);
  const summary = record.manifest.summary || {};
  assert.equal(summary.semanticObjects?.required, calculated.required, `${record.id}: required summary drift`);
  assert.equal(summary.semanticObjects?.preferred, calculated.preferred, `${record.id}: preferred summary drift`);
  assert.equal(summary.semanticObjects?.visual, calculated.visual, `${record.id}: visual summary drift`);
  assert.equal(summary.emittedObjects?.required, calculated.emittedRequired, `${record.id}: emitted required summary drift`);
  assert.equal(summary.emittedObjects?.preferred, calculated.emittedPreferred, `${record.id}: emitted preferred summary drift`);
  assertClose(summary.coverage?.required, calculated.requiredCoverage, `${record.id}: required coverage drift`);
  assertClose(summary.coverage?.preferred, calculated.preferredCoverage, `${record.id}: preferred coverage drift`);
  assertClose(summary.coverage?.weighted, calculated.weightedCoverage, `${record.id}: weighted coverage drift`);
  assert.equal(calculated.emittedRequired, calculated.required, `${record.id}: a required object was not emitted completely`);
  return calculated;
}

async function zipText(zip, name) {
  const entry = zip.file(name);
  return entry ? entry.async('string') : '';
}

function zipNames(zip, pattern) {
  return Object.keys(zip.files).filter((name) => pattern.test(name));
}

function pictureBlocks(slideXml) {
  return [...slideXml.matchAll(/<p:pic\b[^>]*>[\s\S]*?<\/p:pic\s*>/g)].map((match) => match[0]);
}

function shapeBlocks(slideXml) {
  return [...slideXml.matchAll(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp\s*>/g)].map((match) => match[0]);
}

function xmlAttributes(tag) {
  const attributes = {};
  for (const match of String(tag || '').matchAll(/([:\w.-]+)\s*=\s*"([^"]*)"/g)) attributes[match[1]] = match[2];
  return attributes;
}

function firstTag(block, qualifiedName) {
  const match = String(block || '').match(new RegExp(`<${qualifiedName}\\b[^>]*\\/?>`));
  return match?.[0] || '';
}

function pictureExtent(block) {
  const attributes = xmlAttributes(firstTag(block, 'a:ext'));
  return attributes.cx !== undefined && attributes.cy !== undefined
    ? { width: Number(attributes.cx), height: Number(attributes.cy) }
    : null;
}

function pictureOffset(block) {
  const attributes = xmlAttributes(firstTag(block, 'a:off'));
  return attributes.x !== undefined && attributes.y !== undefined
    ? { x: Number(attributes.x), y: Number(attributes.y) }
    : null;
}

async function partRelationships(zip, partName) {
  const relsName = path.posix.join(path.posix.dirname(partName), '_rels', `${path.posix.basename(partName)}.rels`);
  const relsXml = await zipText(zip, relsName);
  const relationships = new Map();
  for (const match of relsXml.matchAll(/<Relationship\b[^>]*\/>/g)) {
    const attributes = xmlAttributes(match[0]);
    if (!attributes.Id || !attributes.Target || attributes.TargetMode === 'External') continue;
    const target = attributes.Target.startsWith('/')
      ? attributes.Target.slice(1)
      : path.posix.normalize(path.posix.join(path.posix.dirname(partName), attributes.Target));
    relationships.set(attributes.Id, { ...attributes, target });
  }
  return relationships;
}

function chartSeries(block) {
  const textBlock = block.match(/<c:tx\b[^>]*>[\s\S]*?<\/c:tx\s*>/)?.[0] || '';
  const name = textBlock.match(/<c:v\b[^>]*>([^<]*)<\/c:v\s*>/)?.[1] || '';
  const valueBlock = block.match(/<c:val\b[^>]*>[\s\S]*?<\/c:val\s*>/)?.[0] || '';
  const values = [...valueBlock.matchAll(/<c:pt\b[^>]*>[\s\S]*?<c:v\b[^>]*>([^<]*)<\/c:v\s*>[\s\S]*?<\/c:pt\s*>/g)]
    .map((match) => Number(match[1]));
  return { name, values };
}

function objectById(record, id) {
  const object = manifestObjects(record.manifest).find((item) => item.id === id);
  assert.ok(object, `${record.id}: missing manifest object ${id}`);
  return object;
}

function entryByObjectId(record, id, type = '') {
  const entries = (record.manifest.slides || []).flatMap((slide) => slide.entries || []);
  const entry = entries.find((item) => item.objectId === id && (!type || item.type === type));
  assert.ok(entry, `${record.id}: missing manifest entry ${id}${type ? ` (${type})` : ''}`);
  return entry;
}

async function checkHtmlQa() {
  const clean = [
    '01-long-korean-lines.html',
    '02-mixed-script-symbols.html',
    '03-nested-zindex.html',
    '04-native-merged-table.html',
    '05-boxy-merged-table.html',
    '06-multiseries-negative-chart.html',
    '08-data-uri-image.html',
    '09-inline-svg-policy.html',
  ];
  // These fixtures intentionally exercise full Korean sentences. Pin their
  // copy advisories and fail on every other warning, including layout issues.
  const sentences = [4, 1, 3, 2, 1, 1, 0, 0];
  for (const [index, name] of clean.entries()) {
    const output = runNode(`HTML QA ${name}`, 'scripts/qa-html-deck.mjs', [fixture(name)], {
      excludes: ['\nErrors\n'],
    });
    const warnings = [...output.matchAll(/^- ([^:]+):/gm)].map(match => match[1]);
    assert.deepEqual(warnings, Array(sentences[index]).fill('copy.sentence'), name);
  }
  runNode('HTML QA 07 preview policy', 'scripts/qa-html-deck.mjs', [fixture('07-preview-chart-table.html')], {
    includes: ['pptx.chart-preview-skip'],
    excludes: ['\nErrors\n'],
    counts: [{ token: 'pptx.chart-preview-skip', value: 1 }],
  });
  runNode('HTML QA 10 annotated-default expected failure', 'scripts/qa-html-deck.mjs', [fixture('10-auto-text-minimal.html')], {
    status: 1,
    includes: ['pptx.uneditable-text'],
    counts: [
      { token: 'pptx.native-text', value: 2 },
      { token: 'pptx.native-low', value: 2 },
    ],
  });
  runNode('HTML QA painted-text collision sentinel', 'scripts/qa-html-deck.mjs', [fixture('qa-negative-visible-text-overlap.html')], {
    includes: ['layout.collision'],
    counts: [{ token: 'layout.collision', value: 1 }],
  });
}

async function checkManifestHardGateSentinels() {
  const outDir = path.join(outputRoot, 'qa-negative-text-fallback');
  await mkdir(outDir, { recursive: true });
  runNode('Export native-text fallback sentinel', 'scripts/export-html-editable-deck.mjs', [
    fixture('qa-negative-text-fallback.html'),
    outDir,
    '--profile=powerpoint-editable',
    '--theme=light',
  ]);
  runNode(
    'Manifest native-text hard gate sentinel',
    'scripts/qa-export-manifest.mjs',
    [path.join(outDir, 'qa-negative-text-fallback.hybrid.manifest.json')],
    { status: 1, includes: ['coverage.native-text'] },
  );
}

const exportSpecs = [
  { id: '01-long-korean-lines', file: '01-long-korean-lines.html' },
  { id: '02-mixed-script-symbols', file: '02-mixed-script-symbols.html' },
  { id: '03-nested-zindex', file: '03-nested-zindex.html' },
  { id: '04-native-merged-table', file: '04-native-merged-table.html', args: ['--table-mode=native'] },
  { id: '05-boxy-merged-table', file: '05-boxy-merged-table.html', args: ['--table-mode=boxy'] },
  { id: '06-multiseries-negative-chart', file: '06-multiseries-negative-chart.html' },
  { id: '07-primary', outName: '07-preview-chart-table-primary', file: '07-preview-chart-table.html' },
  { id: '07-preview', outName: '07-preview-chart-table-preview', file: '07-preview-chart-table.html', profile: 'preview-fidelity', allowPreviewSkip: true },
  { id: '08-data-uri-image', file: '08-data-uri-image.html' },
  { id: '09-inline-svg-policy', file: '09-inline-svg-policy.html' },
  { id: '10-auto-text-minimal', file: '10-auto-text-minimal.html', args: ['--native=auto-text'] },
];

async function exportAndValidate(spec) {
  const stem = path.basename(spec.file, '.html');
  const outDir = path.join(outputRoot, spec.outName || spec.id);
  await mkdir(outDir, { recursive: true });
  const profile = spec.profile || 'powerpoint-editable';
  runNode(`Export ${spec.id}`, 'scripts/export-html-editable-deck.mjs', [
    fixture(spec.file),
    outDir,
    `--profile=${profile}`,
    '--theme=light',
    ...(spec.args || []),
  ]);

  const pptxPath = path.join(outDir, `${stem}.hybrid.pptx`);
  const pdfPath = path.join(outDir, `${stem}.pdf`);
  const manifestPath = path.join(outDir, `${stem}.hybrid.manifest.json`);
  await requireFile(pptxPath, `${spec.id} PPTX`);
  await requireFile(pdfPath, `${spec.id} PDF`);
  await requireFile(manifestPath, `${spec.id} manifest`);

  const manifestArgs = [manifestPath, ...(spec.allowPreviewSkip ? ['--allow-preview-skip'] : [])];
  runNode(`Manifest QA ${spec.id}`, 'scripts/qa-export-manifest.mjs', manifestArgs);
  if (spec.allowPreviewSkip) {
    runNode(`Manifest strict sentinel ${spec.id}`, 'scripts/qa-export-manifest.mjs', [manifestPath], {
      status: 1,
      includes: ['coverage.preview-skip', 'coverage.chart'],
    });
  }
  const audit = profile === 'powerpoint-editable' ? ['--require-text-audit'] : [];
  runNode(`Package QA ${spec.id}`, 'scripts/qa-pptx-package.mjs', [pptxPath, ...audit]);

  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const zip = await JSZip.loadAsync(await readFile(pptxPath));
  const slideXml = await zipText(zip, 'ppt/slides/slide1.xml');
  assert.ok(slideXml, `${spec.id}: missing ppt/slides/slide1.xml`);
  const record = { ...spec, stem, outDir, pptxPath, pdfPath, manifestPath, manifest, zip, slideXml };
  record.coverage = assertManifestSummary(record);
  return record;
}

async function assertOoxmlContracts(records) {
  const byId = new Map(records.map((record) => [record.id, record]));

  const korean = byId.get('01-long-korean-lines');
  assert.ok(korean.slideXml.includes('한국어 장문도 의도한 줄에서 멈추고,'), '01: first planned Korean line missing from OOXML');
  assert.ok(korean.slideXml.includes('PowerPoint에서는 한 줄씩 안정적으로 편집되어야 한다'), '01: second planned Korean line missing from OOXML');

  const symbols = byId.get('02-mixed-script-symbols');
  for (const token of ['₩1,234,567', '€42,000', 'α + β = γ', '1×10⁶', 'CO₂']) {
    assert.ok(symbols.slideXml.includes(token), `02: mixed-script token missing from OOXML: ${token}`);
  }

  const zOrder = byId.get('03-nested-zindex');
  const connector = objectById(zOrder, 's1-connector');
  assert.equal(connector.emitted?.complete, true, '03: connector was not emitted completely');
  const zShapes = shapeBlocks(zOrder.slideXml);
  const connectorShapes = zShapes.filter((block) => block.includes('prst="line"') && block.includes('val="87A5D1"'));
  assert.equal(connectorShapes.length, 1, '03: expected one native connector shape containing line geometry and color 87A5D1');
  const nodeShapes = zShapes.filter((block) => block.includes('val="7BA1E7"') || block.includes('val="67B7A5"'));
  assert.equal(nodeShapes.length, 2, '03: expected two native node card shapes');
  const connectorIndex = zOrder.slideXml.indexOf(connectorShapes[0]);
  assert.ok(nodeShapes.every((block) => connectorIndex < zOrder.slideXml.indexOf(block)), '03: connector is not ordered behind both node shapes');

  const nativeTable = byId.get('04-native-merged-table');
  assert.equal(count(nativeTable.slideXml, /<a:tbl>/g), 1, '04: expected one native a:tbl');
  assert.equal(count(nativeTable.slideXml, /gridSpan="2"/g), 3, '04: expected three horizontal merged anchors');
  assert.equal(count(nativeTable.slideXml, /rowSpan="2"/g), 2, '04: expected two vertical merged anchors');
  assert.equal(count(nativeTable.slideXml, /hMerge="1"/g), 3, '04: expected three horizontal merge continuations');
  assert.equal(count(nativeTable.slideXml, /vMerge="1"/g), 2, '04: expected two vertical merge continuations');

  const boxyTable = byId.get('05-boxy-merged-table');
  assert.equal(count(boxyTable.slideXml, /<a:tbl>/g), 0, '05: boxy table unexpectedly emitted a native a:tbl');
  assert.ok(count(boxyTable.slideXml, /<p:sp>/g) >= 150, '05: boxy table did not emit the expected editable cell geometry');
  const boxyEntry = (boxyTable.manifest.slides || []).flatMap((slide) => slide.entries || []).find((entry) => entry.type === 'table');
  assert.equal(boxyEntry?.nativeDecision, 'boxy-table', '05: manifest did not record boxy-table output');

  const chart = byId.get('06-multiseries-negative-chart');
  const chartNames = zipNames(chart.zip, /^ppt\/charts\/chart\d+\.xml$/);
  assert.equal(chartNames.length, 1, '06: expected one native chart part');
  const chartXml = await zipText(chart.zip, chartNames[0]);
  assert.equal(count(chartXml, /<c:ser>/g), 2, '06: expected two chart series');
  for (const token of ['시리즈 파랑', '시리즈 코랄', '감소', '기준', '회복', '확장']) {
    assert.ok(chartXml.includes(token), `06: chart contract token missing: ${token}`);
  }
  const series = [...chartXml.matchAll(/<c:ser\b[^>]*>[\s\S]*?<\/c:ser\s*>/g)].map((match) => chartSeries(match[0]));
  assert.deepEqual(series.find((item) => item.name === '시리즈 파랑')?.values, [-18, 0, 26, 42], '06: blue series values drift');
  assert.deepEqual(series.find((item) => item.name === '시리즈 코랄')?.values, [12, -9, 0, 33], '06: coral series values drift');
  for (const item of series) {
    assert.ok(item.values.some((value) => value < 0), `06: ${item.name} lost its negative value`);
    assert.ok(item.values.some((value) => value === 0), `06: ${item.name} lost its zero value`);
    assert.ok(item.values.some((value) => value > 0), `06: ${item.name} lost its positive value`);
  }
  assert.ok(chartXml.includes('<c:min val="-20"/>'), '06: chart minimum axis value drift');
  assert.ok(chartXml.includes('<c:max val="50"/>'), '06: chart maximum axis value drift');
  assert.ok(chartXml.includes('<c:majorUnit val="10"/>'), '06: chart major axis unit drift');
  assert.equal(zipNames(chart.zip, /^ppt\/embeddings\/.*\.xlsx$/i).length, 1, '06: editable chart workbook embedding missing');

  const primary = byId.get('07-primary');
  const preview = byId.get('07-preview');
  assert.equal(zipNames(primary.zip, /^ppt\/charts\/chart\d+\.xml$/).length, 1, '07 primary: native chart missing');
  assert.equal(zipNames(primary.zip, /^ppt\/embeddings\/.*\.xlsx$/i).length, 1, '07 primary: chart workbook embedding missing');
  assert.equal(count(primary.slideXml, /<a:tbl>/g), 1, '07 primary: native table missing');
  assert.equal(zipNames(preview.zip, /^ppt\/charts\/chart\d+\.xml$/).length, 0, '07 preview: chart should be preserved only in the background');
  assert.equal(zipNames(preview.zip, /^ppt\/embeddings\/.*\.xlsx$/i).length, 0, '07 preview: skipped chart workbook should not be embedded');
  assert.equal(count(preview.slideXml, /<a:tbl>/g), 1, '07 preview: required preview-native table missing');
  const previewChart = objectById(preview, 's1-policy-chart');
  assert.ok(['preview-skip', 'preview-skipped'].includes(previewChart.resolved?.decision), '07 preview: chart decision is not preview-skipped');
  assert.equal(previewChart.emitted?.complete, false, '07 preview: skipped chart unexpectedly emitted');
  assert.equal(previewChart.previewSkipped, true, '07 preview: chart previewSkipped flag missing');
  const previewTable = manifestObjects(preview.manifest).find((object) => object.authored?.requestedTypes?.includes('table') || object.requestedTypes?.includes('table'));
  assert.ok(previewTable?.emitted?.complete, '07 preview: required table was not emitted completely');

  const images = byId.get('08-data-uri-image');
  const imageEntries = (images.manifest.slides || []).flatMap((slide) => slide.entries || []).filter((entry) => entry.type === 'image');
  assert.equal(imageEntries.length, 2, '08: expected two native image entries');
  assert.equal(entryByObjectId(images, 's1-image-contain', 'image').style?.objectPosition, '0% 50%', '08: contain object-position drift');
  assert.equal(entryByObjectId(images, 's1-image-cover', 'image').style?.objectPosition, '68% 20%', '08: cover object-position drift');
  const pictures = pictureBlocks(images.slideXml);
  const containPicture = pictures.find((block) => block.includes('Embedded geometric PNG shown with contain'));
  const coverPicture = pictures.find((block) => block.includes('Embedded geometric PNG shown with cover'));
  assert.ok(containPicture, '08: contain native picture missing');
  assert.ok(coverPicture, '08: cover native picture missing');
  assert.equal(count(containPicture, /<a:srcRect/g), 0, '08: contain picture should not crop');
  const containExtent = pictureExtent(containPicture);
  const containOffset = pictureOffset(containPicture);
  assert.ok(containExtent, '08: contain picture extent missing');
  assert.ok(containOffset, '08: contain picture offset missing');
  const containEntry = entryByObjectId(images, 's1-image-contain', 'image');
  assertClose(containExtent.width / containExtent.height, 16 / 9, '08: contain picture ratio drift', 0.0002);
  assertClose(containOffset.x / 914400, containEntry.box.x, '08: contain left alignment drift', 0.0002);
  assertClose(containOffset.y / 914400, containEntry.box.y, '08: contain vertical position drift', 0.0002);
  assertClose(containExtent.height / 914400, containEntry.box.h, '08: contain height drift', 0.0002);
  assert.ok((containExtent.width / 914400) < containEntry.box.w, '08: contain should leave unused horizontal space');
  const coverExtent = pictureExtent(coverPicture);
  const coverOffset = pictureOffset(coverPicture);
  const coverEntry = entryByObjectId(images, 's1-image-cover', 'image');
  assert.ok(coverExtent && coverOffset, '08: cover picture geometry missing');
  assertClose(coverOffset.x / 914400, coverEntry.box.x, '08: cover x position drift', 0.0002);
  assertClose(coverOffset.y / 914400, coverEntry.box.y, '08: cover y position drift', 0.0002);
  assertClose(coverExtent.width / 914400, coverEntry.box.w, '08: cover width drift', 0.0002);
  assertClose(coverExtent.height / 914400, coverEntry.box.h, '08: cover height drift', 0.0002);
  const cropTag = firstTag(coverPicture, 'a:srcRect');
  assert.ok(cropTag, '08: cover picture srcRect missing');
  const cropAttributes = xmlAttributes(cropTag);
  const crop = {
    left: Number(cropAttributes.l),
    right: Number(cropAttributes.r),
    top: Number(cropAttributes.t),
    bottom: Number(cropAttributes.b),
  };
  assert.equal(crop.left, 0, '08: unexpected horizontal left crop');
  assert.equal(crop.right, 0, '08: unexpected horizontal right crop');
  assert.equal(crop.top, 1631, '08: cover top crop magnitude drift');
  assert.equal(crop.bottom, 6523, '08: cover bottom crop magnitude drift');
  assertClose(crop.top / (crop.top + crop.bottom), 0.2, '08: cover object-position vertical fraction drift', 0.0002);

  const svg = byId.get('09-inline-svg-policy');
  const defaultSvg = objectById(svg, 's1-svg-default');
  const forcedSvg = objectById(svg, 's1-svg-forced');
  assert.equal(defaultSvg.fallback, true, '09: default SVG should use a fidelity fallback');
  assert.ok(defaultSvg.reasons?.some((reason) => reason.includes('cross-viewer fidelity')), '09: default SVG fallback reason missing');
  assert.equal(forcedSvg.emitted?.complete, true, '09: forced SVG native image missing');
  assert.equal(pictureBlocks(svg.slideXml).length, 2, '09: expected one background picture plus one forced native SVG picture');
  assert.ok(svg.slideXml.includes('<asvg:svgBlip'), '09: native SVG svgBlip missing from slide XML');
  assert.equal(count(svg.slideXml, /<asvg:svgBlip/g), 1, '09: expected exactly one forced native SVG picture');
  const forcedPicture = pictureBlocks(svg.slideXml).find((block) => block.includes('Forced native inline SVG geometric fixture'));
  assert.ok(forcedPicture, '09: forced native SVG picture could not be identified by alt text');
  const pngRid = xmlAttributes(firstTag(forcedPicture, 'a:blip'))['r:embed'];
  const svgRid = xmlAttributes(firstTag(forcedPicture, 'asvg:svgBlip'))['r:embed'];
  const svgRelationships = await partRelationships(svg.zip, 'ppt/slides/slide1.xml');
  const pngTarget = svgRelationships.get(pngRid)?.target || '';
  const svgTarget = svgRelationships.get(svgRid)?.target || '';
  assert.match(pngTarget, /\.png$/i, '09: forced SVG compatibility blip does not resolve to PNG');
  assert.match(svgTarget, /\.svg$/i, '09: forced SVG native blip does not resolve to SVG');
  assert.ok(svg.zip.file(pngTarget), `09: forced SVG PNG fallback part missing: ${pngTarget}`);
  assert.ok(svg.zip.file(svgTarget), `09: forced SVG media part missing: ${svgTarget}`);
  const contentTypes = await zipText(svg.zip, '[Content_Types].xml');
  assert.ok(contentTypes.includes('ContentType="image/svg+xml"'), '09: SVG content type registration missing');

  const autoText = byId.get('10-auto-text-minimal');
  assert.equal(autoText.manifest.slides?.length, 2, '10: expected two auto-text slides');
  const autoObjects = manifestObjects(autoText.manifest);
  assert.equal(autoObjects.length, 19, '10: expected 19 generated auto-text objects');
  assert.ok(autoObjects.every((object) => object.authored?.idGenerated
    && object.authored?.idSource === 'generated'
    && object.authored?.priority === 'preferred'
    && /^slide-\d+-object-\d+$/.test(object.authored?.id || '')
    && object.emitted?.complete), '10: canonical generated auto-text metadata is incomplete or unexpected');
  assert.deepEqual(autoText.manifest.slides.map((slide) => slide.objects?.length || 0), [16, 3], '10: auto-text object count per slide drift');
  const autoSlide1Xml = await zipText(autoText.zip, 'ppt/slides/slide1.xml');
  const autoSlide2Xml = await zipText(autoText.zip, 'ppt/slides/slide2.xml');
  assert.equal(shapeBlocks(autoSlide1Xml).length, 16, '10: slide 1 native text shape count drift');
  assert.equal(shapeBlocks(autoSlide2Xml).length, 3, '10: slide 2 native text shape count drift');
  const mixed = autoObjects.filter((object) => object.text?.includes('no native IDs'));
  assert.equal(mixed.length, 1, '10: mixed-inline subtitle should have one semantic owner');
  assert.equal(mixed[0].text, 'This fixture deliberately contains no native IDs, types, or editability priorities.', '10: mixed-inline parent text drift');
  assert.equal(autoObjects.filter((object) => object.text === 'no native IDs' || object.text === 'editability priorities').length, 0, '10: strong/em descendants were emitted as duplicate text objects');
  assert.equal(shapeBlocks(autoSlide1Xml).filter((block) => block.includes('no native IDs')).length, 1, '10: mixed-inline subtitle was duplicated or dropped in OOXML');
  for (const footer of ['Source: synthetic compatibility fixture · no business claims', '10A', 'Source: synthetic fixture · no claims']) {
    assert.equal(autoObjects.filter((object) => object.text === footer).length, 1, `10: footer/source text missing or duplicated: ${footer}`);
  }
}

async function main() {
  console.log('Extended presentation generation matrix');
  console.log(`Output root: ${outputRoot}`);
  await mkdir(outputRoot, { recursive: true });

  await checkHtmlQa();
  await checkManifestHardGateSentinels();

  const records = [];
  for (const spec of exportSpecs) records.push(await exportAndValidate(spec));
  await assertOoxmlContracts(records);
  console.log('✓ Targeted OOXML contracts');

  const totals = records.reduce((acc, record) => {
    acc.required += record.coverage.required;
    acc.emittedRequired += record.coverage.emittedRequired;
    acc.preferred += record.coverage.preferred;
    acc.emittedPreferred += record.coverage.emittedPreferred;
    return acc;
  }, { required: 0, emittedRequired: 0, preferred: 0, emittedPreferred: 0 });

  const rows = records.map((record) => ({
    output: record.id,
    required: `${record.coverage.emittedRequired}/${record.coverage.required}`,
    preferred: `${record.coverage.emittedPreferred}/${record.coverage.preferred}`,
    fallback: record.manifest.summary?.fallbackObjects || 0,
    previewSkip: record.manifest.summary?.previewSkippedObjects || 0,
  }));
  console.table(rows);
  assert.equal(totals.emittedRequired, totals.required, 'Aggregate required coverage is below 100%');
  assert.equal(totals.required, 87, `Aggregate required denominator drifted from 87 to ${totals.required}`);
  assert.equal(totals.preferred, 90, `Aggregate preferred denominator drifted from 90 to ${totals.preferred}`);
  // Two preferred CSS-shadow shells intentionally remain in the fidelity
  // background because neither PowerPoint nor Slides can reproduce them
  // natively without a visible design change.
  assert.equal(totals.emittedPreferred, 86, `Aggregate preferred emitted count drifted from 86 to ${totals.emittedPreferred}`);

  console.log(`Required native coverage: ${totals.emittedRequired}/${totals.required} (100%)`);
  console.log(`Preferred native coverage: ${totals.emittedPreferred}/${totals.preferred} (${((totals.emittedPreferred / totals.preferred) * 100).toFixed(1)}%)`);
  console.log('Passed: 10 authored fixtures, 11 PPTX outputs, all package checks, and targeted OOXML contracts.');
  console.log('Reminder: rendered-slide visual inspection remains a separate fidelity gate.');
}

main().catch((error) => {
  console.error(`Extended generation matrix QA failed: ${error.stack || error}`);
  process.exit(1);
});
