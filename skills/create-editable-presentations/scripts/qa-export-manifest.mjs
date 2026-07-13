#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULTS = {
  minRequired: 1,
  minPreferred: 0,
  minNativeText: 1,
  requireNativeCharts: true,
  allowPreviewSkip: false,
  failOnFallback: false,
};

const PRIORITIES = new Set(['required', 'preferred', 'visual']);
const EMIT_CAPABLE_TYPES = new Set(['shape', 'image', 'chart', 'table', 'text']);
const FALLBACK_DECISIONS = new Set(['partial-native', 'background-only']);
const PREVIEW_SKIP_DECISIONS = new Set(['preview-skip', 'preview-skipped']);

function usage(message = '') {
  if (message) console.error(`\n${message}\n`);
  console.error(`Usage:
  node scripts/qa-export-manifest.mjs <manifest.json> [options]

Options:
  --min-required=1               Minimum required-object coverage (0..1)
  --min-preferred=0              Minimum preferred-object coverage (0..1)
  --min-native-text=1            Minimum native text-character coverage (0..1)
  --require-native-charts=true   Require every semantic chart to emit as a native chart
  --allow-preview-skip=false     Allow objects skipped by preview-safe export
  --fail-on-fallback=false       Fail when semantic objects use raster fallback

Example:
  node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json --min-preferred=0.8
`);
  process.exit(message ? 1 : 0);
}

function parseBool(value, key) {
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes'].includes(normalized)) return true;
  if (['false', '0', 'no'].includes(normalized)) return false;
  usage(`--${key} must be true or false.`);
}

function parseCoverage(value, key) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) usage(`--${key} must be a number from 0 to 1.`);
  return number;
}

function parseArgs(argv) {
  const opts = { ...DEFAULTS };
  const positional = [];
  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') usage();
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    const key = (equals >= 0 ? arg.slice(2, equals) : arg.slice(2)).trim();
    const value = (equals >= 0 ? arg.slice(equals + 1) : 'true').trim();
    if (key === 'min-required') opts.minRequired = parseCoverage(value, key);
    else if (key === 'min-preferred') opts.minPreferred = parseCoverage(value, key);
    else if (key === 'min-native-text') opts.minNativeText = parseCoverage(value, key);
    else if (key === 'require-native-charts') opts.requireNativeCharts = parseBool(value, key);
    else if (key === 'allow-preview-skip') opts.allowPreviewSkip = parseBool(value, key);
    else if (key === 'fail-on-fallback') opts.failOnFallback = parseBool(value, key);
    else usage(`Unknown option: --${key}`);
  }
  if (positional.length !== 1) usage('Expected exactly one exporter manifest path.');
  return { input: positional[0], opts };
}

function issue(list, code, message, detail = '') {
  list.push({ code, message, detail });
}

function formatIssue(value) {
  return value.detail ? `${value.code}: ${value.message} (${value.detail})` : `${value.code}: ${value.message}`;
}

function numeric(value, field, errors, { integer = false, ratio = false } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || (integer && !Number.isInteger(number)) || (ratio && number > 1)) {
    const expectation = ratio ? 'expected a ratio from 0 to 1' : integer ? 'expected a non-negative integer' : 'expected a non-negative number';
    issue(errors, 'manifest.schema', `Invalid ${field}`, expectation);
    return null;
  }
  return number;
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function updatedObjectRecords(manifest, errors) {
  if (!Array.isArray(manifest.slides)) {
    issue(
      errors,
      'manifest.schema',
      'Missing slides[].objects with authored/resolved/emitted object states',
      'This is a legacy manifest; re-export with the updated exporter before running manifest QA.',
    );
    return null;
  }

  const records = [];
  const missingObjectLists = [];
  const missingStates = [];
  manifest.slides.forEach((slide, slideIndex) => {
    if (!isRecord(slide) || !Array.isArray(slide.objects)) {
      missingObjectLists.push(`slides[${slideIndex}].objects`);
      return;
    }
    slide.objects.forEach((object, objectIndex) => {
      const location = `slides[${slideIndex}].objects[${objectIndex}]`;
      records.push({ object, location });
      if (!isRecord(object)) {
        missingStates.push(`${location} is not an object`);
        return;
      }
      const absent = ['authored', 'resolved', 'emitted'].filter((key) => !isRecord(object[key]));
      if (absent.length) missingStates.push(`${location} missing ${absent.join('/')}`);
    });
  });

  if (missingObjectLists.length) {
    issue(
      errors,
      'manifest.schema',
      'Missing slide object audit records',
      `${missingObjectLists.slice(0, 5).join(', ')}. This is a legacy manifest; re-export with the updated exporter.`,
    );
  }
  if (missingStates.length) {
    issue(
      errors,
      'manifest.schema',
      'Missing authored/resolved/emitted object states',
      `${missingStates.slice(0, 5).join('; ')}${missingStates.length > 5 ? `; ${missingStates.length - 5} more` : ''}. This manifest is legacy or incomplete; re-export with the updated exporter.`,
    );
  }
  return missingObjectLists.length || missingStates.length ? null : records;
}

