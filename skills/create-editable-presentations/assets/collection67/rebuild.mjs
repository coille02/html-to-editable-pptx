// Rebuild one fictional example with its original evidence and speaker notes.
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const local = file => fileURLToPath(new URL(file,import.meta.url));
const {decks,pptxIncluded} = JSON.parse(await readFile(local('index.json'),'utf8'));
const [key,out,...extra] = process.argv.slice(2);
const entry = decks.find(deck=>deck.key === key);
if (!entry || !out || extra.length) {
  console.error('node assets/collection67/rebuild.mjs KEY NEW_OUTPUT_DIR\nKEY = '+decks.map(d=>d.key).join(' | '));
  process.exitCode = 2;
} else {
  const options = ['theme','cover','art'].flatMap(flag=>entry.options[flag] ? ['--'+flag+'='+entry.options[flag]] : []);
  const baseline = local(entry.deck);
  if (pptxIncluded !== false || existsSync(baseline)) options.push('--baseline='+baseline);
  execFileSync(process.execPath,[
    local('../../scripts/create-presentation.mjs'), local(entry.brief), resolve(out),
    '--design=reference', '--source='+local(entry.source), '--notes='+local(entry.notes),
    '--expected-slides='+entry.pages, ...options
  ],{stdio:'inherit'});
}
