import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyBudget, longHeading, validateBrief } from './brief-validation.mjs';
import { monthlyObservations } from './grounding.mjs';
import { editPresentation } from './presentation-edit.mjs';
import { normalizeDraft } from './draft-format.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
const elapsed = t => Math.round(performance.now() - t);
const json = value => JSON.stringify(value, null, 2) + '\n';
const fail = (category, feedback = null) => {
  throw Object.assign(new Error(category), { category, feedback });
};
const save = (file, value) => writeFile(file, value, {flag:'wx', mode:0o600});

const record = o => !!o && typeof o === 'object' && !Array.isArray(o);
const validText = s => typeof s === 'string' && s.trim() &&
  !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.test(s);

// Opt into the calculated column only for two ordered months with unique,
// source-matched observations. Respect an author's explicit compare:false.
function inferComparisons(brief, source) {
  const records = monthlyObservations(source);
  if (!records.length) return [];
  const metrics = new Map([['대상','eligible'],['완료','checked'],['미완료','unfinished'],
    ['완료율','complete-rate']]);
  const results = [];
  for (const [i, slide] of brief.slides.entries()) {
    if (slide.kind !== 'table' || Object.hasOwn(slide, 'compare')) continue;
    const [header, ...data] = slide.rows;
    if (data.length > 3 || header.length !== 3) continue;
    const months = header.slice(1).map(s => /^(?:\d{4}년\s*)?(\d{1,2})월$/.exec(s.trim())?.[1]);
    if (!(Number(months[0]) < Number(months[1]))) continue;
    if (/목표|예상|계획|전망|예측/.test(slide.title + slide.label + header[0])) continue;
    const matched = data.every(([name, ...cells]) => {
      const key = metrics.get(name.trim().replace(/^점검\s*/, ''));
      return key && cells.every((s, j) => {
        const token = /^(\d+(?:\.\d+)?)(건|%)$/.exec(s.trim());
        const values = records.filter(r => !r.computed && r.key === key && r.period === Number(months[j])+'월');
        return token && values.length === 1 && values[0].n === Number(token[1]) && values[0].unit === token[2];
      });
    });
    if (matched) {
      slide.compare = true;
      results.push(i + 1);
    }
  }
  return results;
}

function parseDraft(content, opts, sourceText, result, key) {
  let draft;
  result.parse = 'failed';
  try {
    const parsed = normalizeDraft(content, opts);
    draft = parsed.draft;
    result.repairs = parsed.repairs;
  } catch (e) {
    if (e.category === 'schema') {
      result.parse = 'passed';
      result.schema = 'failed';
    }
    throw e;
  }
  result.parse = 'passed';
  if (key && JSON.stringify(draft).includes(key)) fail('credential_echo');
  result.schema = 'failed';
  const {notes, ...brief} = draft;
  if (!Array.isArray(notes) || notes.length !== opts.expectedSlides || !notes.every(note => record(note) &&
    Object.keys(note).length === 2 && validText(note.talk) && Array.isArray(note.sources) &&
    note.sources.length && note.sources.every(validText)))
    fail('notes', opts.format === 'compact'
      ? 'Supply one nonempty talk string inside each slide, including the cover.'
      : 'Supply a notes array with one {talk:string,sources:[string]} per slide, no other fields.');
  try {
    validateBrief(brief, {sourceText, expectedSlides:opts.expectedSlides});
    result.calculatedSlides = inferComparisons(brief, sourceText);
    if (result.calculatedSlides.length) validateBrief(brief, {sourceText, expectedSlides:opts.expectedSlides});
  }
  catch (e) {
    // Only trusted validation messages with a known field may leave this process.
    if (!e.briefField) fail('schema', 'Use only the required keys for each kind. Remove extra fields.');
    const evidence = /source|contradict|monetary|observed|observations|reversed|the month|direction|measures|matching|calculated/i.test(e.message);
    let feedback = opts.format === 'compact' ? e.message.replace(/^(slide \d+)\.items\b/, '$1.rows') : e.message;
    if (/absent from the source/.test(feedback))
      feedback += ' Keep each count with its unit, date and denominator. Put differences in a compare table.';
    if (/lacks confirmation/.test(feedback))
      feedback += ' Mark a proposal explicitly (보류 제안, 승인 요청) and keep pending items separate.';
    fail(evidence ? 'evidence' : 'schema', feedback.slice(0, 380));
  }
  result.schema = 'passed';
  return {brief, notes};
}

