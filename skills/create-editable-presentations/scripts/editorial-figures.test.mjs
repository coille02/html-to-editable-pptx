import {test} from 'node:test';
import assert from 'node:assert/strict';
import {editorialFigure} from './editorial-figures.mjs';

const api={
  text:(id,cls,value)=>'<p>'+value+'</p>',
  shape:(id,cls,style,type='rect')=>'<i data-shape="'+type+'"></i>'
};
const heading={label:'진행 기록',title:'당일 진행',note:'예정 시각은 별도 기록'};
const steps=labels=>({...heading,kind:'steps',items:labels.map((label,i)=>[label,'절차 '+i,'원고 '+i])});
const draw=(slide,layout,overrides={})=>editorialFigure(slide,api,{layout,composition:layout,...overrides});

test('Elapsed distances follow the time labels. Never infer a day or force crowded marks.',()=>{
  const s=steps(['14시 05분','14시 10분','14시 20분']);
  const {html,variant}=draw(s,'ordered-flow');
  assert.equal(variant,'elapsed');
  const x=[...html.matchAll(/left:(\d+)px/g)].map(match=>+match[1]);
  assert.equal(x.length,3);
  assert.ok(Math.abs((x[1]-x[0])/(x[2]-x[0])-1/3)<.002);
  assert.deepEqual([...html.matchAll(/<p>(.*?)<\/p>/g)].map(m=>m[1]),[s.label,s.title,...s.items.flat(),s.note]);
  for(const values of [['23:40','23:55','00:14'],['09:00','09:01','10:00'],['12:06','12:06','12:06']]){
    assert.equal(draw(steps(values),'ordered-flow').variant,'fieldwork');
  }
});

test('Short procedures distinguish a delivery, a handoff, a workshop and a generic sequence',()=>{
  const scenarios=[
    ['route',['우체국','운송','집']],
    ['roles',['접수처','담당자','직원']],
    ['workshop',['찾기','스케치','발표']],
    ['sequence',['신청','접수','실행']]
  ];
  for(const [variant,labels] of scenarios){
    assert.equal(draw(steps(labels),'ordered-flow',{composition:'process'}).variant,variant);
  }
  assert.equal(draw({...steps(scenarios[0][1]),title:'긴 제목'.repeat(20)},'ordered-flow'),null);
});

test('Editable trees keep two independent arms and defer unverified claims to the review layout',()=>{
  const s={...heading,kind:'architecture',items:[['관문','메뉴 선택'],['저장','업로드'],['닫기','종료']]};
  for(const layout of ['branch-path','decision-tree','evidence-pair']){
    const {html}=draw(s,layout);
    assert.equal(html.match(/data-shape="line"/g).length,4);
    assert.deepEqual([...html.matchAll(/<p>(.*?)<\/p>/g)].map(m=>m[1]),[s.label,s.title,...s.items.flat(),s.note]);
    assert.equal(draw({...s,note:'검증 중인 가설'},layout),null);
  }
});

test('Tables and plots retain their original native objects without recomputing source data',()=>{
  const s={...heading,kind:'table',rows:[['단계','수량'],['접수','21건'],['확인','16건']]};
  for(const layout of ['comparison-table','bar-comparison','number-table']){
    const table='<div data-deck-native="'+(layout==='bar-comparison'?'chart':'table')+'">21건 16건</div>';
    assert.ok(draw(s,layout,{table}).html.includes('<main>'+table+'</main>'));
    assert.equal(draw({...s,compare:true},layout,{table}),null);
    assert.equal(draw(s,layout),null);
  }
});
