#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {readNativeEvidence} from './native-evidence.mjs';
import {approvalText} from './claim-checks.mjs';
import {reviewBrief} from './brief-validation.mjs';
import {coverage} from './score-runs.mjs';
import {auditSource, checkLayouts} from './source-facts.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
// Preserve word boundaries here. Compacting first merges "Synthetic case" and
// makes real terms such as "대규모의 운영" look like scenario labels.
const scenario=/(?<![가-힣])(?:가상|모의)\s*(?:훈련|사례|연습|분석|운영|시험|데이터|자료|상황|시나리오|장애|검토안|사고|실습|예시|수치|기록|사건)|예시용|시뮬레이션|\b(?:simulation|simulated|synthetic|fictional|hypothetical)\b/i;
export const isSimulation = text => scenario.test(text??'');

// An explicit page label overrides document position. Zero means an
// unnumbered section, which still needs a visible disclosure in the body.
export function simulationPages(source='') {
  const targets=new Set(),introEnd=source?.search(/\n\s*\n/)??-1;
  for(const marker of (source??'').matchAll(new RegExp(scenario.source,'gi'))){
    if(/^(?:가|이)?\s*아니/.test(source.slice(marker.index+marker[0].length)))continue;
    const context=source.slice(Math.max(0,marker.index-100),marker.index);
    const page=[...context.matchAll(/(?:^|\s)(?:(?:슬라이드|slide)\s*(\d+)|(\d+)\s*(?:장|쪽|페이지))(?:에서|에|은|는|만|의)*(?![가-힣\d])/gi)].at(-1);
    if(page&&!/[.!?。]|\n\s*\n/.test(context.slice(page.index+page[0].length))) {
      targets.add(Number(page[1]||page[2]));
    } else if(/(?:자료|문서|발표|슬라이드)\s*전체|전체\s*(?:자료|문서|발표|슬라이드)|(?:entire|whole)\s+(?:deck|document|presentation)/i.test(context)||introEnd<0||marker.index<introEnd) {
      targets.add(1);
    } else if(!targets.has(1))targets.add(0);
  }
  return targets;
}

const compact=s=>s.normalize('NFKC').replace(/\s+/g,'');
const statements=value=>value.replace(/[,，]\s*(?=승인|미측정)/g,'').split(/[!?。;,\n]|\.(?!\d)|지만|했으며/).map(part=>
  compact(approvalText(part))).filter(Boolean);
const tentative=/제안|검토중|미정|미확정|미승인|승인(?:이|은|을)?(?:전|보류|거절|반려|취소|대기|한적이없|(?:하지|되지|받지)(?:않|못))|예정|가설|조사중|확인중|propos(?:al|ed)|pending|hypothesis|not(?:been)?approved/i;
const confirmed=/(?:승인|시행|도입|변경|배포)(?:완료|확정|했[다습]|됐[다습]|되었[다습])|(?<!not)(?<!notbeen)(?:approved|adopted|deployed)/i;
const unmeasured=/미측정|측정(?:하지|되지)않|notmeasured|unmeasured/i;
function subject(statement) {
  return statement.slice(0,statement.search(unmeasured)).replace(/(?:은|는|이|가|을|를|:|아직|모두)+$/,'')
    .replace(/^(?:이번)?(?:시험|검증|점검)에서(?:는)?|^실제/,'');
}

// A missing count does not imply a missing measurement or an undecided
// policy. Match the specific subject, including rate vs. count.
const statusKinds=[
  ['미집계',/미집계|집계(?:하지|되지)않/],
  ['미확인',/미확인|확인(?:하지|되지)않/],
  ['미정',/미정|미확정|정해지지않|(?<!측)정하지않/],
  ['미측정',unmeasured],
  ['측정 제안',/측정하자고제안(?:했|합)/]
];
function scopeClaim(text) {
  for(const [kind,pattern] of statusKinds){
    const at=text.search(pattern);
    if(at<0)continue;
    const name=text.slice(0,at).replace(/(?:은|는|이|가|을|를|:|아직|먼저|모두)+$/,'')
      .replace(/^실제|^(?:[가-힣]+팀|담당자)(?:은|는|이|가)/,'');
    return {name,kind};
  }
}
function statusConflict(facts,t) {
  const claim=scopeClaim(t);
  if (!claim || !claim.name || ['측정 제안','미측정'].includes(claim.kind)) return false;
  const matches=facts.filter(f=>f.name===claim.name || f.kind==='미집계' &&
    f.name.endsWith('건수') && [f.name.slice(0,-2),f.name.slice(0,-2)+'여부'].includes(claim.name));
  if(matches.some(f=>f.kind===claim.kind))return false;
  return claim.kind==='미집계' || matches.length>0;
}

