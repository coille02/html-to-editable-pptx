// Local evidence checks for generated decks. The model cannot supply its own
// source of truth. Inference is conservative; a reviewer can bind domain metrics
// to literal source quotes via --facts without sending that ledger to a provider.
import {visualSchedule} from './visualize-palette.mjs';
import {monthGrid} from './month-plan.mjs';
import {factBindings,suffixPeriod,countPair} from './fact-bindings.mjs';
import {projectionKind,projectionConflict,decisionCheck,neighboringStatus,tableStatus} from './brief-evidence.mjs';
import {approvalText,claimChecks} from './claim-checks.mjs';
import {countAfter,countPhrase,monthlyGrounding,monthComparison,expandRates,rateContext} from './grounding.mjs';

const norm = s => String(s).normalize('NFKC').replaceAll('−','-').replace(/(?<=\d),(?=\d{3}\b)/g,'').replace(/\s+/g,' ').trim();
const compact = s => norm(s).toLowerCase().replace(/\s+/g,'');
const number = n => Number(Number(n).toPrecision(12));
const qRE = /(?<![\d.])([+-]?\d+(?:\.\d+)?)\s*(%포인트|%\s*포인트|%[pP]|%|퍼센트포인트|퍼센트|명|건|회|곳|개월|개(?!월)|억\s*원|만\s*원|원(?!인)|대(?!비)|초|분(?!기)|시간|일(?!정|반)|주(?!문)|[KMGTPE]i?B(?:\/s)?|[KMGT]?bps|(?:milliseconds?|msecs?|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|percent)(?![a-z])|ms|[hs](?![a-z])|pp(?![a-z]))/gi;
const unitOf = u => compact(u).replace(/^(?:milliseconds?|msecs?)$/,'ms')
  .replace(/^(?:seconds?|secs?)$/,'s').replace(/^(?:hours?|hrs?)$/,'h')
  .replace(/^(?:minutes?|mins?)$/,'min').replace(/^days?$/,'day').replace(/^weeks?$/,'week')
  .replace(/^percent$/,'%').replace('퍼센트','%').replace('포인트','p').replace(/^pp$/,'%p');
