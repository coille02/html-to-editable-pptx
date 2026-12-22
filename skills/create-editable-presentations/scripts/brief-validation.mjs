import { claimChecks, literalKey, literalToken } from './claim-checks.mjs';
import { monthlyGrounding, expandRates, rateContext } from './grounding.mjs';
import { evidenceCheck } from './brief-evidence.mjs';

const fields = {
  cover: [],
  lead: ['body', 'value', 'caption'],
  metrics: ['note', 'items'],
  steps: ['note', 'items'],
  architecture: ['note', 'items'],
  actions: ['note', 'items'],
  table: ['note', 'rows'],
};
const limits = {
  metrics: [2, 3, 3], // min rows, max rows, columns
  steps: [3, 3, 3],
  architecture: [3, 3, 2],
  actions: [2, 4, 2],
  table: [3, 6], // first row determines the column count
};
const placeholder = /\b(?:TODO|TBD|TBC|XXX|placeholder|lorem ipsum)\b|\{\{.+?\}\}|\[(?:insert|enter)\b.*?\]|(?:제목|내용|텍스트|수치)(?:을|를)?\s*입력(?:하세요)?$|^(?:\.{3,}|…+)$/i;

// Compare whole quantities, so 3% cannot be grounded by 13% or 3%p.
// A range is a single claim. A year paired with a quarter is a single period.
const quarter = String.raw`(?:Q\d+\s+\d{4}|\d{4}\s*(?:Q\d+|년\s*[1-4]\s*분기)|Q\d+)`;
const percentile = String.raw`[pP]\d+(?:\.\d+)?(?![\d%])`;
// Anchor both endpoints together. Korean may omit the repeated month
// (9월 1일~14일), but the days must still belong to the reported month.
const startDate = String.raw`(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일`;
const endDate = String.raw`(?:(\d{4})\s*년\s*)?(?:(\d{1,2})\s*월\s*)?(\d{1,2})\s*일(?:까지)?`;
const periodJoin = String.raw`\s*(?:부터|[~–—-])\s*`;
const datePeriod = String.raw`${startDate}(?:${periodJoin}${endDate})?`;
const monthEnd = String.raw`(?:(?<endYear>\d{4})\s*년\s*)?(?<endMonth>\d{1,2})\s*월(?:\s*(?<endDay>\d{1,2})\s*일)?(?:까지)?`;
const monthPeriod = String.raw`(?<year>\d{4})\s*년\s*(?<month>\d{1,2})\s*월(?:${periodJoin}${monthEnd})?`;
const isoDate = String.raw`\d{4}-\d{2}-\d{2}(?!\d)`;
const isoPeriod = String.raw`(?<iso>${isoDate})(?:${periodJoin}(?<isoEnd>${isoDate})(?:까지)?)?`;
const amount = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
const currencyCode = String.raw`(?:USD|KRW|EUR|GBP|JPY)`;
const currency = String.raw`(?:\p{Sc}|${currencyCode})`;
const denomination = String.raw`(?:원|달러|유로|엔|${currencyCode}(?![a-zA-Z]))`;
const countedUnit = String.raw`(?:${denomination}|건|명|대|개)`;
// Keep each group and the final unit in amounts like 2억 5백만 원.
const scale = String.raw`(?:[십백천](?:\s*[만억조])?|[만억조])`;
const scaledUnit = String.raw`${scale}(?:\s*${amount}\s*${scale})*(?:\s*(?:${amount}\s*)?${countedUnit})?`;
const koreanUnit = String.raw`가지(?!고)|개월|분기|시간|${scaledUnit}|${countedUnit}|년|월|일|주|분|초|회|배|곳`;
const englishUnit = String.raw`(?:percentage\s+points?|percent|pp|(?:thousand|million|billion|trillion)(?:\s+${denomination})?|days?|weeks?|months?|years?|hours?|minutes?|seconds?|slides?|[KMGT]i?B(?:/s)?|[KMGT]?bps|ms|s|h|${currencyCode})(?![a-zA-Z])`;
const percentage = String.raw`(?:%[pP]|(?:%|퍼센트)(?:\s*포인트)?)`;
const unit = String.raw`(?:\s*(?:${percentage}|${koreanUnit}|${englishUnit})|-${englishUnit}|[a-zA-Z]+)?`;
const quantity = String.raw`(?:[+\-]\s*)?(?:${currency}\s*[+\-]?\s*)?${amount}${unit}`;
const boundedQuantity = String.raw`(?:(?:[<>]=?|[≤≥])\s*)?${quantity}(?:\s*[~–—-]\s*${quantity})?(?:\s*(?:이하|이상|초과|미만))?`;
const numericToken = new RegExp([datePeriod, monthPeriod, isoPeriod, quarter, percentile, literalToken, boundedQuantity].join('|'), 'gu');

const bounds = { '<=': '이하', '≤': '이하', '>=': '이상', '≥': '이상', '<': '미만', '>': '초과' };