function matchingObjects(objects, decisions) {
  const accepted = new Set(decisions);
  return objects.filter((object) => accepted.has(String(object?.resolved?.decision || '').trim().toLowerCase()));
}

function objectDetail(objects, count) {
  const labels = objects.slice(0, 5).map((object) => {
    const id = object?.id || '(missing id)';
    const priority = object?.authored?.priority || 'unknown';
    const reasons = object?.resolved?.reasons;
    const reason = Array.isArray(reasons) && reasons.length ? `: ${reasons.join(', ')}` : '';
    return `${id} [${priority}]${reason}`;
  });
  if (count > labels.length) labels.push(`${count - labels.length} more`);
  return labels.join('; ');
}

function percent(value) {
  return `${(value * 100).toFixed(value === 1 || value === 0 ? 0 : 1)}%`;
}

function ratio(value) {
  return Math.round(value * 10000) / 10000;
}

function recomputeValues(records, errors, warnings) {
  const semantic = { total: records.length, required: 0, preferred: 0, visual: 0 };
  const emitted = { total: 0, required: 0, preferred: 0 };
  const ids = new Map();
  const authoredIds = new Map();
  const generatedPreferred = [];
  let totalTextCharacters = 0;
  let nativeTextCharacters = 0;
  let fallback = 0;
  let previewSkipped = 0;
  let dropped = 0;

  for (const { object, location } of records) {
    const priority = String(object.authored.priority || '').trim().toLowerCase();
    if (!PRIORITIES.has(priority)) {
      issue(errors, 'manifest.schema', 'Invalid authored.priority', `${location}: expected required, preferred, or visual`);
    } else {
      semantic[priority] += 1;
    }

    const id = typeof object.id === 'string' ? object.id.trim() : '';
    if (!id) {
      issue(errors, 'manifest.id', 'Missing manifest object ID', location);
    } else if (ids.has(id)) {
      issue(errors, 'manifest.id', 'Duplicate manifest object ID', `${id} at ${ids.get(id)} and ${location}`);
    } else {
      ids.set(id, location);
    }

    const authoredId = typeof object.authored.id === 'string' ? object.authored.id.trim() : '';
    const generatedId = object.authored.idGenerated === true || object.authored.idSource === 'generated';
    if (typeof object.authored.manifestId === 'string' && object.authored.manifestId.trim() !== id) {
      issue(errors, 'manifest.id', 'authored.manifestId does not match object.id', `${location}: ${object.authored.manifestId} != ${id}`);
    }
    if (generatedId || !authoredId) {
      if (priority === 'required') {
        issue(errors, 'manifest.id-generated', 'Required object lacks an authored stable ID', `${location}: add data-deck-id`);
      } else if (priority === 'preferred') {
        generatedPreferred.push(location);
      }
    } else if (authoredIds.has(authoredId)) {
      issue(errors, 'manifest.id-duplicate', 'Duplicate authored stable ID', `${authoredId} at ${authoredIds.get(authoredId)} and ${location}`);
    } else {
      authoredIds.set(authoredId, location);
    }
    if (Number(object.authored.duplicateOrdinal) > 1) {
      issue(errors, 'manifest.id-duplicate', 'Exporter had to suffix a duplicate authored ID', `${location}: ${authoredId || id}`);
    }

    const requestedTypes = object.authored.requestedTypes;
    if (!Array.isArray(requestedTypes) || requestedTypes.some((type) => typeof type !== 'string')) {
      issue(errors, 'manifest.schema', 'Invalid authored.requestedTypes', `${location}: expected an array of strings`);
    }

    const decision = typeof object.resolved.decision === 'string'
      ? object.resolved.decision.trim().toLowerCase()
      : '';
    if (!decision) issue(errors, 'manifest.schema', 'Invalid resolved.decision', `${location}: expected a non-empty string`);

    const emittedTypes = object.emitted.types;
    if (!Array.isArray(emittedTypes) || emittedTypes.some((type) => typeof type !== 'string')) {
      issue(errors, 'manifest.schema', 'Invalid emitted.types', `${location}: expected an array of strings`);
    }
    if (typeof object.emitted.complete !== 'boolean') {
      issue(errors, 'manifest.schema', 'Invalid emitted.complete', `${location}: expected true or false`);
    }

    const complete = object.emitted.complete === true;
    if (priority !== 'visual' && PRIORITIES.has(priority) && complete) {
      emitted[priority] += 1;
      emitted.total += 1;
    }

    const canonicalRequested = Array.isArray(requestedTypes)
      ? requestedTypes.filter((type) => typeof type === 'string' && EMIT_CAPABLE_TYPES.has(type))
      : [];
    const canonicalEmitted = new Set(Array.isArray(emittedTypes)
      ? emittedTypes.filter((type) => typeof type === 'string')
      : []);
    if (priority !== 'visual' && PRIORITIES.has(priority) && canonicalRequested.some((type) => type === 'text' || type === 'table')) {
      const characters = String(object.text || '').replace(/\s/g, '').length;
      totalTextCharacters += characters;
      if (canonicalEmitted.has('text') || canonicalEmitted.has('table')) nativeTextCharacters += characters;
    }

    if (priority !== 'visual' && PRIORITIES.has(priority) && FALLBACK_DECISIONS.has(decision)) fallback += 1;
    if (PREVIEW_SKIP_DECISIONS.has(decision)) previewSkipped += 1;
    if (decision === 'dropped') dropped += 1;
  }

  if (generatedPreferred.length) {
    const sample = generatedPreferred.slice(0, 5).join(', ');
    const remainder = generatedPreferred.length > 5 ? `; ${generatedPreferred.length - 5} more` : '';
    issue(warnings, 'manifest.id-generated', `${generatedPreferred.length} preferred objects use generated IDs`, `${sample}${remainder}; add data-deck-id before finalizing a new deck`);
  }

  const requiredCoverage = semantic.required ? emitted.required / semantic.required : 1;
  const preferredCoverage = semantic.preferred ? emitted.preferred / semantic.preferred : 1;
  const weightedDenominator = (semantic.required * 2) + semantic.preferred;
  const weightedNumerator = (emitted.required * 2) + emitted.preferred;
  const coverage = {
    required: ratio(requiredCoverage),
    preferred: ratio(preferredCoverage),
    weighted: ratio(weightedDenominator ? weightedNumerator / weightedDenominator : 1),
    nativeTextCharacters: ratio(totalTextCharacters ? nativeTextCharacters / totalTextCharacters : 1),
  };
  return { semantic, emitted, coverage, fallback, previewSkipped, dropped };
}

