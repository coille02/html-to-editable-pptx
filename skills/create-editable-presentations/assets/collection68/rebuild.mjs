import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const local=name=>fileURLToPath(new URL(name,import.meta.url));
const load=async name=>JSON.parse(await readFile(local(name),'utf8'));
const {decks}=await load('index.json');
const [key,out,...extra]=process.argv.slice(2);
const entry=decks.find(d=>d.key===key);
if(!entry||!out||extra.length){
  console.error('node assets/collection68/rebuild.mjs KEY NEW_OUTPUT_DIR\nKEY = '+decks.map(d=>d.key).join(' | '));
  process.exitCode=2;
}else{
  const checks=(await load('checks.json')).decks[key];
  for(const [field,expected] of Object.entries(checks.inputs)){
    const actual=createHash('sha256').update(await readFile(local(entry[field]))).digest('hex');
    if(actual!==expected)throw Error('Original manuscript changed: '+field);
  }
  const options=Object.entries(entry.options).map(([flag,value])=>
    '--'+flag+'='+(flag==='art'&&value==='local'?local(key):value));
  const baseline=local(entry.baseline);
  const {pptxIncluded}=await load('../collection67/index.json');
  if(pptxIncluded!==false||existsSync(baseline))options.push('--baseline='+baseline);
  execFileSync(process.execPath,[local('../../scripts/create-presentation.mjs'),local(entry.brief),resolve(out),
    '--design=reference','--source='+local(entry.source),'--notes='+local(entry.notes),
    '--expected-slides='+entry.pages,...options],{stdio:'inherit'});
}