function numbers(text) {
  return Array.from(text.normalize('NFKC').replaceAll('−', '-').matchAll(numericToken), (match) => {
    const [raw, year, month, day, endYear, endMonth, endDay] = match;
    if (month) {
      const start = [year, Number(month), Number(day)].join('/');
      const end = endDay ? [endYear ?? year, Number(endMonth ?? month), Number(endDay)].join('/') : '';
      return { raw, key: 'date:' + start + '~' + end };
    }
    const period = match.groups;
    if (period.month) {
      const start = [period.year, Number(period.month)].join('/');
      const end = period.endMonth ? [period.endYear ?? period.year, Number(period.endMonth)].join('/') : '';
      const day = period.endDay ? '/' + Number(period.endDay) : '';
      return { raw, key: 'month:' + start + '~' + end + day };
    }
    if (period.iso) return { raw, key: 'iso:' + period.iso + '~' + (period.isoEnd ?? '') };
    const key = literalKey(raw).replace(/[\s,]/g, '').replace(/[–—]|(?<=\d)-(?=\d)/g, '~').replace(/^P/, 'p')
      .replaceAll('퍼센트', '%').replace(/%(?:포인트|P)/g, '%p')
      .replace(/^([<>]=?|[≤≥])(.+)$/, (_, sign, value) => value + bounds[sign]);
    const end = match.index + raw.length;
    return { raw, key, index: match.index, line: match.input, after: match.input.slice(end, end + 32) };
  });
}

function fail(path, message) {
  throw Object.assign(new Error(`${path}: ${message}`), { briefField: path });
}

function checkKeys(value, path, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'provide a JSON object.');
  for (const key of Object.keys(value)) {
    if (!required.includes(key) && !optional.includes(key)) throw new Error(`${path}.${key}: remove this unknown field.`);
  }
  for (const key of required) {
    if (!Object.hasOwn(value, key)) fail(`${path}.${key}`, 'add this required field.');
  }
}

// Match the change itself ("fell by 20%"), not the endpoint ("fell to 20%").
const koreanChange = /^(?:이|가|을|를|만큼)?\s*(?:(?:크게|대폭|소폭|급격히|다소|약간|꾸준히|빠르게|눈에\s*띄게)\s*)?(?:(?<decline>하락|감소|단축|축소|줄었|줄어|줄고|줄였|낮아|떨어[졌져지])|상승|증가|확대|늘었|늘어|늘고|높아|올랐|커[졌져지])(?!(?:하|되|들)?지\s*(?:않|못))/;
const decline = String.raw`fall(?:s|en|ing)?|fell|(?:decreas|declin|reduc)(?:e[sd]?|ing)|drop(?:s|ped|ping)?|reduction|shrank|shrunk|shrink(?:s|ing)?`;
const rise = String.raw`rises?|rose|risen|rising|increas(?:e[sd]?|ing)|grow(?:s|n|ing)?|grew|growth(?!\s+rate\b)|(?:climb|gain)(?:s|ed|ing)?`;
const changeBefore = new RegExp(String.raw`\b(?:(?<decline>${decline}|down)|${rise}|up)(?:\s+(?:by|of))?\s+$`, 'i');
// "5% increase from last year" names the change. In "5% rose by 2%" only 2% does.
const changeAfter = /^\s+(?:(?<decline>fall|decrease|decline|drop|reduction|lower(?!\s+bound\b))|rise|increase|growth(?!\s+rate\b)|gain|higher)\b/i;
const verbAfter = new RegExp(String.raw`^\s+(?:(?<decline>${decline})|${rise})\b(?!\s+(?:[a-z]+ly\s+)?(?:by|from)\b)(?:\s+(?:[a-z]+ly\s+)?to\b)?`, 'i');