function compareSummaryField(errors, field, summarized, recomputed) {
  if (summarized === null) return;
  if (Math.abs(summarized - recomputed) <= 1e-9) return;
  issue(
    errors,
    'manifest.summary-inconsistent',
    `${field} does not match slides[].objects`,
    `summary ${summarized}; recomputed ${recomputed}`,
  );
}

function compareSummary(errors, summarized, recomputed) {
  const comparisons = [
    ['summary.semanticObjects.total', summarized.semantic.total, recomputed.semantic.total],
    ['summary.semanticObjects.required', summarized.semantic.required, recomputed.semantic.required],
    ['summary.semanticObjects.preferred', summarized.semantic.preferred, recomputed.semantic.preferred],
    ['summary.semanticObjects.visual', summarized.semantic.visual, recomputed.semantic.visual],
    ['summary.emittedObjects.total', summarized.emitted.total, recomputed.emitted.total],
    ['summary.emittedObjects.required', summarized.emitted.required, recomputed.emitted.required],
    ['summary.emittedObjects.preferred', summarized.emitted.preferred, recomputed.emitted.preferred],
    ['summary.coverage.required', summarized.coverage.required, recomputed.coverage.required],
    ['summary.coverage.preferred', summarized.coverage.preferred, recomputed.coverage.preferred],
    ['summary.coverage.weighted', summarized.coverage.weighted, recomputed.coverage.weighted],
    ['summary.coverage.nativeTextCharacters', summarized.coverage.nativeTextCharacters, recomputed.coverage.nativeTextCharacters],
    ['summary.fallbackObjects', summarized.fallback, recomputed.fallback],
    ['summary.previewSkippedObjects', summarized.previewSkipped, recomputed.previewSkipped],
    ['summary.droppedObjects', summarized.dropped, recomputed.dropped],
  ];
  comparisons.forEach(([field, summarizedValue, recomputedValue]) => {
    compareSummaryField(errors, field, summarizedValue, recomputedValue);
  });
}

