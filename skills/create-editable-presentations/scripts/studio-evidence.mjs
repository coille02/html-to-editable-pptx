// Shape a comparison from the supplied rows. Never infer a scale, winner,
// progression or denominator from the order of three independent metrics.
const units = value => [...value].reduce((n,c)=>n+(c.codePointAt(0)>255 ? 1 : .57),0);
const fits = (value,width) => typeof value==='string' && !/[\r\n]/u.test(value) && units(value)<=width;

function evidenceForm(s,{composition,layout}) {
  const {items}=s;
  if(s.kind==='metrics' && layout==='paired-stat' && ['metric-columns','paired-stat'].includes(composition) &&
     items.length===3 && items.every(row=>row.length===3 && fits(row[0],10) && fits(row[1],6) && fits(row[2],30))) {
    // Mixed known/unknown totals may already have a verified proportional split.
    const counts=items.filter(([,value])=>/\d/u.test(value)).length;
    if(counts>0 && counts<items.length)return null;
    const numeric=counts===items.length && items.every(([,value,detail])=>fits(value,4.5) && fits(detail,13));
    return numeric ? 'measured-values' : 'attribute-rows';
  }
  if(s.kind!=='actions' || !items.every(row=>row.length===2 && fits(row[0],12) && fits(row[1],36)))return null;
  if(layout==='evidence-pair' && composition===layout && items.length===2)return 'parallel-findings';
  if(composition==='review-columns' && items.length===3 && fits(s.title,13) && fits(s.note,39))return 'review-brief';
  return null;
}

export function studioEvidence(s,{text,shape},ctx) {
  if(!ctx.auto || ctx.art || ctx.first || s.layout || s.compare || !Array.isArray(s.items) ||
     !fits(s.title,19) || !fits(s.label,24) || !fits(s.note,42))return null;
  const variant=evidenceForm(s,ctx);
  if(!variant)return null;
  const header=text('label','ev-label',s.label,1)+text('title','ev-title',s.title,variant==='review-brief'?2:1);
  const cells=s.items.map((row,i)=>{
    const key='item-'+(i+1)+'-';
    const divider=variant==='parallel-findings' || i ? shape(key+'rule','ev-rule') : '';
    const metric=s.kind==='metrics' ? text(key+'value','ev-value',row[1],1) : '';
    return '<div class="ev-entry">'+divider+text(key+'topic','ev-topic',row[0],1)+metric+
      text(key+'detail','ev-detail',row.at(-1),variant==='parallel-findings'?3:2)+'</div>';
  }).join('');
  const note=text('note','ev-note',s.note,variant==='review-brief'?4:2);
  return {variant,html:'<header>'+header+'</header><main>'+cells+'</main><aside>'+note+'</aside>'};
}