function changeKey({ key, line, index, after }) {
  const before = line?.slice(Math.max(0, index - 32), index);
  const prefixVerb = changeBefore.exec(before);
  const direction = koreanChange.exec(after) ?? prefixVerb ?? changeAfter.exec(after) ?? verbAfter.exec(after);
  if (!direction) return key;
  const prefix = prefixVerb ? before.slice(0, prefixVerb.index) : before;
  if (/\b(?:not|never|no|[a-z]+n't)\s*$/i.test(prefix) ||
      /^(?:\s+\w+)?\s+(?:is|was|were|did|has)\s+not\b/i.test(after)) return key;
  // In "-5% growth" and "-5% rose to -3%" the sign belongs to the level.
  if (/^[+-]/.test(key) && /\b(?:growth|to)\b/i.test(direction[0])) return key;
  const sign = direction.groups.decline ? '-' : '+';
  if (/^[+-]/.test(key)) return key[0] === sign ? key : null;
  return sign + key;
}

const targetLabel = /(?:목표(?:치)?|\b(?:goal|target))\s*(?:는|은|로|:|is|of)?\s*$/i;
function namesTarget({ line, index, after }) {
  return targetLabel.test(line.slice(0, index)) || /^\s*(?:목표|\btarget\b)/i.test(after);
}

function shortenedTargets(brief, sourceText) {
  const result = new Map();
  const caps = new Set(sourceText.split(/\r\n?|\n/).flatMap(numbers).filter(t => /^\d+(?:\.\d+)?%이하$/.test(t.key) && namesTarget(t))
    .map(t => t.key.slice(0, -2)));
  if (!caps.size) return result;
  for (const [i, slide] of brief.slides.entries()) {
    const visit = (field, text, label = '') => {
      if (typeof text !== 'string') return;
      for (const t of numbers(text)) {
        if (!caps.has(t.key)) continue;
        if (!namesTarget(t) && !(typeof label === 'string' && targetLabel.test(label) && text.trim() === t.raw)) continue;
        if (/실적|실제|성과|달성|기록|관측|측정|\b(?:actual|reached|achieved|measured)\b/i.test(text)) continue;
        result.set('slide ' + (i + 1) + '.' + field, t);
      }
    };
    for (const [field, value] of Object.entries(slide ?? {})) {
      if (!Array.isArray(value)) visit(field, value, field === 'value' ? slide.caption : '');
      else for (const [r, row] of value.entries()) {
        if (!Array.isArray(row)) continue;
        for (const [c, cell] of row.entries()) {
          const label = field === 'rows' && r ? value[0]?.[c] : c ? row[0] : '';
          visit(field + '[' + r + '][' + c + ']', cell, label);
        }
      }
    }
  }
  return result;
}

function reportingQuarters(allowed, sourceText) {
  const source = sourceText.normalize('NFKC');
  const years = new Set(source.match(/(?<!\d)\d{4}(?!\d|\s*(?:명|건|개|[만억조]?원|회|대|%))/g));
  if (years.size !== 1) return;
  const [year] = years;
  const dated = [1, 2, 3, 4].filter(n => allowed.has(year + '년' + n + '분기'));
  if (!dated.length) return;
  for (let n = 1; n <= 4; n++) {
    const key = n + '분기';
    const qualified = year + '년' + key;
    const references = allowed.get(key);
    if (references && !allowed.has(qualified) &&
      references.every(t => !/(?:전년도?|작년|지난\s*해|내년|다음\s*해|이듬해|재작년|익년)(?:의|\s*동기(?:인|의)?)?\s*$/.test(t.line.slice(0, t.index)))) {
      allowed.set(qualified, references);
    }
  }
  const plan = /(?<!다)다음\s*분기(?=$|[\s.,:·]|에|부터|의|는)/.exec(source);
  if (dated.length !== 1 || !plan || /Q[1-4]\b|제\s*[1-4]\s*분기/i.test(source)) return;
  const [current] = dated;
  const reports = [...source.slice(0, plan.index).matchAll(/(?:(\d{4})\s*년\s*)?([1-4])\s*분기\s+(?:[가-힣]+\s+){0,2}(?:보고|현황|실적)(?![^.!?。\n]*제외)/g)];
  if (!reports.some(m => m[1] === year) || reports.some(m => Number(m[2]) !== current)) return;
  const next = (current % 4 + 1) + '분기';
  const keys = new Set([next, (current === 4 ? Number(year) + 1 : year) + '년' + next]);
  return { keys, source: source.slice(plan.index) };
}

function quarterReview({ line, index, raw }, source) {
  if (!/(?:^|[.!?。])\s*$/.test(line.slice(0, index))) return false;
  const topic = line.slice(index + raw.length).trim().replace(/[.。]$/, '');
  if (/^(?:[·:]\s*)?검토(?:\s*(?:안건|사항|과제))?$/.test(topic)) return true;
  const plan = /^([가-힣]+(?:\s+(?!안내\s)[가-힣]+)?)\s+(?:안내\s+)?방안(?:을)?\s+검토(?:해\s*주세요)?$/.exec(topic);
  if (plan) return source.includes('방안') && plan[1].split(/\s+/).every(word => source.includes(word));
  const goal = /^(?:(?:([가-힣]+)\s+)?목표치?|(시행) 여부)(?:는|도|가)?\s*(?:아직\s*)?/.exec(topic);
  if (!goal || (goal[1] && !source.includes(goal[1] + ' 목표'))) return false;
  const pending = /^(?:미정|미확정)(?:입니다)?$|^(?:정하지|정해지지|확정되지)\s*않았(?:다|습니다)$/;
  if (!pending.test(topic.slice(goal[0].length))) return false;
  return goal[2] ? /시행(?:이|은| 여부는)?\s*(?:아직\s*)?(?:확정되지 않았|미정|미확정)/.test(source)
    : /목표치?(?:는|도|가)?\s*(?:아직\s*)?(?:정하지 않았|정해지지 않았|미정|미확정)/.test(source);
}

const verbTo = new RegExp(String.raw`^(?:(?<decline>${decline})|${rise})(?:\s+[a-z]+ly)?\s+to$`, 'i');
function koreanEndpoint(after) {
  if (/^\s*(?:으)?로/.test(after)) return koreanChange.exec(after.replace(/^\s*(?:으)?로/, ''));
}

const level = new RegExp(String.raw`^([+-]?)(${currency})?([+-]?\d+(?:\.\d+)?)([^\d~]*)$`, 'u');
function numericLevel(key) {
  const match = level.exec(key);
  if (!match) return;
  const [, sign, denomination = '', amount, suffix] = match;
  return { value: Number(sign + amount), unit: denomination + suffix };
}

function checkTransition(a, b, path, allowed) {
  if (!b.line) return;
  const endpoint = koreanEndpoint(b.after);
  const beforeValue = b.line.slice(Math.max(0,b.index-48),b.index);
  const claim = endpoint ?? koreanChange.exec(b.after) ??
    (/\bto\s*$/i.test(beforeValue) && changeBefore.exec(beforeValue.replace(/(?:[a-z]+ly\s+)?to\s*$/i, '')));
  if (claim) {
    const evidence = allowed.get(b.key);
    if (evidence?.length && evidence.every(o=>o.endpoint && o.endpoint !== (claim.groups.decline ? -1 : 1)))
      fail(path, 'the direction of change contradicts the source endpoint.');
  }
  const between = a?.line ? a.line.slice(a.index + a.raw.length, b.index).trim() : '';
  if (endpoint && between !== '에서') {
    const sources = allowed.get(b.key);
    if (sources?.every(t => {
      const original = koreanEndpoint(t.after);
      return original && Boolean(original.groups.decline) !== Boolean(endpoint.groups.decline);
    })) fail(path, 'the direction of change contradicts the source endpoint.');
  }
  if (!a?.line) return;
  const before = a.line.slice(0, a.index);
  let direction, reversed = false;
  if (/^from$/i.test(between) && /\bto\s*$/i.test(before)) {
    direction = changeBefore.exec(before.replace(/(?:[a-z]+ly\s+)?to\s*$/i, ''));
    if (!direction) return;
    reversed = true;
  } else if (between === '에서' && /^\s*(?:으)?로/.test(b.after)) {
    direction = endpoint;
  } else if (/^to$/i.test(between) && /\bfrom\s*$/i.test(before)) {
    direction = changeBefore.exec(before.replace(/(?:[a-z]+ly\s+)?from\s*$/i, ''));
  } else if (/^(?:→|->)$/.test(between)) {
    direction = koreanChange.exec(b.after);
  } else {
    direction = verbTo.exec(between);
    if (!direction) return;
  }

  if (reversed) [a,b] = [b,a];
  const start = numericLevel(a.key);
  const end = numericLevel(b.key);
  if (!start || !end || start.unit !== end.unit) return;
  const delta = end.value - start.value;
  if (direction && (!delta || Boolean(direction.groups.decline) !== (delta < 0))) {
    fail(path, 'the direction of change contradicts the two stated values.');
  }
  const stated = (from, to) => allowed.get(from)?.some(t => t.next?.key === to && explicitTransition(t, t.next));
  if (stated(b.key, a.key) && !stated(a.key, b.key)) fail(path, 'the source transition is reversed.');
}

function changeInHeading(a, b, changes) {
  if (!changes || !b?.line || !a.line) return changeKey(a);
  const between = a.line.slice(a.index + a.raw.length, b.index);
  if (/^\s*,\s*(?:[가-힣]+(?:\s+[가-힣]+){0,2})?\s*$/.test(between) &&
      koreanChange.test(b.after) && changes.has(changeKey(b))) {
    return changeKey({ ...a, after: b.after });
  }
  return changeKey(a);
}

function checkText(value, path, evidence, changes, context = '', detail = '') {
  if (typeof value !== 'string' || !value.trim()) fail(path, 'supply non-empty text.');
  if (placeholder.test(value.trim())) fail(path, 'replace placeholder text with supported content.');
  if (evidence) {
    const { allowed, shortened, nextQuarter, monthly } = evidence;
    const reject = message=>fail(path,message);
    const issue = evidence.claims.check(value,context,detail);
    if (issue) reject(issue);
    const expanded = monthly ? monthly.expand(value,context,reject) : expandRates(value);
    evidence.screen.push(expanded);
    if (context) evidence.screen.push(context+' '+expanded);
    const tokens = numbers(expanded);
    for (const [i, token] of tokens.entries()) {
      const { raw, key } = token;
      checkTransition(tokens[i - 1], token, path, allowed);
      if (shortened.get(path)?.index === token.index && token.index !== undefined) continue;
      if (nextQuarter?.keys.has(key) && quarterReview(token, nextQuarter.source)) continue;
      const directed = changeInHeading(token, tokens[i + 1], changes);
      if (monthly?.check(token,directed,context,reject)) continue;
      if (/^\+\d/.test(key) && directed === key && allowed.get(key.slice(1))?.some(o =>
        changeKey(o) === key && !/\bto\b/i.test(verbAfter.exec(o.after)?.[0]))) continue;
      if (changes?.has(directed)) continue;
      const observations = allowed.get(key);
      if (observations) {
        if (directed === null) fail(path, `"${raw}" has a sign that contradicts the direction of change.`);
        if (directed === key || observations.some(o => {
          const original = changeKey(o);
          return original === key || original === directed;
        })) continue;
        fail(path, `"${raw}" contradicts the direction of change in the source.`);
      }
      fail(path, `"${raw}" is absent from the source. Copy the original number, sign and unit or remove it.`);
    }
  }
}

function checkRows(rows, kind, path, evidence) {
  if (kind !== 'actions' && evidence?.nextQuarter) evidence = { ...evidence, nextQuarter: undefined };
  const [min, max, fixedColumns] = limits[kind];
  if (!Array.isArray(rows) || rows.length < min || rows.length > max) {
    fail(path, `supply ${min === max ? min : `${min}–${max}`} rows${kind === 'table' ? ' including the header' : ''}.`);
  }
  const columns = fixedColumns ?? rows[0]?.length;
  if (!fixedColumns && (!Array.isArray(rows[0]) || columns < 2 || columns > 5)) {
    fail(path + '[0]', 'supply a header with 2–5 columns.');
  }
  for (const [i, row] of rows.entries()) {
    if (!Array.isArray(row) || row.length !== columns) fail(`${path}[${i}]`, `supply exactly ${columns} cells.`);
    for (const [j, cell] of row.entries()) {
      const context = kind === 'table' ? (i && j ? row[0]+' '+rows[0][j] : '') :
        j ? row[0]+(kind==='metrics' && j===1 && typeof row[2] === 'string' ? ' '+row[2] : '') : '';
      checkText(cell, `${path}[${i}][${j}]`, evidence, undefined, context, j===0 ? row[1] : '');
    }
  }
}

// Only compute a change when the author explicitly identifies matched,
// chronological observations. Never infer comparability from digits alone.
const observation = /^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,6}))?)\s*(%|명|개|건|회|초|분|시간|원|ms|s|h|MB|GB|TB)?$/;
// A target may qualify a measure ("목표 인원"). Attainment and accuracy
// measure observed performance against a target or forecast.
const projectedKorean = /(?:목표(?!\s*달성\s*(?:인원|자\s*수))|예상|전망|계획|추정)(?!(?:치|안)?\s*(?:대비|달성률|달성도|이행률|정확도))/;
const projectedEnglish = /\b(?:target|goal|forecast(?:s|ed)?|projected|projections?|plan|planned|estimate[sd]?)\b(?!\s+(?:attainment|achievement|completion|accuracy|errors?)\b)/i;