const quantities = s => Array.from(s.matchAll(qRE),m=>({n:number(m[1]),unit:unitOf(m[2]),raw:m[0],at:m.index,end:m.index+m[0].length}));
const periods = s => Array.from(norm(s).matchAll(/(?:(\d{4})\s*년\s*)?(\d{1,2}\s*(?:분기|월)|Q[1-4])|기존|변경 후|새 경로|before\b|after\b/gi), m=>m[2]?compact(m[2]):compact(m[0]).replace('새경로','변경후'));
const split = s => String(s).split(/[\n。!?;]|\.(?!\d)/).map(norm).filter(Boolean);
const fieldError = (code,where,msg) => {throw Error('[facts.'+code+'] '+where+' '+msg);};
const words = [
 ['attendance-rate','신청자대비참석률','참석률','참여율','attendance rate'],
 ['attendance','실제참석자','실제참석','참석인원','참석자','참석','attendees'],
 ['registration','프로그램신청','신청자','신청','registrations'],
 ['satisfaction','만족도','긍정응답','긍정적','긍정비율','satisfaction'],
 ['respondents','응답자','설문대상','respondents'],
 ['latency','수집지연','지연시간','latency'],
 ['drop-rate','누락률','누락율','loss rate'],
 ['storage','저장용량','storage'],
 ['complete-rate','완료율','completion rate'],
 ['install-rate','패치설치성공률','패치성공률','설치성공률','installation success rate'],
 ['unfinished','미완료','미처리'],['checked','점검완료','완료건수','완료'],
 ['eligible','점검대상','대상건수'],['fail-rate','실패율'],['success-rate','성공률']
];
const stock=words.map(([key,...aliases])=>({key,aliases:aliases.map(compact)}));
const applicable=(key,unit)=>{
  if (!unit) return true;
  if (['attendance','registration','respondents'].includes(key)) return ['건','명','회'].includes(unit);
  if (key.endsWith('-rate') || key==='satisfaction') return ['%','%p'].includes(unit);
  if (['checked','unfinished','eligible'].includes(key))return ['건','대','개','회'].includes(unit);
  return true;
};
function role(text,unit,custom) {
  const s=countPhrase(compact(text));
  // At the same position a specific label like 미완료 beats a shorter
  // alias 완료. Prefer the operator's binding on otherwise equal matches.
  let picked, last=-1, size=0;
  for(const families of [custom,stock]){
    for(const {key,aliases,unit:expected} of families){
      if (expected ? unit && unit!==expected && !(expected==='%' && unit==='%p') : !applicable(key,unit)) continue;
      for(const a of aliases){
        const at=s.lastIndexOf(a);
        if(at<0) continue;
        const end=at+a.length;
        if((end>last || end===last&&a.length>size) &&
            !(key==='attendance' && /률/.test(s[end]||'')) &&
            !(key==='checked' && s[end]==='율')) {picked=key;last=end;size=a.length;}
      }
    }
  }
  return picked;
}
function metricAt(before,after,unit,custom) {
  if(unit==='명' && /^\s*(중|가운데)\s*\d+\s*명(?:이|은)?\s*참석/.test(after))return role('신청',unit,custom);
  if(unit==='명' && /^(?:이|은)?\s*참석/.test(after))return role('실제참석',unit,custom);
  // In '200건 중 188건을 완료' the second number is governed by the verb.
  if(unit==='건' && /^\s*(중|가운데)\s*\d+\s*건(?:을|이)?\s*완료/.test(after)) return role('점검대상',unit,custom);
  if(unit==='건') {
    const next=countAfter(after);
    if(next==='checked' || next==='unfinished') return role(next==='checked'?'완료':'미완료',unit,custom);
  }
  if(unit==='명' && /^(?:이|이?라는)?\s*(?:응답|답변)/.test(after))return role('응답자',unit,custom);
  return role(before,unit,custom);
}
const isPending = /미정|미확정|제안|검토|정해지지|확정되지|승인되지|요청|보류하자|pending|propos(?:al|ed)|under review/i;
function statusCheck(s,source,where,ledger){
  for(const p of ledger?.forbiddenPhrases??[]) if(compact(s).includes(compact(p)))fieldError('forbidden',where,'remove unsupported claim: '+p);
  if (/(응답자|응답한)\s*\d+\s*명/.test(source) && /만족도|긍정\s*응답/.test(s) &&
      /(?:전체\s*)?(?:신청자|참석자|방문객)(?:\s*전체)?\s*(?:대비|기준|중)/.test(s) &&
      !/(?:아니|아닌|아님|않|불가)/.test(s) && !compact(source).includes(compact(s)))
    fieldError('basis',where,'survey percentage attributed to a different population.');
  if (isPending.test(source) &&
      /(?<!미)(?:시행|연장|확대|도입|전환|추진|계약|구매|예산|배포|운영|실행|계획|대상|안건|방안|승인)(?:을|를|이|가|은|는|으로)?\s*(?:최종\s*)?(?:승인\s*완료|확정(?!\s*(?:전|여부|필요|요청|되지|되지|아님))|승인됐|승인되었|승인했)|(?:다음\s*분기|내년|\d+월)부터\s*(?:정식\s*)?(?:시행|실시|적용)(?!\s*(?:여부|검토|제안))|\b(?:was approved|approved for rollout|will go live)\b/i.test(approvalText(s))
      && !/확정된\s*(?:결정|계획|안건|사항)?(?:이|은|는)?\s*아니|미확정|승인\s*완료가\s*아|확정할지/.test(s)
      && !compact(source).includes(compact(s))) fieldError('decision',where,'a proposal or pending decision is presented as final.');
  if (/(?:불참|미참석|참석하지 못한).{0,15}(?:조사하지 않|미조사|조사한 적이 없)/.test(source) &&
      /(?:불참|미참석|참석하지 못한).{0,12}조사(?:를|를 할| 여부)?\s*(?:결정|요청|제안|검토|예정|대상|필요)/.test(s) &&
      !/(?:불참|미참석).{0,18}조사.{0,6}(?:결정|요청|제안|검토|예정)/.test(source))
    fieldError('decision',where,'survey is not a stated decision item.');
}

