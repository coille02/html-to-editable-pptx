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
const decisions = [
  /(?<!미)승인(?:\s*완료|했|됐|합|하고(?!자|\s*싶)|되었|$)|\bapproved\b/i,
  /확정(?:했|됐|합|하고|되었|$)|\b(?:confirmed|finalized)\b/i,
  /(?<!판단\s*)보류(?:했|됐|합|되었|$)|\b(?:postponed|deferred)\b/i,
];

function decisionClauses(text, topic = '', scope = '') {
  const boundary = /(?<=(?:승인|보류|확정)\s*완료)\s*(?:및|·)\s*|(?<=(?:미정|미확정)(?:이[고며나]|인 반면)|[했됐었았였쳤](?:고|는데|기에|지만|으[니며])|므로|만큼)\s+/;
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
        if (unknown.test(clause)) continue;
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

function* claims(slide) {
  for (const [key, value] of Object.entries(slide)) {
    if (key === 'items' || key === 'rows') {
      for (const [i, row] of value.entries()) {
        for (const [j, cell] of row.entries()) {
          const header = key === 'rows' && i ? value[0][j] : '';
          yield [`${key}[${i}][${j}]`, cell, j ? row[0] : '', header];
        }
      }
    } else if (typeof value === 'string' && key !== 'kind' && key !== 'source') {
      yield [key, value, key === 'value' ? slide.caption : '', ''];
    }
  }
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
      const baseline = /^(?:에서|\s+to\b)/i.test(after);
      const endpoint = /^(?:에서|\s*to\b)/i.test(before) && target.test(s);
      const isGoal = !baseline && !achieved.test(s) &&
        (target.test(before) || /^\s*(?:목표|target\b|goal\b)/i.test(after) || endpoint);
      (isGoal ? goals : other).add(token.key);
    }
  }
  for (const key of other) goals.delete(key);
  return goals;
}

export function evidenceCheck(sourceText, numbers) {
  const source = clauses(sourceText).filter(s => !unknown.test(s));
  const confirmations = decisionClauses(sourceText);
  const costs = source.filter(s => expense.test(s) && change.test(s));
  const goals = goalOnlyValues(source, numbers);
  return (slide, path, fail) => {
    for (const [field, text, topic, header] of claims(slide)) {
      const where = path + '.' + field;
      for (const value of clauses(text)) {
        if (unknown.test(value)) continue;
        const claim = (topic + ' ' + value).trim();
        if (expense.test(claim) && change.test(value) && !costs.some(s => sameSubject(s, claim, expense))) {
          fail(where, 'This cost change needs monetary evidence in the source. Check the measured resource.');
        }
        if ((achieved.test(value) || (observed.test(header + ' ' + claim) && !target.test(value))) &&
            numbers(value).some(n => goals.has(n.key))) {
          fail(where, 'The source gives this value as a target. Keep it separate from observed results.');
        }
      }
      const scope = [slide.label, topic, header].join(' ');
      for (const value of decisionClauses(text, slide.kind === 'actions' ? topic : '', scope)) {
        const claim = (topic + ' ' + value).trim();
        for (const action of decisions) {
          if (!action.test(value)) continue;
          if (!confirmations.some(s => action.test(s) && sameSubject(s, claim, action))) {
            fail(where, 'This decision lacks confirmation in the source. Preserve proposal or pending status.');
          }
        }
      }
    }
  };
}