// Flag potentially misleading context changes for human review. Do not infer
// that a proposed measurement was never made, or invent a period or an owner.
export function reviewScope(pages, source) {
  if(!source)return [];
  const input=compact(source), warnings=new Set();
  const facts=statements(source);
  const statuses=facts.map(scopeClaim).filter(Boolean);
  const supports=facts.filter(t=>confirmed.test(t)&&!tentative.test(t));
  const checkDecision=facts.some(t=>tentative.test(t));
  const monthly=/월별|매월|매달|[0-9]월|월간/.test(input);
  const owner=/담당자|담당팀|책임자|배정/.test(input);
  const openCause=/(?:원인|가설).{0,15}(?:미확인|확인되지|조사중|미정)|unconfirmedhypothesis/i.test(input);
  const estimateOnly=/예상|추정|전망|forecast|estimate/i.test(input)&&!/실측|확정비용|actualcost/i.test(input);
  const unknown=facts.filter(t=>unmeasured.test(t)).map(subject);
  const notRecovered=facts.some(t=>/평(?:시|소)(?:수준)?(?:까지|으로)?회복되지않/.test(t));
  const outside=source.split(/[.!?。;\n]/).flatMap(t=>{
    const m=/^(.+?)(?:은|는|을|를)\s*(?:이\s*(?:소개|문서|자료|보고서)에서\s*)?다루지\s*않(?:는다|았다|습니다|았습니다)$/.exec(t.trim());
    return m ? m[1].split(/(?:과|와)\s+|·/).map(label=>compact(label).replace(/^실제/,'')) : [];
  });
  const chartText=p=>p.charts.flatMap(c=>[...c.labels,...c.series.map(s=>s.name)]);
  const fields=p=>[...p.texts,...p.tables.flat(2),...chartText(p)];
  for(const target of simulationPages(source)) if(pages.length && !pages.some(p=>(target?p.page===target:p.page>1)&&isSimulation(fields(p).join(' '))))
    warnings.add(target ? 'slide '+target+' [scope.simulation] 원문에 있는 가상 조건을 표시하세요.' :
      '[scope.simulation] 가상 실습이 포함된 본문에 해당 조건을 표시하세요.');
  for (const p of pages) {
    const text=fields(p).map(compact).join(' ')+' '+compact(p.notes??''),where='slide '+p.page+' ';
    // Native metric pairs may have the subject and status in separate shapes.
    const lines=p.texts.map((t,i)=>{
      const previous=p.texts[i-1];
      if(previous && /^(?:건수|여부)미집계/.test(compact(t)))return previous+' '+t;
      return previous && (/^(?:미집계|미확인|미정|미측정|완료)$/.test(compact(t)) ||
        compact(t)==='승인완료' && input.includes(compact(previous))) ? previous+' '+t : t;
    });
    const claims=[...lines,...chartText(p),...p.tables.flatMap(t=>t.map(row=>row.join(' '))),p.notes??''].flatMap(statements);
    if(claims.some(t=>{
      if(statusConflict(statuses,t))return true;
      if(notRecovered && /평(?:시|소)(?:수준)?(?:까지|으로)?회복(?:여부)?(?:는|은|이|가)?(?:미확인|확인중|완료|했|됐|되었)/.test(t))return true;
      const claim=scopeClaim(t);
      return claim && ['미확인','미정'].includes(claim.kind) && outside.includes(claim.name)
        && !statuses.some(f=>f.name===claim.name && f.kind===claim.kind);
    }))
      warnings.add(where+'[scope.status] 해당 항목의 집계·측정·확인·결정 상태를 원문과 대조하세요.');
    if(!monthly && /월별/.test(text))
      warnings.add(where+'[scope.period] 월별 자료라는 근거를 확인하세요.');
    if(!owner && /담당자(?:지정|배정|선정)/.test(text))
      warnings.add(where+'[scope.owner] 원문에 없는 담당자 지정 요청인지 확인하세요.');
    if(claims.some(t=>{
      if(!unmeasured.test(t))return false;
      const name=subject(t);
      // One omitted measurement cannot certify an aggregate or another subject.
      return !name || !unknown.includes(name);
    }))
      warnings.add(where+'[scope.measurement] 해당 항목을 미측정으로 표시할 근거를 확인하세요.');
    if(checkDecision&&claims.some(t=>confirmed.test(t)&&!supports.some(s=>s.includes(t))))
      warnings.add(where+'[scope.decision] 원문에서 해당 결정이 확정됐는지 확인하세요.');
    if(openCause &&
       /원인(?:으로)?(?:확정|확인(?:됐|되었)|은(?![^.。!?]{0,16}(?:확인중|조사중|검토중|미확인|미정|가설))[^.。!?]{1,15}(?:이다|입니다))|confirmedrootcause/i.test(text))
      warnings.add(where+'[scope.cause] 조사 중인 원인을 단정했습니다.');
    if(estimateOnly && /실측(?:값|치)?[:·]?\d|확정비용\d|actualcost\d/i.test(text))
      warnings.add(where+'[scope.estimate] 추정액을 실측으로 표시했는지 확인하세요.');
  }
  return [...warnings];
}