export function validateLedger(sourceText,facts) {
  manualMetrics(norm(sourceText),facts,monthlyGrounding(sourceText)?.records??[]);
}
function manualMetrics(source,facts,monthly) {
  if(facts===undefined)return [];
  const valid=x=>typeof x==='string'&&!!x.trim();
  if(facts?.version!==1||!Array.isArray(facts.metrics)||!facts.metrics.length||
    [facts.forbiddenPhrases??[],facts.requiredPhrases??[]].some(x=>!Array.isArray(x)||!x.every(valid))) fieldError('ledger','--facts','expected version 1, metrics and optional phrase lists.');
  const unique=new Set();
  return facts.metrics.map((m,i)=>{
    const where='metrics['+i+']';
    if(!valid(m?.name)||!valid(m.unit)||!valid(m.quote)||!source.includes(norm(m.quote))||
       !Array.isArray(m.aliases??[])||!(m.aliases??[]).every(valid)||(m.required!==undefined&&typeof m.required!=='boolean')||!m.values||typeof m.values!=='object'||
       Array.isArray(m.values)||!Object.keys(m.values).length)fieldError('ledger',where,'provide a metric, unit, values and an exact source quote.');
    const unit=unitOf(m.unit), aliases=[m.name,...m.aliases??[]].map(compact);
    const metric=stock.find(item=>item.aliases.some(a=>aliases.includes(a)))?.key;
    if(!aliases.some(a=>compact(m.quote).includes(a)))fieldError('ledger',where,'metric or alias missing from source quote.');
    for(const a of aliases){
      if(unique.has(a+'|'+unit))fieldError('ledger',where,'duplicate alias with same unit.');
      unique.add(a+'|'+unit);
    }
    const cells=[];
    const literal=norm(m.quote);
    const matches=quantities(literal);
    const mentions=matches.map((q,j)=>{
      const before=literal.slice(matches[j-1]?.end??0,q.at);
      return {...q,period:periods(before).at(-1),projection:projectionKind(before,literal.slice(q.end),literal)};
    });
    for(const [p,n] of Object.entries(m.values)){
      const period=p==='*'?undefined:periods(p).at(-1)??compact(p);
      const scoped=monthly.filter(r=>r.period===period && r.key===metric && r.unit===unit);
      if(scoped.length && !scoped.some(r=>r.n===n))
        fieldError('ledger',where,'metric and period conflict with source: '+p);
      const bound=mentions.filter(q=>q.n===n && q.unit===unit && (!period||!q.period||q.period===period));
      if(!valid(p)||!Number.isFinite(n)||!bound.length
        || (p!=='*'&&!compact(source).includes(compact(p))) || cells.some(c=>c.period===period))
        fieldError('ledger',where,'value, unit or period has no source evidence: '+p);
      const kinds=new Set(bound.map(q=>q.projection));
      const projection=kinds.size===1 ? [...kinds][0] : undefined;
      cells.push({period,n,unit,key:'explicit:'+i,projection,target:!!projection});
    }
    return {key:'explicit:'+i,metric,aliases,unit,cells,required:m.required===true};
  });
}
function infer(source, custom, monthly) {
  const rows=[];
  for(const s of split(source)){
    let start=0,lastPeriod, previous;
    for(const q of quantities(s)){
      const before=s.slice(start,q.at), after=s.slice(q.end);
      const p=suffixPeriod(after)??periods(before).at(-1);
      if(p)lastPeriod=p;
      const key=metricAt(before,after,q.unit,custom)??(previous?.unit===q.unit?previous.key:undefined);
      const projection=projectionKind(before,after,s);
      const target=!!projection||/^\s*(?:이상|이하)/.test(after);
      const row={...q,key,period:lastPeriod,target,projection};
      rows.push(row);previous=row;start=q.end;
    }
  }
  // Where supplied, the reviewer ledger has precedence over heuristic bindings.
  // Retain separately stated targets even for metrics with an actuals ledger.
  const reviewed=custom.flatMap(m=>m.cells);
  const observed=monthly.filter(r=>!custom.some(m=>m.metric===r.key && m.unit===r.unit));
  const remaining=rows.filter(r=>{
    if (r.key?.startsWith('explicit:'))
      return r.target && !reviewed.some(c=>c.key===r.key&&c.n===r.n&&c.unit===r.unit);
    // Keep one dated observation for a rate in "각각 94%와 97.5%".
    // Retaining a periodless copy would let the value match either month.
    return r.target || !observed.some(o=>o.n===r.n && o.unit===r.unit &&
      (!r.key||r.key===o.key) && (!r.period||o.period===r.period));
  });
  return [...reviewed,...observed,...remaining];
}
function derivedValues(rows,monthly){
  const out=[];
  const groups=new Map();
  for(const q of rows){
    if(!q.key||q.target||q.unit==='%p') continue;
    const k=q.key+'|'+q.unit;
    const group=groups.get(k)??[];
    if(!group.some(o=>o.n===q.n&&o.period===q.period))group.push(q);
    groups.set(k,group);
  }
  for(const list of groups.values()){
    if(monthly.length && list.every(c=>/^\d{1,2}월$/.test(c.period)))
      list.sort((a,b)=>parseInt(a.period,10)-parseInt(b.period,10));
    for(let i=1;i<list.length;i++){
      const a=list[i-1],b=list[i];
      if(a.period&&a.period===b.period)continue;
      function add(from,to,reversed) {
        const delta=number(to.n-from.n);
        const basis={key:from.key,from:from.period,to:to.period,reversed};
        out.push({...basis,n:delta,unit:from.unit==='%'?'%p':from.unit});
        if(from.unit!=='%'&&from.n>0)
          out.push({...basis,n:Math.sign(delta)*Math.round(Math.abs(delta)/from.n*1000)/10,unit:'%'});
      }
      add(a,b,false);
      if(a.period && b.period)add(b,a,true);
    }
  }
  return out;
}

