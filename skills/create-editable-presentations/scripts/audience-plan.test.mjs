import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {storyTypes,audiencePlan,authorDirection,references} from './audience-plan.mjs';
import {checkSections} from './compare-audiences.mjs';
import {styleNames} from './stage-styles.mjs';

const slides=[
  ['cover','기술 소개'],['steps','이관 순서'],['architecture','구성도'],['lead','투자안'],
  ['lead','한도'],['table','계산 근거'],['actions','승인 요청'],['metrics','절감 효과'],
  ['actions','위험'],['actions','교훈'],['actions','과제'],['actions','대안'],['table','비용']
].map(([kind,title])=>({kind,title,label:'검토',...({
  steps:{items:[['5월','설계','설계안'],['6월','이관','전환'],['7월','점검','마감']]},
  architecture:{items:[['A','첫째'],['B','둘째'],['C','셋째']]},
  actions:{items:[['검토','사전 검토'],['승인','승인 요청']]},
  table:{rows:[['항목','기준'],['일정','회차'],['범위','비용']]},
  metrics:{items:[['이전','10건','상반기'],['현재','15건','하반기']]}
})[kind]}));
const b={lang:'ko',slides};
const notes=slides.map(({title})=>({talk:title,sources:['공통 근거']}));
test('each path is a complete permutation with the right notes and a deterministic shortlist',()=>{
  const paths=new Set();
  for(const story of Object.keys(storyTypes)){
    const r=audiencePlan(b,notes,{story});
    assert.equal(r.record.story,story);
    assert.ok(styleNames.includes(r.record.style));
    assert.equal(new Set(r.record.sections.map(e=>e.role)).size,13);
    assert.equal(r.record.outlines.length,3);
    assert.deepEqual(r.record.outlines[0].sequence,r.record.sections.map(s=>s.originalPage));
    paths.add(r.record.outlines[0].sequence.join());
    checkSections(r.record,r.brief.slides,r.notes,notes);
    assert.deepEqual(r,audiencePlan(b,notes,{story}));
    assert.ok(authorDirection('x','auto',story).includes(story));
  }
  assert.equal(paths.size,10);
});
test('the same technical proposal opens with the ask, structure or constraint respectively',()=>{
  const seen=new Set();
  for(const [audience,title] of [['executive','투자안'],['engineer','구성도'],['conference','한도']]){
    const r=audiencePlan(b,notes,{audience});
    seen.add(r.record.inputSha256);
    assert.equal(r.brief.slides[1].title,title);
    assert.equal(r.notes[1].talk,title);
    const data=r.brief.slides.find(s=>s.title==='절감 효과');
    if(audience==='engineer')assert.deepEqual(data.rows.slice(1),slides[7].items);
    else assert.equal(data.kind,'metrics');
    assert.equal(r.record.sections.at(-1).beat,'closing');
  }
  assert.equal(seen.size,1);
  assert.equal(b.slides[7].kind,'metrics');
});
test('pinned order keeps notes and explicit layouts, mismatches fail closed',()=>{
  const fixed=structuredClone(b);
  fixed.slides[2].layout='scope-map';
  const r=audiencePlan(fixed,notes,{audience:'engineer',keepOrder:true});
  assert.deepEqual(r.notes,notes);
  assert.equal(r.brief.slides[2].layout,'scope-map');
  assert.throws(()=>audiencePlan(b,notes.slice(1)),/note/);
  assert.throws(()=>audiencePlan(b,notes,{story:'toString'}),/Unknown story/);
  assert.throws(()=>audiencePlan(b,notes,{audience:'x'}),/Unknown audience/);
  assert.throws(()=>checkSections(r.record,slides,[...notes].reverse(),notes),/mapping/);
  r.record.sections[1].originalPage=1;
  assert.throws(()=>checkSections(r.record,slides,notes,notes),/duplicate/);
});
test('every suggested example resolves to an editable file or rebuildable source, all twenty are reachable',async()=>{
  const read=async path=>readFile(new URL('../assets/'+path,import.meta.url));
  const {examples}=JSON.parse(await read('examples.json'));
  const {decks,pptxIncluded}=JSON.parse(await read('collection67/index.json'));
  const keys=[...Object.keys(examples),...decks.map(d=>d.key)];
  assert.equal(keys.length,20);
  assert.deepEqual(new Set(Object.values(references).flat()),new Set(keys));
  for(const {directory,deck} of Object.values(examples))assert.equal((await read(directory+'/'+deck)).toString('ascii',0,2),'PK');
  assert.ok((await read('collection67/rebuild.mjs')).length);
  for(const {deck,brief,source,notes} of decks){
    for(const input of [brief,source,notes])assert.ok((await read('collection67/'+input)).length);
    if(pptxIncluded!==false)assert.equal((await read('collection67/'+deck)).toString('ascii',0,2),'PK');
  }
});

