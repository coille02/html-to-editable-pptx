#!/usr/bin/env node
import {themeNames, validArt, validCover, validTheme} from './design-selector.mjs';
import {createHash} from 'node:crypto';
import {existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, relative, resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {validateLedger} from './source-facts.mjs';
import {evaluateDraft} from './draft-engine.mjs';

const help = 'node scripts/replay-responses.mjs source.txt INPUT_DIRECTORY NEW_OUT --expected-slides=N ' +
  '[--lang=ko|en] [--design=reference] [--art=auto|illustrated|off] [--cover=yellow|warm] [--theme=auto|' + themeNames.join('|') + '] [--facts=FILE] [--validate-only]';
const sha = value => createHash('sha256').update(value).digest('hex');
const decode = bytes => new TextDecoder('utf-8', {fatal:true}).decode(bytes);
const json = data => JSON.stringify(data, null, 2) + '\n';
const save = (path, text) => writeFileSync(path, text, {mode:0o600, flag:'wx'});
const fail = reason => {throw Object.assign(new Error(reason), {reason});};
const positive = n => Number.isSafeInteger(n) && n > 0;
const bool = b => typeof b === 'boolean' ? b : null;
const modelId = s => typeof s === 'string' && /^[^\s\p{C}]{1,200}$/u.test(s) ? s : null;
const code = s => typeof s === 'string' && /^[a-z][a-z0-9_.-]{0,63}$/i.test(s) ? s : null;

function read(path, limit) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > limit) fail('input_file');
  return readFileSync(path);
}

function config() {
  const str = {type:'string'}, flag = {type:'boolean'};
  const {positionals:p, values:v} = parseArgs({allowPositionals:true, options:{
    'expected-slides':str, lang:str, design:str, theme:str,cover:str,art:str, facts:str, 'validate-only':flag, help:flag
  }});
  if (v.help) return;
  const {lang='ko', design='reference'} = v;
  const expectedSlides = Number(v['expected-slides']);
  if (p.length !== 3 || !p.every(s => s.trim()) || v.facts === '' || !positive(expectedSlides) ||
      expectedSlides > 40 || !['ko','en'].includes(lang) || !validArt(design, v.art) || !validCover(design, v.cover) || !validTheme(design, v.theme) ||
      !['reference','adaptive','classic','training','kakaopay','kakaopay-yellow'].includes(design)) fail(help);
  const [source, input, output] = p.map(s => resolve(s));
  if (!lstatSync(input).isDirectory()) fail('input_directory');
  const root = realpathSync(input);
  let parent = dirname(output);
  while (!existsSync(parent)) parent = dirname(parent);
  const ancestor = realpathSync(parent);
  if (ancestor === root || ancestor.startsWith(root + sep) || existsSync(output)) fail('fresh_output_required');
  const bytes = read(source, 128 * 1024);
  const sourceText = decode(bytes);
  if (!sourceText.trim() || sourceText.includes('\0')) fail('source');
  const facts = v.facts && resolve(v.facts);
  const art=design==='reference' ? v.art??'off' : undefined;
  const options = {lang, design, theme:v.theme, cover:v.cover, art, expectedSlides, validateOnly:!!v['validate-only'], sourceSha256:sha(bytes)};
  if (facts) {
    const ledger = read(facts, 128 * 1024);
    try { validateLedger(sourceText, JSON.parse(decode(ledger))); }
    catch { fail('invalid_ledger'); }
    options.factsSha256 = sha(ledger);
  }
  return {root, output, engine:{sourceText, source, facts, options}};
}

function agree(...values) {
  const present = values.filter(x => x !== undefined);
  if (new Set(present).size > 1) fail('conflicting_attempts');
  return present[0];
}

