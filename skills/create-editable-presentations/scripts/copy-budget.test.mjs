import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {copyBudget,compareRows,reviewBrief} from './brief-validation.mjs';
import {evaluateDraft} from './draft-engine.mjs';
import {reviewStory} from './story-review.mjs';
import {compactPrompt} from './draft-format.mjs';
import {renderReference} from './reference-layouts.mjs';
import {launchChromium} from './browser-options.mjs';

const slide={kind:'actions',label:'운영',title:'작업 범위',items:[['대상','가'.repeat(112)],['상태','검토 중']],note:'결정 전'};
const brief={lang:'ko',source:'원문',slides:[slide]};
test('copy budgets use visible characters, preserving all qualifiers and ignoring footers and notes',()=>{
  const hidden={talk:'설명'.repeat(300),source:'문서'.repeat(40)};
  const cover={...hidden,kind:'cover',title:'한 글 '.repeat(19),label:'발표'};
  assert.deepEqual(copyBudget(cover),{characters:40,limit:40,over:false});
  assert.equal(copyBudget({...cover,title:cover.title+'안'}).over,true);
  assert.equal(copyBudget({...cover,title:cover.title.normalize('NFD')}).characters,40);
  const summary={...hidden,kind:'lead',label:'실적',title:'결과',value:'94%',caption:'완료율',body:'가'.repeat(70)};
  assert.deepEqual(copyBudget(summary),{characters:80,limit:80,over:false});
  assert.equal(copyBudget(slide).limit,110);
  assert.equal(copyBudget(slide,'en').over,false);
  assert.equal(copyBudget(slide).characters,128);
  const original=JSON.stringify(brief);
  assert.match(reviewBrief(brief).join(' '),/density.*128.*110/);
  const story=reviewStory([slide],[{composition:'checklist'}]);
  assert.deepEqual(story.copy,[{page:1,characters:128,limit:110,over:true}]);
  assert.equal(story.issues[0].code,'copy-density');
  assert.equal(JSON.stringify(brief),original);
});

test('visible computed cells count toward the table budget',()=>{
  const rows=[['지표','이전','이후'],['대상','200건','240건'],['완료율','94%','97.5%']];
  const table={kind:'table',title:'대상과 완료율',label:'현황',note:'점검 기준',rows};
  assert.equal(copyBudget(table).limit,140);
  assert.deepEqual(copyBudget({...table,compare:true}),copyBudget({...table,rows:compareRows(rows,'ko')}));
  assert.ok(copyBudget({...table,compare:true}).characters>copyBudget(table).characters);
});

test('new drafts with a repair slot can request a shorter draft while replay remains unmodified',async()=>{
  assert.match(compactPrompt,/70–95/);
  const content=JSON.stringify({...brief,notes:[{talk:'자세한 설명입니다.',sources:['원문']}]});
  const options={lang:'ko',format:'compact',expectedSlides:1};
  const draft=await evaluateDraft(content,{options,sourceText:'작업 범위를 검토 중이다.',shorten:true});
  assert.equal(draft.category,'density',JSON.stringify(draft));
  assert.match(draft.feedback,/128 \/ 110/);
  assert.equal(draft.build,'skipped');
  const replay=await evaluateDraft(content,{options:{...options,validateOnly:true},sourceText:'작업 범위를 검토 중이다.'});
  assert.equal(replay.category,null);
  assert.equal(replay.copy[0].characters,128);
});

