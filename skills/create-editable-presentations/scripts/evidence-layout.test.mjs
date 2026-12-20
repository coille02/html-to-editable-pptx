import test from 'node:test';
import assert from 'node:assert/strict';
import {pickLayout,renderEvidence} from './evidence-layout.mjs';
import {compareRows} from './brief-validation.mjs';
const pick=(s,yellow=true)=>pickLayout(s,0,{slides:[s]},yellow?'kakaopay-yellow':'kakaopay');
const table={kind:'table',compare:true,rows:[['항목','이전','이후'],['지연','32초','8초'],['실패율','1%','0.5%']]};
test('Choosing a new presentation changes the evidence treatment',()=>{
  assert.equal(pick(table),'paired-bars');
  assert.equal(pick(table,false),'comparison-table');
  assert.equal(pick({...table,compare:false}),'short-table');
  assert.equal(pick({...table,rows:[...table.rows,['건수','40건','10건']]}),'comparison-table');
});
test('Keep a table for zero, near-zero or very wide values',()=>{
  for (const a of ['0초','0.01초','100,000초']) {
    assert.equal(pick({...table,rows:[table.rows[0],['지연',a,'8초'],table.rows[2]]}),'comparison-table');
  }
});
test('Scale each pair independently and preserve percentage points',()=>{
  const blank=()=>'', api={text:(id,c,v)=>v,shape:(id,c,s)=>s||'',attrs:blank,escape:s=>s,compareRows,design:'kakaopay-yellow'};
  const render=rows=>renderEvidence({...table,rows,title:'실적'},0,{lang:'ko',slides:[table]},api);
  const out=render(table.rows);
  assert.deepEqual([...out.matchAll(/width:([.\d]+)%/g)].map(m=>+m[1]),[100,25,100,50]);
  assert.match(out,/−0\.5%p/);
  assert.throws(()=>render([table.rows[0],['시간','42분','10초'],table.rows[2]]),/unit/);
});
test('Short and long explanations choose different branches',()=>{
  const s={kind:'architecture',items:[['신청','접수'],['승인','배포'],['보류','검토']]};
  assert.equal(pick(s),'vertical-fork');
  assert.equal(pick(s,false),'horizontal-fork');
  assert.equal(pick({...s,items:[[s.items[0][0],'처리 범위 안내'.repeat(8)],...s.items.slice(1)]}),'horizontal-fork');
});
test('Two decisions can share a prominent row while unrelated actions stay peers',()=>{
  const s={kind:'actions',items:[['승인 요청','신규 배포'],['보류 요청','기존 서버 교체']]};
  assert.equal(pick(s),'decision-pair');
  assert.equal(pick(s,false),'decision-ledger');
  assert.equal(pick({...s,items:[...s.items,['확장','검토']]}),'action-list');
  assert.equal(pick({...s,items:[...s.items,['미정 사항','담당자']]}),'decision-pair');
  assert.equal(pickLayout(s,0,{slides:[s,s]},'kakaopay-yellow'),'action-list');
});
