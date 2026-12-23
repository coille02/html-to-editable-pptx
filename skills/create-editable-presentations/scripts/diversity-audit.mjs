import {readFile} from 'node:fs/promises';
import {basename,join,resolve} from 'node:path';
import sequences from './reference-sequences.json' with {type:'json'};
import {compareRows,copyBudget} from './brief-validation.mjs';
import {canChart,comparisonBlocked,costLayout,monthlyTrend} from './reference-layout-charts.mjs';

const tableLayouts=new Set(['number-table','decision-table','comparison-table','option-matrix','cost-comparison','monthly-schedule','field-register','grouped-register']);
const count=items=>Object.fromEntries(Object.entries(Object.groupBy(items,k=>k)).map(([k,v])=>[k,v.length]));
const emitted=(objects,type)=>objects.some(o=>o.emittedTypes?.includes(type));
const pct=share=>(100*share).toFixed(1)+'%';

function rows({plan,brief,manifest,visual}){
  if(!Array.isArray(plan?.slides)||!plan.slides.length) throw Error('Missing storyboard slides');
  const n=plan.slides.length;
  for(const [name,source] of Object.entries({plan,brief,manifest,visual})){
    if(source==null)continue;
    if(source.slides?.length!==n || !source.slides.every((s,i)=>s && (s.page??i+1)===i+1 && (name!=='manifest'||(s.index??i)===i)))
      throw Error(name+' slide count or order does not match storyboard');
  }
  return plan.slides.map((slide,i)=>{
    const page=i+1;
    const draft=brief?.slides[i],render=visual?.slides[i].candidate;
    const objects=manifest?.slides[i].objects??[];
    const layout=slide.layout??slide.composition;
    if(typeof layout!=='string'||!layout.trim()) throw Error('Missing layout on page '+page);
    const kind=draft?.kind??slide.kind??(tableLayouts.has(layout)||emitted(objects,'table')?'table':
      ['art-cover','type-cover'].includes(layout)?'cover':'body');
    const copy=plan.story?.copy?.[i];
    const browser=manifest?.slides[i].browserText;
    const rendered=render?.pageText?.nonSpaceCharacters??render?.visibleCharacters;
    const browserCount=browser?.length?[...browser.map(o=>o.text).join('').normalize('NFC').replace(/\s/gu,'')].length:undefined;
    const characters=rendered??copy?.characters??browserCount;
    const source=rendered!=null?'render':copy?.characters!=null?'story':browserCount!=null?'browser':draft?'brief':null;
    const budget=copyBudget({title:'',...draft,kind,compare:false},plan.lang??brief?.lang,characters);
    if(characters==null&&!draft)budget.characters=null;
    const group=slide.comparisonGroup??draft?.comparisonGroup;
    return {page,slide,draft,render,objects,layout,kind,group,budget,source,composition:slide.composition??layout};
  });
}

function checkEvidence(row,lang,warn){
  const {page,layout,composition,draft:s,slide,objects}=row;
  const chart=layout==='bar-comparison'||['cost-bars','cost-summary','line-chart'].includes(composition)||emitted(objects,'chart');
  if(!s){
    if(chart&&!slide.evidence?.includes('common-scale')&&!slide.evidence?.includes('ordered-series'))
      warn(page,'chart-evidence','차트의 공통 단위나 시점 순서를 원문에서 확인하세요. 비교 기준이 다르면 표로 나누세요.');
    return;
  }
  if(s.compare){
    let valid=false;
    try{
      const [headers,...values]=s.rows;
      valid=values.length>=2&&compareRows(s.rows,lang).length===s.rows.length&&!comparisonBlocked(s,headers,values);
    }catch{ valid=false; }
    if(!valid) warn(page,'comparison-fit','전후 값의 단위와 모집단, 실측 여부가 같은지 확인하세요. 근거가 없으면 변화량 계산을 끄세요.');
  }
  if(!chart)return;
  const eligible=['cost-bars','cost-summary'].includes(composition)?costLayout(s)===composition:
    composition==='line-chart'?monthlyTrend(s,lang):canChart(s,lang);
  if(!eligible)warn(page,'chart-fit','차트에서 비교할 수 없는 값이 있습니다. 단위와 기간, 기준을 맞추거나 원자료를 표로 제시하세요.');
}

