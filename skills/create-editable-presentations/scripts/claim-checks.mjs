import {countPhrase,countAfter} from './grounding.mjs';

const numerals = ['한','두','세','네','다섯','여섯','일곱','여덟','아홉','열'];
const classified = String.raw`(?<![가-힣A-Za-z0-9])(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*가지(?!고)`;
const product = String.raw`(?<![A-Za-z0-9])S\d+(?![A-Za-z0-9])`;
export const literalToken = classified+'|'+product;
export function literalKey(raw) {
  const text=raw.replace(/\s+/g,'');
  if (!text.endsWith('가지')) return text;
  const n = numerals.indexOf(text.slice(0,-2));
  return n < 0 ? text : (n+1)+'가지';
}
const literals = text=>Array.from(text.normalize('NFKC').matchAll(
  new RegExp(literalToken+String.raw`|(?<![\d.])\d+\s*가지(?!고)`,'gu')), m=>literalKey(m[0]));

// The same source constraints apply to an authored field and the actual exported
// objects. A row label can supply the subject, but never the evidence itself.
const clean = text => text.normalize('NFKC').replace(/\s+/g,'');
// Keep the word boundary before whitespace is removed. '완료 전달' is a result.
export const approvalText = text => text.replace(/승인\s*완료\s*전(?=에?(?:\s|$|[.,!?。;·:]))/g,'승인전');
const clauses = text => approvalText(text).split(/[!;。\n,]|\.(?!\d)|지만|했고|했으며/).map(clean).filter(Boolean);
const requestPrefix = /^(?:결정|승인|검토|논의|지정)?요청[:：·]?/;
const ownerRequest = /^(?:(?:연장)?승인(?:여부(?:결정)?)?(?:및|와|과|·))?(?:담당자|담당팀|책임자|담당부서)(?:을|를)?(?:결정|지정|배정|선정)$/;
const pending = /미정|미확정|미지정|미배정|정해지지않|정하지않|확정되지않|결정되지않|정해진바없|지정되지않/;
const tentative = /제안|요청|할까|할지|검토|(?<!\d)건의|필요|예정|후보|미정|미확정|미지정|미배정|[?]/;
const unmeasured = /미조사|미측정|미확인|미검증|미집계|알수없|(?:판단|판정|확인|검증|조사|측정|평가|집계)(?:이|은|는|을|를)?(?:할수없|불가|되지않|하지않|하지못|안함|대상(?:이)?아)|조사대상외|범위(?:밖|외)|대상에서제외|확인필요/;
const unresolved = /조사중|분석중|파악중|확인중|규명중|조사진행중|미확인|미규명|미확정|불명|미상|미파악|알수없|밝혀지지않|확인되지않|규명되지않/;
const result = /(?:패치)?(?:설치|적용)(?:의|이|가|은|는|에)?(?:전건|모두|전부|전량|전체|모든건|전서버|전수)?(?:성공|실패|완료|결과|률)|패치(?:성공|실패|완료)율/;
const operators = {'≥':'이상','>=':'이상','≤':'이하','<=':'이하','<':'미만','>':'초과'};
function limits(text) {
  const pairs = [];
  for (const [,op,value,word] of text.matchAll(/(>=|<=|≥|≤|<|>)?(?<![\d.])(\d+(?:\.\d+)?(?:%(?![pP])|건|명|일|주|초|분))(이상|이하|초과|미만)?/g)) {
    if (op || word) pairs.push([value,word || operators[op]]);
  }
  return pairs;
}

