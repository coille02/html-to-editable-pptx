import {createHash} from 'node:crypto';
import {evidenceChoice} from './body-layouts.mjs';
import {canChart, costLayout} from './reference-layout-charts.mjs';

export const storyTypes = {
  executive: ['경영진 보고','yellow-editorial','proposal outcome cost problem constraint options design evidence route risk lesson decision', /경영진|임원|이사회|운영 실적|의사결정|executive|board brief/i],
  technology: ['기술 소개','technical-diagram','design constraint problem evidence options route outcome proposal cost decision risk lesson', /구성도|설계|기술 소개|아키텍처|architecture|technical|engineering/i],
  incident: ['장애 분석','charcoal-bold','problem outcome route design evidence constraint options cost proposal risk decision lesson', /장애 분석|장애 회고|장애 보고|타임라인|postmortem|outage|incident/i],
  investment: ['투자 제안','data-focus','problem options proposal cost outcome risk constraint design evidence route lesson decision', /투자|구매|도입 제안|투입 비용|investment|purchase|business case/i],
  product: ['제품 발표','photo-driven','problem design route outcome evidence constraint options proposal cost risk decision lesson', /사용 장면|서비스 시연|브랜드 전시|신제품|기능 소개|제품 발표|product launch|product demo/i],
  training: ['기술 교육','technical-diagram','problem design route constraint evidence risk options cost outcome proposal decision lesson', /당직 교육|실습|교육|사용법|워크숍|training|workshop|tutorial/i],
  research: ['연구 발표','minimal-white','problem constraint design route evidence outcome risk cost options proposal decision lesson', /가설|연구|논문|실험|research|experiment|hypothesis/i],
  strategy: ['전략 발표','yellow-editorial','problem outcome options proposal design cost evidence risk constraint route decision lesson', /전략|로드맵|중장기|전사 계획|strategy|roadmap/i],
  case: ['사례 중심','illustrated','problem route constraint design evidence outcome options risk proposal cost decision lesson', /조직문화|사용 경험|사례|인터뷰|경험담|case study|interview/i],
  conference: ['콘퍼런스','conference','constraint problem options evidence design route outcome cost proposal decision risk lesson', /키노트|콘퍼런스|컨퍼런스|세미나|keynote|conference|summit/i]
};
export const audienceNames=['auto','executive','engineer','conference'];
const preferences = {
  executive: ['executive','investment','strategy'],
  engineer: ['technology','training','research'],
  conference: ['conference','case','product'],
  auto: []
};
// Example keys are navigation only. Never import reference numbers or decisions.
export const references = {
  executive:['results','kakaopay-yellow','decision'], technology:['ceph-ops','snap-gke','demo'],
  incident:['postmortem','kakaopay'], investment:['ceph-proposal','decision'],
  product:['launch','demo','brand'], training:['training','idc'], research:['research','ux'],
  strategy:['strategy','culture','aws-context'], case:['ux','culture','gpt-live'],
  conference:['conference','brand','snap-gke']
};
const roles = [
  ['decision', /승인 요청|결정 요청|승인 조건|발주 조건|채택 요청|approval request|decision needed/i],
  ['risk', /위험|미해결|예외|주의|검증 과제|확인 과제|한계점|risk|exception|caution/i],
  ['constraint', /[?？]$|제약|한도|시간 안에|부하|여유|병목|제한|constraint|limit|bottleneck/i],
  ['lesson', /교훈|배운 점|시사점|남은 질문|정리|takeaway|lesson/i],
  ['proposal', /예산안|투자안|제안액|투자 요청|전환 제안|검토안|승인안|예산 요청|proposal|funding/i],
  ['outcome', /효과|성과|절감|개선 결과|영향|효율|impact|benefit|savings|outcome/i],
  ['cost', /비용|금액|견적|명세|운영비|투자비|cost|budget|price/i],
  ['problem', /배경|현황|과제|이유|문제|한계|장애|어려움|현행|problem|challenge|failure|context/i],
  ['options', /대안|선택|비교안|방식별|대조|alternative|option|choice/i],
  ['design', /설계|구성|구조|경로|복제|토폴로지|원리|architecture|design|structure|topology/i],
  ['route', /절차|순서|일정|계획|이관|시연|실습|과정|로드맵|timeline|schedule|procedure|demo/i],
  ['evidence', /시험|검증|점검|실측|측정|실험|결과|근거|실적|성능|검사|test|evidence|proof|benchmark/i]
];
function roleOf(slide) {
  for(const text of [slide.title,slide.label]){
    const role=roles.find(([,match])=>match.test(text));
    if(role)return role[0];
  }
  return {lead:'outcome',metrics:'evidence',steps:'route',architecture:'design',actions:'decision',table:'evidence'}[slide.kind]??'evidence';
}