export function projectedColumn(value) {
  // Strip only the name, so "Plan B forecast" still contains a projection.
  const header = value.normalize('NFKC').replace(/\b(?:plan\s+[a-z]|target\s+group)\b/gi, ' ');
  return projectedKorean.test(header) || projectedEnglish.test(header);
}

function explicitTransition(a, b, earlier, later) {
  if (a.line !== b.line || a.index >= b.index) return false;
  const between = a.line.slice(a.index + a.raw.length, b.index).trim();
  const before = a.line.slice(0, a.index).split(/[.!?。]/).at(-1);
  const paired = between === '에서' && /^(?:으)?로/.test(b.after.trim());
  const fromTo = /^to$/i.test(between) && /\bfrom\s*$/i.test(before) &&
    !/\b(?:(?:rang|fluctuat)(?:e[ds]?|ing)|var(?:y|ies|ied|ying))\s+from\s*$/i.test(before);
  const sentences = /\bbefore\s*:\s*$/i.test(before) && /^([a-z]+)?\s*\.\s*after\s*:\s*$/i.exec(between);
  const sameMeasure = sentences && (!sentences[1] || sentences[1].toLowerCase() === b.after.trim().toLowerCase().match(/^[a-z]+/)?.[0]);
  const beforeAfter = /(?:^|\s)(?:기존|이전|before|(?:변경|도입|전환|시범)\s*전)(?:은|는|에는?)?\s*:?\s*$/i.test(before) &&
    /^(?:[,;·→]|에서)?\s*(?:이후|after|(?:변경|도입|전환|시범)\s*후)(?:은|는|에는?)?\s*:?$/i.test(between);
  const labelled = earlier !== later && before.includes(earlier) && between.includes(later) &&
    !/[.!?。]/.test(between) && !before.includes(later) && !between.includes(earlier);
  return paired || fromTo || verbTo.test(between) || sameMeasure || beforeAfter || labelled || /^(?:→|->)$/.test(between);
}

