// Keep units, subject and period together through brief and export checks.
// Normalize only for comparison. A negative modifier must bind before the shorter 완료.
export const countPhrase = s => s.replace(/(?:완료\s*하지|끝내지)\s*(?:못한|않은|못했|않았|못함|않음)/g,'미완료');
const normalized = s => countPhrase(s.normalize('NFKC')).replace(/(?<=\d),(?=\d{3}(?!\d))/g,'').replaceAll('−','-');
const month = /(?<!\d)(1[0-2]|0?[1-9])\s*월(?!\s*\d+\s*일)/g;
const periodOf = m => Number(m[1]) + '월';
const multipleYears = s => new Set(Array.from(s.matchAll(/(\d{4})\s*년/g), m=>m[1])).size > 1 ||
  /전년|내년|지난해|작년|다음\s*해/.test(s);
const pair = /(?<![\d.])(\d+)\s*건\s*(?:중|가운데)\s*(\d+)\s*건(?:을|이|은)?\s*(?:점검\s*)?완료/;
const rate = /(\d+(?:\.\d+)?)\s*%(?![pP]|포인트)/g;
const countLabel = /미완료|미처리|완료(?!율)|대상/g;
const labels = {'미완료':'unfinished','미처리':'unfinished','완료':'checked','대상':'eligible'};

export function countAfter(text) {
  return labels[/^(?:을|이|은|는|가)?\s*(?:점검(?:을)?\s*)?(미완료|미처리|대상|완료(?!율))/.exec(countPhrase(text))?.[1]];
}

export function monthlyObservations(sourceText) {
  const source = normalized(sourceText);
  if (multipleYears(source)) return [];
  const out = [];
  function put(period,key,n,computed=false) {
    if (!Number.isFinite(n) || n<0 || n>Number.MAX_SAFE_INTEGER) return;
    if (out.some(o=>o.period===period && o.key===key && o.n===n && !o.computed)) return;
    out.push({period,key,n,unit:key==='complete-rate'?'%':'건',computed});
  }
  const periods = [...new Set(Array.from(source.matchAll(month), periodOf))];
  if (!periods.length) return [];
  for (const sentence of source.split(/[\n!?。;]|\.(?!\d)/)) {
    const dates = [...sentence.matchAll(month)];
    for (const [i,m] of dates.entries()) {
      const period = periodOf(m);
      const part = sentence.slice(m.index+m[0].length, dates[i+1]?.index);
      if (/목표|예상|전망|계획/.test(part)) continue;
      const counts = pair.exec(part);
      if (counts) {
        const [, total, done] = counts;
        put(period,'eligible',Number(total));
        put(period,'checked',Number(done));
        put(period,'unfinished',Number(total)-Number(done),true);
      } else {
        for (const a of part.matchAll(/(미완료|미처리|대상|완료)(?:\s*건수)?(?:은|는|이|가)?\s*[:：]?\s*(\d+)\s*건/g))
          put(period,labels[a[1]],Number(a[2]));
      }
      const rates = [...part.matchAll(rate)];
      if (rates.length===1 && (counts || /완료율/.test(sentence))) put(period,'complete-rate',Number(rates[0][1]));
    }
    if (/완료율(?:은|이|을)?\s*각각/.test(sentence) && !/목표|계획|예상/.test(sentence)) {
      const rates = [...sentence.matchAll(rate)];
      if (rates.length===periods.length) rates.forEach((m,i)=>put(periods[i],'complete-rate',Number(m[1])));
    }
  }
  return out.filter(o=>!o.computed || !out.some(v=>v.period===o.period && v.key===o.key && !v.computed));
}

const shortMonths = /(?<![\d.])(?:(\d{4})\s*년\s*)?(1[0-2]|0?[1-9])\s*월?\s*[~–—·-]\s*(1[0-2]|0?[1-9])\s*월(?!\s*\d+\s*일)/g;
const fraction = /(?<![\d.+/-])(\d+)\s*(?:건\s*)?\/\s*(\d+)\s*건(?:\s*\(\s*(\d+(?:\.\d+)?)\s*%\s*\))?/g;
const up = /증가|상승|늘었|늘어|높아|올랐/;
const down = /감소|하락|줄었|줄어|낮아|떨어졌/;
// "A월 대비 B월" compares B against the explicitly named base, even if A is later.
export function monthComparison(text) {
  const m = /(?<!\d)(1[0-2]|0?[1-9])\s*월\s*대비\s*(?:\d{4}\s*년\s*)?(1[0-2]|0?[1-9])\s*월/.exec(text);
  if (m) return {from:Number(m[1])+'월', to:Number(m[2])+'월'};
}

