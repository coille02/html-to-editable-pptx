#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../skills/create-editable-presentations/scripts/browser-options.mjs';
import { buildGoogleSlidesPlan } from '../skills/create-editable-presentations/scripts/export-html-google-slides-plan.mjs';
import { inspectGoogleSlidesPlan } from '../skills/create-editable-presentations/scripts/qa-google-slides-plan.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const fixtureDir = path.join(repoRoot, 'examples', 'generation-matrix-extended');

function usage(message = '') {
  if (message) console.error(message);
  console.log('Usage: node scripts/qa-google-slides-plan-matrix.mjs [--out-dir <path>]');
  process.exit(message ? 1 : 0);
}

function parseArgs(argv) {
  let outDir = '';
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') usage();
    if (arg === '--out-dir') {
      if (!argv[index + 1] || argv[index + 1].startsWith('--')) usage('--out-dir requires a path.');
      outDir = argv[index + 1];
      index += 1;
    } else if (arg.startsWith('--out-dir=')) {
      outDir = arg.slice('--out-dir='.length);
    } else {
      usage(`Unknown argument: ${arg}`);
    }
  }
  return path.join(path.resolve(outDir || os.tmpdir()), `google-slides-plan-matrix-${Date.now()}-${process.pid}`);
}

const cases = [
  { id: '01-long-korean-lines', file: '01-long-korean-lines.html' },
  { id: '02-mixed-script-symbols', file: '02-mixed-script-symbols.html' },
  { id: '03-nested-zindex', file: '03-nested-zindex.html' },
  { id: '04-native-merged-table', file: '04-native-merged-table.html', tableMode: 'native' },
  { id: '05-boxy-merged-table', file: '05-boxy-merged-table.html', tableMode: 'boxy' },
  { id: '06-required-chart-blocker', file: '06-multiseries-negative-chart.html', expectRequiredChartBlocker: true },
  { id: '07-chart-table-split', file: '07-preview-chart-table.html', tableMode: 'native' },
  { id: '08-data-uri-image', file: '08-data-uri-image.html' },
  { id: '09-inline-svg-policy', file: '09-inline-svg-policy.html' },
  { id: '10-auto-text-minimal', file: '10-auto-text-minimal.html', native: 'auto-text' },
  { id: '11-linked-sheets-chart', file: '11-linked-sheets-chart.html', allowLinkedSheetsCharts: true },
  { id: '12-linked-sheets-chart-not-authorized', file: '11-linked-sheets-chart.html', expectRequiredChartBlocker: true },
  { id: '13-required-rotated-transform', file: '13-required-rotated-transform.html', expectRequiredTransformBlocker: true },
  { id: '14-overlapping-visual-regions', file: '14-overlapping-visual-regions.html' },
  { id: '15-hidden-native-alternate', file: '15-hidden-native-alternate.html' },
  { id: '16-preferred-chart-no-spec', file: '16-preferred-chart-no-spec.html' },
];

function requestRecords(plan) {
  const batches = [
    ...(plan.execution?.setupBatches || []),
    ...(plan.slides || []).flatMap((slide) => slide.batches || []),
  ];
  return batches.flatMap((batch) => (batch.requests || []).map((request) => ({
    batch,
    key: Object.keys(request)[0],
    payload: request[Object.keys(request)[0]],
  })));
}

function objects(plan) {
  return (plan.slides || []).flatMap((slide) => slide.objects || []);
}

function objectByDeckId(plan, deckId) {
  const object = objects(plan).find((candidate) => candidate.deckId === deckId);
  assert.ok(object, `missing semantic object ${deckId}`);
  return object;
}

