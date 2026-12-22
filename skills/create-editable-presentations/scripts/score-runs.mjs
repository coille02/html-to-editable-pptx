import {readFileSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {expandRates} from './grounding.mjs';
import {readNativeEvidence} from './native-evidence.mjs';
const read = f => JSON.parse(readFileSync(f,'utf8'));
const compact = text => text.normalize('NFKC').replace(/(?<=\d),(?=\d{3}\b)/g,'').replace(/\s+/g,'').toLowerCase();
const sum = values => values.length && values.every(Number.isFinite) ? values.reduce((a,b)=>a+b,0) : null;
const costRound = x => Math.round(x*1e9)/1e9;

// Keep the catalog layout separate from any specialized treatment. Older
// storyboards did not record body signals or a specialization fallback.
export function bodyPages(plan,visual) {
  return (plan?.slides??[]).filter(s=>s.kind&&s.kind!=='lead'&&s.kind!=='cover').map(
    ({page,kind,layout,composition=layout,bodySignals:signals=[],explicit,bodyFallback:fallback=false,referencePage})=>({
      page,kind,layout,composition,signals,explicit,fallback,referencePage,
      imageSha256:visual.slides[page-1].candidate.imageSha256,
      flags:(visual.warnings??[]).filter(w=>w.page===page).map(w=>w.code)
    }));
}

export function coverage(task, pages) {
  const fields=pages.flatMap(p=>[...p.texts,...p.tables.flat(2),...p.charts.flatMap(c=>[
    ...c.labels,...c.series.flatMap(s=>[s.name,...s.values.map(v=>c.percent?Number((v*100).toFixed(6))+'%':c.unit && c.decimalPlaces ? v.toFixed(c.decimalPlaces)+c.unit : String(v)+(c.unit??''))])
  ])]).map(s=>compact(expandRates(s.normalize('NFKC'))).replace(/(\d+)\/(?=\d+건)/g,'$1건/'));
  const missing = task.required.filter(v=>{
    const key=compact(v);
    const pattern = new RegExp('(?<![0-9.])'+key.replaceAll('.', '\\.')+(key.endsWith('%')?'(?!p|포인트)':'(?![0-9])'));
    return !fields.some(f=>pattern.test(f));
  });
  const hints=task.context.filter(v=>!fields.some(f=>f.includes(compact(v))));
  return {required:task.required.length,found:task.required.length-missing.length,missing,reviewTerms:hints};
}

export function prices(file) {
  if (!file) return null;
  const data=read(file);
  if (!/^[A-Z]{3}$/.test(data?.currency) || !data.models || Array.isArray(data.models) ||
     typeof data.models !== 'object' || !Object.keys(data.models).length ||
     Object.values(data.models).some(m=>![m?.input,m?.output].every(x=>Number.isFinite(x)&&x>=0)))
    throw Error('invalid_rates');
  return data;
}

export function qualityOf(metrics,flags,facts,reviews) {
  if (metrics.missing.length) return 'missing-evidence';
  return facts.approval?.status==='blocked'||flags.length||metrics.reviewTerms.length||facts.warnings.length||
    reviews||!facts.notesCompared ? 'check':'ready-for-review';
}

export async function measure(task, run, dir, rates, local=false) {
  const last=run.attempts.at(-1);
  const calls=local?[]:run.attempts.flatMap(a=>a.transport);
  const tokenSum=key=>local?null:sum(run.attempts.map(a=>a.tokens?.[key]));
  const input=tokenSum('prompt'),output=tokenSum('completion');
  const price=rates && Object.hasOwn(rates.models,run.model) ? rates.models[run.model] : null;
  const known=price && run.attempts.every(a=>a.modelVerified===true) && input!==null && output!==null && calls.length===run.attempts.length;
  const row={task:task.id,model:run.model,trial:run.trial,firstPass:run.firstPass,build:run.finalPass,
    status:last.category??(run.finalPass?'built':'unknown'),file:run.pptx,
    verifiedModel:local?null:run.attempts.every(a=>a.modelVerified===true),
    normalizations:run.attempts.flatMap(a=>a.repairs??[]),calls:local?null:calls.length,repairs:run.attempts.length-1,
    retries:local?null:calls.length-run.attempts.length,requestMs:local?null:sum(run.attempts.map(a=>a.latencyMs)),
    buildMs:sum(run.attempts.map(a=>a.buildMs).filter(Number.isFinite)),input,output,reasoning:tokenSum('reasoning'),
    estCost:known?costRound((input*price.input+output*price.output)/1e6):null,
    firstHash:run.attempts[0]?.responseSha256??null,quality:'not-built',humanReview:'pending'};
  if(!run.finalPass)return row;
  const deck=join(dir,run.pptx),out=dirname(deck);
  const pages=await readNativeEvidence(deck);
  const facts=read(join(out,'facts-report.json'));
  const visual=read(join(out,'visual-review/report.json'));
  const storyboard=join(out,'storyboard.json');
  const plan=existsSync(storyboard)?read(storyboard):null;
  const c=coverage(task,pages);
  const flags=(visual.warnings??[]).map(w=>w.code);
  return {...row,...c,reviewWarnings:last.reviewWarnings??0,slides:pages.length,charts:facts.charts,tables:facts.tables,
    theme:plan?.design?.theme??null,themeMode:plan?.design?.mode??null,
    themeSignals:plan?.design?.signals??[],composition:plan?.slides?.[0]?.composition??null,
    body:bodyPages(plan,visual),
    notesCompared:facts.notesCompared,contentWarnings:facts.warnings.length,flags,
    referenceMatches:visual.references?.matchedPages??null,diversity:visual.diversity??null,
    approval:facts.approval?.status??'pending',
    quality:visual.errors?.length?'check':qualityOf(c,flags,facts,last.reviewWarnings)};
}

export function summarize(rows,ids,planned) {
  return ids.map(model=>{
    const data=rows.filter(r=>r.model===model),count=fn=>data.filter(fn).length;
    const built=count(r=>r.build),complete=count(r=>r.build&&!r.missing.length);
    const total=key=>sum(data.map(r=>r[key]));
    const cost=data.length===planned?total('estCost'):null;
    const hashes=data.filter(r=>r.task==='patch'&&r.firstHash).map(r=>r.firstHash);
    return {model,planned,completed:data.length,notRun:planned-data.length,firstPass:count(r=>r.firstPass),built,
      blocked:count(r=>r.build&&r.approval==='blocked'),
      pendingCheck:count(r=>r.build&&r.approval==='pending'&&r.quality!=='ready-for-review'),
      failures:Object.fromEntries([...new Set(data.filter(r=>!r.build).map(r=>r.status))].map(s=>[s,count(r=>!r.build&&r.status===s)])),
      evidenceComplete:complete,readyForReview:count(r=>r.quality==='ready-for-review'),
      identityVerified:count(r=>r.verifiedModel===true),distinctPatchDrafts:hashes.length?new Set(hashes).size:null,
      calls:total('calls'),repairs:total('repairs'),retries:total('retries'),input:total('input'),
      output:total('output'),requestMs:total('requestMs'),buildMs:total('buildMs'),estCost:cost,
      costPerEvidenceComplete:cost!==null&&complete?costRound(cost/complete):null};
  });
}

export function csv(rows) {
  const columns={bodyLayouts:'layout',bodyCompositions:'composition',bodySignals:'signals',
    bodyExplicit:'explicit',bodyFallback:'fallback'};
  const keys=['task','model','trial','firstPass','build','status','quality','required','found','missing','reviewTerms',
    'theme','themeMode','themeSignals','composition',...Object.keys(columns),'referenceMatches','flags','notesCompared','approval','humanReview','verifiedModel','normalizations','calls','repairs','retries','input','output',
    'reasoning','requestMs','buildMs','estCost','file'];
  const cell=v=>'"'+String(Array.isArray(v)?v.join(' | '):v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
  const value=(row,k)=>columns[k]?row.body?.map(p=>p.page+'='+p[columns[k]]):row[k];
  return '\uFEFF'+[keys,...rows.map(row=>keys.map(k=>value(row,k)))].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}
