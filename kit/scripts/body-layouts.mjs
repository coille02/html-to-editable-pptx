import {projectedColumn} from './brief-validation.mjs';
import {canChart,comparisonBlocked} from './reference-layout-charts.mjs';

const norm = s => s.normalize('NFC').trim().replace(/\s+/g,' ');
const short = (s,max) => !/[\n\r]/u.test(s) && [...s].length <= max;
const undecided = /미측정|미집계|미확인|미정|확인 중|조사 중|미조사|\b(?:unmeasured|unknown|pending|not measured|not available|not tracked)\b/i;
// Operational fields such as "request size" cannot establish a decision.
export const decision = /승인|요청(?!\s*(?:크기|유형|건수|수|주소|경로|시간|방식|본문|헤더))|제안|보류|심의|결정|연장|판단|채택|\b(?:approve|approval|defer|request(?!\s+(?:size|type|count|id|payload|method|time|body|headers?|path|url|rate)\b)|proposal|decide|decision|extend)\b/i;
const emphasis = /결정|승인 여부|판단|채택|\b(?:approve|decision|decide|approval)\b/i;
const asks = k => emphasis.test(k) || (decision.test(k) && /요청|\brequest\b/i.test(k));
export const example = /예시|활용 예|적용 사례|\b(?:example|use case|application)\b/i;
const scoped = /제외|한계|미조사|미완료|미확인|유실|미측정|미해결|조사 중|확인 중|미정|미다룸|다루지 않|[Ee]xcluded|\b(?:unknown|unverified|outside scope|unresolved|not measured)\b/i;
const hypothesis = /가설|추정 원인|의심|가능한 (?:원인|설명)|\b(?:hypothes[ie]s|suspected|(?:possible|potential|proposed) (?:causes?|explanations?)|theor(?:y|ies))\b/i;
const openQuestion = /미확인|확인되지 않|미확정|미해결|불명|확인 중|조사 중|검증 중|미검증|\b(?:unknowns?|unconfirmed|unverified|unresolved|uncertain|under (?:review|investigation)|not (?:known|confirmed|verified)|open questions?)\b/i;
const observation = /관측|관찰|확인 사실|확인된 사실|발생|증가|감소|동시|\b(?:observations?|observed|evidence|facts?|findings?|confirmed|measured|detected|coincided|increased|decreased)\b/i;

// Separate concurrent observations from unverified claims. Never add a status
// or a causal arrow to the supplied wording, even for an architecture brief.
export function evidenceChoice(s) {
  const rows = s.items.map(pair=>norm(pair.join(' ')));
  const suspect = rows.findIndex(row=>hypothesis.test(row));
  const unresolved = rows.some((row,i)=>i!==suspect && openQuestion.test(row));
  // A note can qualify the whole diagram even if every branch names a component.
  if (suspect<0) {
    if (s.kind!=='architecture') return null;
    const notes=norm(s.note??'').split(/[.!?。\n]/).filter(t=>!/다음 (?:장|슬라이드)에서|on the next slide/i.test(t));
    if (![norm(s.title),norm(s.label??''),...notes].some(t=>hypothesis.test(t))) return null;
  }
  if (!unresolved) return s.kind==='architecture' ? {composition:'review-rows',bodySignals:['hypothesis']} : null;
  const observedFirst = observation.test(rows[0]) && !openQuestion.test(rows[0]) && suspect!==0;
  return observedFirst ? {composition:'evidence-review',bodySignals:['observation-first','hypothesis','open-question']} :
    {composition:'review-rows',bodySignals:['hypothesis','open-question']};
}

// More than one request can be a comparison. Give a single decision the
// full width only when its label identifies it unambiguously.
const singleRequest = keys => {
  const index = keys.findIndex(asks);
  return index >= 0 && !keys.slice(index+1).some(asks) ? index : -1;
};

