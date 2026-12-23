import {approvalText} from './claim-checks.mjs';

const sentences = text => text.normalize('NFKC').split(/[!?。;\n]|\.(?!\d)|하지만|\bbut\b/i);
const splitCommas = text => text.split(/,(?!\d)/).map(s => s.trim()).filter(Boolean);
const clauses = text => sentences(text).flatMap(splitCommas);
const expense = /비용|지출|요금|\b(?:costs?|expenses?|spending|charges?)\b/i;
const change = /변동률|증가|감소|상승|하락|늘었|줄었|올랐|확대|축소|커졌|떨어졌|\b(?:rose|fell|declines?|declined|higher|lower|increases?|decreases?|increased|decreased|grew)\b/i;
const unknown = /여부|없[다었습음이]|않[았는음]|미정|미확정|불명|확인 필요|\b(?:unknown|unconfirmed|not|never|no|whether|might|could|without)\b/i;
const target = /목표|\b(?:target(?! group)|goal)\b/i;
const forecast = /예상|예측|전망|추정|\b(?:forecast(?:s|ed)?|projected|estimated?|expected)\b/i;
const achieved = /달성했|기록했|도달했|\b(?:reached|achieved|recorded|met)\b/i;
const observed = /실적|측정|실제|실측|관측|\b(?:actual|observed|measured)\b/i;
const decision = /(?<!의사\s*|미)(?:결정|의결)(?:(?:이|은|을)?\s*(?:(?:이미|벌써)\s*)?(?:완료|됐|했|됨|함|합|한다|하고(?!자|\s*싶)|되었|하였|났다|입니다|이다|으로\s*(?:끝|마무리|종료|확정))|$)|하기로\s*(?:했|함|합|하였)|\bdecided\b/i;
const deferral = /(?<!(?:판단|결론|단정|평가)\s*)보류(?:(?:가|를|는)?\s*(?:(?:이미|벌써)\s*)?(?:처리\s*완료|완료|됨|함|했|됐|합|되었|하였)|$)|\b(?:postponed|deferred)\b/i;
const proposalLabel = /^보류\s*제안[\s:：·]+/;
const decisions = [
  /(?<!미)승인(?:(?:이|을|은)?\s*(?:(?:이미|벌써)\s*)?(?:완료|됨|받았|획득)|했|됐|합|하고(?!자|\s*싶)|되었|$)|\bapproved\b/i,
  /(?<!미)확정(?:했|됐|됨|합|하고|되었|$)|\b(?:confirmed|finalized)\b/i,
  deferral, decision,
];

function decisionClauses(text, topic = '', scope = '') {
  const boundary = /(?<=미정|미확정|보류(?:됨)?|승인됨|결정됨)\s*(?:및|[·/])\s*|(?<=결정하고)\s+|(?<=(?:승인|보류|확정|결정)\s*(?:(?:이미|벌써)\s*)?(?:처리\s*)?완료|결정(?:했다|됐다)?)\s*(?:및|[·/])\s*|(?<=(?:미정|미확정)(?:이[고며나]|인 반면)|[했됐었았였쳤](?:고|는데|기에|지만|으[니며])|므로|만큼)\s+/;
  // In “승인하고, … 보류해 주세요” the polite ending governs both verbs.
  const requestedApproval = /승인하고(?=,?\s+[^,]*보류(?:할까요?|하자는\s*제안|하십시오|해\s*(?:주세요|주십시오|주시기 바랍니다))\s*(?:,|$))/g;
  const pendingDeferral = /^\s*보류\s*[;·]\s*승인(?:\s*[·,]\s*[가-힣]+){0,3}\s*미정\s*$/;
  if (pendingDeferral.test(text)) return [];
  const result = [];
  for (const [i, sentence] of sentences(approvalText(text)).filter(s => s.trim()).entries()) {
    const deferral = i === 0 && /^보류\s*요청$/.test(topic.trim());
    for (const part of sentence.split(boundary)) {
      const decided = /이미|벌써|어제|부터|의결|결정|확정 사항|에 따라/.test(part);
      for (const clause of splitCommas(decided ? part : part.replace(requestedApproval, ''))) {
        if (unknown.test(clause) && !/여부[를는가]?\s*(?:결정|의결)\s*(?:했|됐|하였|되었|됨|완료)/.test(clause)) continue;
        const proposed = /제안|요청|검토|미정/.test(scope) || /(?:^|\s)제안(?:\s+|\s*[:：·])/.test(clause);
        if (proposed && !decided && /보류$/.test(clause) && !/(?:완료|승인|확정|했|됐)/.test(clause)) continue;
        const request = deferral || /^(?:[-*+]\s+)?보류\s*요청\s*:/.test(clause);
        result.push(request && !decided ? clause.replace(/보류합니다$/, '') : clause);
      }
    }
  }
  return result;
}

