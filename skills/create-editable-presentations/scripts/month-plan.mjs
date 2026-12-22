// A month is a slot on a shared axis. A duration (e.g. "3 months") or
// an estimate must never be interpreted as the name of a calendar month.
const months = 'January February March April May June July August September October November December'.split(' ');
const separator = /\s*(?:[~～–—-]|\bto\b)\s*/i;

function period(raw) {
  const parts = raw.trim().split(separator);
  if (parts.length > 2) return;
  const korean = parts.at(-1).endsWith('월');
  const values = parts.map((v, i) => {
    if (!korean) {
      return 1 + months.findIndex(name => [name, name.slice(0,3)].some(label => label.toLowerCase() === v.toLowerCase()));
    }
    // Only the first half of a range may omit the unit (e.g. 2~4월).
    const token = i === 0 && parts.length > 1 ? /^(0?[1-9]|1[0-2])월?$/ : /^(0?[1-9]|1[0-2])월$/;
    return Number(token.exec(v)?.[1]);
  });
  if (!values.every(Boolean) || values[0] > values.at(-1)) return;
  return { start:values[0], end:values.at(-1), korean };
}

export function monthGrid(slide) {
  if (slide?.kind !== 'table' || slide.compare || Object.hasOwn(slide,'layout') ||
      !Array.isArray(slide.rows) || slide.rows.length < 3 || slide.rows.length > 6) return;
  const [head, ...rows] = slide.rows;
  if (!Array.isArray(head) || ![2,3].includes(head.length) || !slide.rows.every(row =>
    Array.isArray(row) && row.length === head.length && row.every(s => typeof s === 'string' && s.trim()))) return;
  if (!/^(?:작업명?|단계|공정|과제|업무|활동|할 일|(?:task|phase|workstream|milestone)s?|activit(?:y|ies))$/i.test(head[0].trim())) return;
  const columns = head.flatMap((cell, i) =>
    /^(?:(?:작업|진행|예정|실행|수행|추진|시행)?\s*(?:기간|시기|일정|월)|period|months?|schedule|timeline|when)$/i.test(cell.trim()) ? [i] : []);
  if (columns.length !== 1 || new Set(rows.map(r => r[0].trim())).size !== rows.length) return;
  // Single-year labels cannot safely express transitions across years.
  const context = [slide.label, slide.title, slide.note, ...slide.rows.flat()].join(' ');
  if (new Set(context.match(/(?:19|20)\d\d/g)).size > 1 ||
      /내년|이듬해|익년|차년|다음\s*(?:해|연도|년도)|전년|작년|지난해|연도별|여러\s*해|미정|취소|보류|무기한|\b(?:(?:next|previous|following|last) year|tbd|cancelled|canceled|on hold)\b/i.test(context)) return;
  if (/택일|택\s*1|대안별|선택지|선택.{0,16}(?:만|중)|상호\s*배타|서로\s*다른\s*연도|\b(?:choose one|either|alternatives?|mutually exclusive|only one)\b/i.test(context)) return;
  // A status comparison needs its own encoding (planned vs actual,
  // cancelled vs pending). Do not make those rows look interchangeable.
  if (head.some(cell => /상태|진행률|진척률|\b(?:status|progress)\b/i.test(cell))) return;
  const ranges = rows.map(row => period(row[columns[0]]));
  // Avoid silently sorting, inferring December rollover, or combining two systems of labels.
  if (ranges.some((p,i) => !p || p.korean !== ranges[0].korean || (i && p.start < ranges[i-1].start))) return;
  const first = ranges[0].start;
  const last = Math.max(...ranges.map(p => p.end));
  if (last === first) return;
  const axis = Array.from({length:last-first+1}, (_, i) => {
    const m = first + i;
    const active = ranges.map(p => p.start <= m && m <= p.end);
    return { label:ranges[0].korean ? m+'월' : months[m-1].slice(0,3), active, overlap:active.filter(Boolean).length > 1 };
  });
  return {axis, column:columns[0], korean:ranges[0].korean};
}

export function canPlanMonths(slide) {
  return Boolean(monthGrid(slide));
}

export function renderMonthPlan(slide, lang, {attrs, escape}) {
  const grid = monthGrid(slide);
  if (!grid) throw Error('Use a task column and single-year month intervals in source order.');
  const {axis, column, korean} = grid;
  // Keep the original columns intact. Equal-width slots and native fills
  // show the inclusive intervals without changing any source text.
  const n = slide.rows[0].length;
  // Reserve a visible gap between October, November and December.
  // Otherwise Office can display the three two-digit labels as a single run.
  const slot = Math.max(korean ? 65 : 64, Math.min(115, Math.floor((n === 3 ? 520 : 720) / axis.length)));
  const space = 1152 - axis.length * slot;
  const widths = [space * .6, space * .4];
  if (n === 3) {
    widths[0] = Math.max(141, space * .26);
    widths[column] = Math.max(94, space * .20);
    const detail = column === 1 ? 2 : 1;
    widths[detail] = space - widths[0] - widths[column];
  }
  const cols = [...widths, ...axis.map(() => slot)].map(w => '<col style="width:'+w+'px">').join('');
  const row = (cells, r) => {
    const tag = r ? 'td' : 'th';
    const text = cells.map((v,c) =>
      '<'+tag+(c === column ? ' class="period"' : '')+'>'+escape(v)+'</'+tag+'>');
    const bars = axis.map(({label,active,overlap}) => {
      const classes = 'slot'+(r && active[r-1] ? ' occupied' : '')+(overlap ? ' parallel' : '');
      return '<'+tag+' class="'+classes+'">'+(r ? '' : label)+'</'+tag+'>';
    });
    return '<tr>'+text.join('')+bars.join('')+'</tr>';
  };
  return '<table '+attrs('table','table')+' data-pptx-table-mode="native" data-pptx-preview-native="true">' +
    '<colgroup>'+cols+'</colgroup><thead>'+row(slide.rows[0],0)+'</thead><tbody>'+
    slide.rows.slice(1).map((cells,i) => row(cells,i+1)).join('')+'</tbody></table>';
}
