import {automaticLead} from './studio-direction.mjs';
const numbered=new Set(['editorial-index','readiness-checklist','worked-example','grouped-register']);
const fits=(s,n)=>s.length<=n&&!s.includes('\n');

function countChange(s,{text,shape}) {
  const before=/^([^\d\n]+?)\s+([1-9]\d?)(회|건)\n([^\n]+)$/u.exec(s.body);
  if(!before || before[2]<4 || s.value!=='1'+before[3] || !/^(병합|통합) 후 (원본 )?조회$/u.test(s.caption) ||
     !/^(?:요청|건)별로 조회하면$/u.test(before[1].trim())||
     !/^같은 조건의 동시 요청 [1-9]\d?건$/u.test(s.label)||
     Number(s.label.match(/\d+/)[0])!==Number(before[2])||
     !/결과 공유$/u.test(before[4])) return null;
  const [,caption,n,unit,explanation]=before;
  const cols=Math.ceil(Math.sqrt(n*1.2)), rows=Math.ceil(n/cols);
  const gap=Math.min(30,290/cols,218/rows);
  const dots=Array.from({length:Number(n)},(_,i)=>shape('event-'+(i+1),'signal',
    'left:'+(216+(i%cols-(cols-1)/2)*gap)+'px;top:'+(240+(Math.floor(i/cols)-(rows-1)/2)*gap)+'px','ellipse')).join('');
  const html='<main class="collapse">'+dots+shape('merge','merge','','rightArrow')+shape('single','single','','ellipse')+
    text('body-part-1','prior',caption,1)+text('body-part-2','former',n+unit,1)+text('body-part-3','explanation',explanation,1)+
    text('caption','now',s.caption,1)+text('value','current',s.value,1)+'</main>';
  return {variant:'consolidation',html};
}

function pair(s,{text,shape},direction) {
  const questions=s.items.every(([,v,d])=>/[?？]$/u.test(d))||s.items.every(([t])=>/질문|question/i.test(t));
  const variant=questions?(direction==='yellow-editorial'?'interview':'conversation'):
    direction==='photo-driven'?'conditions':direction==='data-focus'?'scorecard':'counterparts';
  const html=s.items.map(([topic,value,detail],i)=>{
    const id='item-'+(i+1)+'-';
    return '<div class="ed-entry">'+(i?shape(id+'rule','ed-hairline'):'')+
      text(id+'topic','ed-name',topic,1)+text(id+'value','ed-value',value,1)+text(id+'detail','ed-meaning',detail,2)+'</div>';
  }).join('');
  return {variant,html:'<main class="ed-pair">'+html+'</main>'};
}

function register(s,{text,shape,attrs,escape},{layout,direction,art}) {
  const wide=s.items.length===2;
  const variant=art?'specimen':layout==='stop-go'?(wide?'threshold':'stop-rule'):
    layout==='worked-example'?'expectation':layout==='handoff-log'?(wide?'handover':'relay'):
    layout==='grouped-register'?'playbook':layout==='readiness-checklist'?(direction==='yellow-editorial'?'agenda':'index'):
    !wide?(direction==='minimal-white'?'practice':'priorities'):direction==='photo-driven'?'protocol':direction==='illustrated'?'outcomes':
    direction==='yellow-editorial'?'alternatives':'timeline-pair';
  const picture=art?'<img class="ed-object" '+attrs('art','image')+' src="'+escape(art.src)+'" alt="'+escape(s.title)+'">':'';
  const html=s.items.map(([name,detail],i)=>{
    const key='item-'+(i+1)+'-';
    const n=numbered.has(layout)&&!art?text(key+'index','ed-index',String(i+1).padStart(2,'0'),1):'';
    return '<div class="ed-entry">'+(i?shape(key+'rule','ed-hairline'):'')+n+
      text(key+'topic','ed-name',name,2)+text(key+'detail','ed-meaning',detail,3)+'</div>';
  }).join('');
  return {variant,html:picture+'<main class="ed-register">'+html+'</main>'};
}

export function editorialBody(s,api,ctx){
  const {direction,art,composition,layout}=ctx;
  if(!fits(s.title,27)||!fits(s.label,30))return null;
  const {text}=api;
  const head='<header>'+text('label','ed-label',s.label,1)+text('title','ed-title',s.title,2)+'</header>';
  if(s.kind==='lead'){
    if(art||composition==='orbit'||!fits(s.value,7)||!fits(s.caption,22)||s.body.length>65)return null;
    const change=countChange(s,api);
    if(change)return {...change,html:head+change.html};
    const auto=automaticLead(s,api,ctx,head);
    if(auto)return auto;
    const variant=direction==='photo-driven'?'observation':direction==='charcoal-bold'?'exhibit':'answer';
    return {variant,html:head+'<main class="ed-solo">'+text('value','ed-hero',s.value,1)+text('caption','ed-caption',s.caption,2)+text('body','ed-copy',s.body,4)+'</main>'};
  }
  const metrics=s.kind==='metrics';
  if(!metrics&&s.kind!=='actions')return null;
  // Preserve routes, paired flows, decision trees and specialized handoffs.
  if(!art && (composition!==layout || !['paired-stat','evidence-pair','hero-stat',
    'stop-go','decision-split','grouped-register','readiness-checklist','checklist',
    'worked-example','editorial-index','handoff-log'].includes(layout)))return null;
  if(!fits(s.note,40)||s.items.length<2||s.items.length>(metrics?2:3)||layout.startsWith('budget-'))return null;
  if(s.items.some(row=>row.length!==(metrics?3:2)||!fits(row[0],14)||!fits(row.at(-1),26)||metrics&&!fits(row[1],9)))return null;
  if(metrics&&(art||numbered.has(layout)))return null;
  const {variant,html}=metrics?pair(s,api,direction):register(s,api,ctx);
  return {variant,html:head+html+'<aside>'+text('note','ed-note',s.note,2)+'</aside>'};
}
