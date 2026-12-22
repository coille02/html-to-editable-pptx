import {projectedColumn} from './brief-validation.mjs';
import {canChart,comparisonBlocked} from './reference-layout-charts.mjs';

const norm = s => s.normalize('NFC').trim().replace(/\s+/g,' ');
const short = (s,max) => !/[\n\r]/u.test(s) && [...s].length <= max;
const shortDetail = s => short(s,42);
const undecided = /미측정|미집계|미확인|미정|확인 중|조사 중|미조사|\b(?:unmeasured|unknown|pending|not measured|not available|not tracked)\b/i;
// Operational fields such as "request size" cannot establish a decision.
export const decision = /승인|요청(?!\s*(?:크기|유형|건수|수|주소|경로|시간|방식|본문|헤더|집중도|난도|지연|처리량|빈도|속도|실패율|성공률))|제안|보류|심의|결정|연장|판단|채택|\b(?:approve|approval|defer|request(?!\s+(?:size|type|count|id|payload|method|time|body|headers?|path|url|rate)\b)|proposal|decide|decision|extend)\b/i;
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

// Color is an annotation on the final composition. It must never choose the
// layout, add a node, or change the meaning of an explicit author layout.
export function diagramRoles(s, composition) {
  if (s.layout || !s.items) return;
  if (composition==='paired-routes' && s.items.length===2) {
    const [a,b]=s.items.map(([,route])=>norm(route.split('→')[1] ?? ''));
    if (a && a===b) return {
      'item-1-via':'via','item-2-via':'via',
      'item-1-next':'entry','item-2-next':'entry',
      'item-1-detail':'destination','item-2-detail':'destination'
    };
  }
  if (composition==='conditional-handoff' && s.items.length===3) {
    const [a,b,c]=s.items.map(([name])=>norm(name).toLowerCase());
    if (a && a===c && a!==b) return {
      'item-1-topic':'owner','item-1-value':'owner','item-3-topic':'owner','item-3-value':'owner',
      'item-2-topic':'judge','item-2-field':'judgment'
    };
  }
  if (s.kind!=='architecture' || s.items.length!==3 || !['branch-path','scope-map'].includes(composition)) return;
  const copy=norm([s.label,s.title,...s.items.flat(),s.note].join(' '));
  const [root,a,b]=s.items.map(([name])=>norm(name));
  if (a.toLowerCase()===b.toLowerCase()) return;
  if (composition==='branch-path') {
    // Simultaneous writes and before/after comparisons also use this layout.
    const logic=norm([s.title,root,s.items[0][1]].join(' '));
    if (!/라우팅|(?:조건|경로|요청|유형별) 분기|분기 (?:조건|처리|기준)|분류|판단|판정|선택|\b(?:routing|route|branch|select|decide|decision|classify)\b/i.test(logic) ||
        /동시|병렬|이중 (?:기록|쓰기)|비교|하지 않|아님|없음|\b(?:simultaneous\w*|parallel|dual write|comparison|not|without|no)\b/i.test(copy)) return;
    return {'node-1-topic':'condition-a','node-2-topic':'condition-b','arm-a':'path-a','arm-b':'path-b'};
  }
  if (composition==='scope-map') {
    // The green tint identifies storage hardware, never a service health state.
    const role=name=>{
      const management=/^(?:MON|MGR|management|control plane)\b|^관리\s*(?:서버|노드)/i.test(name);
      const storage=/^(?:OSD|HDD|SSD|storage)\b|^(?:저장\s*(?:서버|장치)|스토리지)/i.test(name);
      if (management!==storage) return management ? 'management' : 'storage';
    };
    const left=role(a),right=role(b);
    if (!left || !right || left===right ||
        /정상|성공|실패|신호등|상태별|\b(?:healthy|unhealthy|success|failure|pass|fail|status)\b/i.test(copy)) return;
    return {'node-1-topic':left,'node-1-field':left+'-field','node-2-topic':right,'node-2-field':right+'-field',
      stem:'junction',fork:'junction','arm-a':'junction','arm-b':'junction'};
  }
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

// Route labels stay attached to their own endpoints. A source comparison
// or a pair of numbers alone is never evidence for a directional link.
function pairDiagram(s) {
  if (s.layout || s.kind!=='actions' || s.items.length!==2) return;
  const heading=norm(s.label+' '+s.title);
  const rows=s.items.map(row=>norm(row.join(' ')));
  const copy=[heading,...rows,s.note,s.source].filter(Boolean).map(norm).join(' ');
  if (hypothesis.test(copy) || openQuestion.test(copy) || undecided.test(copy) ||
      /가정|추정|초안|검토\s*중|역순|역방향|미연결|연결되지|않|아니|아닌|아님|무관|불확실|철회|폐기|중단|(?:연결|순서|흐름|방향)(?:이|가|은|는)?\s*없|\b(?:reverse|not|no|unknown|disconnected|hypothetical|proposed|under review|draft|without)\b/i.test(copy)) return;
  if (/[\u2190-\u21ff\u2794-\u27bf\u27f0-\u27ff\u2900-\u297f]|<[-=]|[-=]>/u.test(copy.replaceAll('→',''))) return;
  if (norm(s.items[0][0]).toLowerCase()===norm(s.items[1][0]).toLowerCase()) return;
  if (/경로|파이프라인|\b(?:routes|paths|pipelines)\b/i.test(heading) &&
      s.items.every(([name,detail])=>short(name,25) && !name.includes('→') &&
        /^[^→\n]+→[^→\n]+$/u.test(detail) && detail.split('→').every(part=>part.trim() && short(part.trim(),26)))) {
    return 'paired-routes';
  }
  if (!/순서|단계|이후|한 뒤|처리 흐름|\b(?:sequence|stages|steps|followed by)\b/i.test(heading) ||
      /병렬|동시|독립|비교|대안|분기|제안|양방향|따로|별개|출력(?:을|이|부터)?\s*(?:먼저|후\s*입력|다음\s*입력)|먼저\s*출력|입력(?:은|을)?\s*나중|→|\b(?:parallel|independent|simultaneous|comparison|alternative|proposal|separate|output first|output before input)\b/i.test(copy)) return;
  const [first,last]=s.items.map(row=>row.map(norm));
  // A reversed or partial step number takes precedence over a plausible I/O pair.
  const input=/^(?:입력|input)(?:\s|$)/i, output=/^(?:출력|output)(?:\s|$)/i;
  const one=/^(?:첫 단계|1\s*단계|step 1|stage 1)(?:\s|$)/i;
  const two=/^(?:다음 단계|2\s*단계|step 2|stage 2)(?:\s|$)/i;
  const starts=(values,pattern)=>values.some(v=>pattern.test(v));
  if (starts(first,output) || starts(last,input) || starts(first,two) || starts(last,one)) return;
  if ([...first,...last].some(v=>/^(?:(?:첫|다음|\d+)\s*단계|(?:step|stage) \d+)/i.test(v))) {
    if (starts(first,one) && starts(last,two)) return 'two-stage';
    return;
  }
  if (starts(first,input) && starts(last,output)) return 'two-stage';
}

// A line break can be ordinary wrapping. Require joined inputs, an explicit
// check and a notification plus a conditional action, never an inferred else.
function conditionalHandoff(s) {
  const heading=norm([s.label,s.title].join(' '));
  if (s.layout || !/순서|절차|흐름|프로세스|\b(?:sequence|procedure|workflow|steps|process|flow)\b/i.test(heading)) return false;
  const context=norm([heading,...s.items.flat(),s.note,s.source].join(' '));
  if (hypothesis.test(context) || openQuestion.test(context) || undecided.test(context) ||
      /[\u2190-\u21ff\u2794-\u27bf\u27f0-\u27ff\u2900-\u297f]|[-=]>|<[-=]|(?:첫|다음|\d+)\s*단계|\b(?:step|stage) \d/iu.test(context) ||
      /추정|가정|검토안|제안|초안|검토 중|미연결|불확실|역순|역방향|양방향|무관|동시|병렬|독립|따로|먼저|생략|중단|제외|누락|비활성|보류|하지 말|않|없|아님|아니|아닌|또는|혹은/.test(context) ||
      /\b(?:disconnected|parallel|independent|simultaneous|either|or|reverse|alternative|hypothetical|proposed|under review|without|before|not|no|skip\w*|disabled|cancel\w*|instead)\b/i.test(context)) return false;
  const [[,collect,inputs],[,check,judgment],[,notice,action]]=s.items;
  // A request that depends on receipt of a notice follows it in sequence.
  if (/알림|통보|통지|전송|발송|회신|\b(?:alert|notif\w*|reply|receipt)\b/i.test(action) ||
      /(?:알림|통보|통지).{0,15}(?:이후|완료|후|성공|실패|다음)|\bafter\b/i.test(context)) return false;
  const pair=/^([^\r\n]+?)(과|와| 및| and)\r?\n([^\r\n]+)$/i.exec(inputs.normalize('NFC'));
  if (!pair || ![pair[1],pair[3]].every(v=>v.trim() && short(v,20)) ||
      (/[과와]/.test(pair[2]) && !/(?:기록|내역|명단|목록|정보|신청서|자료|응답|데이터|로그|파일|원장|번호|양식)$/.test(pair[1])) ||
      norm(pair[1]).toLowerCase()===norm(pair[3]).toLowerCase()) return false;
  return s.items.every(([name,task])=>short(name,13) && short(task,16)) &&
    short(judgment,20) && short(action,34) &&
    /^(?:(?:두 )?입력(?: 자료| 데이터)? 수집|(?:collect|gather|read) (?:two |both )?inputs)$/i.test(norm(collect)) &&
    /(?:대조|검증|판정|분류|판별)$|^(?:check|compare|validate|match|reconcile|classify)\b/i.test(norm(check)) &&
    /(?:알림|통지|통보)$|^notify\b|\b(?:notification|alert)$/i.test(norm(notice)) &&
    /(?:대상에?만|경우에?만|시에?만|때만) .+(?:생성|제출|등록|발송|접수|전달|실행)$|^(?:create|send|submit|open|file) .+\bonly (?:if|when|for) .+/i.test(norm(action));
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
  const pair=layout==='evidence-pair' && pairDiagram(s);
  if (pair) return pick(pair,pair==='two-stage'?'ordered-pair':'independent-routes');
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
    if (conditionalHandoff(s)) return pick('conditional-handoff','two-inputs','conditional-action');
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
    if (n===3 && ['checklist','decision-split'].includes(layout) &&
        /^(?:적용 대상|적용 범위|검토 대상|scope|applies to)$/i.test(keys[0]) &&
        /대조|확인|검증|\b(?:check|verify|comparison)\b/i.test(keys[1]) &&
        /이력|기록|예외|\b(?:history|records|exceptions)\b/i.test(keys[2]))
      return pick('scope-checks','shared-scope','verification-and-records');
    if (n<=3 && ['checklist','evidence-pair','field-register'].includes(layout) &&
        s.items.every(([k])=>short(k,14)) && s.items.some(([,detail])=>!shortDetail(detail))) {
      return pick('review-rows','long-details');
    }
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
    if (plan.bodySignals?.includes('long-details')) continue;
    // Columns were chosen on the previous pass. Match their base layout so a
    // third distinct checklist can use rows without changing comparison pairs.
    const afterColumns=previous.composition==='review-columns';
    const c=plan.composition;
    const before=afterColumns || previous.bodySignals?.includes('ordered-roles') ? previous.layout : previous.composition;
    if (c!==before && !(sideRail.has(c) && sideRail.has(before))) continue;
    if (sameTopics(prior,s) || sameTopics(slides[i+1]??{},s) || (afterColumns && sameTopics(slides[i-2]??{},s)) ||
        comparisons.test(s.title+' '+s.label) || comparisons.test(prior.title+' '+prior.label)) continue;
    const keys=s.items.map(([key])=>norm(key));
    const request=singleRequest(keys);
    let next;
    if (c==='decision-focus' && request===0) next='opening-request';
    else if (['proposal','closing-request','decision-split'].includes(c) && request>=0) next='decision-focus';
    else if (['limits','worked-case','evidence-pair'].includes(c)) next='review-rows';
    else if (['checklist','field-register'].includes(c) && request<0 &&
      s.items.every(([k,v])=>short(k,18)&&shortDetail(v))) next=afterColumns?'review-rows':'review-columns';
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
  const diagram=c==='conditional-handoff' ?
    ['in-top','in-bottom','in-join','out-stem','out-join'].map(k=>line(k,k)).join('')+
      ['in-next','out-top','out-bottom'].map(k=>shape(k,k,'','rightArrow')).join('') :
    c==='fork' || c==='network-branch' ? ['stem','bridge','upper','lower'].map(k=>line(k,k)).join('')+
      (c==='network-branch'?['start','branch-a','branch-b'].map(terminal).join(''):'') :
    c==='two-stage' ? shape('next','next','','rightArrow') :
    c==='transfer' ? section('boundary','boundary')+line('join','join')+terminal('start')+terminal('end') :
    c==='example-flow' ? line('join','join')+terminal('end') :
    sequence ? line('axis','axis') : '';
  const cells=s.kind==='table' ? table : s.items.map(([a,b,d],i)=>{
    const id=arch?'node-'+i+'-':'item-'+(i+1)+'-';
    if (c==='conditional-handoff') {
      const [first,second]=d.split(/\r?\n/);
      const action=text(id+'value','task',b,2);
      return '<div class="item">'+(i===1 ? section(id+'field','judge') : '')+
        '<div class="actor">'+text(id+'topic','owner',a,1)+(i===0?action:'')+'</div>'+
        (i===0?text(id+'source','input',first,2):action)+text(id+'detail','result',second??d,2)+'</div>';
    }
    if (c==='paired-routes') {
      const [via,to]=b.split('→').map(v=>v.trim());
      return '<div class="item">'+(i?section(id+'rule','rule'):'')+text(id+'topic','topic',a)+
        text(id+'via','via',via)+shape(id+'next','next','','rightArrow')+text(id+'detail','detail',to)+'</div>';
    }
    const focus = c==='opening-request' && i===0 || c==='closing-request' && i===s.items.length-1 ||
      c==='decision-focus' && asks(norm(a));
    const field=(!i && ['evidence-review','network-branch','scope-checks'].includes(c)) || (c==='decision-focus' && focus);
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