function missingNativeTypes(object) {
  const aliases = new Map([
    ['text', ['text']],
    ['shape', ['shape', 'line']],
    ['line', ['line']],
    ['image', ['image']],
    ['table', ['table', 'table-boxy']],
    ['chart', ['chart', 'sheets-chart']],
  ]);
  const ignored = new Set(['raster', 'ignore', 'background-only']);
  const native = new Set(object.planned?.nativeTypes || []);
  return (object.authored?.requestedTypes || [])
    .filter((type) => !ignored.has(type))
    .filter((type) => !(aliases.get(type) || [type]).some((candidate) => native.has(candidate)));
}

function assertCommon(plan, report, spec) {
  assert.equal(plan.target, 'google-slides-direct', `${spec.id}: wrong target`);
  assert.equal(plan.connector.createFile.arguments.mime_type, 'application/vnd.google-apps.presentation', `${spec.id}: wrong create MIME`);
  assert.equal(plan.qa.remoteStatus, 'unverified', `${spec.id}: remote status must stay unverified`);
  assert.equal(plan.pageSizeBinding?.expected?.width?.magnitude, spec.pageWidthPt || 720, `${spec.id}: expected page width drift`);
  assert.equal(plan.pageSizeBinding?.expected?.height?.magnitude, spec.pageHeightPt || 405, `${spec.id}: expected page height drift`);
  assert.match(plan.pageSizeBinding?.onMismatch || '', /stop before content writes/i, `${spec.id}: page-size mismatch must fail closed`);
  const hasSheetsChart = requestRecords(plan).some((record) => record.key === 'createSheetsChart');
  assert.equal(hasSheetsChart, spec.allowLinkedSheetsCharts === true, `${spec.id}: linked Sheets chart authorization/request drift`);
  if (hasSheetsChart) assert.equal(plan.externalDataPolicy?.linkedSheetsChartsAuthorized, true, `${spec.id}: linked chart lacks explicit external-data authorization`);
  const serializedConnector = JSON.stringify({ connector: plan.connector, batches: requestRecords(plan) });
  assert.equal(/presentationml\.presentation|\.pptx["']/i.test(serializedConnector), false, `${spec.id}: connector payload contains PPTX import/upload`);
  for (const object of objects(plan).filter((candidate) => candidate.planned.decision === 'native')) {
    assert.deepEqual(missingNativeTypes(object), [], `${spec.id}: ${object.deckId} claims native with missing requested types`);
  }
  if (!spec.expectRequiredChartBlocker && !spec.expectRequiredTransformBlocker) {
    assert.deepEqual(report.errors, [], `${spec.id}: plan QA errors\n${report.errors.join('\n')}`);
    assert.equal(plan.summary.coverage.required, 1, `${spec.id}: required coverage drift`);
  }
}

function assertCase(plan, report, spec) {
  const records = requestRecords(plan);
  if (spec.id === '01-long-korean-lines') {
    const title = objectByDeckId(plan, 's1-title');
    assert.ok(title.planned.apiObjectIds.length >= 2, '01: explicit Korean lines were not planned as separate editable text objects');
    assert.ok(title.authored.text.includes('한국어'), '01: Korean title text missing');
  } else if (spec.id === '02-mixed-script-symbols') {
    const text = objects(plan).map((object) => object.authored.text).join('\n');
    for (const token of ['₩1,234,567', '€42,000', 'α + β = γ', '1×10⁶', 'CO₂']) {
      assert.ok(text.includes(token), `02: missing mixed-script token ${token}`);
    }
  } else if (spec.id === '03-nested-zindex') {
    const phases = plan.slides[0].batches.map((batch) => batch.phase);
    const lineIndex = phases.indexOf('lines-before-nodes');
    const shapeIndex = phases.indexOf('shape');
    assert.ok(lineIndex >= 0 && shapeIndex >= 0 && lineIndex < shapeIndex, '03: lines were not created before node shapes');
  } else if (spec.id === '04-native-merged-table') {
    assert.ok(records.some((record) => record.key === 'createTable'), '04: native table request missing');
    assert.ok(records.some((record) => record.key === 'mergeTableCells'), '04: merged-cell request missing');
    assert.ok(records.some((record) => record.key === 'updateTableColumnProperties'), '04: column geometry request missing');
    assert.equal(objectByDeckId(plan, 's1-table-shell').planned.decision, 'raster-background', '04: unsupported CSS shadow should remain in the fidelity underlay');
    assert.equal(plan.slides[0].underlay.lowTransparencyException?.mode, 'declared-visual-regions', '04: opaque grid underlay needs an explicit visual-region exception');
  } else if (spec.id === '05-boxy-merged-table') {
    assert.equal(records.some((record) => record.key === 'createTable'), false, '05: boxy table unexpectedly created a real table');
    assert.ok(records.filter((record) => record.key === 'createShape').length >= 8, '05: boxy cells were not decomposed into editable shapes/text');
    const table = objects(plan).find((object) => object.authored.requestedTypes.includes('table'));
    assert.ok(table?.planned.nativeTypes.includes('table-boxy'), '05: boxy table semantic mapping missing');
  } else if (spec.id === '06-required-chart-blocker') {
    assert.ok(report.errors.some((error) => /Required object .*raster-background|required planned native coverage/i.test(error)), '06: required chart did not fail closed');
    const chart = objects(plan).find((object) => object.authored.requestedTypes.includes('chart'));
    assert.equal(chart?.planned.decision, 'raster-background', '06: required chart should be preserved visually while blocked for native delivery');
    assert.ok(plan.summary.coverage.required < 1, '06: required chart blocker did not reduce planned coverage');
  } else if (spec.id === '07-chart-table-split') {
    const chart = objects(plan).find((object) => object.authored.requestedTypes.includes('chart'));
    const table = objects(plan).find((object) => object.authored.requestedTypes.includes('table'));
    assert.equal(chart?.planned.decision, 'raster-background', '07: preferred chart should use canonical visual fallback');
    assert.ok(table?.planned.decision === 'native', '07: required table must remain native');
    assert.ok(records.some((record) => record.key === 'createTable'), '07: required real table request missing');
  } else if (spec.id === '08-data-uri-image') {
    assert.ok(plan.assets.some((asset) => asset.role === 'native-image'), '08: data URI image was not materialized as a local PNG asset');
    const imageBatches = plan.slides[0].batches.filter((batch) => batch.image_uris);
    assert.ok(imageBatches.length >= 2, '08: expected underlay and native-image sidecar batches');
  } else if (spec.id === '09-inline-svg-policy') {
    const localImageUrls = records
      .filter((record) => record.key === 'createImage')
      .map((record) => String(record.payload.url || ''));
    assert.equal(localImageUrls.some((url) => /\.svg(?:$|[?#])/i.test(url) || /^data:image\/svg/i.test(url)), false, '09: inline SVG leaked into a native createImage request');
  } else if (spec.id === '10-auto-text-minimal') {
    assert.equal(plan.slides.length, 2, '10: expected two slides');
    const ids = requestRecords(plan)
      .filter((record) => /^create(?:Slide|Shape|Line|Image|Table)$/.test(record.key))
      .map((record) => record.payload?.objectId)
      .filter(Boolean);
    assert.ok(ids.length > 0, '10: no stable object IDs were generated');
    assert.equal(new Set(ids).size, ids.length, '10: generated create IDs are not unique');
    assert.ok(objects(plan).filter((object) => object.planned.decision === 'native').length >= 10, '10: auto-text did not create enough native text objects');
    assert.ok(plan.slides.every((slide) => slide.underlay.lowTransparencyException?.mode === 'auto-text-compatibility'), '10: auto-text underlays need an explicit compatibility exception');
  } else if (spec.id === '11-linked-sheets-chart') {
    const record = records.find((candidate) => candidate.key === 'createSheetsChart');
    assert.ok(record, '11: createSheetsChart request missing');
    assert.equal(record.payload.spreadsheetId, 'sheet_fixture_1234567890', '11: spreadsheet id drift');
    assert.equal(record.payload.chartId, 42, '11: chart id drift');
    assert.equal(record.payload.linkingMode, 'LINKED', '11: chart must stay updateable');
    const chart = objectByDeckId(plan, 'linked-chart');
    assert.equal(chart.planned.decision, 'native', '11: authorized linked chart should be native');
    assert.ok(chart.planned.nativeTypes.includes('sheets-chart'), '11: linked chart semantic type missing');
    assert.equal(chart.planned.editSurface?.application, 'google-sheets', '11: linked chart must disclose its data-edit application');
    assert.equal(chart.planned.editSurface?.mode, 'linked', '11: linked chart must disclose linked edit mode');
    assert.equal(chart.planned.editSurface?.chartId, 42, '11: linked chart edit-surface id drift');
  } else if (spec.id === '12-linked-sheets-chart-not-authorized') {
    const chart = objectByDeckId(plan, 'linked-chart');
    assert.equal(records.some((candidate) => candidate.key === 'createSheetsChart'), false, '12: linked chart request must not be created without the CLI opt-in');
    assert.equal(chart.planned.decision, 'raster-background', '12: unauthorized linked chart must fail closed to the canonical raster path');
    assert.ok(chart.planned.reasons.some((reason) => /allow-linked-sheets-charts=true was not authorized/i.test(reason)), '12: missing two-part opt-in reason');
    assert.ok(report.errors.some((error) => /Required object .*raster-background|required planned native coverage/i.test(error)), '12: required unauthorized chart did not fail the plan');
  } else if (spec.id === '13-required-rotated-transform') {
    const object = objectByDeckId(plan, 'rotated-required');
    assert.equal(object.planned.decision, 'raster-background', '13: rotated required text must fail closed to the canonical visual path');
    assert.ok(object.planned.reasons.some((reason) => /CSS .*rotation|transform cannot be reproduced/i.test(reason)), '13: transform fidelity reason missing');
    assert.ok(report.errors.some((error) => /Required object .*raster-background|required planned native coverage/i.test(error)), '13: rotated required text did not block the plan');
  } else if (spec.id === '14-overlapping-visual-regions') {
    const exception = plan.slides[0].underlay.lowTransparencyException;
    assert.equal(exception?.allowed, false, '14: overlapping visual boxes must not be double-counted into a large-region exception');
    assert.deepEqual(report.errors, [], `14: overlap fixture should remain structurally valid\n${report.errors.join('\n')}`);
  } else if (spec.id === '15-hidden-native-alternate') {
    const audit = plan.slides[0].underlay.captureAudit;
    assert.equal(audit.checked, plan.slides[0].objects.length, '15: hidden annotated alternate state leaked into the capture audit');
    assert.deepEqual(audit.violations, [], '15: visible candidate capture audit has violations');
    assert.equal(objects(plan).some((object) => object.deckId === 'hidden-alternate'), false, '15: hidden alternate state leaked into the semantic ledger');
  } else if (spec.id === '16-preferred-chart-no-spec') {
    const chart = objectByDeckId(plan, 'preferred-chart-no-spec');
    assert.equal(chart.planned.decision, 'raster-background', '16: preferred chart without source data should use a visual fallback');
    assert.equal(chart.planned.visualApiObjectIds.length, 1, '16: preferred chart fallback must own one isolated image object');
    const asset = plan.assets.find((candidate) => candidate.id === chart.planned.visualApiObjectIds[0]);
    assert.equal(asset?.role, 'chart-raster-fallback', '16: isolated chart fallback asset ledger entry missing');
    assert.ok(records.some((candidate) => candidate.key === 'createImage' && candidate.payload.objectId === chart.planned.visualApiObjectIds[0]), '16: isolated chart createImage request missing');
  }
}

async function inspectPlanMutation(outputRoot, id, sourcePlan, mutate) {
  const plan = JSON.parse(JSON.stringify(sourcePlan));
  mutate(plan);
  const mutationDir = path.join(outputRoot, 'negative-plan-mutations');
  await mkdir(mutationDir, { recursive: true });
  const planPath = path.join(mutationDir, `${id}.google-slides.plan.json`);
  await writeFile(planPath, JSON.stringify(plan, null, 2), 'utf8');
  return inspectGoogleSlidesPlan(planPath);
}

async function main() {
  const outputRoot = parseArgs(process.argv.slice(2));
  await mkdir(outputRoot, { recursive: true });
  const browser = await launchChromium();
  try {
    await runMatrix(outputRoot, browser);
  } finally {
    await browser.close();
  }
}

async function runMatrix(outputRoot, browser) {
  const results = [];
  for (const spec of cases) {
    const outDir = path.join(outputRoot, spec.id);
    await mkdir(outDir, { recursive: true });
    const inputHtml = path.join(fixtureDir, spec.file);
    const { planPath, plan } = await buildGoogleSlidesPlan({
      profile: 'google-slides-native',
      theme: 'light',
      native: spec.native || 'annotated',
      fallback: 'balanced',
      tableMode: spec.tableMode || 'boxy',
      textMode: 'box',
      fontPolicy: 'google-safe',
      allowLinkedSheetsCharts: spec.allowLinkedSheetsCharts === true,
      pageWidthPt: spec.pageWidthPt,
      pageHeightPt: spec.pageHeightPt,
      title: spec.id,
      selector: 'section.slide, [data-pptx-slide], body > .reveal > .slides > section',
      width: 1280,
      height: 720,
      maxRequests: 40,
      inputHtml,
      outDir,
    }, { browser });
    const report = await inspectGoogleSlidesPlan(planPath);
    assertCommon(plan, report, spec);
    assertCase(plan, report, spec);
    results.push({ spec, plan, report, planPath });
    console.log(`✓ ${spec.id}: slides=${plan.slides.length} requests=${report.metrics.requests} required=${(plan.summary.coverage.required * 100).toFixed(1)}% preferred=${(plan.summary.coverage.preferred * 100).toFixed(1)}%`);
  }

  const rematerializedSpec = cases[0];
  const rematerializedOutDir = path.join(outputRoot, 'page-size-960x540');
  const { planPath: rematerializedPlanPath, plan: rematerializedPlan } = await buildGoogleSlidesPlan({
    profile: 'google-slides-native',
    theme: 'light',
    native: rematerializedSpec.native || 'annotated',
    fallback: 'balanced',
    tableMode: rematerializedSpec.tableMode || 'boxy',
    textMode: 'box',
    fontPolicy: 'google-safe',
    allowLinkedSheetsCharts: false,
    pageWidthPt: 960,
    pageHeightPt: 540,
    title: 'page-size-960x540',
    selector: 'section.slide, [data-pptx-slide], body > .reveal > .slides > section',
    width: 1280,
    height: 720,
    maxRequests: 40,
    inputHtml: path.join(fixtureDir, rematerializedSpec.file),
    outDir: rematerializedOutDir,
  }, { browser });
  const rematerializedReport = await inspectGoogleSlidesPlan(rematerializedPlanPath);
  assert.deepEqual(rematerializedReport.errors, [], `custom page-size plan QA errors\n${rematerializedReport.errors.join('\n')}`);
  assert.equal(rematerializedPlan.pageSizeBinding.expected.width.magnitude, 960, 'custom page width was not materialized');
  assert.equal(rematerializedPlan.pageSizeBinding.expected.height.magnitude, 540, 'custom page height was not materialized');
  const rematerializedUnderlay = rematerializedPlan.slides[0].batches
    .flatMap((batch) => batch.requests)
    .find((request) => request.createImage)?.createImage;
  assert.equal(rematerializedUnderlay?.elementProperties?.size?.width?.magnitude, 960, 'custom underlay width was not scaled');
  assert.equal(rematerializedUnderlay?.elementProperties?.size?.height?.magnitude, 540, 'custom underlay height was not scaled');
  await assert.rejects(
    () => buildGoogleSlidesPlan({
      profile: 'google-slides-native',
      theme: 'light',
      native: 'annotated',
      fallback: 'balanced',
      tableMode: 'boxy',
      textMode: 'box',
      fontPolicy: 'google-safe',
      allowLinkedSheetsCharts: false,
      pageWidthPt: 960,
      pageHeightPt: 539.5,
      title: 'invalid-page-aspect',
      selector: 'section.slide, [data-pptx-slide], body > .reveal > .slides > section',
      width: 1280,
      height: 720,
      maxRequests: 40,
      inputHtml: path.join(fixtureDir, rematerializedSpec.file),
      outDir: path.join(outputRoot, 'invalid-page-aspect'),
    }),
    /must match the canonical HTML viewport aspect ratio/i,
  );
  console.log('✓ page-size-rematerialization: 960x540pt accepted; aspect-ratio mismatch rejected');

  const cleanPlan = results.find((result) => result.spec.id === '01-long-korean-lines')?.plan;
  assert.ok(cleanPlan, 'negative plan mutations need a clean source plan');
  const pageMutation = await inspectPlanMutation(outputRoot, 'missing-slide-width', cleanPlan, (plan) => {
    delete plan.slides[0].page.expectedSizePt.widthPt;
  });
  assert.ok(pageMutation.errors.some((error) => /expected page size/i.test(error)), 'page QA accepted a missing slide width');

  const summaryMutation = await inspectPlanMutation(outputRoot, 'missing-and-nonnumeric-summary', cleanPlan, (plan) => {
    delete plan.summary.semanticObjects.total;
    plan.summary.coverage.required = 'not-a-number';
  });
  assert.ok(summaryMutation.errors.some((error) => /semanticObjects\.total summary drift/i.test(error)), 'summary QA accepted a missing derived total');
  assert.ok(summaryMutation.errors.some((error) => /coverage\.required summary drift/i.test(error)), 'summary QA accepted a non-numeric coverage value');

  const remoteMutation = await inspectPlanMutation(outputRoot, 'premature-remote-detail', cleanPlan, (plan) => {
    plan.slides[0].objects[0].remote.verifiedObjectIds = ['g_fake_verified_object'];
    plan.slides[0].objects[0].remote.thumbnailVerified = true;
  });
  assert.ok(remoteMutation.errors.some((error) => /verifiedObjectIds empty/i.test(error)), 'local QA accepted premature verified object IDs');
  assert.ok(remoteMutation.errors.some((error) => /thumbnailVerified false/i.test(error)), 'local QA accepted premature thumbnail verification');

  const chartPlan = results.find((result) => result.spec.id === '16-preferred-chart-no-spec')?.plan;
  assert.ok(chartPlan, 'chart asset mutation needs the preferred chart plan');
  const chartMutation = await inspectPlanMutation(outputRoot, 'missing-chart-visual-object', chartPlan, (plan) => {
    const chart = plan.slides.flatMap((slide) => slide.objects).find((object) => object.deckId === 'preferred-chart-no-spec');
    chart.planned.visualApiObjectIds = [];
  });
  assert.ok(chartMutation.errors.some((error) => /exactly one isolated raster fallback object/i.test(error)), 'chart QA accepted a missing isolated fallback mapping');

  assert.equal(results.length, cases.length, 'matrix did not execute every case');
  const totalSlides = results.reduce((sum, result) => sum + result.plan.slides.length, 0);
  const totalRequests = results.reduce((sum, result) => sum + result.report.metrics.requests, 0);
  console.log(`PASS: ${cases.length} direct Google Slides plan cases (${totalSlides} slides, ${totalRequests} requests) plus page-size rematerialization.`);
  console.log(`Outputs: ${outputRoot}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exit(1);
});