// A source can contain both prices even if their categories have been
// swapped. Check the final editable objects against the requested mapping
// before independently grounding the claims in the source.
function checkDataView(page, layout, slide, schedule) {
  const fail = detail => fieldError('binding', 'slide '+page.page, detail);
  const rows = slide.rows;
  const table = page.tables[0];
  const equal = (a,b) => norm(a) === norm(b);
  const checkTable = (expected, extra=0) => {
    if (page.tables.length!==1 || table.length!==expected.length || expected.some((r,i)=>
        table[i].length!==r.length+extra || r.some((v,j)=>!equal(table[i][j],v))))
      fail('Table rows, options or qualifications changed during export.');
  };
  if (layout==='price-terms') checkTable(rows);
  if (layout==='cost-bars' || layout==='cost-summary') {
    const total = layout==='cost-summary';
    if (total) checkTable(rows.slice(0,-1));
    const labels = total ? rows[0].slice(1) : rows.slice(1).map(r=>r[0]);
    const prices = total ? rows.at(-1).slice(1) : rows.slice(1).map(r=>r[1]);
    const chart = page.charts[0], series = chart.series[0];
    if (page.charts.length!==1 || chart.series.length!==1 || chart.displayWarning ||
        !equal(series.name,total ? rows.at(-1)[0] : rows[0][1]) ||
        series.values.length!==prices.length || chart.labels.length!==labels.length ||
        labels.some((label,i)=>{
          const [q]=quantities(norm(prices[i]));
          return !q || !equal(chart.labels[i],label) || Number.parseFloat(q.raw)!==series.values[i] || q.unit!==unitOf(chart.unit);
        })) fail('Check the cost chart options, amounts and display units.');
  }
  if (layout==='month-plan') {
    const grid = monthGrid(slide);
    if (!grid) fail('Invalid calendar source.');
    checkTable(rows,grid.axis.length);
    const c=schedule;
    for (const [j,{label,active,overlap}] of grid.axis.entries()) {
      const col=rows[0].length+j;
      if (!equal(label,table[0][col])) fail('Unexpected month on the schedule.');
      const colors=active.map(on=>overlap ? (on?c.simultaneous:c.inactiveParallel) : (on?c.active:'FFFFFF'));
      colors.unshift(overlap?c.simultaneous:c.header);
      if (colors.some((color,i)=>page.tableFills?.[0]?.[i]?.[col]!==color || i && table[i][col].trim()))
        fail('Schedule cells do not match the source intervals for '+label+'.');
    }
  }
}

// Select a single palette from the recorded layout, never from the observed
// fills. A misplaced month remains an error, including in an overlap column.
function schedulePalette(design,slide) {
  if (design?.edition==='studio' && slide.treatment==='calendar')
    return {header:'EDECE6',active:'191B1E',simultaneous:'FFDD12',inactiveParallel:'FFF7CD'};
  if (design?.bodyPalette==='visualize' && !slide.explicit)return visualSchedule;
  return {header:'E8EDF1',active:'345574',simultaneous:'FFDD12',inactiveParallel:'FFF7CD'};
}

export function checkLayouts(pages,plan,brief){
  if(!plan)return;
  if(pages.length!==plan.slides.length)fieldError('layout','plan','page count mismatch');
  for(const page of pages){
    const slide=plan.slides[page.page-1];
    const layout=['month-plan','price-terms','cost-bars','cost-summary'].includes(slide.composition) ?
      slide.composition : slide.layout;
    if((['number-table','decision-table','comparison-table','period-table','paired-table','range-table','cost-summary','month-plan','price-terms'].includes(layout) && !page.tables.length) ||
       (['bar-comparison','line-chart','scatterplot','cost-bars','cost-summary'].includes(layout)&&!page.charts.length))
      fieldError('layout','slide '+page.page,layout+' does not match the exported native objects.');
    const input=brief?.slides?.[page.page-1];
    if (input?.kind==='table') checkDataView(page,layout,input,schedulePalette(plan.design,slide));
  }
}


