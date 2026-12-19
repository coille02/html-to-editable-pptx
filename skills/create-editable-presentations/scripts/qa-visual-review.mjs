#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

const usage = 'node scripts/qa-visual-review.mjs html-png-dir pptx-png-dir review.html --renderer=PowerPoint|LibreOffice [--expected-slides=N]';

async function numberedFiles(dir) {
  const files = new Map();
  for (const file of await readdir(dir)) {
    if (!/\.png$/i.test(file)) continue;
    const slide = Number(/(\d+)\.png$/i.exec(file)?.[1]);
    if (!Number.isSafeInteger(slide) || slide < 1) throw new Error(`Expected a slide number before .png in ${file}`);
    if (files.has(slide)) throw new Error(`Duplicate slide ${slide} in ${dir}`);
    files.set(slide, file);
  }
  for (let i = 1; i <= files.size; i++) {
    if (!files.has(i)) throw new Error(`Missing slide ${i} in ${dir}`);
  }
  return files;
}

async function identity(dir, file) {
  const { dev, ino } = await stat(path.join(dir, file), { bigint: true });
  return ino ? `${dev}:${ino}` : realpath(path.join(dir, file));
}

async function image(dir, file) {
  const png = await readFile(path.join(dir, file));
  if (png.length < 45 || png.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452' ||
      png.toString('ascii', png.length - 8, png.length - 4) !== 'IEND') {
    throw new Error(`Invalid PNG in ${file}`);
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (!width || !height || Math.abs(width * 9 - height * 16) > 16) {
    throw new Error(`Expected a 16:9 slide in ${file}, got ${width}×${height}`);
  }
  const sha256 = createHash('sha256').update(png).digest('hex');
  return { file, width, height, sha256, src: 'data:image/png;base64,' + png.toString('base64') };
}

function review(renderer, pairs) {
  const template = document.querySelector('template');
  const dialog = document.querySelector('dialog');
  const progress = document.querySelector('output');
  const slides = pairs.map(({ slide, html, pptx }) => {
    const section = template.content.firstElementChild.cloneNode(true);
    document.querySelector('main').append(section);
    section.querySelector('h2').textContent = 'Slide ' + slide;
    const decision = section.querySelector('select');
    const notes = section.querySelector('textarea');
    const show = (button, label, { src, ...info }) => {
      const caption = label + ' · ' + info.file + ' · ' + info.width + '×' + info.height;
      button.querySelector('span').textContent = caption;
      const img = button.querySelector('img');
      img.src = src;
      button.onclick = () => {
        dialog.querySelector('img').src = src;
        dialog.querySelector('span').textContent = caption;
        dialog.showModal();
        dialog.scrollTo(0, 0);
      };
      return info;
    };
    const [left, right] = section.querySelectorAll('button');
    const pair = { slide, html: show(left, 'HTML', html), pptx: show(right, renderer, pptx) };
    Promise.all([...section.querySelectorAll('img')].map(img => img.decode())).then(() => {
      decision.disabled = false;
    }).catch(() => {
      decision.options[0].text = 'Unreadable image';
    });
    return () => ({ ...pair, decision: decision.disabled ? 'unreviewed' : decision.value, notes: notes.value });
  });
  function summary() {
    const results = slides.map(read => read());
    const pending = results.filter(s => s.decision === 'unreviewed').length;
    const revise = results.filter(s => s.decision === 'revise').length;
    progress.textContent = pending + ' unreviewed · ' + revise + ' to revise';
    return { renderer, exportedAt: new Date().toISOString(), status: pending ? 'incomplete' : revise ? 'revise' : 'pass', slides: results };
  }
  document.onchange = summary;
  summary();
  document.querySelector('header button').onclick = () => {
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(summary(), null, 2)], { type: 'application/json' }));
    anchor.download = 'visual-review.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  };
}

