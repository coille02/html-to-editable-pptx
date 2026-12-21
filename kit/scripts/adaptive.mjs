// Adaptive mode keeps the six validated kinds. Candidate order is based on
// the meaning and density of the input, never the slide number modulo a preset.
import { renderEvidence } from './evidence-layout.mjs';
import { renderTraining } from './training.mjs';

function compose(s, layout, {text, shape, escape, source, folio}) {
  const lead = s.kind === 'lead';
  const side = layout === 'reading-rail';
  const t = (id, cls, value, lines = 1) => text(id, 'ad-' + cls, value, lines);
  const h = text('title', 'ad-title', s.title, side ? 5 : lead ? 3 : 2, 'h1');
  let body;
  if (lead) {
    body = `<div>${h}${t('body', 'body', s.body, 4)}</div>
      <div class="ad-highlight">${text('value', 'vz-num', s.value, 1)}${t('caption', 'caption', s.caption, 2)}</div>`;
  } else {
    body = s.items.map(([a,b,c], i) => {
      const id = 'item-' + (i+1) + '-';
      const evidence = s.kind === 'metrics';
      const lines = evidence
        ? t(id+'label','topic',a,2) + text(id+'value','vz-amount',b,1) + t(id+'detail','detail',c,3)
        : s.kind === 'steps'
        ? t(id+'period','period',a,2) + t(id+'action','topic',b,2) + t(id+'detail','detail',c,3)
        : t(id+'topic','topic',a,2) + t(id+'detail','detail',b,2);
      return `<div class="ad-unit">${shape(id+'line','ad-rule')}${lines}</div>`;
    }).join('');
  }
  return `<section class="slide ad ad-${layout}" data-layout="${layout}" data-pptx-slide aria-label="${escape(s.title)}">
    ${lead ? shape('focus','ad-focus') : ''}
    <header>${t('label','label',s.label)}${lead ? '' : h}</header>
    <main style="--n:${s.items?.length ?? 1}">${body}</main>
    ${lead ? '' : '<aside>'+t('note','note',s.note,2)+'</aside>'}
    <footer>${text('source','source-note',source,1)}${text('page','page-num',folio,1)}</footer>
  </section>`;
}

export function renderAdaptive(s, i, brief, api) {
  const variants = new Map();
  const candidate = (markup, reason) => {
    const name = markup.match(/\sdata-layout="([a-z-]+)"/)[1];
    if (!variants.has(name)) variants.set(name, {markup, reason});
  };
  const special = (layout, reason) => candidate(compose(s,layout,api), reason);
  const evidence = (design, reason) => candidate(renderEvidence(s,i,brief,{...api,design}), reason);
  const paper = reason => evidence('kakaopay-yellow',reason);
  const ink = reason => evidence('kakaopay',reason);
  const training = renderTraining(s,i,brief,api);
  const isOperational = /data-layout="training-(decision|stop-condition|shared-check|severity|before-after)"/.test(training);
  const procedure = reason => candidate(training, reason);
  const short = s.items?.every(row => row.every(x => x.length <= 28 && !x.includes('\n')));
  switch(s.kind) {
    case 'lead':
      if (/^(?:[$>]\s+|[a-z][\w./-]*\s+--?[a-zA-Z]|(?:kubectl|ceph|git|docker|aws|systemctl)\s+[a-z])/.test(s.value))
        procedure('Command and purpose');
      else if (/\d/.test(s.value) && s.value.length <= 8)
        special('figure-poster','Focal measure with its scope');
      ink('Headline and evidence');
      procedure('Separate focal term');
      break;
    case 'table':
      if (s.compare) {
        // renderEvidence will reject unsuitable bar pairs (zero, tiny, long,
        // mismatched pairs). Values without compare are always native cells.
        paper('Matched observations with units');
        ink('Native observations and computed changes');
        procedure('Native cells with compact calculated changes');
      } else {
        if (isOperational) procedure('Explicit risk or before and after checks');
        paper('Native cells for exact lookup');
        procedure('Room for detailed cell contents');
      }
      break;
    case 'architecture':
      if (short) paper('Short root with two peer branches');
      else procedure('Explanations alongside their common root');
      ink('Wide fork with aligned exits');
      procedure('Labeled branches with explicit boundaries');
      break;
    case 'metrics':
      if (s.items.length === 2 && s.items.every(([,v]) => v.length <= 10))
        special('figure-pair','Independent values with separate qualifiers');
      ink('Metric labels and independent units');
      paper('Side by side measurements');
      procedure('Aligned labels and measurements');
      break;
    case 'steps':
      if (s.items.every(([period]) => /\d|단계|기간|시점|이전|이후|착수|종료|\b(?:day|week|stage|phase|then|before|after)\b/i.test(period)))
        procedure('Explicit milestones in sequence');
      else special('reading-rail','Ordered actions with step details');
      paper('Procedure with labeled phases');
      ink('Ordered rows for longer copy');
      break;
    case 'actions':
      if (isOperational) procedure('Operational branch or stop condition');
      if (i === brief.slides.length-1 && s.items.length === 2 && short) paper('Two scoped choices');
      if (i === brief.slides.length-1 && s.items.length <= 3 && short)
        ink('Final request with supporting details');
      if (s.items.length === 4 && short) paper('Four peer actions');
      special('reading-rail','Decision and supporting actions');
      ink('Full-width action register');
      procedure('Action checklist');
      break;
    default: throw Error('Unsupported slide type');
  }
  const candidates = [...variants.keys()].join(' ');
  return [...variants.values()].map(({markup,reason}) =>
    markup.replace('<section ', `<section data-layout-candidates="${candidates}" data-layout-reason="${reason}" `));
}