function statedUnit(label) {
  for (const [,hint] of label.matchAll(/[([]\s*([^()\[\]]+?)\s*[)\]]/g)) {
    const unit=quantities('1'+hint).find(x=>x.raw==='1'+hint)?.unit;
    if(unit)return unit;
  }
}
function localPeriod(s,custom) {
  const ps=periods(s);
  if (ps.length>1) return;
  if (ps.length) return ps[0];
  return custom.flatMap(m=>m.cells).find(c=>c.period && compact(s).includes(c.period))?.period;
}
function changeDirection(before,after) {
  // An ending value ("234건으로 증가") is not the size of a change ("46건 증가").
  const motion=/증가|상승|늘었|늘어|올랐|높아|하락|단축|감소|줄었|줄어|낮아|떨어졌|increase|decrease/i;
  const next=motion.exec(after.trimStart());
  const prior=motion.exec(before);
  const verb=next?.index===0 ? next[0] :
    prior && /^\s*[:：]?$/.test(before.slice(prior.index+prior[0].length)) ? prior[0] : '';
  if(!verb)return 0;
  return /증가|상승|늘었|늘어|올랐|높아|increase/i.test(verb) ? 1 : -1;
}
function select(candidates,key,period,where,raw,strict){
  // An unrecognised expression cannot prove that a conflicting label is correct.
  if(key) {
    const match=candidates.filter(c=>c.key===key);
    if(match.length) candidates=match;
    else if (strict || key.startsWith('explicit:') || candidates.every(c=>c.key))
      fieldError('metric',where,raw+' does not belong to the stated metric. Check row and series labels.');
  }
  if(period && candidates.every(c=>c.period && c.period!==period))
    fieldError('period',where,raw+' does not match '+period+'.');
  return candidates.find(c=>c.key===key&&(!period||period===c.period))??candidates[0];
}
export function auditSource(pages,{sourceText,facts,plan,brief}={}){
  if(typeof sourceText!=='string'||!sourceText.trim())fieldError('source','--source','supply the original source.');
  const source=norm(sourceText), grounding=monthlyGrounding(sourceText), monthly=grounding?.records??[];
  const constraints=claimChecks(sourceText,monthly);
  const decision=decisionCheck(sourceText);
  const custom=manualMetrics(source,facts,monthly);
  const rows=infer(sourceText,custom,monthly),derived=derivedValues(rows,monthly);
  const metric=key=>key && (custom.find(m=>m.metric===key)?.key??key);
  const seen=new Set(),warnings=new Set(),screen=[],attributed=[];
  const links=[];
  const {grid:bindings,independent}=factBindings(sourceText,{pages,split,quantities,fail:fieldError,warnings,links});
  const years=new Set(Array.from(source.matchAll(/(?<!\d)(\d{4})\s*년/g),m=>m[1]));
  const summary={schema:1,scope:facts?'source-and-ledger':'source',pages:pages.length,
    unitsChecked:0,metricMatches:0,computed:0,chartPoints:0,warnings:[],humanReview:'pending'};
  checkLayouts(pages,plan,brief);
  function measure(q,key,period,where,{chart=false,strict=false,change=false,content='',status='',direction=0,order,bind}={}){
    summary.unitsChecked++;
    key=metric(key);
    const compatible = r=>!q.unit||q.unit===r.unit;
    const nums=rows.filter(c=>compatible(c)&&c.n===q.n&&(!c.computed||c.key===key));
    const signed=/^[+-]/.test(q.raw);
    const deltas=derived.filter(c=>(order ? c.from===order.from && c.to===order.to : !c.reversed) &&
      compatible(c)&&(c.n===q.n||(!signed&&Math.abs(c.n)===q.n)));
    const monthlyMetric=monthly.some(r=>metric(r.key)===key);
    if((!nums.length||change||signed) && deltas.length && (key||change||signed||q.unit==='%p') &&
       (!monthlyMetric || change || signed || q.unit==='%p')){
      const calculated=deltas.find(c=>!key||c.key===key);
      if(calculated){
        if(direction && Math.sign(calculated.n)!==direction)
          fieldError('direction',where,q.raw+' has the wrong change direction.');
        if(monthlyMetric && /목표|전망|예상/.test(content))
          fieldError('target',where,'a computed change is not the stated target.');
        summary.computed++;return;
      }
    }
    if (monthlyMetric && (change||signed)) fieldError('value',where,q.raw+' is not the measured change for this metric.');
    if(!nums.length)fieldError('value',where,q.raw+' not supported by the source or a verified change.');
    if(key && !rows.some(r=>r.key===key&&compatible(r)) && !key.startsWith('explicit:') &&
        key!=='install-rate' && key!=='respondents') key=undefined;
    const untyped=key && nums.every(c=>!c.key);
    const direct=untyped && bind?.(q,where,false);
    const pick=select(nums,key,period,where,q.raw,strict&&!!key&&!direct);
    if(pick.computed)summary.computed++;
    if (nums.every(n=>n.target) && monthly.some(r=>r.period===period) &&
        !/목표|target/i.test(content))fieldError('target',where,q.raw+' belongs to a target, not the stated month.');
    const kind=pick.projection;
    const related=nums.filter(n=>(!key || n.key===pick.key) && (!period || !n.period || n.period===period));
    if (kind && related.every(n=>n.projection===kind) && projectionConflict(kind,content,[status],strict))
      fieldError('target',where,q.raw+' is a '+kind+'. Preserve the original qualifier.');
    const matched=key&&pick.key===key;
    const sameMetric=matched && rows.filter(c=>c.key===key&&compatible(c)&&(!period||c.period===period));
    const anchored=q.part===undefined&&matched&&(pick.key.startsWith('explicit:')||period&&period===pick.period&&sameMetric.length===1);
    const resolved=untyped?direct:bind&&!anchored&&bind(q,where,matched&&sameMetric.length===1);
    if(matched) {
      summary.metricMatches++;
      if(!where.includes('.notes') && (!pick.period || pick.period===period))seen.add(pick);
    }
    else if(resolved)summary.metricMatches++;
    else if(!bind&&(chart||strict))warnings.add('[facts.unresolved] '+where+' metric not automatically bound. Check the evidence labels.');
  }
  function line(s,where,{subject='',topic=subject,column='',strict=false,detail='',status='',heading=false,scope='',bind}={}){
    const verdict=decision(s,{topic,scope:subject+' '+scope,heading,detail});
    if (verdict==='unsupported') fieldError('decision',where,'unsupported decision.');
    if (verdict==='review') warnings.add('[scope.decision] '+where+' 보류 제안과 확정된 보류를 구분해 표시하세요.');
    const issue=constraints.check(s,subject,detail);
    if(issue)fieldError('metric',where,issue);
    const contextPeriod=localPeriod(column,custom)??localPeriod(subject,custom);
    for(const raw of split(s)){
      statusCheck(raw,source,where,facts);
      const v=grounding?.expand(raw,subject,message=>fieldError('ratio',where,message))??expandRates(raw);
      for(const [,year] of v.matchAll(/(?<!\d)(\d{4})\s*년/g)) if(years.size&&!years.has(year))fieldError('year',where,'unverified year '+year);
      let start=0, lastMonth;
      if(strict && /^[+-]?\d+(?:\.\d+)?$/.test(v)){
        const key=role(subject,undefined,custom);
        const unit=statedUnit(subject);
        if(key||unit||(bind&&rows.some(o=>o.n===number(v))))measure({n:number(v),unit,raw:v},key,contextPeriod,where,{strict,bind,content:subject+' '+v});
        else warnings.add('[facts.unresolved] '+where+' no unit or recognized metric for a bare number.');
      }
      const claims=quantities(v);
      const subset=bind && column && countPair(v,claims) && !claims[0].at && claims[1].end===v.length;
      const declared=strict&&statedUnit(subject);
      if(declared && (claims.length===1 || subset) && declared!==claims[0].unit && !/계산|증감|change/i.test(column))
        fieldError('binding',where,claims[0].raw+' conflicts with the label unit '+declared+'.');
      // Each 각각 starts a fresh series. Counts already stated alongside
      // their months do not consume slots in the following series.
      let each;
      for(const [i,q] of claims.entries()){
        const before=v.slice(start,q.at),after=v.slice(q.end);
        const prefix=(subject+' '+before).split(/[,·/]|지만|하고/).at(-1).trim();
        const direction=changeDirection(prefix,after);
        const delta=/계산|증감|change/i.test(column)||!!direction;
        let key=role(subject,q.unit,custom)??metricAt(before,after,q.unit,custom);
        const relative=q.unit==='%' && (delta || /^[+-]/.test(q.raw));
        if(relative && !key){
          key=role(prefix,undefined,custom);
          if(!key && monthly.length && /대상/.test(prefix))key=metric('eligible');
        }
        let period=suffixPeriod(after)??localPeriod(before,custom);
        if(monthly.length){
          if(before.includes('각각')) {
            const order=periods(v.slice(0,start+before.lastIndexOf('각각')));
            const values=claims.slice(i,i+order.length);
            // Ratios are already checked as complete pairs by grounding.expand.
            // Do not assign the denominator to the next month.
            each=!/^\s*\//.test(after) && order.length>1 && values.length===order.length && values.every(c=>c.unit===q.unit)
              ? {order,first:i,key} : undefined;
          }
          if(each && i-each.first<each.order.length) {
            if(i!==each.first && period && period!==each.order[i-each.first])
              fieldError('period',where,'month conflicts with the order before 각각.');
            period=each.order[i-each.first];
            key??=each.key;
          }
          if(period?.endsWith('월'))lastMonth=period;
          if(/에서|→|목표/.test(before))lastMonth=undefined;
          if(q.unit==='건'){
            if(/^\s*\/\s*\d+\s*건/.test(after))key=metric('checked');
            else if(/\/\s*$/.test(before))key=metric('eligible');
            else if(countAfter(after)==='unfinished')key=metric('unfinished');
            else if(!key && /대상/.test(before+subject))key=metric('eligible');
          } else if(q.unit==='%' && /\d+\s*건\s*\/\s*\d+\s*건\s*\(\s*$/.test(v.slice(0,q.at))) {
            key=metric('complete-rate');
          }
          period??=lastMonth;
        }
        if(period && contextPeriod && period!==contextPeriod)
          fieldError('period',where,'cell period differs from its label.');
        period??=contextPeriod;
        if(subset)q.part=i;
        measure(q,key,period,where,{strict,bind:(claims.length===1||subset)&&!delta?bind:undefined,change:delta,direction,order:monthComparison(prefix),status,content:subject+' '+before.slice(-12)+q.raw+after.slice(0,18)});
        start=q.end;
      }
    }
  }
  for(const p of pages){
    const page='slide '+p.page;
    line(p.notes||'',page+'.notes');
    // The native deck can store the label and its number as separate shapes.
    // Use the original pairing only if both were actually exported.
    const slide=brief?.slides?.[p.page-1];
    const visible=[...p.texts,...p.tables.flat(2)].map(compact);
    const pairs=slide?.kind==='metrics'?slide.items:slide?.kind==='lead'?[[slide.caption,slide.value]]:[];
    const paired=new Set();
    const checkPair=pairs.length&&bindings(p.page,pairs.map(([label])=>label),[]);
    for(const [i,[subject,value]] of pairs.entries()){
      // Captions can wrap into two or three consecutive native text runs.
      // Keep the adjacent value on the correct side of the full caption.
      const label=compact(subject);
      const lead=slide.kind==='lead';
      let labelIndex=-1, span=1;
      for (let n=1;labelIndex<0 && n<=3;n++) {
        const matches=(_,j)=>j+n<=p.texts.length && visible.slice(j,j+n).join('')===label;
        labelIndex=lead ? p.texts.findLastIndex(matches) :
          p.texts.findIndex((t,j)=>!paired.has(j+n) && matches(t,j));
        span=n;
      }
      const valueIndex=labelIndex+(lead?-1:span);
      const next=labelIndex>=0 && p.texts[valueIndex];
      // A stale brief must not legitimize a swap between two visible
      // metric cards. Bind the actual neighboring shape when present.
      const neighbor=next && (pairs.some(([,v])=>compact(next)===compact(v)) ||
        quantities(norm(next)).some(q=>q.raw===norm(next) ||
          q.at===0 && /^(?:일치|불일치)$/.test(compact(next).slice(compact(q.raw).length))));
      if(neighbor || (visible.some(t=>t.includes(compact(subject)))&&visible.some(t=>t.includes(compact(value))))){
        const actual=neighbor?next:value;
        const status=slide.kind==='metrics' && neighbor ? p.texts[labelIndex+span+1] : '';
        const title=slide.kind==='lead' && visible.join('').includes(compact(slide.title??'')) ? slide.title : '';
        line(actual,page+'.pair['+i+']',{subject:rateContext(actual,subject,title),status,strict:true,
          bind:(q,where,matched)=>checkPair(q,subject,'',where,matched,actual,title)});
        attributed.push(subject+" "+actual);
        if(neighbor) paired.add(valueIndex);
      } else if (quantities(norm(value)).length) {
        warnings.add('[facts.unresolved] '+page+'.pair['+i+'] Check the exported label and value against the brief.');
      }
    }
    for(const [i,t] of p.texts.entries()){
      const topic=constraints.previousTopic(p.texts[i-1]);
      if(topic){
        attributed.push(topic+" "+t);
        const issue=constraints.check(t,topic);
        if(issue)fieldError('metric',page+'.text['+i+']',issue);
      }
      screen.push(t);
      if(!paired.has(i)){
        const before=p.texts[i-1]??'', after=p.texts[i+1]??'';
        const text=norm(t), values=quantities(text);
        const bare=values.length===1 && /^(?:[<>]=?|[≥≤])?\s*(?:이상|이하|초과|미만)?$/.test(text.replace(values[0].raw,'').trim());
        const nearby=x=>x.length<32 && !quantities(x).length ? x : '';
        const follows=quantities(p.texts[i+2]??'').length && !/^(?:달성|도달|기록)/.test(after);
        const status=values.length===1 ?
          neighboringStatus(nearby(before),follows?'':nearby(after),bare,t) : '';
        const heading=!!after && /여부|미정|확인|필요|제안|요청/.test(after);
        const subject=constraints.requestTopic(before,t);
        const decisionTopic=/^보류(?:\s|됨|함|했|됐|합|되었|하였|완료|$)/.test(text)?before:subject;
        line(t,page+'.text',{subject,topic:decisionTopic,detail:after,status,scope:before,heading});
      }
    }
    for(const rows of p.tables){
      const head=rows[0];
      const check=bindings(p.page,rows.slice(1).map(r=>r[0]),head.slice(1));
      for(const [r,cells] of rows.entries()){
        screen.push(...cells);
        if(r)for(const [i,cell] of cells.entries()){
          if(i&&/^\d+$/.test(cell)&&/\(건\)|\[건\]/.test(head[i]+cells[0]))screen.push(cell+'건');
        }
        for(const [c,cell] of cells.entries()){
          const topic=c&&r?cells[0]:'';
          const subject=c&&r?topic+' '+head[c]:'';
          if(subject) attributed.push(subject+' '+cell+(/^\d+$/.test(cell)&&/\(건\)|\[건\]/.test(subject)?'건':''));
          const status=tableStatus(head,cells,c);
          line(cell,page+'.table['+r+']['+c+']',{subject,topic,status,scope:status,
            column:r?head[c]:'',strict:r>0&&c>0,heading:!r||!c,detail:c===0?cells[1]:status,
            bind:c&&r?(q,where,matched)=>check(q,cells[0],head[c],where,matched,cell):undefined});
        }
      }
    }
    for(const [j,ch] of p.charts.entries()){
      const where=page+'.chart['+j+']';
      if(ch.displayWarning)warnings.add('[facts.chart-display] '+where+' '+ch.displayWarning);
      if(!ch.labels.length || ch.labels.some(l=>typeof l!=='string'||!compact(l)) || new Set(ch.labels.map(compact)).size!==ch.labels.length)
        fieldError('binding',where,'missing or duplicate category label.');
      // A brief can establish which categories must survive export. It
      // cannot authorize values or supply a missing source observation.
      if(slide?.kind==='table'&&!slide.compare&&slide.rows?.[0]?.length===2){
        const actual=ch.labels.map(compact);
        if(slide.rows.slice(1).some(r=>!actual.includes(compact(r[0]))))
          fieldError('binding',where,'missing a category from the supplied table.');
      }
      const check=bindings(p.page,ch.labels,ch.series.map(s=>s.name),where);
      // A single count series can name the parent population. Use a
      // reviewed breakdown only if every category names a distinct ledger
      // entry and the series is explicitly a count, never a period/target.
      const categoryKeys=ch.labels.map(name=>custom.find(m=>m.aliases.includes(compact(name)))?.key);
      const breakdown=ch.series.length===1 && categoryKeys.every(Boolean) &&
        new Set(categoryKeys).size===ch.labels.length && ch.labels.length>1 &&
        /건수$/.test(compact(ch.series[0].name)) && !/목표|예상|계획|전망|실적|[0-9]/.test(ch.series[0].name);
      for(const series of ch.series){
        if(!series.values.length||series.values.length!==ch.labels.length)fieldError('chart',where,'unmatched categories.');
        screen.push(series.name,...ch.labels);
        for(const [i,raw] of series.values.entries()){
          const label=ch.labels[i],unit=ch.percent?'%':ch.unit&&unitOf(ch.unit);
          const declared=statedUnit(series.name+' '+label);
          if(declared&&unit&&declared!==unit)
            fieldError('binding',where,'display unit '+unit+' conflicts with the label unit '+declared+'.');
          const key=breakdown && unit==='건' ? categoryKeys[i] : role(series.name,unit,custom)??role(label,unit,custom);
          if(i===0)line(series.name,where+'.series');
          if(series===ch.series[0])line(label,where+'.category');
          const period=localPeriod(label,custom)??localPeriod(series.name,custom);
          if(typeof raw!=='number'||!Number.isFinite(raw))fieldError('chart',where,'non-numeric value');
          const n=number(raw*(ch.percent?100:1));
          const point=String(n)+(unit??(/완료|대상/.test(series.name+label)?'건':''));
          screen.push(point);
          attributed.push(series.name+' '+label+' '+point);
          measure({n,unit,raw:String(n)+(unit??'')},key,period,where+'.point['+i+']',{chart:true,strict:true,content:series.name+" "+label,
            bind:(q,where,matched)=>check(q,label,series.name,where,matched)});
          summary.chartPoints++;
        }
      }
    }
  }
  for(const p of pages)independent(p);
  for(const m of custom)if(m.required)for(const cell of m.cells)if(!seen.has(cell))
    fieldError('missing',m.key,'required value not attributed on a slide: '+cell.n+cell.unit);
  for(const phrase of facts?.requiredPhrases??[])if(!screen.some(t=>compact(t).includes(compact(phrase))))
    fieldError('missing','screen','required phrase missing: '+phrase);
  const missing=constraints.missing(pages.length,[...screen,...attributed]);
  if(missing)fieldError('missing','screen',missing);
  if(!summary.unitsChecked)warnings.add('No recognized quantitative claims. Review qualitative statements and unparsed units manually.');
  if (links.length) summary.sourceLinks=links;
  summary.warnings=[...warnings];
  return summary;
}
