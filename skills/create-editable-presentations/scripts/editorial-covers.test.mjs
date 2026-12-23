import assert from 'node:assert/strict';
import {test} from 'node:test';
import {editorialCover} from './editorial-covers.mjs';
import {renderReference} from './reference-layouts.mjs';

const lead={kind:'lead',label:'가상 사례 · 회의 기록',title:'배차 지연',value:'12분',caption:'평균 지연 시간',body:'오전 출근 시간대'};
const opts={first:true,direction:'data-focus',lang:'ko'};

test('Opening emphasis leaves explicit and source-bound layouts, dates and statuses intact',()=>{
  for (const context of [{first:false},{art:{}},{composition:'orbit'},{composition:'facility'}]) {
    assert.equal(editorialCover(lead,{}, {...opts,...context}),null);
  }
  for (const fields of [{layout:'type-cover'},{value:'2025년'},{value:'미정'},{value:'3가지'},{title:'지연 12분'}]) {
    assert.equal(editorialCover({...lead,...fields},{},opts),null);
  }
});

test('A duration lead keeps the original measurement, scope, simulation and source in editable text',async()=>{
  const input={lang:'ko',source:'가상 사례 · 배차 기록',slides:[{...lead}]};
  const {html,plan}=await renderReference(input,{edition:'studio',style:'data-focus',art:'off'});
  assert.equal(plan.slides[0].treatment,'duration');
  const native=[...html.matchAll(/data-deck-id="s1-([\w-]+)" data-deck-native="text"[^>]*>(.*?)<\/(?:p|h1)>/gs)];
  const values=Object.fromEntries(native.map(([,key,str])=>[key,str.replace(/<[^>]+>/g,'')]));
  const {kind,...fields}=lead;
  assert.deepEqual(values,{...fields,source:input.source});
  assert.deepEqual(input.slides[0],lead);
});
