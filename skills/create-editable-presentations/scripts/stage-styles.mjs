// @ts-check
/** @typedef {{cover:'masthead'|'book'|'axis'|'stage'|'folio', lead:'value-east'|'value-west'|'value-north'|'value-south', body:'summary-first'|'figure-first'|'headline', art?:'photo'|'illustration'}} Direction */
/** @param {Direction} direction */
const direction = direction => Object.freeze(direction);
export const stageStyles = Object.freeze({
  'charcoal-bold': direction({cover:'book',lead:'value-south',body:'headline'}),
  'yellow-editorial': direction({cover:'masthead',lead:'value-east',body:'summary-first'}),
  'minimal-white': direction({cover:'folio',lead:'value-south',body:'figure-first'}),
  'technical-diagram': direction({cover:'axis',lead:'value-west',body:'figure-first'}),
  'photo-driven': direction({cover:'book',lead:'value-south',body:'headline',art:'photo'}),
  illustrated: direction({cover:'folio',lead:'value-east',body:'summary-first',art:'illustration'}),
  'data-focus': direction({cover:'axis',lead:'value-north',body:'figure-first'}),
  conference: direction({cover:'stage',lead:'value-north',body:'headline'})
});
export const styleNames = Object.freeze(Object.keys(stageStyles));
const beats = new Set(['opening','focus','reading','diagram','pause','closing']);
const panes = new Set(['worked-example','handoff-log','editorial-index']);
const fixed = new Set(['opening-request','closing-request','budget-brief','budget-request',
  'side-table','limits','proposal','worked-case','process-track','two-stage','month-plan']);

/** @param {any} options @param {number} count */
export function stageOptions(options,count) {
  if (options.style===undefined) return options;
  if (!styleNames.includes(options.style)) throw Error('Choose --style='+styleNames.join('|'));
  const rhythm=options.rhythm;
  if (rhythm!==undefined && (!Array.isArray(rhythm)||rhythm.length!==count||Array.from(rhythm).some(beat=>!beats.has(beat))))
    throw Error('Supply one valid rhythm beat per slide.');
  return stageStyles[options.style].art && !options.art ? {...options,art:'illustrated'} : options;
}

/** @param {any} options @param {any} p @param {any} picture @param {number} count */
export function stageFor(options,p,picture,count) {
  if (!options.style) return;
  if (p.kind==='cover' && options.cover!==undefined) return;
  const style=options.style;
  const direction=stageStyles[style];
  const art=picture && !picture.meta.skipped;
  const beat=options.rhythm?.[p.page-1] ?? (p.page===1?'opening':p.kind==='lead'?'focus':
    p.page===count?'closing':p.kind==='architecture'?'diagram':'reading');
  let variant;
  if (p.kind==='cover') variant=art ? (style==='photo-driven'?'art-west':'art-east') : direction.cover;
  else if (art || p.variant || fixed.has(p.composition) || fixed.has(p.layout)) return;
  else if (p.kind==='lead') {
    if (!['hero-stat','type-cover','art-cover','concept-lead','detail-lead'].includes(p.composition)) return;
    variant=beat==='pause'?'value-north':direction.lead;
  } else if (panes.has(p.layout) && panes.has(p.composition)) {
    variant=direction.body==='figure-first'?'inset-west':'inset-east';
  } else if (p.composition==='decision-split' && beat==='closing' && style==='technical-diagram') {
    variant='decision-rows';
  } else if (p.composition==='decision-split' && beat==='closing' && style==='conference') {
    variant='closing-statement';
  } else {
    variant=beat==='pause'?'headline':beat==='focus'&&style==='data-focus'?'summary-first':direction.body;
  }
  return {style,beat,variant};
}

/** @param {any} options @param {any} plan @param {any[]} stages @param {Set<number>} disabled */
export function recordStages(options,plan,stages,disabled) {
  if (!options.style) return;
  plan.design.style=options.style;
  for (const [i,p] of plan.slides.entries()) {
    const stage=stages[i];
    if (stage) {
      p.variant=stage.variant;
      p.beat=stage.beat;
    } else p.styleFallback=disabled.has(i)?'copy-fit':'preserved-layout';
  }
  const expected=stageStyles[options.style].art;
  if (expected) {
    const image=plan.slides[0].image;
    if (!image || image.skipped) plan.design.artFallback=image?.skipped || 'no-cover-art';
    else if (expected==='photo' && !(image.origin==='bundled' && ['accelerator','maintenance','processors'].includes(image.subject))) plan.design.artFallback='photo-unconfirmed';
  }
}

/** @param {string} style @param {Record<string,string>} palette */
export function stageChart(style,palette) {
  if (!style) return palette;
  if (style==='technical-diagram') return {...palette,accent:'154DB6',comparison:'7488A5'};
  if (style==='data-focus') return {...palette,accent:'087153',comparison:'6E8581'};
  if (style==='illustrated') return {...palette,accent:'8C4E2D',comparison:'A28A7C'};
  if (style==='yellow-editorial'||style==='conference') return {...palette,accent:'FFDD12',comparison:'383D43'};
  return {...palette,accent:'191B1E',comparison:'8B939E'};
}