test('an explicit Korean approval request is a closing action', async()=>{
  const {reviewStory}=await import('./story-review.mjs');
  const s=Array.from({length:10},(_,i)=>({kind:'actions',title:i===9?'전환 승인 요청':'배경',label:'검토',items:[['항목','설명']]}));
  const report=reviewStory(s,s.map(()=>({composition:'checklist'})));
  assert.equal(report.roles.at(-1),'request');
  assert.equal(report.issues.some(w=>w.code==='closing'),false);
});

const gallery=async file=>JSON.parse(await readFile(new URL('../assets/collection67/'+file,import.meta.url)));
test('genre comes from the stated purpose, while simulation labels and demo order survive',async()=>{
  for(const [key,story] of Object.entries({conference:'conference',demo:'product',launch:'product',strategy:'strategy',postmortem:'incident',results:'executive'})){
    const x=await gallery(key+'/brief.json');
    const n=await gallery(key+'/notes.json');
    const {record,brief}=audiencePlan(x,n);
    assert.equal(record.story,story);
    assert.match(brief.slides[0].label,/가상 사례/);
    if(key==='demo')for(const audience of ['auto','executive','engineer','conference']){
      const result=audiencePlan(x,n,{audience});
      assert.equal(result.record.orderReason,'sequence');
      assert.deepEqual(result.notes,n);
      assert.deepEqual(result.record.sections.map(s=>s.originalPage),[1,2,3,4]);
    }
  }
});

test('measure status stays attached to an engineering table and is validated against the source',async()=>{
  const {validateBrief}=await import('./brief-validation.mjs');
  const sourceText=await readFile(new URL('../assets/server-patch/source.txt',import.meta.url),'utf8');
  const slide={kind:'metrics',label:'시범 점검',title:'진행 결과와 목표',
    items:[['완료율','98% 이상','목표'],['11월 완료율','97.5%','실적']],note:'기존 서버 기준'};
  const {brief}=audiencePlan({lang:'ko',source:'원문',slides:[slides[0],slide]},undefined,{audience:'engineer',sourceText});
  validateBrief(brief,{sourceText});
  assert.deepEqual(brief.slides[1].rows[1],slide.items[0]);
  brief.slides[1].rows[1][2]='실적';
  assert.throws(()=>validateBrief(brief,{sourceText}),/target/);
});

test('a hypothesis never turns into a causal diagram in an audience-specific render',async()=>{
  const {renderReference}=await import('./reference-layouts.mjs');
  const x={lang:'ko',source:'점검 기록',slides:[slides[0],{kind:'architecture',title:'장애 가설',label:'영향 조사 현황',
    items:[['관찰','같은 시각 쓰기 지연 증가'],['가설','읽기 부하와의 관계 미확인'],['영향','다른 지역의 영향 조사 중']],note:'검토 현황'}]};
  for(const audience of ['executive','engineer','conference']){
    const {brief,record}=audiencePlan(x,undefined,{audience});
    const {plan,html}=await renderReference(brief,{style:record.style,preferredLayouts:record.sections.map(s=>s.preferredLayout)});
    assert.equal(plan.slides[1].composition,'evidence-review');
    assert.doesNotMatch(html.split('<section ')[2],/data-pptx-shape="line"/);
  }
});

test('an audience can suggest a narrower diagram without pinning it or losing the original fallback',async()=>{
  const {renderReference}=await import('./reference-layouts.mjs');
  const old=JSON.parse(await readFile(new URL('../assets/ceph-ops/brief.json',import.meta.url)));
  const {brief,record}=audiencePlan(old,undefined,{audience:'executive'});
  const {plan}=await renderReference(brief,{style:record.style,preferredLayouts:record.sections.map(s=>s.preferredLayout)});
  assert.equal(plan.slides.length,11);
  assert.equal(plan.slides[1].explicit,false);
  assert.ok(plan.slides[1].candidates.length>=2);
});

test('common units and metric names survive conversion to a value axis',()=>{
  const metrics={kind:'metrics',label:'추정',title:'비용 효과',note:'시나리오별 추정',
    items:[['제안액 기준 절감액','5억 원','초과분 미반영'],['명세 기준 절감액','4억 원','초과분 반영']]};
  const r=audiencePlan({lang:'ko',slides:[slides[0],metrics]},undefined,{audience:'engineer'});
  assert.deepEqual(r.brief.slides[1].rows,[['항목','절감액','구분'],['제안액 기준','5억 원','초과분 미반영'],['명세 기준','4억 원','초과분 반영']]);
});