// Repeating a peak does not cancel an explicit transition. If both
// directions occur, the numbers alone cannot establish the row's order.
function checkSourceOrder(rows, allowed, path) {
  const labels = rows[0].map(s => s.normalize('NFKC').trim());
  const inferredYear = labels.slice(1).some(label => {
    const key = label.replace(/\s/g, '');
    return /^\d{4}년[1-4]분기$/.test(key) && allowed.get(key)?.[0].key !== key;
  });
  const [, earlier, later] = inferredYear ? labels.map(s => s.replace(/^\d{4}년\s*/, '')) : labels;
  const laterLabel = numbers(later);
  function stated(from, to) {
    const starts = allowed.get(from);
    const ends = allowed.get(to);
    if (starts.length === 1 && ends.length === 1) {
      return explicitTransition(starts[0], ends[0], earlier, later);
    }
    return starts.some(a => {
      // In "Q1: 100, Q2: 120", Q2 is also a numeric token. Skip only
      // the later header's tokens, never intervening observations.
      let b = a.next;
      if (b?.key !== to) {
        for (const token of laterLabel) {
          if (b?.key !== token.key) return false;
          b = b.next;
        }
      }
      return b?.key === to && explicitTransition(a, b, earlier, later);
    });
  }
  for (const [index, row] of rows.entries()) {
    if (!index || row[1] === row[2]) continue;
    const start = numbers(comparisonRate(row[1]) ?? row[1])[0].key;
    const end = numbers(comparisonRate(row[2]) ?? row[2])[0].key;
    if (!allowed.has(start) || !allowed.has(end)) continue;
    if (stated(end, start) && !stated(start, end)) {
      fail(`${path}[${index}]`, 'earlier and later values appear reversed in this row. Check the source.');
    }
  }
}

