#!/usr/bin/env node
// Keep the visual decision outside the facts. The plan selects a composition;
// the author supplies the narrative, measurements, source notes and HTML.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const directions = {
  keynote: ['opening','thesis','focus','divider'],
  conference: ['inference','benchmark','routing','sequence','impact','pipeline','resilience'],
  engineering: ['topology','routing','sequence','pipeline','resilience','boundary'],
  operations: ['procedure','diagnosis','boundary','incident','sequence','symptom','investigation','handoff'],
  editorial: ['thesis','context','story','timeline','case'],
  analytical: ['benchmark','cost','trend','impact','distribution','correlation','comparison'],
  product: ['walkthrough','case','feature','demo'],
  executive: ['decision','context','comparison','actions','cost','rollout'],
  proposal: ['problem','alternatives','decision','rollout','cost','scope'],
  briefing: ['scope','focus','impact','actions','availability']
};
// Break close ties with what the audience needs from the talk. Keep custom
// directions possible for house templates or a language outside this glossary.
const cues = {
  conference:/컨퍼런스|콘퍼런스|기술 세미나|행사 발표|conference|re:invent/i,
  operations:/장애 대응|실습|당직|운영 교육|runbook|on.call|training/i,
  executive:/경영진|임원|이사회|executive|board meeting/i,
  editorial:/동향|연구|연감|리서치|research|industry trends/i,
  product:/시연|데모|사용 화면|demo|walkthrough/i,
  proposal:/사업 제안|제안서|투자 심의|proposal/i,
  keynote:/기조연설|keynote/i,
  analytical:/벤치마크|정량 분석|통계 분석|benchmark|quantitative/i,
  engineering:/아키텍처|설계 검토|토폴로지|architecture|design review/i,
  briefing:/현황 보고|주간 보고|status update|weekly report/i
};
const preferences={
  operations:['stop-go','checklist','decision-tree','response-timeline','milestones'],
  analytical:['number-table','period-table','paired-table','comparison-table'],
  keynote:['statement','hero-stat','art-cover'],
  executive:['decision-split','option-matrix','next-steps','grouped-register']
};
// Only encode meaningful alternatives. Direct author choices always win.
const modes = {
  opening:['art-cover','type-cover'], thesis:['editorial-index','statement'], focus:['hero-stat','annotated-evidence'],
  inference:['signal-path','architecture'], benchmark:['bar-comparison','dot-comparison','number-table'],
  routing:['branch-path','decision-table'], sequence:['message-sequence','ordered-flow'],
  topology:['topology-map','layered-system'], resilience:['replica-pair','failover-sequence'],
  pipeline:['parallel-streams','ordered-flow'], incident:['before-after','response-timeline'],
  case:['worked-example','evidence-pair'], procedure:['checklist','ordered-flow'],
  actions:['priority-list','next-steps'], decision:['decision-split','option-matrix'],
  diagnosis:['decision-tree','decision-table'], timeline:['dated-timeline','milestones'],
  handoff:['handoff-log','grouped-register'], symptom:['hero-stat','annotated-evidence'],
  investigation:['checklist','decision-tree'],
  rollout:['phases','milestones'], boundary:['stop-go','decision-tree'],
  trend:['line-chart','period-table'], distribution:['histogram','range-table'],
  correlation:['scatterplot','paired-table'], comparison:['comparison-table','before-after'],
  cost:['cost-breakdown','number-table'], impact:['paired-stat','hero-stat'],
  availability:['status-matrix','grouped-register'], walkthrough:['annotated-capture','ordered-flow'],
  demo:['annotated-capture','worked-example'], divider:['statement','full-image'],
  story:['narrative','annotated-evidence'], feature:['annotated-capture','feature-overview','worked-example'],
  problem:['statement','evidence-pair'], scope:['scope-map','grouped-register'],
  alternatives:['option-matrix','decision-split'], context:['editorial-index','statement']
};
const needs = {
  'art-cover':'artwork','full-image':'artwork','annotated-capture':'capture',
  'bar-comparison':'common-scale','dot-comparison':'common-scale',
  'line-chart':'ordered-series','scatterplot':'paired-observations','histogram':'bins',
  'paired-stat':'two-metrics','decision-split':'two-states','parallel-streams':'parallel',
  'cost-breakdown':'basis','message-sequence':'actors','replica-pair':'replicas','branch-path':'branches'
};
const clean = s => typeof s==='string' && s.trim();
const label = s => clean(s) && /^[a-z][a-z0-9-]{0,63}$/.test(s);
export function planStory(input){
  const {lang,audience,purpose,slides,direction}=input||{};
  if(!['ko','en'].includes(lang)||!clean(audience)||!clean(purpose)||!Array.isArray(slides)||!slides.length)
    throw Error('Supply lang, audience, purpose and at least one slide.');
  const context=audience+' '+purpose;
  const ranking=Object.entries(directions).map(([name,roles])=>({name,
    score:slides.filter(s=>roles.includes(s?.intent)).length+(cues[name].test(context)?2:0)
  })).sort((a,b)=>b.score-a.score);
  if (direction !== undefined && !clean(direction)) throw Error('Define a design direction or leave it open.');
  const result={lang,audience,purpose,direction:direction|| (ranking[0].score?ranking[0].name:'custom'),
    alternatives:ranking.filter(t=>t.score && t.name!==direction).map(t=>t.name).filter(n=>n!==(direction||ranking[0].name)).slice(0,2),
    brand:input.brand,slides:[],review:[]};
  for(const [i,s] of slides.entries()){
    const n=i+1;
    if(!label(s?.intent)||!clean(s?.question)||!clean(s?.reason))throw Error('Slide '+n+' needs intent, question and selection reason.');
    const {intent,question,reason,evidence=[],options=[],layout}=s;
    if(![evidence,options].every(a=>Array.isArray(a)&&a.every(label)))throw Error('Invalid options or evidence on '+n);
    const candidates=[...new Set([...options,...(Object.hasOwn(modes,intent)?modes[intent]:[])])].filter(v=>!Object.hasOwn(needs,v)||evidence.includes(needs[v]));
    if(!candidates.length|| (layout!==undefined&&!candidates.includes(layout)))throw Error('No supported choice for slide '+n+'. Check evidence flags or supply a custom option.');
    // An incident alone does not imply a training session. Keep the
    // straightforward narrative first when audience context is absent.
    const hasCue=Object.hasOwn(cues,result.direction) && cues[result.direction].test(context);
    const preferred=(direction||hasCue) && Object.hasOwn(preferences,result.direction)
      ? preferences[result.direction] : [];
    const exact=evidence.includes('exact-values') && candidates.find(v=>v.endsWith('-table'));
    const chosen=layout||options.find(v=>candidates.includes(v))||exact||preferred.find(v=>candidates.includes(v))||candidates[0];
    const entry={page:n,intent,question,evidence,candidates,layout:chosen,reason};
    if(s.comparisonGroup!==undefined && !clean(s.comparisonGroup))throw Error('Invalid comparison group on '+n);
    if(s.comparisonGroup)entry.comparisonGroup=s.comparisonGroup;
    result.slides.push(entry);
    const previous=result.slides.slice(-3);
    if(previous.length===3 && previous.every(v=>v.layout===chosen) &&
      !(s.comparisonGroup&&previous.every(v=>v.comparisonGroup===s.comparisonGroup))){
      result.review.push({page:n,reason:'Check repeated layout against the questions.',layout:chosen});
    }
  }
  return result;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try {
    if(process.argv.length!==3)throw Error('Usage: node scripts/plan-story.mjs story.json > storyboard.json');
    console.log(JSON.stringify(planStory(JSON.parse(await readFile(process.argv[2],'utf8'))),null,2));
  } catch(e){console.error(e.message);process.exitCode=1}
}