function inventory(root, options) {
  const records = new Map(), sessions = new Map(), reported = new Map();
  const get = dir => {
    if (!records.has(dir)) records.set(dir, {});
    return records.get(dir);
  };
  function verify(meta) {
    if (meta?.sourceSha256 != null && meta.sourceSha256 !== options.sourceSha256) fail('source_mismatch');
    if (meta?.factsSha256 && options.factsSha256 && meta.factsSha256 !== options.factsSha256) fail('facts_mismatch');
  }
  function session(dir, report) {
    const opts = report.options ?? {};
    verify(report);
    verify(opts);
    for (const k of ['expectedSlides','lang','design']) {
      if (opts[k] != null && opts[k] !== options[k]) fail('options_mismatch');
    }
    const {models, trials, runId} = opts;
    if (runId !== undefined && !modelId(runId)) fail('invalid_run_id');
    if (models && (!Array.isArray(models) || !models.length || !models.every(modelId) ||
        new Set(models).size !== models.length)) fail('invalid_models');
    if (trials !== undefined && !positive(trials)) fail('invalid_trials');
    sessions.set(dir, {models, trials, runId:runId ?? null, sourceHash:opts.sourceSha256 ?? report.sourceSha256});
    for (const run of report.runs) {
      if (!Array.isArray(run.attempts) || !run.attempts.length) fail('invalid_report');
      let base;
      for (const attempt of run.attempts) {
        // Metadata can describe a missing call, but never selects a file to open.
        if (typeof attempt.directory !== 'string' || !/^run-\d+\/attempt-[1-9]\d*$/.test(attempt.directory))
          fail('invalid_attempt_directory');
        const path = join(dir, attempt.directory);
        base = agree(base,dirname(path));
        const entry = get(path);
        if (entry.archived) fail('duplicate_attempt');
        verify(attempt);
        entry.archived = attempt;
      }
      if (reported.has(base)) fail('duplicate_run');
      reported.set(base,run);
    }
  }
  function visit(dir) {
    for (const item of readdirSync(dir, {withFileTypes:true}).sort((a,b) => a.name < b.name ? -1 : 1)) {
      const path = join(dir, item.name);
      if (item.isSymbolicLink()) fail('symlink');
      if (item.isDirectory()) {
        if (/^attempt-\d+$/.test(item.name)) get(path);
        if (item.name !== 'out' || !/^attempt-\d+$/.test(basename(dir))) visit(path);
      } else if (item.name === 'response.txt') {
        if (!item.isFile()) fail('input_file');
        get(dir).raw = path;
      } else if (item.name === 'attempt.json') {
        const attempt = JSON.parse(decode(read(path, 1024 * 1024)));
        verify(attempt);
        get(dir).attempt = attempt;
      } else if (item.name === 'report.json') {
        const report = JSON.parse(decode(read(path, 8 * 1024 * 1024)));
        if (Array.isArray(report?.runs)) session(dir, report);
      }
    }
  }
  visit(root);
  if (!records.size) fail('no_responses');
  const trials = new Map();
  for (const [dir, {raw, archived, attempt}] of records) {
    const match = /^attempt-(\d+)$/.exec(basename(dir));
    const base = match ? dirname(dir) : dir;
    const run = reported.get(base);
    if (run && !archived) fail('unreported_attempt');
    const index = /^run-(\d+)$/.exec(basename(base));
    const ordinal = index && Number(index[1]);
    const number = agree(match ? Number(match[1]) : undefined, archived?.number, attempt?.number) ?? 1;
    if (!positive(number) || (index && !positive(ordinal))) fail('invalid_attempt_number');
    if (index && match) agree(basename(base)+'/'+basename(dir), attempt?.directory, archived?.directory);
    const info = index && sessions.get(dirname(base));
    const {models, trials:count, sourceHash} = info ?? {};
    // A v5.1 run directory may have been written before its report entry.
    const position = models && count ? Math.floor((ordinal-1)/count) : undefined;
    if (position >= models?.length) fail('unexpected_run');
    const plannedModel = models?.[position] ?? (models?.length === 1 ? models[0] : undefined);
    const plannedTrial = position !== undefined ? (ordinal-1)%count+1 : undefined;
    const id = agree(plannedModel,run?.model,attempt?.model,archived?.model);
    const n = agree(plannedTrial,run?.trial,attempt?.trial,archived?.trial);
    if ((id !== undefined && (!modelId(id) || (models && !models.includes(id)))) ||
        (n !== undefined && !positive(n))) fail('invalid_run');
    const parts = base.split(sep);
    const kind = parts.findLastIndex(p => ['base','supplement','reference-principle'].includes(p));
    const set = parts[kind] ?? 'unspecified';
    const model = id ?? modelId(parts[kind-1]) ?? 'unknown';
    if (!trials.has(base)) trials.set(base,{model, set, runId:info?.runId ?? null,
      trial:n ?? ordinal ?? 1, attempts:[]});
    const trial = trials.get(base);
    if (trial.model === 'unknown') trial.model = model;
    if ((model !== 'unknown' && trial.model !== model) || (n !== undefined && n !== trial.trial) ||
        trial.attempts.some(a => a.number === number)) fail('conflicting_attempts');
    const originalCategory = code(agree(attempt?.category,archived?.category));
    const build = agree(attempt?.build,archived?.build);
    if (build === 'passed' && originalCategory) fail('conflicting_outcome');
    const originalPass = build === 'passed' ? true : build === 'failed' || originalCategory ? false : null;
    const expectedHash = agree(archived?.responseSha256, attempt?.responseSha256);
    if (expectedHash !== undefined && !/^[a-f0-9]{64}$/.test(expectedHash)) fail('invalid_response_hash');
    trial.attempts.push({number, raw, originalCategory, originalPass,expectedHash,
      sourceVerified:!!(sourceHash || attempt?.sourceSha256 || archived?.sourceSha256),
      inputDirectory:relative(root,dir).split(sep).join('/') || '.'});
  }
  const bySession = new Set(), bySet = new Map();
  for (const [base,trial] of trials) {
    // Copies share a session and trial, even if the containing folder moved.
    // Legacy archives lack a session ID. Reject ambiguous matches before writing.
    const {model,set,runId} = trial;
    const key = JSON.stringify([model,trial.trial,set]);
    const sessionKey = JSON.stringify([model,trial.trial,runId]);
    if ((bySet.has(key) && (!runId || !bySet.get(key))) ||
        (runId && bySession.has(sessionKey))) fail('duplicate_trial');
    bySet.set(key,runId);
    if (runId) bySession.add(sessionKey);
    trial.attempts.sort((a,b) => a.number-b.number);
    const run = reported.get(base);
    const first = trial.attempts.find(a => a.number === 1);
    const last = trial.attempts.at(-1);
    trial.originalFirstPass = bool(agree(first?.originalPass ?? undefined,run?.firstPass));
    // A failed attempt can precede a repair. Only the finished run knows its outcome.
    trial.originalFinalPass = bool(run?.finalPass);
    if (trial.originalFinalPass !== null) agree(last.originalPass ?? undefined,trial.originalFinalPass);
    agree(first?.originalCategory ?? undefined,run?.firstCategory);
    agree(last.originalCategory ?? undefined,run?.finalCategory);
  }
  return [...trials.values()];
}

