import {evidenceChoice} from './body-layouts.mjs';

const units = text => [...text].reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.56),0);
const short = (s,n) => !s.includes('\n') && units(s)<=n;

function timePoints(rows) {
  const minute=rows.map(([time])=>{
    const match=time.trim().match(/^([01]?\d|2[0-3])(?:시\s*([0-5]\d)분|:([0-5]\d))$/);
    return match ? 60*Number(match[1])+Number(match[2]??match[3]) : NaN;
  });
  const span=minute[2]-minute[0];
  const midpoint=(minute[1]-minute[0])/span;
  // Fall back to a log for ambiguous dates, midnight crossings and crowded labels.
  if (minute.some(Number.isNaN))return null;
  return span>0 && midpoint>=.31 && midpoint<=.69 ? [0,midpoint,1] : [];
}

function stepStyle(s,direction) {
  const times=timePoints(s.items);
  if(times)return times.length ? {variant:'elapsed',times} : {variant:'fieldwork'};
  const context=[s.label,s.title,...s.items.map(row=>row[0])].join(' ');
  if(/운송|배달|이동 경로|노선|경유|이관|delivery|route|transfer/i.test(context))return {variant:'route'};
  if(/관찰|조사|과제|실습|현장|practice|exercise/i.test(s.label))return {variant:'fieldwork'};
  if(/그리기|표현|제작|창작|스케치|draw|sketch/i.test(context))return {variant:'workshop'};
  if(/직원|담당자|직군|담당 팀|회원|operator|member|owner/i.test(context))return {variant:'roles'};
  return {variant:['conference','charcoal-bold','technical-diagram'].includes(direction)?'workshop':'sequence'};
}

function stepFigure(s,{text,shape},direction) {
  const {variant,times}=stepStyle(s,direction);
  const fields=s.items.map(([label,action,detail],i)=>{
    const key='item-'+(i+1)+'-';
    let marks='';
    if(times) marks=shape(key+'point','fig-point','','ellipse');
    if(variant==='fieldwork'||variant==='roles') marks=shape(key+'rule','fig-rule');
    if(variant==='route') marks=shape(key+'stop','fig-stop','','ellipse');
    if((variant==='workshop'&&i)||variant==='sequence') marks=shape(key+'step','fig-step');
    const position=times?' style="left:'+Math.round(892*times[i])+'px"':'';
    return '<div class="fig-event"'+position+'>'+marks+
      text(key+'topic','fig-who',label,1)+text(key+'value','fig-action',action,2)+
      text(key+'detail','fig-detail',detail,2)+'</div>';
  });
  const axis=variant==='elapsed' || variant==='route' ? shape('fig-axis','fig-axis') : '';
  return {variant,content:axis+fields.join('')};
}

function branchFigure(s,{text,shape},layout) {
  const variant=({'branch-path':'branch','decision-tree':'choice','evidence-pair':'signals'})[layout];
  if (!variant || evidenceChoice(s))return null;
  const edges=['stem','fork','arm-a','arm-b'].map(id=>shape(id,'fig-edge fig-'+id,'','line')).join('');
  const nodes=s.items.map(([name,detail],i)=>{
    const key='node-'+i+'-';
    const field=i===0 && variant!=='branch'?shape(key+'field','fig-field'):'';
    return '<div class="fig-node fig-node-'+i+'">'+field+text(key+'topic','fig-who',name,2)+
      text(key+'detail','fig-detail',detail,3)+'</div>';
  });
  return {variant,content:edges+nodes.join('')};
}

function tableFigure(s,{layout,composition,table}) {
  if(!table||s.compare)return null;
  const [head,...rows]=s.rows;
  if (rows.length>4 || head.length>3)return null;
  if (composition==='month-plan')return {variant:'calendar',content:table};
  if (layout==='bar-comparison')return {variant:'bars',content:table};
  if (layout!==composition || s.rows.flat().some(c=>!short(c,13)))return null;
  if (layout==='number-table' && rows.length<=3 && rows.every(row=>row.slice(1).every(v=>short(v,7)&&/\d/.test(v))))
    return {variant:'measures',content:table};
  if (layout==='field-register')return {variant:'register',content:table};
  if (layout==='option-matrix')return {variant:'options',content:table};
  if (layout==='comparison-table')return {variant:head.length===2?'lookup':'compare',content:table};
  return null;
}

export function editorialFigure(s,api,context) {
  const {direction,composition,layout}=context;
  if(!short(s.title,18)||!short(s.label,17)||!short(s.note,38))return null;
  let figure;
  if(s.kind==='steps' && ['process','ordered-flow'].includes(composition) &&
     s.items.every(([a,b,c])=>short(a,8)&&short(b,11)&&short(c,21)))figure=stepFigure(s,api,direction);
  if(s.kind==='architecture' && layout===composition &&
     s.items.every(([a,b])=>short(a,11)&&short(b,25)))figure=branchFigure(s,api,layout);
  if(s.kind==='table')figure=tableFigure(s,context);
  if(!figure)return null;
  const {variant,content}=figure;
  const header=api.text('label','fig-label',s.label,1)+api.text('title','fig-title',s.title,2);
  const note=api.text('note','fig-note',s.note,3);
  return {variant,html:'<header>'+header+'</header><main>'+content+'</main><aside>'+note+'</aside>'};
}
