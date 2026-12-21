#!/usr/bin/env node
import {themeNames, validTheme} from './design-selector.mjs';
import { execFileSync } from 'node:child_process';
import { lstat, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { prepareDesignReview } from './design-review.mjs';
import { authoredDeck, normalizeChartBooks } from './authored-deck.mjs';
import { buildBrief } from './build-brief.mjs';
import { verifyDeck } from "./qa-facts.mjs";
import { validateBrief } from './brief-validation.mjs';

const help = [
  'Usage: node scripts/create-presentation.mjs brief.json output-dir --source=source.txt',
  '       [--design=reference|adaptive|kakaopay|kakaopay-yellow|training|classic] [--expected-slides=N] [--notes=notes.json] [--baseline=prior.pptx]',
  '       [--theme=auto|' + themeNames.join('|') + '] (reference design only)',
  '       [--art=auto|illustrated|off|DIRECTORY | --image-command=/absolute/program] (reference briefs only)',
  '       auto preserves prominent KPI, decision and worked-example layouts. illustrated prefers topic pictures.',
  '       off disables automatic pictures. DIRECTORY reads slide-NN.png or .jpg.',
  '       A trusted generator receives JSON including a topic or title on stdin and returns PNG/JPEG bytes.',
  '       --art-plan prints local image jobs for a reference brief without building or calling a generator.',
  '       node scripts/create-presentation.mjs deck.html output-dir --plan=storyboard.json --notes=notes.json --source=source.txt',
  '       [--expected-slides=N] [--baseline=prior.pptx] [--charcoal-review]',
  'Use --facts=ledger.json for reviewed source bindings. For faithful HTML conversion only,',
  'use --conversion-only instead of --source and --facts. Its report explicitly marks source QA missing.',
  'The default brief design is reference with automatic theme selection. Use UTF-8 input and a new output directory.',
  'Use trusted standalone HTML with inline CSS and embedded assets. Match each slide data-layout',
  'to a reviewed storyboard with lang (ko/en) and slides in order. Check authored facts against the source manually.',
  'Notes must be an array of { "talk": "...", "sources": ["..."] } in slide order.',
  'Outputs include deck.html, screenshots/, deck.hybrid.manifest.json and deck.hybrid.pptx.',
  'Review warnings and rendered slides. A failed check can leave diagnostic files in the new directory.',
].join('\n');

const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const run = (name, ...args) => execFileSync(process.execPath, [
  fileURLToPath(new URL('./' + name + '.mjs', import.meta.url)), ...args,
], { stdio: 'inherit' });

function validateNotes(notes, count) {
  if (!Array.isArray(notes) || notes.length !== count) throw Error('Supply one speaker note per slide.');
  const valid = s => typeof s === 'string' && s.trim() &&
    !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.test(s);
  for (const [i, note] of notes.entries()) {
    if (!valid(note?.talk) || !Array.isArray(note.sources) || !note.sources.length || !note.sources.every(valid)) {
      throw Error('Expected valid speaker text and at least one source for slide ' + (i + 1));
    }
  }
}

// Only replace the body placeholder of each exporter-generated notes page.
// Without notes, clear the export diagnostics instead of shipping them as talk text.
async function finalize(pptx, notes, count, ko, authored) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await readFile(pptx));
  const lang = ko ? 'ko-KR' : 'en-US';
  const paragraphs = (s, size = 1200) => s.split(/\r\n?|\n/).map(line => {
    const text = line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return '<a:p><a:r><a:rPr lang="' + lang + '" sz="' + size + '"/><a:t>' + text + '</a:t></a:r></a:p>';
  }).join('');
  for (let i = 0; i < count; i++) {
    const part = 'ppt/notesSlides/notesSlide' + (i + 1) + '.xml';
    const xml = await zip.file(part)?.async('string');
    if (!xml) throw Error('Missing ' + part);
    const note = notes?.[i];
    const body = note ? paragraphs(note.talk) + '<a:p/>' + paragraphs(ko ? '참고 자료' : 'Sources') +
      note.sources.map(s => paragraphs(s, 900)).join('') : '<a:p/>';
    let hits = 0;
    const updated = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
      if (!/<p:ph\b[^>]*\btype="body"/.test(shape)) return shape;
      return shape.replace(/<p:txBody>[\s\S]*?<\/p:txBody>/g, () => {
        hits++;
        return '<p:txBody><a:bodyPr/><a:lstStyle/>' + body + '</p:txBody>';
      });
    });
    if (hits !== 1) throw Error('Unexpected notes layout in ' + part);
    zip.file(part, updated);
  }
  if (authored) await normalizeChartBooks(zip, JSZip);
  await writeFile(pptx, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    art:{type:'string'}, 'image-command':{type:'string'}, 'art-plan':{type:'boolean'},
    facts: { type:'string' }, 'conversion-only':{type:'boolean'}, baseline: { type: 'string' }, source: { type: 'string' }, notes: { type: 'string' }, design: { type: 'string' }, theme: { type: 'string' }, plan: { type: 'string' },
    'expected-slides': { type: 'string' }, 'charcoal-review': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return console.log(help);
  const [input, directory] = positionals;
  const planning=values['art-plan'];
  const command=values['image-command'];
  const art=values.art;
  const authored = /\.html$/i.test(input);
  const conversionOnly = values['conversion-only'] === true;
  const design = authored ? values.design : values.design ?? 'reference';
  const reference = design === 'reference';
  const validInputs = authored
    ? values.plan?.trim() && values.notes?.trim() && values.design == null && (conversionOnly ? values.source == null && values.facts == null : values.source?.trim())
    : /\.json$/i.test(input) && values.source?.trim() && values.plan == null && !conversionOnly;
  const imageOptions=[planning,command,art].filter(v=>v!==undefined).length;
  if (imageOptions>1 || imageOptions && !reference || art?.trim()==='' || command!=null && !path.isAbsolute(command) ||
      (planning ? positionals.length!==1 : positionals.length !== 2 || !directory?.trim()) || !validInputs || !validTheme(design, values.theme) ||
      values.facts === '' || values.notes === '' || values.baseline === '') throw Error(help);
  const out = planning ? null : path.resolve(directory);
  if (out) {
    const exists = await lstat(out).catch(e => { if (e.code !== 'ENOENT') throw e; });
    if (exists) throw Error('Choose a new output directory. Already exists: ' + out);
  }

  let brief = await json(authored ? values.plan : input);
  const count = brief?.slides?.length;
  const expectedSlides = values['expected-slides'] === undefined ? count : Number(values['expected-slides']);
  let notes = values.notes ? await json(values.notes) : undefined;
  if (values.notes) validateNotes(notes, count);
  const ko = brief?.lang === 'ko';
  const sourceText = conversionOnly ? undefined : await readFile(values.source, 'utf8');
  const facts = values.facts ? await json(values.facts) : undefined;
  let markup, plan, edits;
  if (authored) {
    plan = brief;
    markup = await authoredDeck(await readFile(input, 'utf8'), brief, expectedSlides);
  } else {
    if (ko && !planning) run('qa-korean-copy', path.resolve(input));
    if (reference) {
      const check=b=>validateBrief({...b,slides:b.slides?.map(({layout,...s})=>s)},{sourceText,expectedSlides});
      check(brief);
      const {editPresentation}=await import('./presentation-edit.mjs');
      const originalBrief=brief;
      const edited=editPresentation(brief,notes,sourceText,{theme:values.theme});
      if (JSON.stringify(edited)!==JSON.stringify({brief,notes})) {
        check(edited.brief);
        if (edited.notes) validateNotes(edited.notes,count);
        ({brief,notes}=edits=edited);
      }
      const {renderReference}=await import('./reference-layouts.mjs');
      const rendered=await renderReference(brief, {originalBrief, sourceText, theme:values.theme, art, command, planning});
      if (planning) return console.log(JSON.stringify(rendered,null,2));
      ({html:markup,plan}=rendered);
    } else {
      markup = await buildBrief(brief, { sourceText, expectedSlides, design });
    }
  }

  await mkdir(path.dirname(out), { recursive: true });
  await mkdir(out); // Reserve the leaf exclusively even when two runs race.
  const html = path.join(out, 'deck.html');
  const pptx = path.join(out, 'deck.hybrid.pptx');
  if (edits) await writeFile(path.join(out,'presented.json'), JSON.stringify(edits,null,2)+'\n',{flag:'wx'});
  if (plan) await writeFile(path.join(out, 'storyboard.json'), JSON.stringify(plan, null, 2), { flag: 'wx' });
  await writeFile(html, markup, { flag: 'wx' });
  run('qa-layout', html);
  run('qa-html-deck', html, '--strict', '--expected-slides=' + expectedSlides, '--screenshots=' + path.join(out, 'screenshots'));
  try {
    run('export-html-editable-deck', html, out, '--format=pptx', '--profile=powerpoint-editable', '--theme=light', '--device-scale-factor=2');
    await finalize(pptx, notes, count, ko, authored || reference);
    run('qa-export-manifest', path.join(out, 'deck.hybrid.manifest.json'), '--min-preferred=1');
    run('qa-pptx-package', pptx, '--require-text-audit');
    if (ko && !planning) run('qa-korean-copy', pptx);
    const report = await verifyDeck(pptx,{sourceText,notes,facts,plan,conversionOnly,brief:authored?undefined:brief});
    console.log('Release status · '+report.approval.status+' · '+report.approval.blockers.length+' blocker(s)');
    for(const note of report.editorial) console.warn('[review] '+note);
    await writeFile(path.join(out,'facts-report.json'), JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    for (const warning of report.warnings) console.warn('[review] '+warning);
    console.log('Evidence audit · '+report.scope+' · '+report.pages+' slides · human review pending');
    prepareDesignReview(pptx, {baseline: values.baseline, charcoal: design === 'kakaopay' || (reference && plan.design?.theme === 'charcoal') || values['charcoal-review']});
  } catch(err) {
    // Do not leave a rejected package at the delivery path.
    await rm(pptx,{force:true});
    throw err;
  }
  console.log('Structural QA passed for ' + pptx + ' (' + count + ' slides)');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