async function replay(attempt, engine, dest) {
  const {raw, expectedHash, ...saved} = attempt;
  const result = {...saved, parse:'skipped', schema:'skipped', build:'skipped', repairs:[], pptx:null};
  if (!raw) return {...result, category:'missing_response'};
  let text;
  try {
    const bytes = read(raw, 1024 * 1024);
    result.responseSha256 = sha(bytes);
    text = decode(bytes);
  } catch {
    return {...result, category:'unreadable_response'};
  }
  result.responseVerified = expectedHash === undefined ? null : result.responseSha256 === expectedHash;
  if (result.responseVerified === false) fail('response_hash_mismatch');
  if (!text.trim()) return {...result, category:'empty_response'};
  const draft = await evaluateDraft(text, engine, dest);
  const {parse,schema,build,category,repairs=[],qa,reviewWarnings,calculatedSlides} = draft;
  return {...result, parse, schema, build, category, repairs, qa, reviewWarnings, calculatedSlides, renderAttempts:draft.renderAttempts,
    field:draft.feedback?.match(/^slide \d+(?:\.[a-z]+(?:\[\d+\])*)?/i)?.[0] ?? null};
}

function summarize(runs, validateOnly) {
  const groups = new Map();
  for (const r of runs) {
    const key = JSON.stringify([r.model,r.set]);
    if (!groups.has(key)) groups.set(key, {model:r.model, set:r.set, trials:0, attempts:0,
      missing:0, sourceUnverified:0, originalKnown:0, originalUnknown:0, originalPass:0, firstValid:0, anyValid:0,
      ...validateOnly ? {} : {firstPass:0, anyPass:0, lastPass:0, comparableFailures:0,
        comparableSuccesses:0, recovered:0, regressed:0, anyPending:0, blockedOnly:0}});
    const group = groups.get(key);
    group.trials++;
    group.attempts += r.attempts.length;
    group.missing += r.attempts.filter(a => a.parse === 'skipped').length;
    group.sourceUnverified += r.attempts.filter(a => !a.sourceVerified).length;
    group.originalKnown += Number(r.originalFinalPass !== null);
    group.originalUnknown += Number(r.originalFinalPass === null);
    group.originalPass += Number(r.originalFinalPass === true);
    if (r.comparable) group[r.originalFinalPass ? 'comparableSuccesses' : 'comparableFailures']++;
    for (const k of ['firstValid','anyValid','firstPass','anyPass','lastPass','recovered','regressed','anyPending','blockedOnly']) {
      if (r[k]) group[k]++;
    }
  }
  return [...groups.values()];
}