function atMonth(before, context, unit) {
  const months = [...before.matchAll(month)];
  if (!months.length) {
    const markers = [...context.matchAll(month)];
    return markers.length === 1 ? periodOf(markers[0]) : undefined;
  }
  if (months.length>=2 && (unit==='%' || unit==='fraction') && /각각/.test(before)) {
    const index = [...before.split('각각').at(-1).matchAll(unit==='%' ? rate : fraction)].length;
    if (index<months.length) return periodOf(months[index]);
  }
  if (months.length > 1 && /^\s*(?:과|와|~|·|→|부터|–|-)\s*$/.test(
    before.slice(months.at(-2).index + months.at(-2)[0].length, months.at(-1).index))) return;
  return periodOf(months.at(-1));
}

export function expandRates(text) {
  return text.replace(/(?<![\d.,+\-/])(\d+(?:\.\d+)?)(\s*(?:→|->)\s*\d+(?:\.\d+)?\s*%)(?![pP]|\s*포인트)/g, '$1%$2');
}

export function rateContext(value, label, title) {
  if (typeof value!=='string' || !/(?:→|->)/.test(value)) return label;
  const order=rateOrder(title);
  return order ? label+' '+order.from+' 대비 '+order.to : label;
}

function rateOrder(text) {
  return monthComparison(String(text).replace(/(월)\s*(?:→|->)\s*(?=\d)/g,'$1 대비 '));
}