function repetitionReason(pages,plan){
  const group=pages[0].group;
  if(typeof group==='string'&&group.trim()&&pages.every(row=>row.group===group))return '명시한 비교 그룹';
  const purpose=[plan.direction,plan.genre,plan.audience,plan.purpose,plan.audiencePlan?.story,plan.audience?.story].join(' ');
  if(/교육|실습|훈련|\b(training|tutorial|workshop)\b/i.test(purpose)&&
    pages.every(x=>['ordered-flow','checklist','worked-example','readiness-checklist'].includes(x.layout)||
      ['procedure','practice','exercise'].includes(x.slide.intent)))return '교육의 일관된 점검 순서';
}

function signature(row){
  const boxes=new Set();
  for(const o of row.objects){
    const box=o.box?.px;
    if(!box||box.y>=640)continue;
    const rect=[box.x,box.y,box.w,box.h];
    if(rect.every(Number.isFinite))boxes.add([o.emittedTypes?.[0],...rect.map(n=>Math.round(n/24))].join('/'));
  }
  const {title,label,value,caption,note,items,body,rows}=row.draft??{};
  const copy=(row.objects.length?row.objects.filter(o=>(o.box?.px?.y??0)<640).map(o=>o.text):
    [title,label,value,caption,note,items,body,rows].flat(2)).join('').normalize('NFC').toLowerCase().replace(/\s/gu,'');
  const grams=new Set();
  for(let i=0;i+3<=copy.length;++i)grams.add(copy.slice(i,i+3));
  return {boxes,grams,render:row.render?.imageSha256};
}

function similar(a,b,minimum){
  if(Math.min(a.size,b.size)<minimum)return false;
  let common=0;
  for(const k of a)if(b.has(k))common++;
  return common>=.8*(a.size+b.size-common);
}

function comparePeer(base,signatures,peer,warn){
  const alt=rows(peer),id=peer.id??'참고 자료';
  const overlap=Math.min(base.length,alt.length);
  let opening=0,kindOpening=0,exactRenders=0,geometryMatches=0,textMatches=0;
  for(let i=0;i<overlap;++i){
    const a=signatures[i],b=signature(alt[i]);
    if(opening===i&&base[i].layout===alt[i].layout)opening++;
    if(kindOpening===i&&base[i].kind!=='body'&&base[i].kind===alt[i].kind)kindOpening++;
    if(a.render&&a.render===b.render)exactRenders++;
    if(similar(a.boxes,b.boxes,4))geometryMatches++;
    if(similar(a.grams,b.grams,12))textMatches++;
  }
  const pages=Math.max(base.length,alt.length);
  if(opening>=3)warn(1,'similar-opening',id+' 자료와 첫 '+opening+'장의 배치 유형이 같습니다. 이번 청중에게 필요한 첫 질문과 근거 순서를 확인하세요.');
  else if(kindOpening>=3)warn(1,'similar-opening',id+' 자료와 첫 '+kindOpening+'장의 원고 유형이 같습니다. 같은 순서가 이번 청중에게 필요한지 확인하세요.');
  if((exactRenders>=3&&exactRenders/pages>=.8)||(geometryMatches>=4&&geometryMatches/pages>=.8)||
      (textMatches>=3&&textMatches/pages>=.8)){
    warn(1,'reference-reuse',id+' 자료와 같은 순서에서 렌더링 '+exactRenders+'장 일치, 배치 '+geometryMatches+'장, 문구 '+textMatches+'장 유사. 원고의 재사용 의도와 청중별 차이를 확인하세요.');
  }
  return {id,peerPages:alt.length,opening,kindOpening,exactRenders,geometryMatches,textMatches};
}

