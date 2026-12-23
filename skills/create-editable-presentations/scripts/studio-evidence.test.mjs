import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {studioEvidence} from './studio-evidence.mjs';
import {renderReference} from './reference-layouts.mjs';

const metrics={kind:'metrics',title:'처리 단계별 시간',label:'측정치',note:'같은 환경에서 측정',
  items:[['수집','11초','입력 읽기'],['가공','19초','필터 적용'],['저장','최대 8초','쓰기 완료']]};
const ctx={auto:true,layout:'paired-stat',composition:'metric-columns'};
const api={text:(id,cls,text)=>'['+id+']'+text,shape:id=>'['+id+']'};

test('Numeric and categorical evidence retain all three records and exact qualifiers',()=>{
  const numbers=studioEvidence(metrics,api,ctx);
  assert.equal(numbers.variant,'measured-values');
  assert.ok(numbers.html.includes('[item-3-value]최대 8초'));
  const categories={...metrics,items:[['휴대폰','사진','촬영과 업로드'],['노트북','영상','재생'],['브라우저','문서','공동 편집']]};
  const rows=studioEvidence(categories,api,ctx);
  assert.equal(rows.variant,'attribute-rows');
  for(const [i,row] of categories.items.entries()) {
    for(const [j,id] of ['topic','value','detail'].entries())
      assert.ok(rows.html.includes('[item-'+(i+1)+'-'+id+']'+row[j]));
  }
});

test('Preserve manual layouts, pictures, mixed estimates and technical diagrams',()=>{
  for(const override of [{auto:false},{first:true},{art:{}},{composition:'cost-gap'}])
    assert.equal(studioEvidence(metrics,api,{...ctx,...override}),null);
  for(const override of [{layout:'paired-stat'},{compare:true},{note:'추가 설명'.repeat(14)},
    {items:[...metrics.items.slice(0,2),['기타','미집계','측정 예정']]}])
    assert.equal(studioEvidence({...metrics,...override},api,ctx),null);
  const pair={...metrics,kind:'actions',items:[['분석','기준 점검'],['제작','결과물 검토']]};
  for(const composition of ['paired-routes','two-stage','proposal'])
    assert.equal(studioEvidence(pair,api,{auto:true,layout:'evidence-pair',composition}),null);
});

test('Auto studio changes the four evidence layouts without dropping or renaming editable fields',async()=>{
  const fixtures=[
    ['snap-gke',[[4,'parallel-findings']]],
    ['aws-context',[[5,'measured-values']]],
    ['gpt-live',[[5,'attribute-rows'],[6,'review-brief']]]
  ];
  for(const [folder,expected] of fixtures) {
    const asset=path=>readFile(new URL('../assets/'+folder+'/'+path,import.meta.url),'utf8');
    const brief=JSON.parse(await asset('brief.json'));
    const {plan,html}=await renderReference(brief,{edition:'studio',theme:'auto',sourceText:await asset('source.txt')});
    const sections=html.match(/<section class="slide [\s\S]+?<\/section>/gu);
    for(const [page,variant] of expected) {
      const slide=brief.slides[page-1],section=sections[page-1];
      assert.equal(plan.slides[page-1].treatment,variant);
      assert.doesNotMatch(section,/class="note-rule"/);
      for(const field of ['label','title','note'])assert.ok(section.includes('data-deck-id="s'+page+'-'+field+'"'));
      for(const [i,row] of slide.items.entries()){
        const ids=row.length===2?['topic','detail']:['topic','value','detail'];
        for(const id of ids)assert.ok(section.includes('data-deck-id="s'+page+'-item-'+(i+1)+'-'+id+'"'));
      }
      const text=section.replace(/<[^>]+>|\s/gu,'');
      for(const copy of [slide.label,slide.title,...slide.items.flat(),slide.note])assert.ok(text.includes(copy.replace(/\s/gu,'')),copy);
    }
  }
});

test('Short labels still use rows when the planner suggests metric columns',async()=>{
  const values={kind:'metrics',label:'문서별 권한',title:'팀별 작업 범위',note:'부서별 기준 적용',
    items:[['연구팀','열람','설계 문서'],['영업팀','편집','영업 문서'],['감사팀','확인','지출 기록']]};
  const brief={lang:'ko',source:'원문',slides:[{kind:'cover',label:'접근 권한',title:'공유 문서 관리'},values]};
  const {plan}=await renderReference(brief,{edition:'studio',theme:'auto'});
  assert.equal(plan.slides[1].composition,'metric-columns');
  assert.equal(plan.slides[1].treatment,'attribute-rows');
});