function comparisonRate(cell) {
  const m = /^(\d{1,15})\s*(?:건\s*)?\/\s*(\d{1,15})\s*건\s*\(\s*(\d+(?:\.\d{1,6})?)\s*%\s*\)$/.exec(cell.trim());
  if (!m || !Number(m[2]) || BigInt(m[1])>BigInt(m[2])) return;
  const precision = m[3].split('.')[1]?.length ?? 0;
  const scaled = BigInt(m[3].replace('.',''));
  if (BigInt(m[1])*100n*10n**BigInt(precision) === BigInt(m[2])*scaled) return m[3]+'%';
}

export function compareRows(rows, lang, path = 'table') {
  if (rows[0].length !== 3 || rows.length > 4) {
    fail(path, 'use metric, earlier, later and 2–3 data rows for compare, or omit compare.');
  }
  if (rows[0].slice(1).some(projectedColumn)) {
    fail(path + '[0]', 'compare needs observed results. Keep the target or estimate visible and omit compare.');
  }
  const out = [[...rows[0], lang === 'ko' ? '변화 (계산)' : 'Change (calculated)']];
  for (const [index, row] of rows.entries()) {
    if (!index) continue;
    const left = comparisonRate(row[1]), right = comparisonRate(row[2]);
    if (!!left !== !!right) fail(path+'['+index+']','Use matched counts and rates for both comparison periods.');
    const a = observation.exec(left ?? row[1].trim());
    const b = observation.exec(right ?? row[2].trim());
    if (!a || !b || a[3] !== b[3]) {
      fail(path + '[' + index + ']', 'compare needs two nonnegative numeric observations in the same supported unit. Otherwise omit compare.');
    }
    // Scale decimals to integers for exact percentage-point differences.
    const digits = Math.max(a[2]?.length ?? 0, b[2]?.length ?? 0);
    const integer = (m) => BigInt(m[1].replace(/[,.]/g, '')) * 10n ** BigInt(digits - (m[2]?.length ?? 0));
    const start = integer(a);
    const delta = integer(b) - start;
    const sign = delta > 0n ? '+' : delta < 0n ? '−' : '';
    const magnitude = delta < 0n ? -delta : delta;
    const raw = String(magnitude).padStart(digits + 1, '0');
    const numeral = digits ? (raw.slice(0, -digits) + '.' + raw.slice(-digits)).replace(/\.?0+$/, '') : raw;
    const unit = a[3] ?? '';
    let change = sign + numeral + (unit === '%' ? (lang === 'ko' ? '%p' : ' pp') : unit);
    if (unit !== '%' && start && delta) {
      // Round half up to one decimal. Never show a real change as zero.
      const tenths = (magnitude * 2000n + start) / (2n * start);
      if (tenths) change += ' (' + sign + String(tenths / 10n) + (tenths % 10n ? '.' + String(tenths % 10n) : '') + '%)';
    }
    out.push([...row, change]);
  }
  return out;
}

// Review prompts are deliberately advisory. A proposal can coexist with
// an approved action and a repeated number can be essential to the headline.
export function longHeading(slide, lang='ko') {
  if (slide.kind==='cover') return false;
  const title=slide.title.normalize('NFC').trim();
  return lang==='ko' ? [...title.replace(/\s/gu,'')].length>14 : title.split(/\s+/u).length>6;
}