function ranked(text, audience, story) {
  if (!audienceNames.includes(audience)) throw Error('Unknown audience. Choose '+audienceNames.join(', '));
  if (story!=='auto' && !Object.hasOwn(storyTypes,story)) throw Error('Unknown story. Choose '+Object.keys(storyTypes).join(', '));
  // A provenance marker is not a genre. Prefer an explicit source heading to incidental terms.
  text=text.replace(/가상\s*사례|\b(?:fictional|hypothetical|simulated) case(?: study)?\b/gi,'');
  const heading=text.split('\n',1)[0];
  return Object.entries(storyTypes).map(([id,[label,style,path,pattern]])=>{
    const affinity=preferences[audience].indexOf(id);
    const score=(affinity===-1?0:[20,9,6][affinity])+(pattern.test(text)?5:0)+
      (pattern.test(heading)?5:0);
    return {id,label,style,order:path.split(' '),score};
  }).sort((a,b)=>Number(b.id===story)-Number(a.id===story)||b.score-a.score);
}

export function authorDirection(source,audience='auto',story='auto') {
  const [top]=ranked(source,audience,story);
  return 'Audience: '+audience+'. Plan a '+top.id+' talk, selecting only supported content. Prefer this order: '+
    top.order.join(', ')+'. Use an appropriate opening and conclusion. Vary the kinds in response to the evidence. '+
    'Do not insert a lead, steps, numbers, or proposed decisions merely to fill a pattern. Each section must stand on its own. Keep all required limits and qualifiers with the claim.';
}

function beatFor(s,i,n) {
  if(!i)return 'opening';
  if(i===n-1)return 'closing';
  if(s.kind==='lead')return 'focus';
  if(['architecture','steps'].includes(s.kind))return 'diagram';
  if(s.kind==='actions'&&s.items.length===2)return 'pause';
  return s.kind==='metrics'?'focus':'reading';
}

function schedule(entries,order) {
  const ranks=new Map(order.map((name,i)=>[name,i]));
  const left=entries.slice(1).sort((a,b)=>ranks.get(a.role)-ranks.get(b.role));
  const out=[entries[0]];
  while(left.length){
    const previous=out.at(-1);
    const next=left[0];
    // Keep chronology and steps in source order. Only move independent, nearby evidence.
    const swap=out.length>1 && previous.slide.kind===next.slide.kind &&
      ['metrics','table'].includes(next.slide.kind) && next.role!==previous.role &&
      left.length>=3 && ['lead','architecture'].includes(left[1].slide.kind) &&
      ranks.get(left[1].role)-ranks.get(next.role)<=2;
    out.push(left.splice(swap?1:0,1)[0]);
  }
  return out;
}

