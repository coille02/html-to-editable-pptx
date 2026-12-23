// Preserve short, specialized diagrams. Extend the same Studio vocabulary to
// side-by-side processes, prose-led procedures and longer comparison tables.
const width = t => [...t].reduce((n,c)=>n+(c.charCodeAt(0)>255 ? 1 : .56),0);
const fits = (text,n) => typeof text==='string' && !/[\r\n]/.test(text) && width(text)<=n;

function steps(s,{text,shape},composition) {
  const track=composition==='process-track';
  if (!track && composition!=='ordered-flow') return null;
  if (s.items.length!==3 || !s.items.every(row=>row.length===3 &&
    fits(row[0],track?5:7) && fits(row[1],track?10:9) && fits(row[2],track?21:29))) return null;
  if (!track && s.items.every(row=>fits(row[2],21))) return null;
  if (!fits(s.title,track?11:13) || !fits(s.note,track?40:27)) return null;
  const axis=shape(track?'axis':'stem','flow-axis','','line');
  const rows=s.items.map(([label,action,detail],i)=>{
    const key='item-'+(i+1)+'-';
    const rule=!track && i ? shape(key+'rule','flow-rule') : '';
    const dot=shape(key+(track?'dot':'joint'),'flow-dot','','ellipse');
    return '<div class="flow-row">'+rule+dot+text(key+'topic','flow-who',label,1)+
      text(key+'value','flow-action',action,1)+text(key+'detail','flow-detail',detail,2)+'</div>';
  });
  return {variant:track?'stages':'walkthrough',main:'<main>'+axis+rows.join('')+'</main>'};
}

function matrix(s,{table,composition}) {
  if (!table || s.compare || composition!=='comparison-table' || s.rows.length!==4 ||
      !s.rows.every(row=>row.length===3 && row.every(cell=>fits(cell,19)))) return null;
  if (s.rows.flat().every(cell=>fits(cell,13)) && fits(s.note,38)) return null;
  const rows=s.rows.slice(1);
  if (rows.every(row=>row.slice(1).every(cell=>/\d/.test(cell)))) return null;
  const results=rows.every(row=>/\d/.test(row[1]));
  // Size each column to its longest entry. Reserve space for the larger
  // result column without rewriting cells, inserting breaks or flattening it.
  const lengths=s.rows[0].map((_,j)=>Math.max(...s.rows.map(row=>width(row[j]))));
  const mins=lengths.map((size,j)=>Math.max(220,Math.ceil(size*(j===1 && results?37:28))+46));
  const spare=1152-mins.reduce((a,b)=>a+b,0);
  if (spare<0) return null;
  const cols=mins.map((v,j)=>'--col'+j+':'+(v+spare/3)+'px').join(';');
  return {variant:results?'outcomes-table':'criteria-table',main:'<main style="'+cols+'">'+table+'</main>'};
}

export function studioFlow(s,api,ctx) {
  if (!ctx.auto || ctx.art || s.layout || !fits(s.title,17) || !fits(s.label,15) || !fits(s.note,62)) return null;
  let design;
  if (s.kind==='steps' && ctx.layout==='ordered-flow') design=steps(s,api,ctx.composition);
  if (s.kind==='table' && ctx.layout==='comparison-table') design=matrix(s,ctx);
  if (!design) return null;
  const rail=design.variant==='stages';
  const header=api.text('label','flow-label',s.label,1)+api.text('title','flow-title',s.title,rail?2:1);
  const note=api.shape('note-rule','flow-accent')+api.text('note','flow-note',s.note,rail?4:2);
  return {variant:design.variant,html:'<header>'+header+'</header>'+design.main+'<aside>'+note+'</aside>'};
}