function csv(runs) {
  const rows = [['run','set','model','trial','attempt','originalPass','originalCategory','sourceVerified',
    'parse','schema','build','category','field','repairCount','pptx','directory',
    'runId','originalFinalPass','comparable','recovered','regressed','approval','renderAttempts']];
  for (const [i,r] of runs.entries()) for (const a of r.attempts) {
    rows.push([i+1,r.set,r.model,r.trial,a.number,a.originalPass,a.originalCategory,a.sourceVerified,
      a.parse,a.schema,a.build,a.category,a.field,a.repairs.length,a.pptx,a.directory,
      r.runId,r.originalFinalPass,r.comparable,r.recovered,r.regressed,a.approval,a.renderAttempts]);
  }
  const quote = v => '"' + String(v ?? '').replace(/^[=+@-]/,"'$&").replaceAll('"','""') + '"';
  return '\ufeff' + rows.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
}

async function main() {
  const configData = config();
  if (!configData) return console.log(help);
  const {root, output, engine} = configData;
  const {options} = engine;
  const runs = inventory(root, options);
  mkdirSync(dirname(output), {recursive:true, mode:0o700});
  mkdirSync(output, {mode:0o700});
  for (const [index,run] of runs.entries()) {
    const id = 'run-' + String(index+1).padStart(3,'0');
    const results = [];
    for (const attempt of run.attempts) {
      const directory = id + '/attempt-' + attempt.number;
      const dest = join(output,directory);
      mkdirSync(dest, {recursive:true, mode:0o700});
      const result = await replay(attempt,{...engine,model:run.model,modelSource:'replay'},dest);
      result.directory = directory;
      if (result.build === 'passed') {
        result.pptx = directory + '/out/deck.hybrid.pptx';
        const facts = JSON.parse(readFileSync(join(dest,'out/facts-report.json'),'utf8'));
        const visual = JSON.parse(readFileSync(join(dest,'out/visual-review/report.json'),'utf8'));
        result.approval = facts.approval.status;
        result.renderAttempts = visual.conversions?.candidate?.attempts ?? null;
      }
      save(join(dest,'attempt.json'), json(result));
      results.push(result);
    }
    run.attempts = results;
    const first = results.find(a => a.number === 1);
    run.firstValid = first?.schema === 'passed';
    run.anyValid = results.some(a => a.schema === 'passed');
    if (!options.validateOnly) {
      run.firstPass = !!first?.pptx;
      run.anyPass = results.some(a => a.pptx);
      run.anyPending = results.some(a => a.approval === 'pending');
      run.blockedOnly = run.anyPass && results.every(a => !a.pptx || a.approval === 'blocked');
      run.lastPass = !!results.at(-1).pptx;
      const checked = results.filter(a => a.parse !== 'skipped');
      run.comparable = run.model !== 'unknown' && run.originalFinalPass !== null &&
        checked.length > 0 && checked.every(a => a.sourceVerified) &&
        (!run.originalFinalPass || checked.some(a => a.originalPass === true));
      run.recovered = run.comparable && !run.originalFinalPass && run.anyPass;
      run.regressed = run.comparable && run.originalFinalPass && !run.anyPass;
    }
  }
  const groups = summarize(runs, options.validateOnly);
  save(join(output,'report.json'), json({mode:'replay', apiCalls:0, options, groups, runs}));
  save(join(output,'results.csv'), csv(runs));
  console.log(json({mode:'replay', apiCalls:0, validateOnly:options.validateOnly, groups}));
  if (runs.some(r => !(options.validateOnly ? r.anyValid : r.anyPass))) process.exitCode = 1;
}

main().catch(err => {
  console.error(err.reason ?? '입력 파일, 옵션, 저장 경로를 확인하세요. --help');
  process.exitCode = 2;
});