function subjects(text, action) {
  let topic = text;
  const match = action.exec(text);
  if (match) {
    const before = text.slice(0, match.index).trim();
    const after = text.slice(match.index + match[0].length).trim();
    if (action === expense) topic = /\b(in|of|on)$/i.test(before) ? '' : before;
    else topic = /^[a-z]/i.test(match[0]) && after && !/\b(?:is|are|was|were|been)$/i.test(before) ? after : before;
  }
  return (topic.toLowerCase().match(/[가-힣]+|[a-z]+/g) ?? [])
    .map(w => w.replace(/(?:에서|으로|은|는|이|가|을|를|의)$/, ''))
    .filter(w => w.length > 1 && !/^(?:the|was|were|has|been|is|are|we|an|proposed|proposal|board|제안|안건|항목|상태|증감)$/.test(w));
}

function sameSubject(source, claim, action) {
  const words = subjects(claim, action);
  const original = subjects(source, action);
  if (action === deferral) return words.every(word=>original.includes(word));
  return !words.length || original.some(word => words.includes(word));
}

export function decisionCheck(sourceText) {
  const confirmations = decisionClauses(sourceText);
  const fragments = clauses(sourceText);
  const proposals = fragments.filter(s => /보류하자고\s*제안|보류\s*(?:제안|요청)/.test(s));
  const pending = fragments.filter(s => /미정|미확정|정해지지 않/.test(s));
  return (text, {topic='',scope='',heading=false,detail=''}={}) => {
    let issue;
    if (!topic && /^(?:확대|변경|보류)/.test(text) && /(?:서비스|정책|확대|변경)$/.test(scope.trim()))
      topic=scope.trim();
    const continuation = /^(?:여부(?:가|는)?\s*)?(?:아직\s*)?(?:미정|미확정|검토 중|결정 전|정해지지 않|확인 필요)/.test(detail);
    if (/^(?:(?:이미|벌써)\s*)?(?:처리\s*완료|완료|됨|했|됐|되었)/.test(detail) && /(?:보류|승인|결정|확정)$/.test(text))
      text += ' ' + detail;

    for (const value of decisionClauses(text, topic, scope)) {
      const claim = (topic + ' ' + value).trim().replace(proposalLabel,'');
      for (const action of decisions) {
        if (!action.test(value)) continue;
        if (heading && /^(?:(?:담당자?|책임자)\s*[·/]\s*)?(?:결정|의결|승인|보류|확정)$/.test(value)) continue;
        if (continuation && /(?:결정|의결|승인|보류|확정)$/.test(value) &&
            !/이미|벌써|최종|완료|했|됐|확정 사항|(?:승인|보류|결정)\s*(?:확정|결정)/.test(value)) continue;
        if (action === decision && /제안|요청|검토/.test(scope) &&
            /(?:후|뒤|이후)\s+[^.·,]{1,16}\s결정$/.test(value) && !/이미|했|됐|최종|확정|완료/.test(value)) continue;
        if (action === decision && /(?:여부|지정|담당자|담당팀|담당부서|추후|검토 후)\s*결정$/.test(value)) continue;
        if (action === deferral && /보류합니다$/.test(value) && (/제안/.test(scope) || proposalLabel.test(value)) &&
            !/이미|부터|의결|결정|합의|에 따라/.test(value) &&
            proposals.some(s => sameSubject(s, claim, deferral))) continue;
        if (confirmations.some(s => action.test(s) && sameSubject(s, claim, action))) continue;
        if (action === deferral && /보류$/.test(value) && !/이미|결정|의결|최종|확정|완료|합의|에 따라/.test(value) &&
            (proposals.some(s=>sameSubject(s,claim,deferral)) ||
             pending.some(s=>subjects(claim,deferral).length && sameSubject(s,claim,deferral)))) {
          issue = 'review';
          continue;
        }
        return 'unsupported';
      }
    }
    return issue;
  };
}

export function projectionConflict(kind, text, labels, requireLabel = false) {
  const label = labels.filter(Boolean).join(' ');
  const values=splitCommas(text).filter(t=>/\d/.test(t));
  const local=values.length===1?values[0]:text;
  const claim = [label,local].join(' ').trim();
  const attained = /(?<!미)(?:달성|도달|기록)(?:\s*(?:완료|함|됐|되었|하였|한\s|한$|으로|및|후(?:\s|$))|\s*[.)]?$)/;
  if (achieved.test(claim) || attained.test(claim) || attained.test(label)) return true;
  if (labels.some(s=>/^(?:달성|도달|기록|실적|실측|실제|관측|actual|achieved)$/i.test(s?.trim()))) return true;
  if (/실제\s*달성률|달성률을\s*기록/.test(claim)) return true;
  if (/달성하지 못|도달하지 못|기록하지 못/.test(claim)) return false;
  if (observed.test(claim.replace(/(?:예상|예측|추정)\s*실적|실적이\s*아니라/g,''))) return true;
  if (kind === 'forecast') return target.test(claim);
  if (forecast.test(claim)) return true;
  if (target.test(claim) || /(?:되는지|지는지|여부|하는지)\s*(?:를\s*)?(?:확인|검토|점검)/.test(text)) return false;
  return requireLabel || /[률율]|건수|달성|\brate\b/i.test(claim);
}

