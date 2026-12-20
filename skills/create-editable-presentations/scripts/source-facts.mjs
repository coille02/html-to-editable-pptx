// Local evidence checks for generated decks. The model cannot supply its own
// source of truth. Inference is conservative; a reviewer can bind domain metrics
// to literal source quotes via --facts without sending that ledger to a provider.
const norm = s => String(s).normalize('NFKC').replaceAll('−','-').replace(/(?<=\d),(?=\d{3}\b)/g,'').replace(/\s+/g,' ').trim();
const compact = s => norm(s).toLowerCase().replace(/\s+/g,'');
const number = n => Number(Number(n).toPrecision(12));
const qRE = /(?<![\d.])([+-]?\d+(?:\.\d+)?)\s*(%포인트|%\s*포인트|%[pP]|%|퍼센트포인트|퍼센트|명|건|회|곳|개(?!월)|억\s*원|만\s*원|원(?!인)|대(?!비)|초|분(?!기)|시간|일(?!정|반)|주(?!문)|[KMGTPE]i?B(?:\/s)?|[KMGT]?bps|ms|[hs](?![a-z])|pp(?![a-z]))/gi;
const unitOf = u => compact(u).replace('퍼센트','%').replace('포인트','p').replace(/^pp$/,'%p');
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
  const s=compact(text);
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
  if(unit==='건' && /^(?:을|이|은)?\s*완료/.test(after)) return role('완료',unit,custom);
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
      /(?<!미)(?:시행|연장|확대|도입|전환|추진|계약|구매|예산|배포|운영|실행|계획|대상|안건|방안|승인)(?:을|를|이|가|은|는|으로)?\s*(?:최종\s*)?(?:승인\s*완료|확정(?!\s*(?:전|여부|필요|요청|되지|되지|아님))|승인됐|승인되었|승인했)|(?:다음\s*분기|내년|\d+월)부터\s*(?:정식\s*)?(?:시행|실시|적용)(?!\s*(?:여부|검토|제안))|\b(?:was approved|approved for rollout|will go live)\b/i.test(s)
      && !/확정된\s*(?:결정|계획|안건|사항)?(?:이|은|는)?\s*아니|미확정|승인\s*완료가\s*아|확정할지/.test(s)
      && !compact(source).includes(compact(s))) fieldError('decision',where,'a proposal or pending decision is presented as final.');
  if (/(?:불참|미참석|참석하지 못한).{0,15}(?:조사하지 않|미조사|조사한 적이 없)/.test(source) &&
      /(?:불참|미참석|참석하지 못한).{0,12}조사(?:를|를 할| 여부)?\s*(?:결정|요청|제안|검토|예정|대상|필요)/.test(s) &&
      !/(?:불참|미참석).{0,18}조사.{0,6}(?:결정|요청|제안|검토|예정)/.test(source))
    fieldError('decision',where,'survey is not a stated decision item.');
}

function manualMetrics(source,facts) {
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
    if(!aliases.some(a=>compact(m.quote).includes(a)))fieldError('ledger',where,'metric or alias missing from source quote.');
    for(const a of aliases){
      if(unique.has(a+'|'+unit))fieldError('ledger',where,'duplicate alias with same unit.');
      unique.add(a+'|'+unit);
    }
    const cells=[];
    const literal=norm(m.quote);
    const matches=quantities(literal);
    const mentions=matches.map((q,j)=>({...q,period:periods(literal.slice(j?matches[j-1].end:0,q.at)).at(-1)}));
    for(const [p,n] of Object.entries(m.values)){
      const period=p==='*'?undefined:periods(p).at(-1)??compact(p);
      if(!valid(p)||!Number.isFinite(n)||!mentions.some(q=>q.n===n&&q.unit===unit&&(!period||!q.period||q.period===period))
        || (p!=='*'&&!compact(source).includes(compact(p))) || cells.some(c=>c.period===period))
        fieldError('ledger',where,'value, unit or period has no source evidence: '+p);
      cells.push({period,n,unit,key:'explicit:'+i});
    }
    return {key:'explicit:'+i,aliases,unit,cells,required:m.required===true};
  });
}
function infer(source, custom) {
  const rows=[];
  for(const s of split(source)){
    let start=0,lastPeriod, previous;
    for(const q of quantities(s)){
      const before=s.slice(start,q.at), after=s.slice(q.end);
      const p=periods(before).at(-1);
      if(p)lastPeriod=p;
      const key=metricAt(before,after,q.unit,custom)??(previous?.unit===q.unit?previous.key:undefined);
      const target=/목표|target/i.test(before)||/^\s*(?:이상|이하|목표)/.test(after);
      const row={...q,key,period:lastPeriod,target};
      rows.push(row);previous=row;start=q.end;
    }
  }
  // Where supplied, the reviewer ledger has precedence over heuristic bindings.
  // Retain separately stated targets even for metrics with an actuals ledger.
  const reviewed=custom.flatMap(m=>m.cells);
  const remaining=rows.filter(r=>!r.key?.startsWith('explicit:') ||
      (r.target && !reviewed.some(c=>c.key===r.key&&c.n===r.n&&c.unit===r.unit)));
  return [...reviewed,...remaining];
}
function derivedValues(rows){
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
    for(let i=1;i<list.length;i++){
      const a=list[i-1],b=list[i];
      if(a.period&&a.period===b.period)continue;
      const delta=number(b.n-a.n);
      out.push({key:a.key,n:delta,unit:a.unit==='%'?'%p':a.unit});
      if(a.unit!=='%'&&a.n>0)out.push({key:a.key,n:Math.round(delta/a.n*1000)/10,unit:'%'});
    }
  }
  return out;
}