// Hard failures already prevent export. Keep an inspectable draft when the
// input itself needs correction, and require explicit review of weaker signals.
export function approvalState(report) {
  const blockers = report.warnings.filter(w=>/\[(?:scope\.|facts\.unresolved|coverage\.)/.test(w));
  if (!['source','source-and-ledger'].includes(report.scope)) blockers.push('Source not verified.');
  if (!report.notesCompared) blockers.push('Speaker notes not verified.');
  return {status:blockers.length?'blocked':'pending',blockers};
}

export async function verifyDeck(file,{notes,plan,sourceText,facts,brief,conversionOnly=false}={}){
  const pptxSha256=hash(await readFile(file));
  const pages=await readNativeEvidence(file,{notes}).catch(e=>{throw Error('[native.objects] '+e.message);});
  checkLayouts(pages,plan,brief);
  if(conversionOnly && (sourceText!==undefined || facts!==undefined))throw Error('Conversion-only mode cannot waive a supplied source.');
  const result=conversionOnly
    ? {schema:1,scope:'conversion-only',warnings:['Source not checked.'],humanReview:'pending'}
    : auditSource(pages,{sourceText,facts,brief});
  result.warnings.push(...reviewScope(pages,sourceText));
  if(pptxSha256!==hash(await readFile(file)))throw Error('[native.changed] Input changed during the audit.');
  const sourceSha256=sourceText===undefined?null:hash(sourceText);
  if(sourceSha256){
    const tasks=JSON.parse(await readFile(new URL('../assets/benchmarks.json',import.meta.url),'utf8'));
    // Recognize editorial whitespace without losing the exact input digest.
    const normalize=s=>s.normalize('NFC').replace(/\s+/g,' ').trim();
    const normalized=normalize(sourceText);
    const task=tasks.find(t=>normalize(t.source)===normalized);
    if(task){
      const c=coverage(task,pages);
      for(const item of c.missing)result.warnings.push('[coverage.value] '+item);
      for(const term of c.reviewTerms)result.warnings.push('[review.context] '+term);
    }
  }
  result.notesCompared=!!notes;
  return {...result,pptxSha256,sourceSha256,approval:approvalState(result),
    editorial:brief?.slides?reviewBrief(brief,{sourceText,renderedCopy:plan?.story?.copy}):plan?.review??[],
    ledgerSha256:facts?hash(JSON.stringify(facts)):null,
    pages:pages.length,charts:pages.reduce((n,p)=>n+p.charts.length,0),tables:pages.reduce((n,p)=>n+p.tables.length,0)};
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
