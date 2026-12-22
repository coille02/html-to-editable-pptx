import {approvalText} from './claim-checks.mjs';

const sentences = text => text.normalize('NFKC').split(/[!?。;\n]|\.(?!\d)|하지만|\bbut\b/i);
const splitCommas = text => text.split(/,(?!\d)/).map(s => s.trim()).filter(Boolean);
const clauses = text => sentences(text).flatMap(splitCommas);
const expense = /비용|지출|요금|\b(?:costs?|expenses?|spending|charges?)\b/i;
const change = /변동률|증가|감소|상승|하락|늘었|줄었|올랐|확대|축소|커졌|떨어졌|\b(?:rose|fell|declines?|declined|higher|lower|increases?|decreases?|increased|decreased|grew)\b/i;
const unknown = /여부|없[다었습음이]|않[았는음]|미정|미확정|불명|확인 필요|\b(?:unknown|unconfirmed|not|never|no|whether|might|could|without)\b/i;
const target = /목표|\b(?:target(?! group)|goal)\b/i;
const achieved = /달성했|기록했|도달했|\b(?:reached|achieved|recorded|met)\b/i;
const observed = /실적|측정|실제|실측|관측|\b(?:actual|observed|measured)\b/i;
const decision = /(?<!의사\s*|미)(?:결정|의결)(?:(?:이|은|을)?\s*(?:완료|됐|했|됨|함|합|한다|하고(?!자|\s*싶)|되었|하였|났다|입니다|이다|으로\s*(?:끝|마무리|종료|확정))|$)|하기로\s*(?:했|함|합|하였)|\bdecided\b/i;
const deferral = /(?<!(?:판단|결론|단정|평가)\s*)보류(?:했|됐|합|되었|$)|\b(?:postponed|deferred)\b/i;
const decisions = [
  /(?<!미)승인(?:\s*완료|했|됐|합|하고(?!자|\s*싶)|되었|$)|\bapproved\b/i,
  /(?<!미)확정(?:했|됐|됨|합|하고|되었|$)|\b(?:confirmed|finalized)\b/i,
  deferral, decision,
];

function decisionClauses(text, topic = '', scope = '') {
  const boundary = /(?<=결정하고)\s+|(?<=(?:승인|보류|확정|결정)\s*완료|결정(?:했다|됐다)?)\s*(?:및|·)\s*|(?<=(?:미정|미확정)(?:이[고며나]|인 반면)|[했됐었았였쳤](?:고|는데|기에|지만|으[니며])|므로|만큼)\s+/;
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
        if (unknown.test(clause) && !/여부[를는]?\s*(?:결정|의결)(?:했|됐|하였|되었)/.test(clause)) continue;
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
  return !words.length || subjects(source, action).some(word => words.includes(word));
}

export function unsupportedDecision(sourceText) {
  const confirmations = decisionClauses(sourceText);
  const proposals = clauses(sourceText).filter(s => /보류하자고\s*제안|보류\s*(?:제안|요청)/.test(s));
  return (text, topic = '', scope = '', heading = false) => {
    for (const value of decisionClauses(text, topic, scope)) {
      const claim = (topic + ' ' + value).trim();
      for (const action of decisions) {
        if (!action.test(value)) continue;
        if (heading && /^(?:결정|의결|승인|보류|확정)$/.test(value)) continue;
        if (action === decision && /(?:여부|지정|담당자|담당팀|담당부서|추후|검토 후)\s*결정$/.test(value)) continue;
        if (action === deferral && /보류합니다$/.test(value) && /제안/.test(scope) &&
            !/이미|부터|의결|결정|합의|에 따라/.test(value) &&
            proposals.some(s => sameSubject(s, claim, /보류/))) continue;
        if (!confirmations.some(s => action.test(s) && sameSubject(s, claim, action))) return true;
      }
    }
    return false;
  };
}