export function monthlyGrounding(sourceText) {
  const source = normalized(sourceText);
  const undated = !source.includes('월');
  const counts = undated ? [...source.matchAll(new RegExp(pair,'g'))] : [];
  if (undated && !counts.length) return;
  const records = monthlyObservations(source);
  const periods = [...new Set(records.map(o=>o.period))].sort((a,b)=>parseInt(a)-parseInt(b));
  const derived = [];
  if (periods.length===2) {
    for (const key of new Set(records.map(o=>o.key))) {
      const [a,b] = periods.map(p=>records.filter(o=>o.key===key && o.period===p));
      if (a.length!==1 || b.length!==1) continue;
      derived.push({key,unit:a[0].unit==='%'?'%p':'건',n:Number((b[0].n-a[0].n).toFixed(8))});
    }
  }
  const year = /(\d{4})\s*년/.exec(source)?.[1];
  const unambiguous = !multipleYears(source);
  const months = new Set(Array.from(source.matchAll(month), periodOf));
  function expand(value, context, fail) {
    let text = expandRates(normalized(value));
    if (periods.length===2) {
      for (const [,a,b] of text.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*%\s*(?:→|->)\s*(\d+(?:\.\d+)?)\s*%(?![pP])/g)) {
        const rates = periods.map(p=>records.filter(r=>r.period===p && r.key==='complete-rate'));
        if (!rates.every(r=>r.length===1)) continue;
        const pair=rates.map(r=>r[0].n);
        const order=rateOrder(text)??rateOrder(context);
        if (order && (order.from===order.to || !periods.includes(order.from) || !periods.includes(order.to)))
          fail('The comparison must use two distinct source months.');
        if (order?.from===periods[1] && order.to===periods[0]) pair.reverse();
        if (pair.includes(+a) && pair.includes(+b) && (pair[0]!==+a || pair[1]!==+b))
          fail('Monthly completion rates do not match the source order.');
      }
    }
    if (/^\s*\d+\s*$/.test(text) && /\(건\)|\[건\]|단위\s*[:：]\s*건/.test(context)) text += '건';
    if (unambiguous) text = text.replace(shortMonths,(s,y,a,b)=>{
      if ((y && y!==year) || Number(a)+1!==Number(b) ||
          !months.has(Number(a)+'월') || !months.has(Number(b)+'월')) return s;
      const prefix = year ? year+'년 ' : '';
      if (new RegExp(prefix.trim().replace('년','년\\s*') + a+'\\s*월\\s*(?:부터|[~–—-])\\s*'+b+'\\s*월(?!\\s*\\d+\\s*일)').test(source))
        return prefix+a+'월~'+b+'월';
      return (y?y+'년 ':'')+a+'월과 '+b+'월';
    });
    if (records.length || counts.length) text = text.replace(fraction,(s,done,total,pct,at,line)=>{
      const prefix = line.slice(0,at).split(/[!?。;\n]|\.(?!\d)/).at(-1);
      const p = atMonth(prefix,context,'fraction');
      const label = prefix.match(countLabel)?.at(-1) ?? countPhrase(context).match(countLabel)?.at(-1);
      if (labels[label]==='unfinished' || countAfter(line.slice(at+s.length))==='unfinished')
        fail('A completion fraction cannot be labelled as unfinished. Check the source metric.');
      const valid = counts.some(([,d,n])=>n===done && d===total &&
        (pct===undefined || Number(n)*100===Number(d)*Number(pct))) || periods.some(period=>{
        const has = (key,n)=>records.some(o=>o.key===key && o.period===period && o.n===Number(n));
        return (!p || p===period) && has('checked',done) && has('eligible',total) &&
          (pct===undefined || has('complete-rate',pct));
      });
      if (!valid) fail('The completed/eligible counts and rate must match the same source month.');
      return s.replace(/^(\d+)\s*\//,'$1건 /');
    });
    return text;
  }

  function check(token, directed, context, fail) {
    const m = /^([+-]?\d+(?:\.\d+)?)(건|%p|%)$/.exec(token.key);
    if (!m || !records.length) return false;
    const [,value,unit] = m;
    const n = Number(value);
    const before = token.line.slice(0,token.index).split(/[!?。;\n]|\.(?!\d)/).at(-1);
    const after = token.after;
    let period = atMonth(before,context,unit);
    const order = unit==='%' && rateOrder(before+' '+context);
    if (order && /^\s*(?:→|->)\s*\d+(?:\.\d+)?\s*%/.test(after)) period=order.from;
    else if (order && /%\s*(?:→|->)\s*$/.test(before)) period=order.to;
    else if (period===periods[0] && periods.length===2 && /(?:%|건)\s*(?:에서|→|->)\s*$/.test(before))
      period = periods[1];
    const local = before.split(/[,·]|\d+\s*(?:건|%p?)/).at(-1);
    let key;
    if (unit==='건') {
      const left = local.match(countLabel)?.at(-1) ?? countPhrase(context).match(countLabel)?.at(-1);
      key = /^\s*\//.test(after) ? 'checked' : /\/\s*$/.test(before) ? 'eligible' :
        /^\s*(?:중|가운데)\s*\d+\s*건/.test(after) ? 'eligible' : countAfter(after)??labels[left];
    } else if (unit==='%p' || /완료율/.test(local+context)) key='complete-rate';
    const signal = local+' '+context;
    const modifier = /^(?:[이가을를])?\s*(개선|차이|증감|변화)/.exec(after)?.[1];
    if ((unit==='%' || unit==='%p') && /설치\s*성공률|패치\s*성공률|성공률|실패율|누락률/.test(signal)
        && !/성공률|실패율|누락률/.test(source))
      fail('The source measures completion rate. Do not present it as another rate.');
    const delta = derived.find(d=>d.unit===unit && d.key===key && Math.abs(d.n)===Math.abs(n));
    const direction = directed!==token.key && directed ? Math.sign(parseFloat(directed)) :
      modifier==='개선' && unit==='%p' ? 1 :
      /^[+-]/.test(value) ? Math.sign(n) : up.test(signal) ? 1 : down.test(signal) ? -1 : 0;
    if (delta && (modifier || direction || /증감|변화|차이/.test(signal))) {
      if (/목표|예상|전망/.test(signal) || /^\s*(?:(?:상승|하락|개선|증가|감소|변화|증감)(?:을|를|이|가|할)?\s*)?(?:목표|예상|전망)/.test(after))
        fail('A computed change between observations is not a source target.');
      const order = monthComparison(signal);
      if (order && (order.from===order.to || !periods.includes(order.from) || !periods.includes(order.to)))
        fail('The comparison must use two distinct source periods.');
      const change = order?.from===periods[1] ? -delta.n : delta.n;
      if (directed===null || direction && direction!==Math.sign(change)) fail('The direction of this change contradicts the source.');
      return true;
    }
    const values = records.filter(o=>o.unit===unit && o.n===n);
    if (!values.length) return false;
    if (unit==='건' && key && directed!==token.key && !/(?:→|->)\s*$/.test(before))
      fail('Use a calculated change for this metric, not the source observation.');
    const matches = values.filter(o=>(!period || o.period===period) && (!key || key===o.key));
    if (!matches.length) fail('Match the month and metric of "'+token.raw+'" to the source. Check the completed, eligible and outstanding counts.');
    return !!key && matches.some(o=>o.computed);
  }
  return {expand,check,records};
}
