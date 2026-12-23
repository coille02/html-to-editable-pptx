// Run independent exports from one frozen brief. Never pass one audience's output to another.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
import {readAuditDeck,auditDiversity} from './diversity-audit.mjs';

const targets=['executive','engineer','conference'];
const names=['brief.json','notes.json','source.txt'];
const read=(d,n)=>readFile(join(d,n),'utf8');
const json=async(d,n)=>JSON.parse(await read(d,n));
const save=(d,n,data)=>writeFile(join(d,n),JSON.stringify(data,null,2)+'\n',{flag:'wx'});

export function checkSections({sections},slides,notes,original) {
  const n=original.length;
  if(!n||[sections,slides,notes].some(a=>a.length!==n)||new Set(sections.map(s=>s.originalPage)).size!==n)
    throw Error('Missing or duplicate manuscript section');
  for(const [i,{page,originalPage:k}] of sections.entries()){
    if(page!==i+1||!Number.isInteger(k)||k<1||k>n||!isDeepStrictEqual(notes[i],original[k-1]))
      throw Error('Check note and source mapping at page '+(i+1));
  }
}

async function compare(from,out) {
  const inputs=await Promise.all(names.map(n=>read(from,n)));
  const original=JSON.parse(inputs[1].replace(/^\uFEFF/,''));
  const sha256=Object.fromEntries(inputs.map((s,i)=>[names[i],createHash('sha256').update(s).digest('hex')]));
  await mkdir(out);
  const frozen=join(out,'input');
  await mkdir(frozen);
  for(const [i,file] of names.entries())await writeFile(join(frozen,file),inputs[i],{flag:'wx'});
  const decks=[];
  const build=fileURLToPath(new URL('./create-presentation.mjs',import.meta.url));
  for(const audience of targets){
    const dir=join(out,audience);
    execFileSync(process.execPath,[build,join(frozen,names[0]),dir,'--notes='+join(frozen,names[1]),
      '--source='+join(frozen,names[2]),'--audience='+audience,'--expected-slides='+original.length],{stdio:'inherit'});
    const selection=await json(dir,'audience.json');
    const facts=await json(dir,'facts-report.json');
    if(facts.sourceSha256!==sha256['source.txt']||!facts.notesCompared)throw Error('Source or notes were not checked');
    const {brief,notes}=await json(dir,'presented.json');
    checkSections(selection,brief.slides,notes,original);
    decks.push({...await readAuditDeck(dir),selection,approval:facts.approval});
  }
  if(new Set(decks.map(x=>x.selection.inputSha256)).size!==1)throw Error('Planning inputs differed');
  const results=[];
  for(const deck of decks){
    const audit=auditDiversity({...deck,peers:decks.filter(x=>x!==deck)});
    await save(join(out,deck.id),'peer-review.json',audit);
    const {audience,story,style,sections,references}=deck.selection;
    results.push({audience,story,style,references,approval:deck.approval,sections:sections.map((s,i)=>({...s,title:deck.brief.slides[i].title})),
      comparisons:audit.comparisons,referenceMatches:audit.referenceMatches,warnings:audit.warnings,exceptions:audit.exceptions});
  }
  await save(out,'comparison.json',{sha256,results});
  console.log(join(out,'comparison.json'));
  const blocked=results.filter(r=>r.approval.status==='blocked');
  if(blocked.length)console.warn('Review source bindings before delivery: '+blocked.map(r=>r.audience).join(', '));
}
if(import.meta.main){
  const args=process.argv.slice(2);
  if(args.length!==2||args.includes('--help')){
    console.log('Usage: node scripts/compare-audiences.mjs INPUT_DIR NEW_OUTPUT_DIR\nINPUT_DIR needs brief.json, notes.json and source.txt');
    if(!args.includes('--help'))process.exitCode=1;
  }else try{await compare(...args.map(s=>resolve(s)));}catch(err){console.error(err.message);process.exitCode=1;}
}