test('warm paper remains available across rendering paths',()=>{
  const css=['reference-layouts','theme','body-layouts'].map(n=>readFileSync(new URL(n+'.css',import.meta.url),'utf8')).join('\n');
  assert.match(css,/--paper:#fafaf9;/);
  assert.match(css,/\.title-page \{ background:var\(--paper\)/);
  assert.doesNotMatch(css,/#faf9f6/i);
  for (const name of ["adaptive","brief","training","evidence-layout"]) {
    const sheet=readFileSync(new URL(name+".css",import.meta.url),"utf8");
    assert.match(sheet,/#fafaf9/i);
  }
});

test('standalone title defaults to yellow and supports warm paper without changing the body or adding artwork',async()=>{
  const deck={...brief,slides:[
    {kind:'cover',label:'기술 발표',title:'Amazon S3'},
    {...slide,title:'S3 Tables의 저장 방식',items:[['분석','로그 분석'],['저장','거래 기록']]},
    {...slide,title:'운영 검토',items:[['대상','로그'],['시점','검토 중']]}]};
  await assert.rejects(renderReference(deck,{cover:'invalid'}),/cover/);
  const browser=await launchChromium();
  try{
    const p=await browser.newPage({viewport:{width:1280,height:720}});
    const yellow='rgb(255, 221, 18)', warm='rgb(250, 250, 249)';
    for(const cover of [undefined,'warm','yellow']) {
      const {html,plan}=await renderReference(deck,{theme:'stage',cover});
      assert.equal(plan.design.cover,cover??'yellow');
      await p.setContent(html);
      assert.equal(await p.locator('.slide img').count(),0);
      assert.deepEqual(await p.locator('.slide').evaluateAll(slides=>slides.map(s=>getComputedStyle(s).backgroundColor)),
        [cover==='warm'?warm:yellow,warm,warm]);
      assert.equal(await p.locator('.cover-accent').evaluate(e=>getComputedStyle(e).backgroundColor===getComputedStyle(e.closest('section')).backgroundColor),false);
      assert.ok(await p.locator('.title-page h1').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=84));
    }
  } finally { await browser.close(); }
});

test('automatic layouts keep the warm canvas even for operational reports and dark metric layouts', async()=>{
  const deck={...brief,slides:[
    {kind:'cover',label:'운영 보고',title:'서버 패치 실적'},
    {kind:'metrics',layout:'hero-stat',label:'현황',title:'작업 실적',
      items:[['대상','200건','전체 요청'],['완료','188건','처리 결과']],note:'점검 기준'},
    {kind:'table',layout:'monthly-schedule',label:'일정',title:'월별 계획',
      rows:[['단계','10월','11월'],['시범','진행','중단'],['조사','중단','진행']],note:'두 달 기준'}]};
  const {html}=await renderReference(deck);
  assert.match(html,/data-canvas="warm"/);
  const browser=await launchChromium();
  try {
    const p=await browser.newPage({viewport:{width:1280,height:720}});
    await p.setContent(html);
    const colors=await p.locator('.slide').evaluateAll(slides=>slides.map(s=>[
      getComputedStyle(s).backgroundColor,getComputedStyle(s).backgroundImage,
      getComputedStyle(s.querySelector('h1')).color]));
    assert.equal(colors[0][0],'rgb(255, 221, 18)');
    for(const [color,image,ink] of colors.slice(1)){
      assert.equal(color,'rgb(250, 250, 249)');
      assert.equal(image,'none');
      assert.notEqual(ink,'rgb(255, 255, 255)');
    }
  }finally{await browser.close()}
});


test('a long title alone requests a topical rewrite for new drafts and never truncates replay',async()=>{
  const title='현장 작업을 시작하기 전에 승인 여부를 확인하는 방법';
  const s={...slide,title,items:[['승인','이력 대조'],['점검','상태 확인']]};
  const input={...brief,slides:[s]};
  const content=JSON.stringify({...input,notes:[{talk:'현장 작업을 시작합니다.',sources:['원문']}]});
  const options={lang:'ko',format:'compact',expectedSlides:1};
  const draft=await evaluateDraft(content,{options,sourceText:'현장 작업을 시작하기 전에 승인 여부를 확인한다.',shorten:true});
  assert.equal(draft.category,'density');
  assert.match(draft.feedback,/topic headings on slides 1/);
  assert.ok(!draft.copy[0].over);
  const {html,plan}=await renderReference(input);
  assert.ok(html.includes(title));
  assert.ok(plan.story.issues.some(v=>v.code==='long-heading'));
  assert.equal(reviewStory([{...s,title:'작업 승인 절차'}],[{}]).issues.length,0);
});

test('the rendered count includes axis labels, excludes the folio and never doubles a repeated topic',async()=>{
  const table={kind:'table',label:'일정',title:'일정',rows:[['작업','기간'],['점검','1~2월'],['교체','2월']],note:'승인 후 진행'};
  const {html,plan}=await renderReference({...brief,slides:[table]});
  assert.equal(plan.slides[0].composition,'month-plan');
  const visible='일정작업기간점검1~2월교체2월승인후진행1월2월';
  assert.equal(plan.story.copy[0].characters,visible.length);
  assert.equal(copyBudget(table).characters,visible.length-'1월2월'.length);
  const browser=await launchChromium();
  try {
    const p=await browser.newPage();
    await p.setContent(html);
    assert.equal(await p.locator('header').innerText(),'일정');
  } finally { await browser.close(); }
});

test('emphasis follows the price and the paired explanation with readable, bounded lines',async()=>{
  const slides=[
    {...slide,title:'도입 배경',note:'제안액 8.7억 원은 부가세 별도 · 명세 합계는 제안액을 820만 원 초과',
      items:[['승인','견적 확인'],['준비','제안서 작성'],['확정','발주 검토']]},
    {...slide,title:'전송 경로',items:[['원본','수집 → 기록'],['복제','복사 → 대조']]}
  ];
  const {html}=await renderReference({...brief,slides});
  const browser=await launchChromium();
  try{
    const p=await browser.newPage();
    await p.setContent(html);
    for(const [selector,min] of [['.budget-brief .budget-label',74],['[data-composition="paired-routes"] h1',60]]) {
      const [size,fits]=await p.locator(selector).evaluate(el=>[parseFloat(getComputedStyle(el).fontSize),el.scrollWidth<=el.clientWidth+1]);
      assert.ok(size>=min && fits);
    }
  } finally{await browser.close()}
});

test('a long hyphenated name keeps its original spelling and stays inside the cover',async()=>{
  const title='OpenSearch-Dashboards';
  const {html}=await renderReference({...brief,slides:[{kind:'cover',label:'운영 현황',title}]});
  const browser=await launchChromium();
  try{
    const p=await browser.newPage();
    await p.setContent(html);
    assert.equal(await p.locator('h1').innerText(),title);
    assert.ok(await p.locator('h1').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  } finally{await browser.close()}
});

test('only live authoring with a repair slot requests less copy when month labels overflow the budget',async t=>{
  const item={kind:'table',title:'전환 일정',label:'8월 이관과 재구축 병행',rows:[
    ['작업','기간','내용'],['발주 준비','2~4월','승인 후 4월 발주'],['판교 구축','5월','신규 63대 설치'],
    ['백업 이관','6~8월','가산에서 판교로'],['가산 재구축','8월','45대 회수·재활용'],
    ['운영 전환','9~12월','동기화 후 가산 가동 목표']],note:'서버 회수 전 판교 백업 복원 확인과 예비 장비 상태 점검 권고'};
  const content=JSON.stringify({...brief,slides:[item],notes:[{talk:'작업 일정을 설명합니다.',sources:['원문']}]});
  const sourceText=[item.title,item.label,item.note,...item.rows.map(r=>r.join(' '))].join('\n');
  const dir=await mkdtemp(join(tmpdir(),'monthly-copy-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const source=join(dir,'source.txt');
  await writeFile(source,sourceText);
  const options={lang:'ko',format:'compact',expectedSlides:1,design:'reference'};
  assert.equal(copyBudget(item).characters,122);
  const draft=await evaluateDraft(content,{options,sourceText,source,shorten:true},dir);
  assert.equal(draft.category,'density');
  assert.match(draft.feedback,/147 \/ 140/);
  const replay=await evaluateDraft(content,{options:{...options,validateOnly:true},sourceText});
  assert.equal(replay.category,null);
});