export function repeatedLabel(slide) {
  return slide.kind!=='cover' && slide.kind!=='lead' && slide.label?.trim()===slide.title.trim();
}

export function copyBudget(slide, lang='ko', rendered) {
  const rows=slide.compare && slide.kind==='table' ? compareRows(slide.rows,lang) : slide.rows;
  const fields=[repeatedLabel(slide) ? null : slide.label,slide.title,slide.body,slide.value,slide.caption,slide.note,slide.items,rows];
  const characters=rendered ?? [...fields.flat(2).join('').normalize('NFC').replace(/\s/gu,'')].length;
  const limit=({cover:40,lead:80,table:140}[slide.kind]??110)*(lang==='en'?2:1);
  return {characters,limit,over:characters>limit};
}

export function reviewBrief(brief, { sourceText = '', renderedCopy } = {}) {
  const messages = [];
  const ko = brief.lang === 'ko';
  const pending = /검토 중|제안|미정|미확정|확정되지|정하지 않았|\b(?:proposed|pending|under review|undecided|not approved)\b/i;
  const qualified = /제안|요청|검토|논의|여부|보류|미정|미확정|확정되지|정하지 않았|승인|\b(?:consider|propose[ds]?|recommend|pending|review|approved|approval|could|should|may)\b/i;
  const commitment = /(?:합니다|하겠습니다|진행됩니다|예정입니다)$|\b(?:will|going to)\b/i;
  const cost = /비용|지출|요금|\b(?:costs?|expenses?|spending|charges?)\b/i;
  const hasCostBasis = cost.test(sourceText) || /\p{Sc}|\d\s*(?:[조억만천]?\s*원|달러|USD|KRW|EUR)/u.test(sourceText);
  for (const [i, slide] of brief.slides.entries()) {
    const warn = (field, message) => messages.push(`slide ${i + 1}.${field}: ${message}`);
    const copy=copyBudget(slide,brief.lang,renderedCopy?.[i]?.characters);
    if (longHeading(slide,brief.lang)) warn('title',ko
      ? '제목은 짧은 주제어로 두고 결론과 조건은 본문에 남기세요.'
      : 'Use a short topic heading. Keep conclusions and conditions visible in the body.');
    if (copy.over) warn('density', ko
      ? `화면 원고 ${copy.characters}자, 권장 ${copy.limit}자 이내. 조건과 수치는 남기고 보충 설명을 발표자 노트로 옮기세요.`
      : `${copy.characters} visible characters, aim for ${copy.limit}. Preserve evidence and move extra explanation to the notes.`);
    if (slide.kind === 'lead') {
      const focal = numbers(slide.value);
      if (focal.length === 1 && numbers(slide.title).some(n => n.key === focal[0].key)) {
        warn('title', ko ? '제목과 강조 수치가 겹칩니다. 제목에 결정할 내용이나 적용 범위를 담아 보세요.'
          : 'The title repeats the focal number. Consider using the title for the decision or scope.');
      }
    }
    if (sourceText && !hasCostBasis && cost.test(slide.label + ' ' + slide.title)) {
      warn('label/title', ko ? '원문에 금전 비용의 근거가 있는지 확인하세요. 자원 사용량과 비용을 구분하세요.'
        : 'Check the source for monetary costs. Resource use alone does not establish spending.');
    }
    if (sourceText && /보류하고|보류해|보류를|\b(?:defer|postpone)\b/i.test(slide.title) &&
        !/보류|연기|\b(?:defer|postpone)/i.test(sourceText)) {
      warn('title', ko ? '원문에 없는 보류 조치입니다. 새 제안인지 확인하세요.'
        : 'The source does not mention deferral. Label it as a new proposal if intended.');
    }
    if (slide.kind === 'actions' && pending.test(sourceText)) {
      for (const [j, [topic, detail]] of slide.items.entries()) {
        const statements = detail.trim().split(/[.!?]+(?:\s+|$)/);
        if (statements.some(s => commitment.test(s) && !qualified.test(topic + ' ' + s))) {
          warn(`items[${j}]`, ko ? '이 조치는 확정됐나요? 새 제안이면 항목에 ‘제안’을 표시하고 실행 여부를 묻는 문장으로 바꾸세요.'
            : 'Is this action confirmed? Label new proposals explicitly and ask for a decision.');
        }
      }
    }
  }
  for (const [path, { raw }] of shortenedTargets(brief, sourceText)) {
    messages.push(path + (ko ? ': 목표의 상한을 원문대로 표시하세요 (' + raw + ' 이하).'
      : ': Keep the upper bound in the target (≤' + raw + ').'));
  }
  return messages;
}

