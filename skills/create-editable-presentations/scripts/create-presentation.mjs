#!/usr/bin/env node
import {audiencePlan} from './audience-plan.mjs';
import {auditDiversity,readAuditDeck} from './diversity-audit.mjs';
import {simulationPages} from './qa-facts.mjs';
import {themeNames, validCover, validTheme} from './design-selector.mjs';
import { execFileSync } from 'node:child_process';
import { lstat, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {delivery,provenance,verifySvgMedia} from './delivery.mjs';
import { prepareDesignReview } from './design-review.mjs';
import { authoredDeck, normalizeChartBooks } from './authored-deck.mjs';
import { buildBrief } from './build-brief.mjs';
import { verifyDeck } from "./qa-facts.mjs";
import { validateBrief } from './brief-validation.mjs';

const help = [
  'Usage: node scripts/create-presentation.mjs brief.json output-dir --source=source.txt',
  '       [--design=reference|adaptive|kakaopay|kakaopay-yellow|training|classic] [--expected-slides=N] [--notes=notes.json] [--baseline=prior.pptx]',
  '       [--audience=auto|executive|engineer|conference] [--story=auto|executive|technology|incident|investment|product|training|research|strategy|case|conference]',
  '       [--edition=studio|classic] Studio is the default with --audience, --story or --style.',
  '       [--style=charcoal-bold|yellow-editorial|minimal-white|technical-diagram|photo-driven|illustrated|data-focus|conference] [--keep-order] [--peer=BUILD_DIR ...]',
  '       [--office-compat=libreoffice] Use native tables for comparison charts in reference decks.',
  '       [--theme=auto|' + themeNames.join('|') + '] [--cover=yellow|warm] (reference design only)',
  '       [--art=auto|illustrated|off|DIRECTORY | --image-command=/absolute/program | --svg-model=ID | --svg-dir=DIR] (reference briefs only)',
  '       --svg-model sends illustration prompts to INTERNAL_BASE_URL. --svg-dir reads saved slide-NN SVG responses locally.',
  '       --text-model=ID records a declared author. It does not request a model.',
  '       auto preserves prominent KPI, decision and worked-example layouts. illustrated prefers topic pictures.',
  '       No topic pictures by default. Use --art=off to disallow them. DIRECTORY reads slide-NN.png or .jpg.',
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
  'Open preview.html for the full preview. See build-info.json for provenance. Outputs include deck.html, screenshots/, deck.hybrid.manifest.json and deck.hybrid.pptx.',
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
async function finalize(pptx, notes, count, ko, authored, info) {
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
  await verifySvgMedia(zip,info.images);
  const core = zip.file('docProps/core.xml');
  if (core) {
    const description='Editable Presentation Studio '+info.version+(info.textModel?' · '+info.modelSource+' '+info.textModel:'');
    const xml=(await core.async('string')).replace(/<dc:description(?:\s[^>]*)?\/>|<dc:description>[\s\S]*?<\/dc:description>/g,'');
    zip.file('docProps/core.xml',xml.replace('</cp:coreProperties>', '<dc:description>'+description+'</dc:description></cp:coreProperties>'));
  }
  if (authored) await normalizeChartBooks(zip, JSZip);
  await writeFile(pptx, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    audience:{type:'string'}, story:{type:'string'}, style:{type:'string'}, edition:{type:'string'}, 'keep-order':{type:'boolean'}, peer:{type:'string',multiple:true},
    'svg-model':{type:'string'},'svg-dir':{type:'string'},'text-model':{type:'string'},'model-source':{type:'string'},
    art:{type:'string'}, 'image-command':{type:'string'}, 'art-plan':{type:'boolean'},
    'office-compat':{type:'string'}, facts: { type:'string' }, 'conversion-only':{type:'boolean'}, baseline: { type: 'string' }, source: { type: 'string' }, notes: { type: 'string' }, design: { type: 'string' }, theme: { type: 'string' }, cover: { type: 'string' }, plan: { type: 'string' },
    'expected-slides': { type: 'string' }, 'charcoal-review': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return console.log(help);
  const [input, directory] = positionals;
  const planning=values['art-plan'];
  const command=values['image-command'];
  const art=values.art, svgModel=values['svg-model'],svgDir=values['svg-dir'];
  const author=values['text-model'],origin=values['model-source'];
  if ([author,svgModel].some(id=>id!=null && (!/^[a-zA-Z0-9][a-zA-Z0-9:._/+@-]{0,199}$/.test(id) ||
      process.env.INTERNAL_LLM_API_KEY && id.includes(process.env.INTERNAL_LLM_API_KEY))) ||
      origin!=null && (!author || !['gateway','requested','replay','file'].includes(origin)) || svgDir?.trim()==='') throw Error(help);
  const authored = /\.html$/i.test(input);
  const conversionOnly = values['conversion-only'] === true;
  const design = authored ? values.design : values.design ?? 'reference';
  const reference = design === 'reference';
  const arrange=values.audience!==undefined || values.story!==undefined;
  if ((!reference && (arrange || values.style!==undefined || values.edition!==undefined)) || (!arrange && values['keep-order']) ||
      (values.peer && (!authored && !reference || values.peer.some(d=>!d.trim())))) throw Error(help);
  const validInputs = authored
    ? values.plan?.trim() && values.notes?.trim() && values.design == null && (conversionOnly ? values.source == null && values.facts == null : values.source?.trim())
    : /\.json$/i.test(input) && values.source?.trim() && values.plan == null && !conversionOnly;
  const imageOptions=[planning,command,art,svgModel,svgDir].filter(v=>v!==undefined).length;
  if (values['office-compat']!==undefined && (!reference || values['office-compat']!=='libreoffice')) throw Error(help);
  if (imageOptions>1 || imageOptions && !reference || art?.trim()==='' || command!=null && !path.isAbsolute(command) ||
      (planning ? positionals.length!==1 : positionals.length !== 2 || !directory?.trim()) || !validInputs || !validCover(design, values.cover) || !validTheme(design, values.theme) ||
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
  let markup, plan, edits, narrative;
  const peers=await Promise.all((values.peer??[]).map(dir=>readAuditDeck(dir)));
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
      if (arrange) {
        const fixed=planning || !!facts || [...simulationPages(sourceText)].some(p=>p>1) || !!svgDir || !!art && !['auto','off','illustrated'].includes(art);
        const selected=audiencePlan(brief,notes,{audience:values.audience,story:values.story,
          style:values.style,sourceText,keepOrder:fixed || values['keep-order']===true});
        check(selected.brief);
        ({brief,notes,record:narrative}=selected);
        edits={brief,notes};
      }
      const style=narrative?.style??values.style;
      const rhythm=narrative?.sections.map(s=>s.beat);
      const {renderReference}=await import('./reference-layouts.mjs');
      const edition=values.edition??(arrange||style?'studio':'classic');
      const preferredLayouts=narrative?.sections.map(s=>s.preferredLayout);
      const rendered=await renderReference(brief, {edition,style,rhythm,preferredLayouts,officeCompat:values['office-compat'],originalBrief, sourceText, theme:values.theme, cover:values.cover, art:art??(arrange&&!values.style&&!command&&!svgDir&&!svgModel?'off':undefined), command, planning,svgModel,svgDir});
      if (planning) return console.log(JSON.stringify(rendered,null,2));
      ({html:markup,plan}=rendered);
      if(narrative){
        plan.audience=narrative.audience;
        plan.genre=narrative.story;
        for (const [i,p] of plan.slides.entries()) {
          const section=narrative.sections[i];
          Object.assign(p,{originalPage:section.originalPage,role:section.role});
          Object.assign(section,{layout:p.layout,composition:p.composition,variant:p.variant});
        }
      }
    } else {
      markup = await buildBrief(brief, { sourceText, expectedSlides, design });
    }
  }

  await mkdir(path.dirname(out), { recursive: true });
  await mkdir(out); // Reserve the leaf exclusively even when two runs race.
  const info=provenance(authored?undefined:plan,author,origin);
  const html = path.join(out, 'deck.html');
  const pptx = path.join(out, 'deck.hybrid.pptx');
  if (narrative) await writeFile(path.join(out,'audience.json'),JSON.stringify(narrative,null,2)+'\n',{flag:'wx'});
  if (reference&&!edits) await writeFile(path.join(out,'brief.json'), JSON.stringify(brief,null,2)+'\n',{flag:'wx'});
  if (edits) await writeFile(path.join(out,'presented.json'), JSON.stringify(edits,null,2)+'\n',{flag:'wx'});
  if (plan) await writeFile(path.join(out, 'storyboard.json'), JSON.stringify(plan, null, 2), { flag: 'wx' });
  await writeFile(html, markup, { flag: 'wx' });
  run('qa-layout', html);
  run('qa-html-deck', html, '--strict', '--expected-slides=' + expectedSlides, '--screenshots=' + path.join(out, 'screenshots'));
  try {
    run('export-html-editable-deck', html, out, '--format=pptx', '--profile=powerpoint-editable', '--theme=light', '--device-scale-factor=2');
    await finalize(pptx, notes, count, ko, authored || reference,info);
    run('qa-export-manifest', path.join(out, 'deck.hybrid.manifest.json'), '--min-preferred=1');
    run('qa-pptx-package', pptx, '--require-text-audit');
    if (ko && !planning) run('qa-korean-copy', pptx);
    const report = await verifyDeck(pptx,{sourceText,notes,facts,plan,conversionOnly,brief:authored?undefined:brief});
    console.log('Release status · '+report.approval.status+' · '+report.approval.blockers.length+' blocker(s)');
    for(const note of report.editorial) console.warn('[review] '+note);
    await writeFile(path.join(out,'facts-report.json'), JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    for (const warning of report.warnings) console.warn('[review] '+warning);
    console.log('Evidence audit · '+report.scope+' · '+report.pages+' slides · human review pending');
    const visual=prepareDesignReview(pptx, {baseline: values.baseline, charcoal: design === 'kakaopay' || (reference && plan.design?.theme === 'charcoal') || values['charcoal-review']});
    if (plan) {
      const audit=auditDiversity({plan,brief:authored?undefined:brief,peers,
        manifest:await json(path.join(out,'deck.hybrid.manifest.json')),
        visual:visual?await json(path.join(out,visual)):undefined});
      await writeFile(path.join(out,'diversity.json'),JSON.stringify(audit,null,2)+'\n',{flag:'wx'});
      for(const w of audit.warnings)console.warn('[diversity] '+w.page+' '+w.code+' '+w.detail);
    }
    await delivery(out,info,report,visual);
    console.log('Full preview: '+path.join(out,'preview.html'));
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
