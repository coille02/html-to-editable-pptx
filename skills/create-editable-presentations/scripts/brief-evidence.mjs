const clauses = text => text.normalize('NFKC').split(/[!?。;\n]|[.,](?!\d)|하지만|\bbut\b/i).map(s => s.trim()).filter(Boolean);
const expense = /비용|지출|요금|\b(?:costs?|expenses?|spending|charges?)\b/i;
const change = /변동률|증가|감소|상승|하락|늘었|줄었|올랐|확대|축소|커졌|떨어졌|\b(?:rose|fell|declines?|declined|higher|lower|increases?|decreases?|increased|decreased|grew)\b/i;
const unknown = /여부|없[다었습음이]|않[았는음]|미정|미확정|불명|확인 필요|\b(?:unknown|unconfirmed|not|never|no|whether|might|could|without)\b/i;
const target = /목표|\b(?:target(?! group)|goal)\b/i;
const achieved = /달성했|기록했|도달했|\b(?:reached|achieved|recorded|met)\b/i;
const observed = /실적|측정|실제|실측|관측|\b(?:actual|observed|measured)\b/i;
const decisions = [
  /승인(?:했|됐|합|하고|되었|$)|\bapproved\b/i,
  /확정(?:했|됐|합|하고|되었|$)|\b(?:confirmed|finalized)\b/i,
  /보류(?:했|됐|합|되었|$)|\b(?:postponed|deferred)\b/i,
];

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
  const costs = source.filter(s => expense.test(s) && change.test(s));
  const goals = goalOnlyValues(source, numbers);
  return (slide, path, fail) => {
    for (const [field, text, topic, header] of claims(slide)) {
      for (const value of clauses(text)) {
        if (unknown.test(value)) continue;
        const where = path + '.' + field;
        const claim = (topic + ' ' + value).trim();
        if (expense.test(claim) && change.test(value) && !costs.some(s => sameSubject(s, claim, expense))) {
          fail(where, 'This cost change needs monetary evidence in the source. Check the measured resource.');
        }
        if ((achieved.test(value) || (observed.test(header + ' ' + claim) && !target.test(value))) &&
            numbers(value).some(n => goals.has(n.key))) {
          fail(where, 'The source gives this value as a target. Keep it separate from observed results.');
        }
        for (const action of decisions) {
          if (!action.test(value)) continue;
          if (!source.some(s => action.test(s) && sameSubject(s, claim, action))) {
            fail(where, 'This decision lacks confirmation in the source. Preserve proposal or pending status.');
          }
        }
      }
    }
  };
}
