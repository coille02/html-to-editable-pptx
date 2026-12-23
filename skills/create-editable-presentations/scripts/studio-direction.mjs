// Select the reading order from the material on the page. These names describe
// geometry only. A number alone says nothing about its status or reliability.
export function leadTreatment(s,ctx) {
  if (!ctx.auto || ctx.art || ctx.first || s.layout || s.compare) return null;
  const concept=!/\d/u.test(s.value);
  const preferred=concept?'statement':
    ctx.last && ctx.previousLead?'recap':
    ctx.composition==='detail-lead'?'answer':'measurement';
  // A repeated finding should not look like the same page twice. Reusing a
  // frame for a deliberate comparison is controlled by the author.
  if (ctx.previousLead!==preferred) return preferred;
  return concept?'recap':preferred==='measurement'?'answer':'measurement';
}

// An automatic statement uses the width of the slide for the explanation.
// A measurement pairs a large number with its original caption.
export function automaticLead(s,api,ctx,heading) {
  const variant=leadTreatment(s,ctx);
  if(!variant)return null;
  const {text,shape}=api;
  const line=variant==='statement'?shape('marker','ed-marker'):'';
  const value=text('value','ed-hero',s.value,1);
  const caption=text('caption','ed-caption',s.caption,2);
  const detail=text('body','ed-copy',s.body,4);
  return {variant,html:heading+'<main class="ed-solo">'+line+value+caption+detail+'</main>'};
}