export function claimChecks(sourceText, records = []) {
  const source = clean(sourceText);
  const allowedLiterals=new Set(literals(sourceText));
  const facts = clauses(sourceText);
  // Pending evidence follows the subject. '예산은 미정이고 시범 연장을 승인' is an approval.
  const awaiting = pattern => facts.some(s => {
    const subject = pattern.exec(s);
    return subject && pending.test(s.slice(subject.index + subject[0].length).split(/이고|이며|했고|됐고|했으나/)[0]);
  });
  const unknownOwner = awaiting(/담당자|담당팀|책임자|담당부서/);
  const unapproved = awaiting(/승인(?!했|됐|되었|완료|받았)/);
  const noInstallMeasure = facts.some(s => result.test(s) && unmeasured.test(s));
  const openCause = facts.some(s => /원인|사유/.test(s) && unresolved.test(s));
  const openLoss = facts.some(s => /유실/.test(s) && unresolved.test(s));
  const unassessed = new Set();
  for(const fact of facts) {
    // Bind 'X 속도는 측정하지 않았다' and 'Y 완료 건수 미집계' to X and Y.
    const m = /([가-힣A-Za-z]{2,10}(?:속도|시간|완료|성공|실패|지연))(?:건수|여부|율)?(?:은|는|를|을)?(?:측정|집계|조사)(?:하지않|하지못)/.exec(fact);
    if(m)unassessed.add(m[1].replace(/^(?:실제|이번|기존)/,''));
  }
  const bounds = limits(source);
  const excluded = Array.from(sourceText.matchAll(/(?:^|[\s,])([가-힣A-Za-z]{2,16})\s*(?:서비스|환경|서버|시스템)(?:는|은|를|을|이|가)?\s*[^.!?。\n,]{0,15}?(?:제외(?:했|하였|된|됐|되었|다|함|$|[.\s])|대상\s*외|범위\s*밖)/gm), m => m[1]);

  function check(text, context='', next='') {
    // A topic like "설치 성공" names the question when the value explicitly
    // says it was not assessed. A conclusion such as "설치 성공 확인" never does.
    const detail = typeof next==='string' ? clean(next) : '';
    if (/^(?:패치)?(?:설치|적용)(?:성공|실패|완료)$/.test(clean(text)) &&
        /^(?:(?:패치)?(?:설치|적용)(?:성공|실패|완료|결과)?(?:여부)?(?:는|를|가|이|은)?|여부)?(?:미조사|미확인|미측정|미검증|조사|확인|측정|판단)/.test(detail) &&
        unmeasured.test(detail)) return;

    for(const key of literals(text)) if(!allowedLiterals.has(key))
      return 'Use the source service identifier and the correct count with the same unit: '+key+'.';
    const topic = clean(context);
    const parts=clauses(text);
    for (const [index,part] of parts.entries()) {
      // Only carry an explicit request label over to a task, never to an assignment.
      let s = topic + part;
      if (unknownOwner && /담당자|담당팀|담당부서|책임자/.test(part) && !ownerRequest.test(part.replace(requestPrefix,'')))
        s = s.replace(requestPrefix,'');
      for (const [value,op] of limits(s)) {
        if (bounds.some(([n])=>n===value) && !bounds.some(([n,b])=>n===value && b===op))
          return 'Keep the source limit and its direction for '+value+'.';
      }
      for (const term of excluded) {
        const rest = s.replaceAll('비'+term,'').split(term).slice(1);
        for (const tail of rest) {
          const phrase=tail.slice(0,38);
          // A negated exclusion entails participation. A negated inclusion is consistent.
          if (/제외(?:되지않|되지못|하지않|한것이아|가아|안함)|미제외/.test(phrase) && !tentative.test(phrase))
            return 'Keep the source exclusion. Do not negate the exclusion of '+term+'.';
          if (/제외|대상(?:이|은)?아|(?:포함|참여)(?:하지않|하지못|되지않|되지못|안함)|미(?:포함|참여)|범위(?:밖|외)|대상외|보류/.test(phrase)) continue;
          const measured=/(?:완료율|완료|대상|점검|실적|집계|성공률).{0,8}\d+(?:\.\d+)?(?:%|건)|\d+(?:\.\d+)?(?:%|건)(?:점검|완료)/.test(phrase);
          if (measured || (!tentative.test(s) && /포함|시범운영|시범대상|점검대상|대상으로|대상에선정|참여(?:했|함|중|$|했습|하였|합니다)/.test(phrase)))
            return 'Keep the source exclusion. Do not attribute the pilot or measured results to '+term+'.';
        }
        if (source.includes('비'+term) && s.includes('비'+term) && /(?:시범|점검|대상)(?:에서|은|는)?제외/.test(s.split('비'+term)[1]) && !tentative.test(s))
          return 'Do not exclude the measured group in the source.';
      }
      for(const subject of unassessed) {
        if (!unmeasured.test(s) && s.includes(subject) && /^(?:건수|여부|율)?(?:가|이|은|는|[:：])?\d/.test(s.split(subject).at(-1)))
          return 'The source does not report a measurement for '+subject+'.';
      }
      if (openLoss && /유실(?:이|은|여부|발생)?(?:없|있|발생했|발생확인|되지않|은없|이없)|무손실/.test(s) && !unresolved.test(s))
        return 'The source has not confirmed the presence or absence of data loss.';
      const continued = index === parts.length-1 && /^(?:패치)?(?:설치|적용)(?:성공|실패|완료)$/.test(part) &&
        /^여부(?:는|를|가|이|은)?(?:미조사|미측정|미확인|미검증|(?:조사|확인|측정|검증)하지않)/.test(detail);
      if (noInstallMeasure && !continued && result.test(s) && !unmeasured.test(s) &&
          (/\d+(?:\.\d+)?%/.test(s) || /(?:성공|실패|완료)(?:했|하였|함|됐다|되었|$)|(?:성공|실패|완료)(?:여부)?(?:가|를|을|는|이|은|으로)?(?:확인|판정)(?:했|하였|됨|됐|되었|완료|$)/.test(s)))
        return 'The source does not measure installation success. Report pre-check completion separately.';
      if (unapproved && /승인(?:을|이|은|이이미)?(?:획득|취득|받았|받음|받아|얻었|나왔|났습|됐|했|되었|됨|확정|완료|통과|가결|결정)/.test(s) &&
          !/승인.{0,8}(?:되지않|아님|아니|전제|해야|필요|여부|받지않)/.test(s))
        return 'The source has no approval. Preserve the decision request or pending status.';
      // A qualifier on one decision cannot shield another. Split only inside
      // the owner check so "승인 여부·담당자 미정" still has its shared predicate.
      if (unknownOwner) for(const piece of s.split(/[·•/]|이며|이고|이나|하지만/)) {
        const assigned=/(?:담당자|담당팀|담당부서|책임자)(?:는|은|가|로|[:：·])?([가-힣A-Za-z]{2,12}?)(?:으?로|을|를)?(?:지정|배정|확정|선정)(?:됐|했|됨|되었|완료|$)/.exec(piece);
        if (assigned && !pending.test(piece) && !tentative.test(piece) &&
            !/추후|차후|나중|향후|아직|추가논의|미$/.test(assigned[1]))
          return 'An owner has not been assigned. Preserve the pending designation.';
      }
      const owner = /(?:담당자|담당팀|담당부서|책임자)(?:는|은|가|로|[:：·])?(.+)/.exec(s)?.[1];
      if (unknownOwner && owner && !tentative.test(owner) && !pending.test(owner) &&
          !/추후|대기|미결정|정해진|정해질|정할|아직|정하지|공석|없|미확인|논의|지정|선정|배정|결정|확정|여부|안내|확인|미승인|미지정/.test(owner) &&
          /^[가-힣A-Za-z]{2,5}(?:입니다|이다)?$/.test(owner))
        return 'The source leaves the owner pending. Do not assign a name.';
      if (unknownOwner && !tentative.test(s) && !pending.test(s) &&
          /(?:담당자|담당팀|담당부서|책임자)(?:는|은|가|로|를|을|[:：·])?(?!(?:지정|선정|배정|결정|확정)?(?:전$|대기|없|논의|공석|미정|미확정|여부))(?:.{1,15}(?:팀|부서|본부|파트|조직)|(?:는|은|[:：])(?:[가-힣A-Za-z]{2,12})|(?:지정|배정|결정|확정|선정)(?:완료|됨|됐|했|되었|[:：]\S|$))|(?:팀|본부|부서)(?:이|가|에서)?(?:전담|담당(?:합니다|한다|자?$))/.test(s))
        return 'A proposal author is not an assigned owner. Keep the owner pending as in the source.';
      if (openCause && !unresolved.test(s) && !tentative.test(s) &&
          /(?:원인|사유)(?:을|이|은|으로)?(?:(?:규명|확인|파악|분석|조사)(?:완료|됐|했|됨|되었|하였)|규명$)|(?:원인|사유)(?:은|이|[:：]).+|(?:원인|사유).{0,12}(?:부족|과부하|오류|장애|실수|지연)|(?:미완료|미처리|실패|장애).{0,24}(?:탓|때문|인해|기인|[가-힣]+으?로발생|[가-힣]+에따른결과)|(?:탓|때문|인해|기인).{0,15}(?:미완료|미처리|실패|장애)/.test(s))
        return 'The source leaves the cause under investigation. Remove the unsupported diagnosis.';
    }
  }

  // Native slides often store topics and details as successive text objects.
  // Only a short subject can carry over. Never combine full sentences or pages.
  function previousTopic(text='') {
    const s = clean(text);
    if (excluded.some(t => s===t || s===t+'서비스') || unassessed.has(s)) return text;
    return /^(?:담당자|담당팀|담당부서|원인|사유|패치설치|(?:패치)?(?:설치|적용)(?:률|성공률)|(?:\d+월)?미완료|연장승인)$/.test(s) ? text : '';
  }

  // Require the reported observations only for a multi-slide comparison with
  // complete paired measurements. A one-slide summary is allowed to be selective.
  function missing(pageCount, visible) {
    if (pageCount<4) return;
    const measured=records.filter(r=>!r.computed);
    const periods=new Set(measured.map(r=>r.period));
    if(periods.size!==2 || ![...periods].every(p=>['eligible','checked','complete-rate'].every(
      key=>measured.filter(r=>r.period===p && r.key===key).length===1)))return;
    const required=new Set(measured.map(r=>String(r.n)+r.unit));
    for(const s of facts) {
      if(/목표/.test(s))for(const [value] of limits(s))required.add(value);
      if(/제안|요청/.test(s))for(const [value] of s.matchAll(/\d+(?:주|개월|일)/g))required.add(value);
    }
    const found=new Set();
    // A stray copy of the number, e.g. newly received cases in place of
    // incomplete checks, cannot discharge a source observation.
    const outstanding=new Set(measured.filter(r=>r.key==='unfinished').map(r=>r.n+r.unit));
    for(const item of visible) {
      const s=countPhrase(clean(item)).replace(/(?<=\d),(?=\d{3})/g,'').replace(/(\d+)\/(?=\d+건)/g,'$1건/');
      for(const hit of s.matchAll(/(?<![+\-\d.])(\d+(?:\.\d+)?)(%(?![pP])|건|주|개월|일)/g)) {
        const value=Number(hit[1])+hit[2];
        if (outstanding.has(value)) {
          const left=s.slice(0,hit.index).split(/[,·/]|지만|하고/).at(-1);
          const right=s.slice(hit.index+hit[0].length);
          if (/(?:미완료|미처리|미점검|남은|남아있는|잔여|잔량|남은건수)(?:건수|대상|항목|점검)?(?:은|는|가|이|[:：])?(?:\d+년)?(?:\d+월)?(?:총)?$/.test(left) ||
              countAfter(right)==='unfinished' || /^(?:은|는|이|가|을)?(?:미점검|남았|남음|잔여)/.test(right))outstanding.delete(value);
        }
        found.add(value);
      }
    }
    const absent=[...required].filter(v=>!found.has(v) || outstanding.has(v));
    if(absent.length)return 'Include these source observations, proposal or target on screen: '+absent.join(', ')+'.';
  }
  function requestTopic(label='', value='') {
    // Only an imperative task, never an assertion of completion or a named owner.
    return /^(?:결정|승인|검토|논의|지정)?요청$/.test(clean(label)) &&
      ownerRequest.test(clean(value))
        ? label : '';
  }
  return {check, previousTopic, requestTopic, missing};
}