export function neighboringStatus(before, after, bare, text) {
  const labels=[];
  if (!target.test(text) && !forecast.test(text) && (bare || /(?:목표치?|전망|예상|추정|예측|실적|실측|실제|관측|target|goal|forecast|actual|measured)\s*[:：]?$/i.test(before)))
    labels.push(before);
  if (bare || /^(?:달성|도달|기록|실적|실측|실제|관측|achieved|actual|measured)(?:\s*완료|했|함|됨|되었|됐|$)/i.test(after))
    labels.push(after);
  return labels.join(' ');
}

export function tableStatus(header, row, column) {
  if (!column || header===row) return '';
  const status = /^(?:상태|구분|성격|판정|분류|status|type)$/i;
  const value = /^(?:값|수치|내용|상세|측정값|지표값|value|description)$/i;
  const columns = header.map((_,i)=>i).slice(1);
  const labels = columns.filter(i=>status.test(header[i].trim()));
  if (labels.length!==1 || labels[0]===column) return '';
  if (header.length>3 && (!value.test(header[column].trim()) ||
      columns.filter(i=>value.test(header[i].trim())).length!==1)) return '';
  return row[labels[0]];
}

function* claims(slide) {
  for (const [key, value] of Object.entries(slide)) {
    if (key === 'items' || key === 'rows') {
      const table = key === 'rows';
      for (const [i, row] of value.entries()) {
        for (const [j, cell] of row.entries()) {
          yield {
            field:key+'['+i+']['+j+']', text:cell,
            topic:j ? row[0] : '', header:table && i ? value[0][j] : '',
            status:table ? tableStatus(value[0],row,j) : slide.kind==='metrics' && j===1 ? row[2] : '',
            heading:!j || (table && !i), detail:!j && (!table || i) ? row[1] : ''
          };
        }
      }
    } else if (typeof value === 'string' && key !== 'kind' && key !== 'source') {
      yield {field:key,text:value,topic:key==='value' ? slide.caption : '',heading:key==='label',
        status:key==='title' ? neighboringStatus(slide.label,'',false,value) : ''};
    }
  }
}

export function projectionKind(before, after, sentence) {
  // An achievement verb after the next number describes a different value.
  if (/^(?:에서|\s+to\b)/i.test(after) || achieved.test(after.split(/\d/,1)[0])) return;
  if (achieved.test(before.split(/(?:고|으며|지만)\s+|\band\b/i).at(-1))) return;
  if (target.test(before) || /^\s*(?:이상|이하)?\s*(?:목표|target\b|goal\b)/i.test(after) ||
      (/^(?:에서|\s*to\b)/i.test(before) && target.test(sentence))) return 'target';
  if (forecast.test(before) || /^\s*(?:(?:일\s*것)?(?:으)?로\s*)?(?:예상|전망|예측|추정)/.test(after)) return 'forecast';
}

function projections(source, numbers) {
  const kinds = new Map();
  for (const s of source) {
    const tokens = numbers(s);
    for (const [i, token] of tokens.entries()) {
      const previous = tokens[i - 1];
      const before = s.slice(previous ? previous.index + previous.raw.length : 0, token.index);
      const kind = projectionKind(before, token.after ?? '', s);
      kinds.set(token.key, kinds.has(token.key) && kinds.get(token.key)!==kind ? undefined : kind);
    }
  }
  return kinds;
}

export function evidenceCheck(sourceText, numbers) {
  const source = clauses(sourceText).filter(s => !unknown.test(s));
  const decision = decisionCheck(sourceText);
  const costs = source.filter(s => expense.test(s) && change.test(s));
  const projected = projections(source, numbers);
  return (slide, path, fail) => {
    for (const {field, text, topic, header, status, heading, detail} of claims(slide)) {
      const where = path + '.' + field;
      for (const value of clauses(text)) {
        if (unknown.test(value)) continue;
        const claim = (topic + ' ' + value).trim();
        if (expense.test(claim) && change.test(value) && !costs.some(s => sameSubject(s, claim, expense))) {
          fail(where, 'This cost change needs monetary evidence in the source. Check the measured resource.');
        }
        const labels = [header,topic,status];
        const metric = field === 'value' || Boolean(status || header);
        for (const token of numbers(value)) {
          const kind = projected.get(token.key);
          if (kind && projectionConflict(kind,value,labels,metric))
            fail(where, 'The source gives this value as a '+kind+'. Preserve the original qualifier.');
        }
      }
      const scope = [slide.label, topic, header, status].join(' ');
      if (decision(text, {topic,scope,heading,detail:detail || status}) === 'unsupported') {
        fail(where, 'This decision lacks confirmation in the source. Preserve proposal or pending status.');
      }
    }
  };
}
