import {monthlyObservations} from './grounding.mjs';

// Keep labels, unresolved statuses and talk outlines in the reading flow.
// Neither the source brief nor the editable fields are rewritten here.
const count = /^(?:\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:개|가지|종|항목|유형|단계|개\s*기능|개\s*항목)$|^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:new\s+)?(?:features?|items?|topics?|types?|steps?|options?|tools?|ways?|updates?)$/i;
const status = /^(?:미정|미확정|미확인|미집계|미측정|미조사|검토\s*중|조사\s*중|확인\s*중|결정\s*전|보류|미결정|미결|결정\s*대기|tbd|tbc|pending|unknown|undecided|unconfirmed|not (?:yet )?(?:decided|determined|known|measured|confirmed))$/i;
const normalize = value => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');

export function coverDirection(slide, theme, lang) {
  if (slide.kind !== 'lead' || slide.layout) return '';
  const value = normalize(slide.value);
  const title = normalize(slide.title);
  const classes = [];
  // Match full terms, so a short count cannot match a longer figure (4% vs 94%).
  const words=title.replace(/(?<=\d),(?=\d{3}(?!\d))/g,'').replace(/[|,·:()]/gu,' ')
    .replace(/(?<=[%\d건명초만원])(?:으로|로|을|를|은|는|이|가|인|의)(?=\s|$)/gu,'');
  const repeated=(' '+words+' ').includes(' '+value.replace(/(?<=\d),(?=\d{3}(?!\d))/g,'')+' ');
  const date = /^(?:19|20)\d\d\s*년$/.test(value) ||
    (/^(?:19|20)\d\d$/.test(value) && (theme==='stage' || /연도|시점|year/i.test(slide.caption)));
  const outline = /^\d+$/.test(value) && (theme==='stage' ||
    /항목|유형|기능|가지|안건|주제|features?|topics?|options?|items?/i.test(slide.caption));
  if (count.test(value) || status.test(value) || repeated || date || outline || / (?:19|20)\d\d$/.test(value) && theme==='stage' ||
      (['stage','navy'].includes(theme) && !/\d/.test(value))) classes.push('supporting-value');
  if (theme==='stage') {
    classes.push('conference');
    const lines=slide.title.trim().split('\n');
    // A short product name above a subtitle. Let longer titles use the regular
    // heading and measured line breaks, including explicit author breaks.
    if (lines.length===2 && /^[A-Za-z0-9 .-]+$/.test(lines[0])) {
      const em=[...lines[0]].reduce((n,ch)=>n+(/[WMwm]/.test(ch) ? .95 : /[A-Z]/.test(ch) ? .7 : /[ .ilI-]/.test(ch) ? .3 : .57),0);
      if (em<=5.6) classes.push('product-title');
    }
  }
  if (theme==='charcoal' && !classes.length && /^\d{1,3}(?:\.\d{1,2})?%$/.test(value) && parseFloat(value)<=100) {
    classes.push('report-rate');
  }
  return classes.join(' ');
}

export function observedRate(lead,lang) {
  const tentative=/목표|예상|전망|예측|가정|추정|상한|하한|미확인|변화율|증감|계획|예정|잠정|이상|이하|초과|미만|\b(?:targets?|goals?|forecast|estimated?|projection|threshold|planned|at least|at most)\b/i;
  return coverDirection(lead,'charcoal',lang)==='report-rate' &&
    !tentative.test([lead.title,lead.caption,lead.label,lead.body].join(' '));
}

// A decorative ring represents no fraction. Add the editable sample size
// only when a single source observation and a single table column agree.
export function rateBasis(brief,source='') {
  const s=brief.slides[0];
  const period=/^(?:(\d{4})년\s*)?((?:1[0-2]|[1-9])월)\s*(?:사전\s*)?(?:점검\s*)?완료율$/.exec(s.caption);
  if (brief.lang!=='ko' || !period || !observedRate(s,brief.lang) ||
      /정정|수정|재집계|철회|무효|오류|취소|추정|가정|잠정|누계|누적|중복|미검증|완료하지|완료한 것이 아니/.test(source)) return '';
  const [,year,month]=period;
  const lines=source.split(/[!。?\n]|\.(?!\d)/);
  const counts=lines.filter(t=>t.match(/건\s*(?:중|가운데)\s*\d+\s*건/) &&
    [...t.matchAll(/(?<!\d)(\d{1,2}월)/g)].some(m=>m[1]===month));
  if (counts.length!==1 || /예측|목표|전망|예상|계획|반면|가령|미확인/.test(counts[0])) return '';
  const evidence=monthlyObservations(source).filter(o=>o.period===month && !o.computed);
  const number=key=>{
    const matches=evidence.filter(o=>o.key===key);
    return matches.length===1 ? matches[0].n : undefined;
  };
  const total=number('eligible'), done=number('checked'), rate=number('complete-rate');
  if (!total || !Number.isSafeInteger(done) || done>total || rate!==parseFloat(s.value) ||
      Math.round(rate*100)*total!==done*10000 || total>9999999) return '';
  const sourcedYear=source.match(/(\d{4})\s*년/)?.[1];
  if (year && year!==sourcedYear || [s.label,s.title,s.body].some(t=>
    [...t.matchAll(/(\d{4})\s*년/g)].some(m=>m[1]!==sourcedYear))) return '';
  const tables=brief.slides.filter(t=>t.kind==='table');
  if (tables.length!==1 || /예측|목표|전망|예상|계획|누적/.test(tables[0].title+' '+tables[0].label)) return '';
  const {rows}=tables[0];
  const columns=rows[0].flatMap((label,i)=>i && [month,sourcedYear && sourcedYear+'년 '+month].includes(label)?[i]:[]);
  if (columns.length!==1) return '';
  const [i]=columns;
  const byLabel=re=>{
    const found=rows.slice(1).filter(([label])=>re.test(label));
    return found.length===1 ? found[0][i] : undefined;
  };
  if (byLabel(/^(?:점검 )?대상$/)!==total+'건' || byLabel(/^(?:점검 )?완료$/)!==done+'건' ||
      byLabel(/^(?:점검 )?완료율$/)!==s.value) return '';
  return total+'건 중 '+done+'건 완료';
}