export function validateBrief(brief, { sourceText, expectedSlides } = {}) {
  checkKeys(brief, 'brief', ['lang', 'source', 'slides']);
  if (!['ko', 'en'].includes(brief.lang)) fail('brief.lang', 'use "ko" or "en".');
  checkText(brief.source, 'brief.source');
  if (!Array.isArray(brief.slides) || !brief.slides.length) fail('brief.slides', 'supply at least one slide.');
  if (expectedSlides !== undefined) {
    if (!Number.isInteger(expectedSlides) || expectedSlides < 1) fail('expectedSlides', 'use a positive integer.');
    if (brief.slides.length !== expectedSlides) fail('brief.slides', `received ${brief.slides.length}. Supply exactly ${expectedSlides} slides.`);
  }
  if (sourceText !== undefined && (typeof sourceText !== 'string' || !sourceText.trim())) {
    fail('sourceText', 'provide the original source text.');
  }
  // In Markdown "- 10%" is a bullet, whereas "-10%" and "- -10%" are
  // signed observations. A range or unit cannot span separate list items.
  const allowed = sourceText === undefined ? null : new Map();
  for (const line of sourceText?.split(/\r\n?|\n/) ?? []) {
    const tokens = numbers(line.replace(/^\s*[-+]\s+/, ''));
    for (const [index, token] of tokens.entries()) {
      token.next = tokens[index + 1];
      const prev = tokens[index-1];
      if (prev?.line && token.line && explicitTransition(prev,token)) {
        const from = numericLevel(prev.key), to = numericLevel(token.key);
        if (from && to && from.unit===to.unit) token.endpoint = Math.sign(to.value-from.value);
      }
      if (!allowed.has(token.key)) allowed.set(token.key, []);
      allowed.get(token.key).push(token);
    }
  }
  // A single reporting year may scope an adjacent bare month (2026년 10월과 11월).
  if (allowed) {
    const years = new Set(Array.from(sourceText.matchAll(/(?<!\d)(\d{4})\s*년/g), m=>m[1]));
    const [year] = years;
    if (years.size===1 && !/(?:작년|지난해|내년|다음\s*해|전년|익년)/.test(sourceText)) {
      for (let m=1;m<=12;m++) {
        const key = 'month:' + year + '/' + m + '~';
        if (allowed.has(key) && !allowed.has(m+'월')) allowed.set(m+'월', allowed.get(key));
        if (allowed.has(m+'월') && !allowed.has(key)) allowed.set(key,allowed.get(m+'월'));
      }
    }
  }
  const checkEvidence = sourceText && evidenceCheck(sourceText, numbers);
  const monthly = sourceText && monthlyGrounding(sourceText);
  const evidence = allowed && { allowed, monthly, screen:[], claims:claimChecks(sourceText, monthly?.records), nextQuarter: reportingQuarters(allowed, sourceText),
    shortened: shortenedTargets(brief, sourceText) };
  const titles = new Set();
  for (const [i, slide] of brief.slides.entries()) {
    const path = `slide ${i + 1}`;
    if (typeof slide?.kind !== 'string' || !Object.hasOwn(fields, slide.kind)) {
      fail(path + '.kind', 'choose cover, lead, metrics, steps, architecture, actions or table.');
    }
    if (slide.kind==='cover' && i!==0) fail(path+'.kind','Use cover only on the first slide.');
    const keys = ['label', 'title', ...fields[slide.kind]];
    checkKeys(slide, path, ['kind', ...keys], slide.kind === 'table' ? ['source', 'compare'] : ['source']);
    if (Object.hasOwn(slide, 'source')) checkText(slide.source, path + '.source');
    for (const key of keys) {
      if (key === 'items' || key === 'rows') checkRows(slide[key], slide.kind, path + '.' + key, evidence);
      else if (key !== 'title') checkText(slide[key], path + '.' + key, evidence, undefined,
        key === 'value' && typeof slide.caption === 'string' ? rateContext(slide.value,slide.caption,slide.title) : '');
    }
    if (Object.hasOwn(slide, 'compare') && typeof slide.compare !== 'boolean') {
      fail(path + '.compare', 'supply true or false.');
    }
    // Only a comparison's headline may cite its computed values. Input
    // cells and all other claims must still match the original source.
    let changes;
    if (slide.compare) {
      const calculated = compareRows(slide.rows, brief.lang, path + '.rows');
      if (allowed) {
        checkSourceOrder(slide.rows, allowed, path + '.rows');
        changes = new Set();
        for (const row of calculated.slice(1)) {
          for (const { key } of numbers(row.at(-1))) {
            changes.add(key);
            changes.add(key.replace(/^\+/, ''));
          }
        }
      }
    }
    checkText(slide.title, path + '.title', evidence, changes);
    const title = slide.title.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    if (titles.has(title)) fail(path + '.title', 'replace this duplicate title with a distinct takeaway.');
    titles.add(title);
    checkEvidence?.(slide, path, fail);
  }
  const missing = evidence?.claims.missing(brief.slides.length,evidence.screen);
  if (missing) fail('brief.slides',missing);
  return brief;
}