export function auditDiversity({plan,brief,visual,manifest,peers=[]}){
  const pages=rows({plan,brief,visual,manifest});
  const warnings=[],exceptions=[],density=[];
  const warn=(page,code,detail)=>warnings.push({page,code,detail});
  const repeated=(items,code,detail)=>{
    const reason=repetitionReason(items,plan);
    if(reason)exceptions.push({pages:items.map(x=>x.page),code,detail,reason});
    else warn(items[0].page,code,detail);
  };
  let longestRun=0,run=0,dense=0;
  for(const [i,row] of pages.entries()){
    const {page,layout,budget:{characters,limit,over}}=row;
    run=pages[i-1]?.layout===layout?run+1:1;
    longestRun=Math.max(longestRun,run);
    if(run>=3&&pages[i+1]?.layout!==layout)repeated(pages.slice(page-run,page),'layout-run',
      (page-run+1)+'~'+page+'장에 '+layout+' 배치가 이어집니다. 비교 목적이 없다면 핵심 근거를 보여 주는 방식을 바꿔 보세요.');
    const pressure=characters==null?null:characters/limit;
    density.push({page,characters,limit,over,source:row.source,beat:row.slide.beat??null});
    if(over){
      // Expose the size of the edit without moving a scope condition, changing
      // a denominator, or quietly raising the threshold for a denser design.
      const excess=characters-limit;
      const note=[...String(row.draft?.note??'').normalize('NFC').replace(/\s/gu,'')].length;
      const capacity=note-excess;
      const budget=density.at(-1);
      budget.excess=excess;
      const canEdit=capacity>0 && note<=characters;
      if(canEdit)budget.noteCapacity=capacity;
      warn(page,'copy-density','화면 문구 '+characters+'자, 권장 '+limit+'자. '+excess+'자 초과. '+
        (canEdit?'다른 문구를 유지하면 보충 문구에 '+capacity+'자까지 쓸 수 있습니다. ':'')+
        '수치와 조건을 유지하고 발표자 노트로 옮길 설명을 검토하세요.');
    }
    dense=row.kind!=='cover'&&pressure>=.9?dense+1:0;
    if(dense===3)warn(page,'dense-run',(page-2)+'~'+page+'장의 글자 수가 각각 권장 한도의 90% 이상입니다. 중간에 그림이나 핵심 수치로 요약할 부분을 확인하세요.');
    checkEvidence(row,plan.lang??brief?.lang,warn);
  }
  for(const [layout,items] of Object.entries(Object.groupBy(pages,s=>s.layout))){
    const share=items.length/pages.length;
    if(share>.35&&items.length>1)repeated(items,'layout-dominance',
      layout+' 배치가 '+pages.length+'장 중 '+items.length+'장('+pct(share)+')입니다. 35%를 넘겨 반복한 이유를 확인하세요.');
  }
  const referenceMatches=[];
  if (plan.audience) for (const [id,layouts] of Object.entries(sequences)) {
    let opening=0,matches=0;
    for (const [i,p] of pages.entries()) {
      if (p.layout!==layouts[i]) continue;
      matches++;
      if (opening===i) opening++;
    }
    const share=matches/Math.max(layouts.length,pages.length);
    if (opening>=3 || (share>=.8 && matches>=4)) referenceMatches.push({id,opening,matches,share});
  }
  if (referenceMatches.length) warn(1,'reference-sequence',referenceMatches.map(r=>
    r.id+(r.opening>=3?' 도입 '+r.opening+'장':' 전체 배치 '+pct(r.share))).join(', ')+' 일치. 같은 배치를 유지할 이유를 확인하세요.');
  const signatures=peers.length?pages.map(signature):[];
  const comparisons=peers.map(peer=>comparePeer(pages,signatures,peer,warn));
  return {schema:1,pages:pages.length,layoutCounts:count(pages.map(p=>p.layout)),
    compositionCounts:count(pages.map(p=>p.composition)),
    variantCounts:count(pages.map(p=>p.slide.variant).filter(Boolean)),
    beatCounts:count(pages.map(p=>p.slide.beat).filter(Boolean)),
    longestRun,density,comparisons,referenceMatches,exceptions,warnings};
}

export async function readAuditDeck(directory){
  const read=async (file,optional=false)=>{
    try{return JSON.parse(await readFile(join(directory,file),'utf8'));}
    catch(err){if(!optional||err.code!=='ENOENT')throw err;}
  };
  const plan=await read('storyboard.json');
  const visual=await read('visual-review/report.json',true);
  const manifest=await read('deck.hybrid.manifest.json',true);
  const brief=(await read('presented.json',true))?.brief??await read('brief.json',true);
  return {id:basename(resolve(directory)),plan,visual,manifest,brief};
}

if(import.meta.main){
  try{
    const dirs=process.argv.slice(2);
    const usage='Usage: node diversity-audit.mjs BUILD_DIRECTORY [OTHER_BUILD_DIRECTORY ...]';
    if(!dirs.length)throw Error(usage);
    if(dirs[0]==='--help'){console.log(usage);process.exit(0);}
    const [deck,...peers]=await Promise.all(dirs.map(readAuditDeck));
    console.log(JSON.stringify(auditDiversity({...deck,peers}),null,2));
  }catch(error){console.error(error.message);process.exitCode=1;}
}