export function checkLayouts(pages,plan){
  if(!plan)return;
  if(pages.length!==plan.slides.length)fieldError('layout','plan','page count mismatch');
  for(const page of pages){
    const layout=plan.slides[page.page-1].layout;
    if((['number-table','decision-table','comparison-table','period-table','paired-table','range-table'].includes(layout) && !page.tables.length) ||
       (['bar-comparison','line-chart','scatterplot'].includes(layout)&&!page.charts.length))
      fieldError('layout','slide '+page.page,layout+' does not match the exported native objects.');
  }
}


function localPeriod(s,custom) {
  const ps=periods(s);
  if (ps.length>1) return;
  if (ps.length) return ps[0];
  return custom.flatMap(m=>m.cells).find(c=>c.period && compact(s).includes(c.period))?.period;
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
  const source=norm(sourceText), custom=manualMetrics(source,facts);
  const rows=infer(sourceText,custom),derived=derivedValues(rows);
  const seen=new Set(),warnings=new Set(),screen=[];
  const years=new Set(Array.from(source.matchAll(/(?<!\d)(\d{4})\s*년/g),m=>m[1]));
  const summary={schema:1,scope:facts?'source-and-ledger':'source',pages:pages.length,
    unitsChecked:0,metricMatches:0,computed:0,chartPoints:0,warnings:[],humanReview:'pending'};
  checkLayouts(pages,plan);
  function measure(q,key,period,where,{chart=false,strict=false,change=false,content='',direction=''}={}){
    summary.unitsChecked++;
    const compatible = r=>!q.unit||q.unit===r.unit;
    const nums=rows.filter(c=>compatible(c)&&c.n===q.n);
    const signed=/^[+-]/.test(q.raw);
    const deltas=derived.filter(c=>compatible(c)&&(c.n===q.n||(!signed&&Math.abs(c.n)===q.n)));
    if((!nums.length||change||signed) && deltas.length && (key||change||signed||q.unit==='%p')){
      const calculated=deltas.find(c=>!key||c.key===key);
      if(calculated){
        if((calculated.n<0&&/증가|상승|늘었|늘어|increase/i.test(direction)) ||
          (calculated.n>0&&/감소|하락|줄었|줄어|decrease/i.test(direction)))
          fieldError('direction',where,q.raw+' has the wrong change direction.');
        summary.computed++;return;
      }
    }
    if(!nums.length)fieldError('value',where,q.raw+' not supported by the source or a verified change.');
    if(key && !rows.some(r=>r.key===key&&compatible(r)) && !key.startsWith('explicit:') &&
        key!=='install-rate' && key!=='respondents') key=undefined;
    const pick=select(nums,key,period,where,q.raw,strict&&!!key);
    if (nums.every(n=>n.target) && /실측|실적|(?<!미)달성(?:했| 완료|$)|도달했|actual|achieved/i.test(content)
        && !/미달|달성\s*(?:여부|필요|목표)|(?:목표|target)(?!.*(?:달성했|달성 완료|achieved))/i.test(content))fieldError('target',where,q.raw+' is a target, not an observed result.');
    if(key&&pick.key===key) {
      summary.metricMatches++;
      if(!where.includes('.notes') && (!pick.period || pick.period===period))seen.add(pick);
    }
    else if(chart||strict)warnings.add(where+' metric not automatically bound. Check the evidence labels.');
  }
  function line(s,where,{subject='',column='',strict=false}={}){
    for(const v of split(s)){
      statusCheck(v,source,where,facts);
      for(const [,year] of v.matchAll(/(?<!\d)(\d{4})\s*년/g)) if(years.size&&!years.has(year))fieldError('year',where,'unverified year '+year);
      let start=0;
      if(strict && /^[+-]?\d+(?:\.\d+)?$/.test(v)){
        const key=role(subject,undefined,custom);
        if(key)measure({n:number(v),raw:v},key,localPeriod(column,custom),where,{strict,content:subject+' '+v});
        else warnings.add(where+' no unit or recognized metric for a bare number.');
      }
      for(const q of quantities(v)){
        const before=v.slice(start,q.at),after=v.slice(q.end);
        const key=role(subject,q.unit,custom)??metricAt(before,after,q.unit,custom);
        const period=localPeriod(column,custom)??localPeriod(before,custom)??localPeriod(subject,custom);
        const delta=/계산|증감|change/i.test(column)||/증가|상승|늘었|하락|단축|감소|줄었|줄어|낮아|증가폭|increase|decrease/i.test(after.slice(0,8));
        measure(q,key,period,where,{strict,change:delta,direction:after.split(/[,·/]|지만|하고/)[0].slice(0,7),content:before.slice(-12)+q.raw+after.slice(0,9)});
        start=q.end;
      }
    }
  }
  for(const p of pages){
    const page='slide '+p.page;
    for(const t of p.texts){screen.push(t);line(t,page+'.text');}
    line(p.notes||'',page+'.notes');
    // The native deck can store the label and its number as separate shapes.
    // Use the original pairing only if both were actually exported.
    const slide=brief?.slides?.[p.page-1];
    const visible=[...p.texts,...p.tables.flat(2)].map(compact);
    const pairs=slide?.kind==='metrics'?slide.items:slide?.kind==='lead'?[[slide.caption,slide.value]]:[];
    for(const [i,[subject,value]] of pairs.entries()){
      if(visible.some(t=>t.includes(compact(subject)))&&visible.some(t=>t.includes(compact(value))))
        line(value,page+'.pair['+i+']',{subject,strict:true});
    }
    for(const rows of p.tables){
      const head=rows[0];
      for(const [r,cells] of rows.entries()){
        screen.push(...cells);
        for(const [c,cell] of cells.entries()){
          const subject=c&&r?cells[0]+' '+head[c]:'';
          line(cell,page+'.table['+r+']['+c+']',{subject,column:r?head[c]:'',strict:r>0&&c>0});
        }
      }
    }
    for(const [j,ch] of p.charts.entries()){
      const where=page+'.chart['+j+']';
      for(const series of ch.series){
        if(!series.values.length||series.values.length!==ch.labels.length)fieldError('chart',where,'unmatched categories.');
        screen.push(series.name,...ch.labels);
        for(const [i,raw] of series.values.entries()){
          const label=ch.labels[i],unit=ch.percent?'%':undefined;
          const key=role(series.name,unit,custom)??role(label,unit,custom);
          if(i===0)line(series.name,where+'.series');
          if(series===ch.series[0])line(label,where+'.category');
          const period=localPeriod(label,custom)??localPeriod(series.name,custom);
          if(typeof raw!=='number'||!Number.isFinite(raw))fieldError('chart',where,'non-numeric value');
          const n=number(raw*(ch.percent?100:1));
          measure({n,unit,raw:String(n)+(unit??'')},key,period,where+'.point['+i+']',{chart:true,strict:true});
          summary.chartPoints++;
        }
      }
    }
  }
  for(const m of custom)if(m.required)for(const cell of m.cells)if(!seen.has(cell))
    fieldError('missing',m.key,'required value not attributed on a slide: '+cell.n+cell.unit);
  for(const phrase of facts?.requiredPhrases??[])if(!screen.some(t=>compact(t).includes(compact(phrase))))
    fieldError('missing','screen','required phrase missing: '+phrase);
  if(!summary.unitsChecked)warnings.add('No recognized quantitative claims. Review qualitative statements and unparsed units manually.');
  summary.warnings=[...warnings];
  return summary;
}