export function targetAsResult(text, labels, requireLabel = false) {
  const label = labels.filter(Boolean).join(' ');
  const values=splitCommas(text).filter(t=>/\d/.test(t));
  const local=values.length===1?values[0]:text;
  const claim = [label,local].join(' ').trim();
  const attained = /(?<!미)(?:달성|도달|기록)(?:\s*(?:완료|함|됐|되었|하였|한\s|한$|으로|및|후(?:\s|$))|\s*[.)]?$)/;
  if (achieved.test(claim) || attained.test(claim) || attained.test(label)) return true;
  if (labels.some(s=>/^(?:달성|도달|기록|실적|실측|실제|관측|actual|achieved)$/i.test(s?.trim()))) return true;
  if (/실제\s*달성률|달성률을\s*기록/.test(claim)) return true;
  if (target.test(claim) || /(?:되는지|지는지|여부|하는지)\s*(?:를\s*)?(?:확인|검토|점검)/.test(text)) return false;
  return requireLabel || observed.test(claim) || /[률율]|건수|달성|\brate\b/i.test(claim);
}

function* claims(slide) {
  for (const [key, value] of Object.entries(slide)) {
    if (key === 'items' || key === 'rows') {
      for (const [i, row] of value.entries()) {
        for (const [j, cell] of row.entries()) {
          const header = key === 'rows' && i ? value[0][j] : '';
          yield [`${key}[${i}][${j}]`, cell, j ? row[0] : '', header,
            slide.kind === 'metrics' && j === 1 ? row[2] : '', !j || (key === 'rows' && !i)];
        }
      }
    } else if (typeof value === 'string' && key !== 'kind' && key !== 'source') {
      yield [key, value, key === 'value' ? slide.caption : '', ''];
    }
  }
}

export function goalToken(before, after, sentence) {
  if (/^(?:에서|\s+to\b)/i.test(after) || achieved.test(sentence)) return false;
  return target.test(before) || /^\s*(?:이상|이하)?\s*(?:목표|target\b|goal\b)/i.test(after) ||
    (/^(?:에서|\s*to\b)/i.test(before) && target.test(sentence));
}

function goalOnlyValues(source, numbers) {
  const goals = new Set();
  const other = new Set();
  for (const s of source) {
    const tokens = numbers(s);
    for (const [i, token] of tokens.entries()) {
      const previous = tokens[i - 1];
      const before = s.slice(previous ? previous.index + previous.raw.length : 0, token.index);
      const after = token.after ?? '';
      const isGoal = goalToken(before,after,s);
      (isGoal ? goals : other).add(token.key);
    }
  }
  for (const key of other) goals.delete(key);
  return goals;
}

export function evidenceCheck(sourceText, numbers) {
  const source = clauses(sourceText).filter(s => !unknown.test(s));
  const unconfirmed = unsupportedDecision(sourceText);
  const costs = source.filter(s => expense.test(s) && change.test(s));
  const goals = goalOnlyValues(source, numbers);
  return (slide, path, fail) => {
    for (const [field, text, topic, header, detail, heading] of claims(slide)) {
      const where = path + '.' + field;
      for (const value of clauses(text)) {
        if (unknown.test(value)) continue;
        const claim = (topic + ' ' + value).trim();
        if (expense.test(claim) && change.test(value) && !costs.some(s => sameSubject(s, claim, expense))) {
          fail(where, 'This cost change needs monetary evidence in the source. Check the measured resource.');
        }
        const labels = [header,topic,detail];
        const metric = field === 'value' || Boolean(detail || header);
        if (goals.size && numbers(value).some(n => goals.has(n.key)) &&
            targetAsResult(value,labels,metric)) {
          fail(where, 'The source gives this value as a target. Keep it separate from observed results.');
        }
      }
      const scope = [slide.label, topic, header].join(' ');
      if (unconfirmed(text, topic, scope, heading || field === 'label')) {
        fail(where, 'This decision lacks confirmation in the source. Preserve proposal or pending status.');
      }
    }
  };
}