// Do not pass the API key, arbitrary environment variables, or raw child logs
// to any other stage. The model cannot choose a filename, executable or option.
const buildEnv = () => Object.fromEntries(['PATH','HOME','USER','TMPDIR','TEMP','TMP','LANG','LC_ALL','SystemRoot',
  'CHROME_PATH','PPTX_RENDER_SERIAL','PLAYWRIGHT_BROWSERS_PATH','PYTHON','FONTCONFIG_PATH','FONTCONFIG_FILE','XDG_CACHE_HOME']
  .filter(k => process.env[k]).map(k => [k,process.env[k]]));

async function sameInputs(api) {
  const expected = api.options.sourceSha256 ?? digest(api.sourceText);
  if (digest(await readFile(api.source)) !== expected ||
      (api.facts && api.options.factsSha256 && digest(await readFile(api.facts)) !== api.options.factsSha256))
    fail('input_changed');
}

export function layoutFeedback(log, slide, brief, format) {
  const field = log.match(/\bs(\d+)-(title|body|caption|value|table|label|note|(?:item|node)-\d+-(?:topic|label|period|action|value|detail))\b/);
  const row = field?.[2].match(/^(item|node)-(\d+)-(\w+)$/);
  let where = field ? 'slide ' + field[1] + '.' + field[2] : slide;
  if (row) {
    const i = Number(row[2]) - Number(row[1] === 'item');
    const cells = brief.slides[Number(field[1]) - 1]?.items?.[i];
    const col = row[3] === 'detail' ? (cells?.length ?? 2) - 1 : Number(['value','action'].includes(row[3]));
    where = 'slide ' + field[1] + (format === 'legacy' ? '.items' : '.rows') + '[' + i + '][' + col + ']';
  } else if (field?.[2] === 'table') {
    where = 'slide ' + field[1] + '.' + (log.match(/\brows\[\d+\]\[\d+\]/)?.[0] ?? 'rows');
  }
  const hint = field?.[2] === 'value'
    ? 'Keep ONE short value on the cover. Move other measurements to the table or talk.'
    : 'Shorten only this field. Move explanations to talk and keep dates, numbers and units.';
  return where + ': ' + hint;
}

