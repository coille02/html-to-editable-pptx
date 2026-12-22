import {auditSource} from './source-facts.mjs';
import {coverage} from './score-runs.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareRows,validateBrief} from './brief-validation.mjs';
import {normalizeDraft} from './draft-format.mjs';
import {renderReference} from './reference-layouts.mjs';

const sourceText=readFileSync(new URL('../assets/server-patch/source.txt',import.meta.url),'utf8');
const summary={kind:'lead',title:'완료율 변화',label:'시범 결과',caption:'점검 완료율',value:'94→97.5%',body:'비결제 점검'};
const cover={kind:'cover',label:'기술 검토',title:'Ceph 스토리지 도입'};
const check=(...slides)=>validateBrief({lang:'ko',source:'원문',slides},{sourceText});
const ratios=[['지표','10월','11월'],['완료율','188/200건 (94%)','234/240건 (97.5%)'],['대상','200건','240건']];
test('a cover takes one slot, has separate notes and cannot swallow the summary',()=>{
  const d=normalizeDraft(JSON.stringify({slides:[{...cover,talk:'개요입니다.'},{...summary,talk:'점검 결과입니다.'}]}),{lang:'ko',expectedSlides:2});
  const {notes,...brief}=d.draft;
  validateBrief(brief,{sourceText,expectedSlides:2});
  assert.deepEqual(brief.slides,[cover,summary]);
  assert.deepEqual(notes.map(n=>n.talk),['개요입니다.','점검 결과입니다.']);
  assert.throws(()=>check({...cover,body:'숨겨진 본문'}));
  assert.throws(()=>check(summary,cover));
});
test('an omitted percentage unit still requires both endpoints and source order',()=>{
  check(summary);
  check({...summary,value:'94% → 97.5%'});
  for (const value of ['93→97.5%','94→99%','97.5→94%','94→97.5%p','94→97.5건']) assert.throws(()=>check({...summary,value}),value);
});
test('month direction in the visible title or caption controls both rate endpoints',()=>{
  for(const title of ['10월 대비 11월 완료율','11월 대비 10월 완료율','11월 → 10월 완료율']) {
    for(const caption of [title,summary.caption]){
      const exportAudit=s=>auditSource([{page:1,texts:[s.title,s.value,s.caption],notes:'',tables:[],charts:[]}],
        {sourceText,brief:{slides:[s]}});
      const [value,wrong]=title.startsWith('10월')?['94→97.5%','97.5→94%']:['97.5→94%','94→97.5%'];
      const slide={...summary,title,caption,value};
      check(slide);
      exportAudit(slide);
      assert.throws(()=>check({...slide,value:wrong}),/source order/);
      assert.throws(()=>exportAudit({...slide,value:wrong}),/source order/);
    }
  }
});
test('score expanded rates before compacting punctuation',()=>{
  for (const value of ['94→97.5%','완료율, 94→97.5%','완료율, 94%→97.5%']) {
    assert.deepEqual(coverage({required:['94%','97.5%'],context:[]},[{texts:[value],tables:[],charts:[]}]).missing,[]);
  }
});
test('compare uses percentage points for aligned fractions and keeps both counts',()=>{
  check({kind:'table',label:'시범',title:'월별 비교',note:'점검 완료 기준',rows:ratios,compare:true});
  assert.deepEqual(compareRows(ratios,'ko')[1],[...ratios[1],'+3.5%p']);
  for(const bad of ['0/0건 (94%)','188/200건 (93%)','94%','200/188건 (94%)']) {
    const rows=structuredClone(ratios);
    rows[1][1]=bad;
    assert.throws(()=>compareRows(rows,'ko'),bad);
  }
});
test('rendering preserves title, summary and an explicitly chosen Ceph illustration',async()=>{
  const brief={lang:'ko',source:'원문',slides:[cover,summary]};
  const {plan,html}=await renderReference(brief,{theme:'yellow',art:'illustrated',sourceText});
  assert.equal(plan.slides[0].kind,'cover');
  assert.equal(plan.slides[0].image.origin,'vector');
  assert.equal(plan.slides[0].image.skipped,undefined);
  assert.ok(html.includes('s1-art') && html.includes('s2-value') && !html.includes('s1-value'));
  assert.deepEqual(plan.story.roles,['cover','summary']);
  const old={...brief,slides:[{...summary,title:cover.title,value:'검토',caption:'범위'}]};
  const requested=await renderReference(old,{theme:'yellow',art:'illustrated'});
  assert.equal(requested.plan.slides[0].image.origin,'vector');
  assert.equal(requested.plan.slides[0].image.skipped,undefined);
  assert.ok(requested.html.includes('s1-art'));
});
