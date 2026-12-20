import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planStory} from './plan-story.mjs';
const plan=(...slides)=>planStory({lang:'en',purpose:'review',audience:'engineers',slides});
const q=(intent,extra={})=>({intent,question:'What changed?',reason:'The values share a base.',...extra});
test('requires supporting evidence for image and chart',()=>{
 assert.equal(plan(q('opening')).slides[0].layout,'type-cover');
 assert.equal(plan(q('benchmark')).slides[0].layout,'number-table');
 assert.equal(plan(q('benchmark',{evidence:['common-scale']})).slides[0].layout,'bar-comparison');
 assert.throws(()=>plan(q('trend',{layout:'line-chart'})));
 assert.throws(()=>plan(q('unsupported')));
});
test('honors authored concepts, comparison groups and review',()=>{
 assert.equal(plan(q('topology'),q('routing')).direction,'engineering');
 const page=q('migration',{options:['parallel-cutover','map']});
 assert.equal(plan(page,page,page).review.length,1);
 assert.equal(plan(...Array(3).fill({...page,comparisonGroup:'weeks'})).review.length,0);
 assert.equal(plan(q('opening',{options:['custom-cover']})).slides[0].layout,'custom-cover');
 assert.throws(()=>plan(q('opening',{options:['<b>']})));
 assert.throws(()=>plan(q('diagnosis',{reason:''})));
});

test('the same incident serves different readers and numeric intents',()=>{
 const talk={lang:'ko',purpose:'점검',slides:[q('incident')]};
 assert.equal(planStory({...talk,audience:'당직자 실습'}).slides[0].layout,'response-timeline');
 assert.equal(planStory({...talk,audience:'서비스 기획자'}).slides[0].layout,'before-after');
 assert.equal(plan(q('benchmark',{evidence:['common-scale','exact-values']})).slides[0].layout,'number-table');
 const custom=planStory({...talk,audience:'워크숍',direction:'sandstone'});
 assert.equal(custom.direction,'sandstone');
});

test('on-call exercise distinguishes the stop condition from the handoff',()=>{
 const t=planStory({lang:'ko',purpose:'장애 실습',audience:'당직자',slides:['symptom','investigation','boundary','handoff'].map(i=>q(i))});
 assert.deepEqual(t.slides.map(s=>s.layout),['hero-stat','checklist','stop-go','handoff-log']);
 assert.throws(()=>plan(q('boundary',{comparisonGroup:1})));
});