function render(renderer, pairs) {
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Slide review · ${renderer}</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#162b43;background:#edf2f5;font:16px/1.5 system-ui,sans-serif}
header,footer,form{display:flex;align-items:center;gap:1rem;flex-wrap:wrap}header,form{position:sticky;top:0;background:#142940;color:white;padding:.8rem 3vw}
h1,h2{font-size:1.15rem;margin:0 auto 0 0}main{margin:1rem 3vw 5rem}p{max-width:84ch}
button,select,textarea{font:inherit;color:inherit;background:white;border:1px solid #b8c5d0;padding:.45rem .7rem;border-radius:6px}
button,select{cursor:pointer}header button,form button{background:#087267;border:0;font-weight:600}
section{margin:1.5rem 0 3rem}.pair{display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin:.6rem 0 1rem}
.pair button{min-width:0;overflow-wrap:anywhere;padding:0;cursor:zoom-in;text-align:left;font-size:.9rem;overflow:hidden}
.pair span{display:block;padding:.5rem .8rem}.pair img{display:block;width:100%}textarea{flex:1;min-width:14rem}
dialog{border:0;padding:0;max-width:98vw;max-height:98vh}dialog img{display:block}dialog::backdrop{background:#142940de}
@media(max-width:760px){.pair{grid-template-columns:1fr}}
</style>
<header><h1>Slide review · ${renderer}</h1><output aria-live="polite"></output><button>Download review</button></header>
<main><p>Check that the slides match. Compare fonts, line breaks, alignment, clipping, chart labels and images. Open either image at full size. Download your decisions before closing this page.</p></main>
<template><section><h2></h2>
<div class="pair"><button><span></span><img alt=""></button><button><span></span><img alt=""></button></div>
<footer><label>Decision <select disabled autocomplete="off"><option value="unreviewed">Unreviewed</option><option value="pass">Pass</option><option value="revise">Revise</option></select></label>
<textarea aria-label="Notes" placeholder="Describe differences or required changes" rows="2"></textarea></footer>
</section></template>
<dialog><form method="dialog"><button>Close</button><span></span></form><img alt="Full-size slide"></dialog>
<script>(${review})(${JSON.stringify(renderer)},${JSON.stringify(pairs).replaceAll('<', '\\u003c')})</script></html>`;
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    renderer: { type: 'string' }, 'expected-slides': { type: 'string' }, help: { type: 'boolean' },
  } });
  if (values.help) return console.log(usage);
  const [a, b, output] = positionals;
  const renderer = ['PowerPoint', 'LibreOffice'].find(name => name.toLowerCase() === values.renderer?.toLowerCase());
  if (!renderer || positionals.length !== 3 || !/\.html?$/i.test(output)) throw new Error(usage);
  if (await realpath(a) === await realpath(b)) throw new Error('Supply separate HTML and PPTX render folders.');
  const html = await numberedFiles(a);
  const pptx = await numberedFiles(b);
  const expected = values['expected-slides'] ?? html.size;
  if (!html.size || html.size !== pptx.size || html.size !== Number(expected)) {
    throw new Error(`Check the slide count. HTML has ${html.size}, PPTX has ${pptx.size}, expected ${expected}.`);
  }
  const originals = new Set();
  for (const file of html.values()) originals.add(await identity(a, file));
  const pairs = [];
  for (let slide = 1; slide <= html.size; slide++) {
    if (originals.has(await identity(b, pptx.get(slide)))) {
      throw new Error(`PPTX slide ${slide} uses the same file as an HTML render. Supply independent renders.`);
    }
    pairs.push({ slide, html: await image(a, html.get(slide)), pptx: await image(b, pptx.get(slide)) });
  }
  const byHash = new Map(pairs.map(pair => [pair.html.sha256, pair.slide]));
  for (const { slide, html, pptx } of pairs) {
    if (html.sha256 !== pptx.sha256 && byHash.has(pptx.sha256)) {
      throw new Error(`PPTX slide ${slide} matches HTML slide ${byHash.get(pptx.sha256)}. Check the numbering.`);
    }
  }
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, render(renderer, pairs));
  console.log(`Open ${output} to compare ${renderer} with HTML. All ${pairs.length} slides await review.`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