function express(s,role,audience,lang) {
  const keep={slide:s,reason:s.layout?'author':'automatic'};
  if(s.layout||s.kind==='cover')return keep;
  const technical=audience==='engineer';
  if(s.kind==='architecture'){
    if(evidenceChoice(s))return {slide:s,reason:'preserve-evidence'};
    const layout=technical?'topology-map':audience==='conference'?'branch-path':'scope-map';
    return {slide:s,preferredLayout:layout,reason:'branch'};
  }
  if(s.kind==='table'){
    if (technical && (costLayout(s) || canChart(s,lang)))return {slide:s,preferredLayout:'number-table',reason:'exact-values'};
    if (audience!=='auto' && !costLayout(s) && canChart(s,lang))return {slide:s,preferredLayout:'bar-comparison',reason:'comparable-values'};
  }
  if(s.kind==='metrics'&&technical && s.items.every(row=>row.every(c=>typeof c==='string'&&c.trim()))){
    const {items,...content}=s;
    // Expose a shared measurement on the value axis so each row/value pair stays attributable.
    const suffix=items[0][0].trim().match(/\s+([가-힣A-Za-z]+)$/)?.[1];
    const shared=suffix && items.every(([k])=>k.endsWith(' '+suffix) && k.trim()!==suffix);
    const rows=shared?items.map(([k,...values])=>[k.slice(0,-suffix.length).trimEnd(),...values]):items;
    const header=lang==='ko'?['항목',shared?suffix:'값','구분']:['Metric',shared?suffix:'Value','Status'];
    return {slide:{...content,kind:'table',rows:[header,...rows]},preferredLayout:'number-table',reason:'exact-values'};
  }
  if(s.kind==='actions'&&s.items.length===2){
    const layout=role==='decision'?'decision-split':technical?'checklist':audience==='conference'?'editorial-index':'evidence-pair';
    return {slide:s,preferredLayout:layout,reason:'paired-points'};
  }
  return keep;
}

const labels={ko:{executive:'경영진 검토',engineer:'기술 검토',conference:'기술 발표'},en:{executive:'Executive review',engineer:'Design review',conference:'Conference'}};
export function audiencePlan(brief,notes,{audience='auto',story='auto',style,keepOrder=false,sourceText=''}={}) {
  if(!brief.slides.length || notes && notes.length!==brief.slides.length)throw Error('Expected one note per section.');
  const input=brief.slides.map((slide,i)=>({slide,index:i+1,role:i?roleOf(slide):'opening'}));
  const heading=[sourceText.trim().split('\n',1)[0],brief.source].filter(Boolean).join(' · ');
  const text=[heading||brief.slides[0].title,...brief.slides.map(s=>s.title+' '+s.label),sourceText].join('\n');
  const sequenceBound=/시연|따라\s*하기|단계별\s*실습|순서대로|타임라인|\b(walkthrough|demo|step.by.step|timeline)\b/i.test(heading+' '+brief.slides[0].title)||
    notes?.some(n=>/시연을 마|앞(?:선|의)? (?:장|슬라이드)|다음 (?:장|슬라이드)에서|\b(previous|next) slide\b/i.test(n.talk));
  if(sequenceBound)keepOrder=true;
  const candidates=ranked(text,audience,story);
  const outlines=[];
  for(const c of candidates){
    const sequence=schedule(input,c.order).map(s=>s.index);
    if(outlines.some(p=>p.sequence.join()===sequence.join()))continue;
    outlines.push({story:c.id,label:c.label,score:c.score,sequence});
    if(outlines.length===3)break;
  }
  const first=candidates[0];
  const order=keepOrder?input:schedule(input,first.order);
  const mode=audience!=='auto'?audience:audienceNames.find(a=>preferences[a].includes(first.id))??'auto';
  const slides=[],sections=[];
  for(const [i,entry] of order.entries()){
    const {slide:s,index,role}=entry;
    const {slide,reason,preferredLayout}=express(s,role,mode,brief.lang);
    const hint=labels[brief.lang][audience];
    const prefix=hint&&s.kind==='cover'&&!s.layout?hint+' · '+s.label:'';
    slides.push(prefix && (prefix+slide.title).replace(/\s/g,'').length<=(brief.lang==='ko'?40:80)?{...slide,label:prefix}:slide);
    sections.push({page:i+1,originalPage:index,role,reason,preferredLayout,beat:beatFor(slide,i,order.length)});
  }
  const inputSha256=createHash('sha256').update(JSON.stringify({brief,notes})).digest('hex');
  return {brief:{...brief,slides},notes:notes&&order.map(o=>notes[o.index-1]),
    record:{audience,story:first.id,references:references[first.id],style:style??first.style,inputSha256,keepOrder,orderReason:sequenceBound?'sequence':keepOrder?'pinned':'story',outlines,sections}};
}
