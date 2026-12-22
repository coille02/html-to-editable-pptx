#!/usr/bin/env node
import {version} from './preflight-kit.mjs';
import {themeNames, validArt, validCover, validTheme} from './design-selector.mjs';
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,renameSync,lstatSync,mkdirSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {TextDecoder} from 'node:util';
import {evaluateDraft} from './draft-engine.mjs';
import {prices,measure,summarize,csv} from './score-runs.mjs';
import {compactPrompt} from './draft-format.mjs';

const usage='node scripts/benchmark.mjs NEW_OUT (--models-file=FILE [--keep-raw] [--allow-http] | --responses=DIR --model=NAME) [--rates=FILE] [--case=patch|ceph|idc|logs|incident|reinvent] [--art=auto|illustrated|off] [--cover=yellow|warm] [--theme=auto|' + themeNames.join('|') + ']';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const hash=s=>createHash('sha256').update(s).digest('hex');
const json=o=>JSON.stringify(o,null,2)+'\n';
const save=(f,s)=>writeFileSync(f,s,{flag:'wx',mode:0o600});
function replace(f,s){save(f+'.tmp',s);renameSync(f+'.tmp',f);}
function requireOK(condition,reason=usage){if(!condition)throw Error(reason);}
const idOK=id=>typeof id==='string' && /^[^\s\p{C}]{1,200}$/u.test(id);

async function fromFile(task,trial,model,source,root,dir,theme,art,cover) {
  const file=join(root,task.id+'-'+trial+'.txt');
  const relative='run-'+String(trial).padStart(3,'0')+'/attempt-1';
  const output=join(dir,relative);
  mkdirSync(output,{recursive:true,mode:0o700});
  const options={lang:'ko',expectedSlides:4,design:'reference',theme,art,cover,format:'compact'};
  const stat=lstatSync(file,{throwIfNoEntry:false});
  let result={build:'skipped',category:'missing_response'};
  if(stat){
    let text;
    try {
      if(!stat.isFile()||stat.size>1048576)throw Error();
      text=new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(file));
    } catch { result.category='unreadable_response'; }
    if(text!==undefined)result={...await evaluateDraft(text,{source,sourceText:task.source,options,model,modelSource:'file'},output),responseSha256:hash(text)};
  }
  result.number=1;
  result.directory=relative;
  save(join(output,'attempt.json'),json(result));
  const built=result.build==='passed';
  return {model,trial,attempts:[result],firstPass:built,finalPass:built,pptx:built?relative+'/out/deck.hybrid.pptx':null};
}

async function main(){
  const str={type:'string'},flag={type:'boolean'};
  const {positionals:p,values:v}=parseArgs({allowPositionals:true,options:{
    'models-file':str,'keep-raw':flag,'allow-http':flag,model:str,responses:str,rates:str,case:str,theme:str,cover:str,art:str,help:flag}});
  if(v.help)return console.log(usage);
  const theme=v.theme??'auto',cover=v.cover??'yellow',art=v.art??'off';
  requireOK(validArt('reference',art),'invalid_art');
  requireOK(validCover('reference',cover),'invalid_cover');
  requireOK(validTheme('reference',theme),'invalid_theme');
  const local=v.responses!==undefined;
  requireOK(p.length===1&&p[0].trim()&& (local?
    v.responses.trim()&&idOK(v.model)&&!v['models-file']&&!v['keep-raw']&&!v['allow-http'] :
    v['models-file']?.trim()&&!v.model&&process.env.INTERNAL_BASE_URL));
  if(local)requireOK(lstatSync(v.responses).isDirectory(),'invalid_responses');
  const profile=local?[{id:v.model,input:'text'}]:read(v['models-file']);
  requireOK(Array.isArray(profile)&&profile.length>0&&profile.length<=8&&profile.every(
    m=>idOK(m?.id)&&m.input==='text'&&Object.keys(m).length===2),'invalid_model_profile');
  const ids=profile.map(m=>m.id),key=process.env.INTERNAL_LLM_API_KEY;
  requireOK(ids.length===new Set(ids).size&&(!key||ids.every(id=>!id.includes(key))),'invalid_model_id');
  const rates=prices(v.rates);
  const tasks=read(new URL('../assets/benchmarks.json',import.meta.url)).filter(t=>!v.case||t.id===v.case);
  requireOK(tasks.length>0&&tasks.every(t=>/^[a-z]+$/.test(t.id)&&Number.isInteger(t.trials)&&t.trials>=1&&t.trials<=10),'invalid_task');
  const out=resolve(p[0]);
  requireOK(!existsSync(out),'fresh_output_required');
  mkdirSync(out,{recursive:true,mode:0o700});
  const models=join(out,'profile.json');
  save(models,json(profile));
  const planned=tasks.reduce((n,t)=>n+t.trials,0);
  const data={version,requestedTheme:theme,requestedCover:cover,requestedArt:art,mode:local?'file':'live',humanReview:'pending',currency:rates?.currency??null,
    format:'compact',promptSha256:hash(compactPrompt),sources:{},missingModels:{},rows:[]};
  function checkpoint(){
    data.byModel=summarize(data.rows,ids,planned);
    replace(join(out,'benchmark.json'),json(data));
    replace(join(out,'results.csv'),csv(data.rows));
  }
  checkpoint();
  for(const task of tasks){
    const taskDir=join(out,task.id),dir=join(taskDir,'runs'),source=join(taskDir,'source.txt');
    mkdirSync(taskDir,{mode:0o700});
    save(source,task.source); data.sources[task.id]=hash(task.source);
    let runs=[];
    if(local){
      for(let t=1;t<=task.trials;t++) runs.push(await fromFile(task,t,v.model,source,resolve(v.responses),dir,theme,art,cover));
    } else {
      const cli=fileURLToPath(new URL('./internal-llm.mjs',import.meta.url));
      const args=[cli,source,dir,'--models-file='+models,'--expected-slides=4','--lang=ko','--design=reference','--theme='+theme,'--cover='+cover,'--art='+art,
        '--format=compact','--trials='+task.trials,'--repairs=2','--network-retries=2','--max-tokens=8192','--timeout-ms=120000'];
      if(v['keep-raw'])args.push('--keep-raw');
      if(v['allow-http'])args.push('--allow-http');
      const child=spawnSync(process.execPath,args,{stdio:['ignore','ignore','inherit']});
      requireOK([0,1].includes(child.status)&&existsSync(join(dir,'report.json')),'runner_failed');
      const report=read(join(dir,'report.json'));
      requireOK(report.options.sourceSha256===data.sources[task.id],'source_changed');
      data.missingModels[task.id]=report.options.missingModels;
      runs=report.runs;
    }
    for(const run of runs){
      const row=await measure(task,run,dir,rates,local);
      if(row.file)row.file=task.id+'/runs/'+row.file;
      data.rows.push(row);
    }
    checkpoint();
    console.log(task.id, runs.filter(r=>r.finalPass).length+'/'+(ids.length*task.trials));
  }
  console.log(json(data.byModel).trim());
  if(data.byModel.some(m=>m.built!==planned))process.exitCode=1;
}
main().catch(e=>{
  console.error(e.message===usage||/^[a-z_]{3,30}$/.test(e.message)?e.message:'Check the inputs and local runtime. --help');
  process.exitCode=2;
});