async function build(api, dir, {brief, notes}, result) {
  await sameInputs(api);
  const {design, theme, expectedSlides} = api.options;
  const input = join(dir, 'brief.json'), noteFile = join(dir,'notes.json'), out = join(dir,'out');
  await save(input, json(brief));
  await save(noteFile, json(notes));
  const start = performance.now();
  result.build = 'failed';
  const env=buildEnv();
  if(api.svgModel) {
    env.INTERNAL_BASE_URL=api.base;
    if(api.key) env.INTERNAL_LLM_API_KEY=api.key;
  }
  const named=api.model && api.model!=='unknown' && /^[a-zA-Z0-9][a-zA-Z0-9:._/+@-]{0,199}$/.test(api.model);
  const child = spawnSync(process.execPath, [
    fileURLToPath(new URL('./create-presentation.mjs', import.meta.url)), input, out,
    '--source=' + api.source, '--notes=' + noteFile, '--expected-slides=' + expectedSlides, '--design=' + design,
    ...(named?['--text-model='+api.model,'--model-source='+api.modelSource]:[]),
    ...(api.svgModel?['--svg-model='+api.svgModel]:[]),
    ...(api.svgDir?['--svg-dir='+api.svgDir]:[]),
    ...(api.options.art === undefined ? [] : ['--art=' + api.options.art]),
    ...(api.options.audience?['--audience='+api.options.audience]:[]),
    ...(api.options.story?['--story='+api.options.story]:[]),
    ...(api.options.cover === undefined ? [] : ['--cover=' + api.options.cover]),
    ...(theme === undefined ? [] : ['--theme=' + theme]),
    ...(api.facts ? ['--facts=' + api.facts] : []),
  ], {encoding:'utf8', env, timeout:api.svgModel?760000:240000, killSignal:'SIGKILL', maxBuffer:4*1024*1024});
  result.buildMs = elapsed(start);
  if (child.error?.code === 'ETIMEDOUT') fail('build_timeout');
  const log = (child.stderr || '') + '\n' + (child.stdout || '');
  if (child.status !== 0) {
    const render=log.match(/\[render\.(queue_timeout|timeout|failed|missing)\] attempts=([012])\b/);
    if (render) {
      result.renderAttempts=Number(render[2]);
      fail(render[1].endsWith('timeout')?'render_timeout':'render_failed');
    }
    const slide = log.match(/\bslide \d+(?:\.[a-z]+)?/i)?.[0] ??
      log.match(/\bs\d+-(?:title|body|caption|value|item-\d+|table|label|note)\b/)?.[0] ?? 'slides';
    const code = log.match(/\[((?:facts|native)\.[a-z_-]{1,32})\]/i)?.[1];
    if (code === 'facts.ledger') fail('ledger');
    if (code) fail('evidence', slide + ' (' + code + '): align all required values, units, labels, decisions and notes with the source.');
    if (/shorten|copy too close|exceeds its region|overflowing cells/i.test(log))
      fail('layout', layoutFeedback(log, slide, brief, api.options.format));
    fail('build');
  }
  const required = ['preview.html','build-info.json','deck.hybrid.pptx','deck.hybrid.manifest.json','deck.html','facts-report.json','visual-review/report.json',
    ...brief.slides.map((_,i) => 'screenshots/' + String(i+1).padStart(2,'0') + '.png')];
  for (const file of required) {
    const info = await stat(join(out,file)).catch(() => null);
    if (!info?.isFile() || !info.size) fail('incomplete_output');
  }
  await sameInputs(api);
  result.reviewWarnings = (log.match(/^\[(review|copy\.[^\]]+)\]/gm) ?? []).length;
  result.build = 'passed';
  result.qa.structural = 'passed';
}

function checkLength(copy,titles) {
  const dense=copy.filter(c=>c.over);
  if (!dense.length && !titles.length) return;
  const pages=dense.slice(0,6).map(c=>'slide '+c.page+' ('+c.characters+' / '+c.limit+')').join(', ');
  const body=pages ? 'Shorten '+pages+' visible characters, excluding spaces. Move background and examples to talk. ' : '';
  const heading=titles.length ? 'Use short topic headings on slides '+titles.join(', ')+'. Move title claims into the visible body. ' : '';
  fail('density',body+heading+'Preserve all numbers, scopes, qualifiers and the requested number of slides.');
}

// Live requests and replay share precisely the same interpretation of prior drafts.
// Validation-only runs deliberately do not claim any export or visual QA result.
export async function evaluateDraft(content, context, dir) {
  const result = {parse:'skipped', schema:'skipped', build:'skipped', buildMs:null,
    repairs:[], category:null, qa:{structural:'unverified', visual:'pending', content:'pending'}};
  try {
    if (context.key && content.includes(context.key)) fail('credential_echo');
    const draft = parseDraft(content, context.options, context.sourceText, result, context.key);
    result.copy=draft.brief.slides.map((s,i)=>({page:i+1,...copyBudget(s,draft.brief.lang)}));
    if (context.options.validateOnly) return result;
    const reference=context.options.design==='reference';
    if (context.shorten) {
      const {brief}=reference ? editPresentation(draft.brief,draft.notes,context.sourceText,{theme:context.options.theme}) : draft;
      const titles=brief.slides.flatMap((s,i)=>longHeading(s,brief.lang)?[i+1]:[]);
      if (titles.length || !reference) {
        result.copy=brief.slides.map((s,i)=>({page:i+1,...copyBudget(s,brief.lang)}));
        checkLength(result.copy,titles);
      }
    }
    await build(context, dir, draft, result);
    if (reference) {
      const storyboard=JSON.parse(await readFile(join(dir,'out','storyboard.json'),'utf8'));
      result.copy=storyboard.story.copy;
      if (context.shorten) checkLength(result.copy,[]);
    }
  } catch (e) {
    result.category = e.category || 'local';
    if (e.feedback) result.feedback = e.feedback;
  }
  return result;
}