function printReport(inputPath, values, errors, warnings) {
  console.log('Export manifest QA');
  console.log(`Input: ${inputPath}`);
  if (values) {
    const { semantic, emitted, coverage, fallback, previewSkipped, dropped } = values;
    console.log(`Semantic: ${semantic.total} total (${semantic.required} required, ${semantic.preferred} preferred, ${semantic.visual} visual)`);
    console.log(`Emitted: ${emitted.total} total (${emitted.required} required, ${emitted.preferred} preferred)`);
    console.log(`Coverage: required ${percent(coverage.required)}, preferred ${percent(coverage.preferred)}, weighted ${percent(coverage.weighted)}, native text ${percent(coverage.nativeTextCharacters)}`);
    console.log(`Exceptions: ${fallback} fallback, ${previewSkipped} preview-skipped, ${dropped} dropped`);
  }
  if (errors.length) {
    console.log('\nErrors');
    for (const value of errors) console.log(`- ${formatIssue(value)}`);
  }
  if (warnings.length) {
    console.log('\nWarnings');
    for (const value of warnings) console.log(`- ${formatIssue(value)}`);
  }
  if (!errors.length && !warnings.length) console.log('\nPassed with no warnings.');
  else if (!errors.length) console.log('\nPassed with warnings.');
  else console.log('\nFailed.');
}

