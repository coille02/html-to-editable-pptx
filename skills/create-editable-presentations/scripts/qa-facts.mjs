#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {readNativeEvidence} from './native-evidence.mjs';
import {auditSource, checkLayouts} from './source-facts.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
export async function verifyDeck(file,{notes,plan,sourceText,facts,brief,conversionOnly=false}={}){
  const pptxSha256=hash(await readFile(file));
  const pages=await readNativeEvidence(file,{notes}).catch(e=>{throw Error('[native.objects] '+e.message);});
  checkLayouts(pages,plan);
  if(conversionOnly && (sourceText!==undefined || facts!==undefined))throw Error('Conversion-only mode cannot waive a supplied source.');
  const result=conversionOnly
    ? {schema:1,scope:'conversion-only',warnings:['Source not checked.'],humanReview:'pending'}
    : auditSource(pages,{sourceText,facts,brief});
  if(pptxSha256!==hash(await readFile(file)))throw Error('[native.changed] Input changed during the audit.');
  return {...result,pptxSha256,sourceSha256:sourceText===undefined?null:hash(sourceText),
    ledgerSha256:facts?hash(JSON.stringify(facts)):null,
    pages:pages.length,charts:pages.reduce((n,p)=>n+p.charts.length,0),tables:pages.reduce((n,p)=>n+p.tables.length,0),
    notesCompared:!!notes};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const {values:v,positionals}=parseArgs({allowPositionals:true,options:Object.fromEntries(
      ['notes','plan','source','facts'].map(key=>[key,{type:'string'}]))});
    if(!v.source||positionals.length!==1)throw Error('Usage: node scripts/qa-facts.mjs deck.pptx --source=source.txt [--notes=notes.json] [--plan=plan.json] [--facts=ledger.json]');
    const load=async path=>path===undefined?undefined:JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
    console.log(JSON.stringify(await verifyDeck(positionals[0],{sourceText:await readFile(v.source,'utf8'),notes:await load(v.notes),
      plan:await load(v.plan),facts:await load(v.facts)}),null,2));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