// Match an opposition on the same axis. "Approval request" and "error check"
// can be successive actions, and 불일치 contains 일치 as a substring.
const outcomes = [
  ['일치|match(?:ed)?','불일치|mis-?match(?:ed)?|unmatched'],
  ['성공|통과|pass(?:ed)?|success(?:ful)?','실패|미통과|fail(?:ed|ure)?'],
  ['충족|만족|가능|valid','미충족|불충족|불만족|불가|invalid'],
  ['정상|정상 상태|normal','이상|오류|비정상|abnormal|error'],
  ['승인|허용|approved|allowed','거절|반려|거부|차단|미승인|rejected|denied'],
  ['예|yes','아니오|아니요|no']
].map(group => group.map(pattern => new RegExp('^(?:if |when )?(?:'+pattern+')(?:\\s*(?:시|분기|경우|일 때|일 경우))?$','i')));
function fork(a,b) {
  return outcomes.some(([yes,no]) => (yes.test(a) && (no.test(b)||/^otherwise$/i.test(b))) ||
    (yes.test(b) && no.test(a)));
}

// Only a partition of a stated whole may occupy a full-width band. Two
// magnitudes on the same slide need not describe the same population.
const countPattern = /(?<![\d.,+~−-])([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*) ?(건|개|명|대|회|cases?\b|requests?\b|items?\b|people\b)/gi;
// Routing two branches is less restrictive than claiming they exhaust a
// population. In particular, satisfaction and feasibility are separate axes.
const countPairs = [
  ['일치','불일치'],['성공','실패'],['통과','미통과'],['충족','미충족'],['만족','불만족'],
  ['가능','불가'],['정상','비정상'],['승인','미승인'],['예','아니오'],['예','아니요'],
  ['match','mismatch'],['matched','unmatched'],['success','failure'],['pass','fail'],
  ['passed','failed'],['valid','invalid'],['normal','abnormal'],['yes','no']
];
function countOpposites(a,b) {
  if (countPairs.some(([positive,negative])=>a===positive && b===negative)) return true;
  const left=/^([가-힣]+) 일치$/.exec(a);
  return !!left && (b===left[1]+' 불일치' || b==='불일치 중단');
}
const mixedGroups = /중복|양쪽|양측|동시 포함|두 (?:그룹|항목|집단|쪽|범주).*모두|별개|교집합|겹치|겹침|복수 응답|미분류|분류 누락|다른 (?:기준|집단|분모|지역|기간)|분모.{0,6}(?:다름|달라)|\b(?:both|overlap\w*|duplicates?|multiple responses|separate|different|independent|unclassified)\b/i;
const subgroup = /지점|지역|권역|센터|지사|기간|시점|이전|이번|올해|작년|지난|만 집계|전월|당월|분기|[0-9]|[AB]팀|\b(?:branch|area|region|site|period|quarter|previous|current|only)\b/i;
const actionDetail = /(?:승인|요청|필요|확인|검토|완료|중단|시작|대상|가능|미집계|미확인|보류|처리|제외|거부|통과|실패|허용|차단|\b(?:approved|rejected|checked|review|pending|stopped|required|eligible|blocked))$/i;
const uncertainCount = /내외|안팎|가량|미집계|미확인|아님|아니|아닌|아닙|정정|수정|변경|지난|일부만|일부\s*조사|표본|추산|불확실|제외|\b(?:approximate\w*|roughly|corrected|unconfirmed|not|subset|sample|excluded|previous)\b/i;
function outcomeSplit(s,c,sourceText) {
  const table=c==='side-table';
  if (table ? s.rows.length!==4 : c!=='outcomes' &&
      !(c==='metric-columns' && undecided.test(s.items[2][1]) && !/\d/.test(s.items[2][1]))) return;
  const pair=table?s.rows.slice(2):s.items.slice(0,2);
  const [a,b]=pair.map(([key])=>norm(key).toLowerCase());
  const negative=countOpposites(a,b)?1:countOpposites(b,a)?0:-1;
  if (negative===-1) return;
  // Source qualifications can invalidate an apparently exact slide. They
  // never establish a denominator which is missing from the slide itself.
  if ([sourceText,s.source].some(t=>t && (mixedGroups.test(norm(t)) ||
      norm(t).split(/[.!?。\n]/).some(p=>uncertainCount.test(p) && p.search(countPattern)>=0)))) return;
  const context=[s.title,s.label,s.note].filter(Boolean).map(norm);
  const fields=[...context,...(table?s.rows:s.items).flat().map(norm)];
  if (comparisonBlocked(s,fields,pair) || fields.some(t=>projectedColumn(t) || mixedGroups.test(t) ||
      /누적|가정|예측|추정|이상|이하|미만|초과|최소|최대|약\s*\d|[<>~≈]|\b(?:about|approximately|at least|at most|roughly|estimated|hypothetical)\b/i.test(t))) return;
  // Different descriptions may identify different samples. Allow differing
  // next actions only, never a region, date, or separate set of observations.
  if (!table && pair[0][2]!==pair[1][2] &&
      pair.some(([,,detail])=>subgroup.test(detail) || !actionDetail.test(norm(detail)))) return;
  const count=raw=>{
    const m=[...raw.matchAll(countPattern)][0];
    if (!m || m[0]!==raw) return;
    const n=Number(m[1].replaceAll(',',''));
    if (Number.isSafeInteger(n)) return {n,unit:m[2].toLowerCase().replace(/s$/,'')};
  };
  const [x,y]=pair.map(([,v])=>count(v));
  if (!x || !y || x.unit!==y.unit || Math.min(x.n,y.n)/(x.n+y.n)<.01) return;
  const whole=t=>t?.unit===x.unit && t.n===x.n+y.n;
  if (table && !whole(count(s.rows[1][1]))) return;
  const totalKey=table?norm(s.rows[1][0]):'';
  const namedTotal=/^(?:전체|합계|총계|총합|(?:grand )?total)$/i.test(totalKey);
  let stated=namedTotal;
  for (const text of context) {
    if (uncertainCount.test(text) && text.search(countPattern)>=0) return;
    for (const m of text.matchAll(countPattern)) {
      const before=text.slice(0,m.index), after=text.slice(m.index+m[0].length);
      const value=count(m[0]);
      // A heading can restate a part ("of 50 cases, 9 stopped"). Every
      // other count in the heading or note must agree with the whole.
      if (stated && /중(?:에서)?\s+$/.test(before) && value?.unit===x.unit) {
        const part=/^\s*(?:중단|불일치|실패)/.test(after)?negative:
          /^\s*(?:일치|통과|성공)/.test(after)?1-negative:-1;
        if ([x.n,y.n][part]===value.n) continue;
      }
      if (!whole(value)) return;
      if (/(?:오류|실패|성공|일치|미분류|errors?|failures?|successes)\s*$/i.test(before)) return;
      if (table && !namedTotal && before.trim()!==totalKey) return;
      if (/^(?:의\s|\s*중(?:에서)?\s|\s*기준|\s+in total\b)/i.test(after) ||
          /(?:총|전체(?: [가-힣]+)?|\btotal(?: of)?|\bout of)\s*$/i.test(before)) stated=true;
    }
  }
  if (!stated) return;
  return {percent:100*x.n/(x.n+y.n),negative};
}

// A title alone cannot turn a checklist into a path. Match all three roles in
// source order. The architecture kind still means one root with two branches.
export function diagramChoice(s) {
  if (s.layout || !['actions','steps'].includes(s.kind) || s.items?.length!==3) return;
  const heading=norm([s.label,s.title].join(' '));
  const copy=norm([heading,...s.items.flat(),s.note].join(' '));
  if (hypothesis.test(copy) || openQuestion.test(copy) || undecided.test(copy) ||
      /추정|검토안|제안|병렬|가정(?:한|함|된|\s*경로)|독립|연결되지|않음|미연결|분기|양방향|역방향|역순|비교|무관|아님|아니|아닌|않는|없음|불확실|폐기|중단된|\b(?:parallel|either|branch|reverse|bidirectional|comparison|proposal|proposed|hypothetical|independent|disconnected|assumed|not|no)\b/i.test(copy)) return;
  const keys=s.items.map(([k])=>norm(k).toLowerCase());
  if (new Set(keys).size!==3) return;
  const [a,b,c]=keys;
  if (s.kind==='actions' && /아키텍처|구조|계층별|구성|\b(?:architecture|layers|stack)\b/i.test(heading) &&
      keys.every(k=>/(?:계층|레이어|\blayer|\btier)$/.test(k))) return 'architecture-stack';
  if (s.kind==='actions' && /흐름|경로|파이프라인|\b(?:flow|path|pipeline)\b/i.test(heading) &&
      /^(입력|수집|원천|송신|출발지|input|source|sender|ingest)$/.test(a) &&
      /^(중계|전달|변환|정제|버퍼|처리|relay|transform|buffer|processor)$/.test(b) &&
      /^(출력|저장|적재|수신|목적지|output|destination|receiver|sink|storage)$/.test(c)) return 'data-flow';
  if (/절차|순서|단계|프로세스|\b(?:steps|process|sequence|procedure)\b/i.test(heading) &&
      /^(?:(.*)전 \1중 \1후|before during after|0?1\s*단계 0?2\s*단계 0?3\s*단계|step 0?1 step 0?2 step 0?3)$/.test(keys.join(' '))) return 'process-track';
}
// Only matched observations can move to the zero-based native chart.
export function timedSeries(s,lang) {
  if (s.kind !== 'table' || s.compare || s.rows[0].length !== 2) return false;
  const labels = [s.title,s.label,s.note,...s.rows[0],...s.rows.slice(1).map(row=>row[0])].filter(Boolean);
  if (labels.some(text=>projectedColumn(text) || undecided.test(text) ||
    /누적|가정|예측|예정|한도|상한|하한|\b(?:expected|predicted|cumulative|hypothetical|threshold|SLO|SLA)\b/i.test(text))) return false;
  const unit = /^(\d+(?:\.\d+)?)\s?(ms|s|h|초|분|시간)$/;
  const units = s.rows.slice(1).map(row=>unit.exec(row[1])?.[2]);
  return /지연|소요|경과|응답\s*시간|대기\s*시간|\b(?:duration|latency|elapsed|response time|wait time)\b/i.test(s.rows[0][1]) &&
    units.every(u=>u && u===units[0]) && canChart(s,lang);
}

export function bodyChoice(s, layout) {
  const pick = (composition,...bodySignals) => ({composition,bodySignals});
  if (s.kind === 'table') {
    const [head,...rows] = s.rows;
    if (layout === 'number-table' && head.length === 2 && rows.length<=4 &&
        rows.every(([key,val])=>short(key,12) && short(val,9))) {
      return pick('side-table','single-measure','short-rows');
    }
    if (layout === 'number-table' && head.length===3 && rows.length<=4 &&
        rows.every(r=>r.every(cell=>short(cell,12))) &&
        rows.some(r=>r.slice(1).every(cell=>/^\d+(?:\.\d+)?\s?%$/.test(cell)))) {
      return pick('rate-table','two-periods','percentage-row');
    }
    return null;
  }
  if (!s.items) return null;
  const n=s.items.length;
  const keys=s.items.map(row=>norm(row[0]));
  if (n===3 && ['architecture','actions'].includes(s.kind)) {
    const evidence = evidenceChoice(s);
    if (evidence) return evidence;
  }
  const diagram=diagramChoice(s);
  if (diagram) return pick(diagram,'ordered-roles');
  if (s.kind==='architecture' && n===3) {
    if (/출발|송신|보내는|발신|\b(?:origin|sender|source)\b/i.test(keys[1]) &&
        /목적지|도착|수신|받는|\b(?:destination|receiver|target)\b/i.test(keys[2])) {
      return pick('transfer','source-and-destination');
    }
    if (fork(keys[1],keys[2])) return pick('fork','exclusive-outcomes');
    if (keys.slice(1).every(k=>k.toLowerCase().startsWith(keys[0].toLowerCase()+' '))) {
      return pick('product-family','shared-parent');
    }
    if (layout==='topology-map') return pick('network-branch','shared-root','two-branches');
  }
  if (s.kind==='steps' && layout==='ordered-flow' && n===3) {
    if (fork(keys[1],keys[2])) return pick('fork','exclusive-outcomes');
    if (example.test(keys[2])) return pick('example-flow','two-steps','example-last');
    if (s.items.every(([k,v,d])=>short(k,10)&&short(v,18)&&short(d,34)) &&
      !keys.some(k=>/경우|(?:^|\s)시$|\b(?:if|unless|else)\b/i.test(k))) {
      return pick('process','three-stages');
    }
  }
  if (s.kind==='metrics') {
    if (layout==='cost-breakdown' && n===3 && s.items.slice(0,2).every(([,v])=>/\d/.test(v))) {
      const last=s.items[2][1];
      if (undecided.test(last)) return pick('cost-gap','two-estimates','unknown-last');
      if (/^(?:우선\s*)?측정\s*제안$/.test(last))
        return pick('cost-gap','two-estimates','measurement-proposal');
    }
    if (layout==='paired-stat' && n===3 && s.items.every(([k,v])=>short(k,12)&&short(v,10))) {
      return pick('metric-columns','three-metrics');
    }
    if (layout==='evidence-pair' && n===2 && fork(...keys)) return pick('outcomes','exclusive-outcomes');
    if (layout==='evidence-pair' && n===2 && /(?:^|\s)일치$/.test(keys[0]) && /(?:^|\s)불일치(?:\s|$)/.test(keys[1])) {
      return pick('outcomes','paired-counts');
    }
  }
  if (s.kind==='actions') {
    if (layout==='editorial-index' && n===4) {
      if (asks(keys[3])) return pick('closing-request','decision-last');
      if (asks(keys[0])) return pick('opening-request','decision-first');
    }
    if (layout==='decision-split' && n===3 && asks(keys[2])) return pick('closing-request','decision-last');
    if (layout==='decision-split' && n===2 && asks(keys[1])) return pick('proposal','proposal-and-request');
    if (layout==='decision-split' && singleRequest(keys)>=0) return pick('decision-focus','single-request');
    if (layout==='evidence-pair' && n===2 && example.test(keys[1])) return pick('worked-case','example-last');
    if (layout==='checklist' && n===3) {
      if (/범위|대상|포함|\bscope\b/i.test(keys[0]) && /제외|\bexclu/i.test(keys[1])) return pick('scope','included-excluded');
      if (s.items.filter(pair=>scoped.test(pair.join(' '))).length>=2) {
        return pick('limits','scope-or-uncertainty');
      }
    }
  }
  return null;
}

const sideRail = new Set(['side-table','limits','proposal','worked-case','editorial-index','handoff-log','worked-example','process-track']);
const comparisons = /비교|대조표|대안별|\b(?:comparison|compare|versus|vs)\b/i;
const sameTopics = (a,b) => a.kind===b.kind && a.items?.length===b.items.length &&
  a.items.every(([key],i)=>norm(key).toLowerCase()===norm(b.items[i][0]).toLowerCase());

// Keep the same geometry for repeated comparisons, measurements, and paired
// checklists. A change in the reader's task can warrant a wider composition.
export function varyAdjacentBodies(slides, planSlides) {
  for (const plan of planSlides) {
    if (plan.explicit || !plan.bodySignals?.includes('hypothesis')) continue;
    // The base architecture templates always draw a path. Reserve a final
    // unconnected alternative at the same type sizes as the default checklist.
    plan.bodyCandidates=[
      ...(plan.composition==='evidence-review'?['evidence-review']:[]),
      'review-rows', ...(plan.kind==='architecture'?['review-compact']:[]), ...plan.candidates
    ];
  }
  for (let i=1; i<slides.length; i++) {
    const s=slides[i], prior=slides[i-1], plan=planSlides[i], previous=planSlides[i-1];
    if (plan.explicit || s.kind!=='actions' || ![2,3].includes(s.items.length)) continue;
    const c=plan.composition, before=previous.bodySignals?.includes('ordered-roles') ? previous.layout : previous.composition;
    if (c!==before && !(sideRail.has(c) && sideRail.has(before))) continue;
    if (sameTopics(prior,s) || sameTopics(slides[i+1]??{},s) ||
        comparisons.test(s.title+' '+s.label) || comparisons.test(prior.title+' '+prior.label)) continue;
    const keys=s.items.map(([key])=>norm(key));
    const request=singleRequest(keys);
    let next;
    if (c==='decision-focus' && request===0) next='opening-request';
    else if (['proposal','closing-request','decision-split'].includes(c) && request>=0) next='decision-focus';
    else if (['limits','worked-case','evidence-pair'].includes(c)) next='review-rows';
    else if (['checklist','field-register'].includes(c) && request<0 &&
      s.items.every(([k,v])=>short(k,18)&&short(v,44))) next='review-columns';
    if (!next) continue;
    plan.composition=next;
    plan.bodySignals=[...plan.bodySignals,'adjacent-layout',request>=0?'single-request':'changed-topics'];
    plan.bodyCandidates=[next,...plan.bodyCandidates];
  }
}

export function composeBody(s,plan,{text,shape,sourceText},table) {
  const {composition:c,layout}=plan;
  const split=outcomeSplit(s,c,sourceText);
  const band=split?[0,1].map(i=>shape('portion-'+(i+1),'portion'+(i===split.negative?' exception':''),
    (i?'left:':'width:')+split.percent+'%')).join(''):'';
  const arch=s.kind==='architecture';
  const sequence=c==='process' || c==='process-track';
  const topicLines=c==='architecture-stack' || c==='data-flow' ? 1 : 2;
  const section=(id,cls)=>shape(id,cls);
  const line=(id,cls)=>shape(id,cls,'','line');
  const terminal = name => shape(name,name,'','ellipse');
  const diagram=c==='fork' || c==='network-branch' ? ['stem','bridge','upper','lower'].map(k=>line(k,k)).join('')+
      (c==='network-branch'?['start','branch-a','branch-b'].map(terminal).join(''):'') :
    c==='transfer' ? section('boundary','boundary')+line('join','join')+terminal('start')+terminal('end') :
    c==='example-flow' ? line('join','join')+terminal('end') :
    sequence ? line('axis','axis') : '';
  const cells=s.kind==='table' ? table : s.items.map(([a,b,d],i)=>{
    const id=arch?'node-'+i+'-':'item-'+(i+1)+'-';
    const focus = c==='opening-request' && i===0 || c==='closing-request' && i===s.items.length-1 ||
      c==='decision-focus' && asks(norm(a));
    const field=(!i && ['evidence-review','network-branch'].includes(c)) || (c==='decision-focus' && focus);
    const mark=sequence ? shape(id+'dot','dot','','ellipse') :
      c==='architecture-stack' ? shape(id+'edge','edge','','diamond')+shape(id+'layer','layer','','diamond')+line(id+'callout','callout') :
      c==='data-flow' ? shape(id+'station','station','','ellipse')+(i===2?'':shape(id+'link','link','','rightArrow')) :
      field ? section(id+'field','fill') :
      c==='review-columns' || (['review-rows','review-compact'].includes(c) && i) ? section(id+'rule','rule') : '';
    const idx=layout==='editorial-index' && ['opening-request','closing-request'].includes(c)
      ? text(id+'index','index',String(i+1).padStart(2,'0'),1) : '';
    const value=d===undefined?'':text(id+'value',s.kind==='metrics'?'value':'action',b,s.kind==='metrics'?1:2);
    return '<div class="item'+(focus?' request':'')+'">'+mark+idx+text(id+'topic','topic',a,topicLines)+value+text(id+'detail','detail',d??b,3)+'</div>';
  }).join('');
  const side=['side-table','limits','proposal','worked-case','process-track'].includes(c);
  return '<header>'+text('label','label',s.label,1)+text('title','',s.title,side?4:2)+'</header>'+
    '<main>'+diagram+band+cells+'</main><aside>'+section('note-rule','note-rule')+
    text('note','note',s.note,side?4:2)+'</aside>';
}