async function main() {
  const { input, opts } = parseArgs(process.argv.slice(2));
  const inputPath = path.resolve(process.cwd(), input);
  const errors = [];
  const warnings = [];
  let manifest;
  try {
    manifest = JSON.parse(await readFile(inputPath, 'utf8'));
  } catch (error) {
    issue(errors, 'manifest.read', 'Could not read exporter manifest', error.message);
    printReport(inputPath, null, errors, warnings);
    process.exit(1);
  }

  if (!manifest.summary || typeof manifest.summary !== 'object') {
    issue(
      errors,
      'manifest.schema',
      'Missing top-level manifest.summary with emitted semantic coverage',
      'This is a legacy manifest; re-export with the updated exporter before running manifest QA.',
    );
    printReport(inputPath, null, errors, warnings);
    process.exit(1);
  }

  const summary = manifest.summary;
  const semanticRaw = summary.semanticObjects;
  const emittedRaw = summary.emittedObjects;
  const coverageRaw = summary.coverage;
  if (!semanticRaw || !emittedRaw || !coverageRaw) {
    issue(errors, 'manifest.schema', 'Manifest summary is incomplete', 'expected semanticObjects, emittedObjects, and coverage');
    printReport(inputPath, null, errors, warnings);
    process.exit(1);
  }

  const records = updatedObjectRecords(manifest, errors);
  if (!records) {
    printReport(inputPath, null, errors, warnings);
    process.exit(1);
  }

  const summarizedSemantic = {
    total: numeric(semanticRaw.total, 'summary.semanticObjects.total', errors, { integer: true }),
    required: numeric(semanticRaw.required, 'summary.semanticObjects.required', errors, { integer: true }),
    preferred: numeric(semanticRaw.preferred, 'summary.semanticObjects.preferred', errors, { integer: true }),
    visual: numeric(semanticRaw.visual, 'summary.semanticObjects.visual', errors, { integer: true }),
  };
  const summarizedEmitted = {
    total: numeric(emittedRaw.total, 'summary.emittedObjects.total', errors, { integer: true }),
    required: numeric(emittedRaw.required, 'summary.emittedObjects.required', errors, { integer: true }),
    preferred: numeric(emittedRaw.preferred, 'summary.emittedObjects.preferred', errors, { integer: true }),
  };
  const summarizedCoverage = {
    required: numeric(coverageRaw.required, 'summary.coverage.required', errors, { ratio: true }),
    preferred: numeric(coverageRaw.preferred, 'summary.coverage.preferred', errors, { ratio: true }),
    weighted: numeric(coverageRaw.weighted, 'summary.coverage.weighted', errors, { ratio: true }),
    nativeTextCharacters: numeric(coverageRaw.nativeTextCharacters, 'summary.coverage.nativeTextCharacters', errors, { ratio: true }),
  };
  const summarized = {
    semantic: summarizedSemantic,
    emitted: summarizedEmitted,
    coverage: summarizedCoverage,
    fallback: numeric(summary.fallbackObjects, 'summary.fallbackObjects', errors, { integer: true }),
    previewSkipped: numeric(summary.previewSkippedObjects, 'summary.previewSkippedObjects', errors, { integer: true }),
    dropped: numeric(summary.droppedObjects, 'summary.droppedObjects', errors, { integer: true }),
  };
  const values = recomputeValues(records, errors, warnings);
  compareSummary(errors, summarized, values);
  const { semantic, emitted, coverage, fallback, previewSkipped, dropped } = values;
  const objects = records.map(({ object }) => object);

  if (coverage.required + 1e-9 < opts.minRequired) {
    issue(errors, 'coverage.required', 'Required-object coverage is below threshold', `${percent(coverage.required)} < ${percent(opts.minRequired)}`);
  }
  if (coverage.preferred + 1e-9 < opts.minPreferred) {
    issue(errors, 'coverage.preferred', 'Preferred-object coverage is below threshold', `${percent(coverage.preferred)} < ${percent(opts.minPreferred)}`);
  }
  if (coverage.nativeTextCharacters + 1e-9 < opts.minNativeText) {
    issue(
      errors,
      'coverage.native-text',
      'Native text-character coverage is below threshold',
      `${percent(coverage.nativeTextCharacters)} < ${percent(opts.minNativeText)}`,
    );
  }

  if (opts.requireNativeCharts) {
    const nonNativeCharts = objects.filter((object) => {
      const priority = String(object?.authored?.priority || '').trim().toLowerCase();
      const requested = Array.isArray(object?.authored?.requestedTypes) ? object.authored.requestedTypes : [];
      if (priority === 'visual' || !requested.includes('chart')) return false;
      const decision = String(object?.resolved?.decision || '').trim().toLowerCase();
      if (opts.allowPreviewSkip && PREVIEW_SKIP_DECISIONS.has(decision)) return false;
      const emittedTypes = Array.isArray(object?.emitted?.types) ? object.emitted.types : [];
      return !emittedTypes.includes('chart');
    });
    if (nonNativeCharts.length) {
      issue(
        errors,
        'coverage.chart',
        `${nonNativeCharts.length} semantic chart${nonNativeCharts.length === 1 ? ' was' : 's were'} not emitted as a native PowerPoint chart`,
        objectDetail(nonNativeCharts, nonNativeCharts.length),
      );
    }
  }

  const droppedObjects = matchingObjects(objects, ['dropped']);
  if (dropped > 0) {
    issue(errors, 'coverage.dropped', `${dropped} semantic object${dropped === 1 ? ' was' : 's were'} dropped`, objectDetail(droppedObjects, dropped));
  }

  const previewObjects = matchingObjects(objects, ['preview-skip', 'preview-skipped']);
  if (previewSkipped > 0 && !opts.allowPreviewSkip) {
    issue(errors, 'coverage.preview-skip', `${previewSkipped} semantic object${previewSkipped === 1 ? '' : 's'} were unexpectedly skipped for preview`, objectDetail(previewObjects, previewSkipped));
  } else if (previewSkipped > 0) {
    issue(warnings, 'coverage.preview-skip', `${previewSkipped} preview skip${previewSkipped === 1 ? ' is' : 's are'} explicitly allowed`, objectDetail(previewObjects, previewSkipped));
  }

  const fallbackObjects = matchingObjects(objects, ['partial-native', 'background-only'])
    .filter((object) => String(object?.authored?.priority || '').trim().toLowerCase() !== 'visual');
  if (fallback > 0 && opts.failOnFallback) {
    issue(errors, 'coverage.fallback', `${fallback} semantic object${fallback === 1 ? '' : 's'} used fallback`, objectDetail(fallbackObjects, fallback));
  } else if (fallback > 0) {
    issue(warnings, 'coverage.fallback', `${fallback} semantic object${fallback === 1 ? '' : 's'} used fallback`, objectDetail(fallbackObjects, fallback));
  }

  printReport(inputPath, values, errors, warnings);
  process.exit(errors.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
