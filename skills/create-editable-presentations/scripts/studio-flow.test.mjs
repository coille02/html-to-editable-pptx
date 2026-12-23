import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studioFlow} from './studio-flow.mjs';

const api={
  text:(id,cls,copy)=>'<p id="'+id+'">'+copy+'</p>',
  shape:id=>'<i id="'+id+'"></i>'
};
const heading={title:'신청부터 처리까지',label:'신청 안내',note:'세 단계가 끝나면 담당자 확인'};
const steps={...heading,kind:'steps',items:[
  ['처음','접수','이름 확인'],['다음','검토','수령 조건 확인'],['마지막','전달','도착 안내']
]};
const matrix={...heading,kind:'table',rows:[
  ['항목','질문','팀이 정할 기준'],['신청','대상은?','이전 행사와 이번 행사 대상을 구분'],
  ['심사','완료일은?','운영자가 확정'],['통지','안내 수단은?','신청인이 선택']
]};
const table='<table data-deck-native="table"><tr><td>입력 값</td></tr></table>';
const draw=(s,composition,overrides={})=>studioFlow(s,api,{
  auto:true,composition,layout:s.kind==='steps'?'ordered-flow':'comparison-table',table,...overrides
});

test('Side process and longer instructions retain every text role and native marker',()=>{
  const long={...steps,items:[...steps.items.slice(0,2),['마지막','전달','실제로 받은 사람과 신청인이 일치하는지 담당자에게 확인']]};
  for(const [s,composition,variant,mark] of [[steps,'process-track','stages','dot'],[long,'ordered-flow','walkthrough','joint']]){
    const result=draw(s,composition);
    assert.equal(result.variant,variant);
    assert.deepEqual([...result.html.matchAll(/<p id="(.*?)">(.*?)<\/p>/g)].map(m=>m[2]),
      [s.label,s.title,...s.items.flat(),s.note]);
    for(const n of [1,2,3])for(const role of ['topic','value','detail',mark]){
      assert.equal(result.html.split('id="item-'+n+'-'+role+'"').length,2);
    }
  }
  assert.equal(draw(steps,'ordered-flow'),null);
  assert.equal(draw({...steps,note:'신청 관련 '.repeat(16)},'process-track'),null);
});

test('Long comparison matrices use the original editable table without transposing or deriving cells',()=>{
  const mixed={...matrix,rows:matrix.rows.map((row,i)=>i?[row[0],i+'건 중 1건',row[2]]:row)};
  for(const [s,treatment] of [[matrix,'criteria-table'],[mixed,'outcomes-table']]){
    const result=draw(s,'comparison-table');
    assert.equal(result.variant,treatment);
    assert.equal(result.html.split(table).length,2);
    assert.equal([...result.html.matchAll(/--col\d:([\d.]+)px/g)].reduce((v,m)=>v+Number(m[1]),0).toFixed(1),'1152.0');
  }
  assert.equal(draw(mixed,'comparison-table',{table:undefined}),null);
  assert.equal(draw({...mixed,compare:true},'comparison-table'),null);
  assert.equal(draw({...matrix,rows:matrix.rows.map(row=>row.slice(0,2))},'comparison-table'),null);
  assert.equal(draw({...matrix,rows:matrix.rows.map(row=>row.map(()=>'가'.repeat(17)))},'comparison-table'),null);
});

test('Preserve manual, illustrated and specialized choices',()=>{
  for(const [s,composition] of [[matrix,'comparison-table'],[steps,'process-track']]){
    assert.equal(draw({...s,layout:composition},composition),null);
    for (const options of [{auto:false},{art:{}},{layout:'month-plan'}]) assert.equal(draw(s,composition,options),null);
  }
});
