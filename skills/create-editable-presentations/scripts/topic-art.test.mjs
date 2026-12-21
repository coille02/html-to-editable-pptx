import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {artPlan} from './topic-art.mjs';
import {renderReference} from './reference-layouts.mjs';
import {launchChromium} from './browser-options.mjs';
import {validArt} from './design-selector.mjs';

const lead={kind:'lead',label:'개요',title:'Amazon S3 소식',value:'발표',caption:'공개 범위',body:'객체 관리와 표 분석'};
const concept={kind:'actions',label:'기술',title:'S3 Tables 작동 원리',note:'표에 저장한 데이터',
  items:[['저장소','표 형식'],['용도','거래 기록 조회']]};
const end={...concept,title:'확인 항목'};
const deck=(...slides)=>({lang:'ko',source:'발표문',slides});
const subject=(title,theme,body='')=>artPlan(deck({...lead,title,body}),theme)[0]?.key;
const dir=t=>{
  const path=mkdtempSync(join(tmpdir(),'slide-art-'));
  t.after(()=>rmSync(path,{recursive:true,force:true}));
  return path;
};

test('art routes are independent of trial, model and filenames',()=>{
  assert.equal(subject('오브젝트 스토리지 기술 소개','stage'),'objects');
  assert.equal(subject('서버 패치 점검','charcoal'),'maintenance');
  assert.equal(subject('로그 보관 정책','paper'),'archive');
  assert.equal(subject('로그 수집 지연 장애 회고','alert'),'latency');
  for(const title of ['블로그 저장 비용','로그인 정보 보관 비용','Backlog retention','Catalog storage retention'])
    assert.equal(subject(title,'paper'),undefined);
  assert.equal(subject('주문 접수 장애 회고','alert','김지연'),'ops-postmortem');
  assert.equal(subject('Galaxy S3 launch highlights','stage'),undefined);
  for(const mode of ['off','auto','illustrated']) assert.equal(validArt('reference',mode),true);
  assert.equal(validArt('training','auto'),false);
  assert.equal(validArt('reference','/tmp/images'),false);
});

test('art planning respects explicit layouts, evidence, order, scope and cost bounds',async()=>{
  const fixed={...lead,layout:'type-cover'};
  for(const s of [concept,{...concept,layout:'evidence-pair'},...['비용 비교','처리 절차','장애 증거','도입 승인 요청'].map(t=>({...concept,title:'S3 Tables '+t}))]) {
    const jobs=artPlan(deck(fixed,s,end),'stage');
    assert.equal(jobs.length,s===concept?1:0);
  }
  const pages=Array.from({length:39},(_,i)=>({...concept,title:'제품 개념 '+i}));
  assert.deepEqual(artPlan(deck(lead,...pages),'neutral').map(j=>j.page),[1,2,5,8]);
  for(const opts of [{planning:true},{command:'/does-not-exist'}])
    await assert.rejects(renderReference(deck(lead,concept,{...end,layout:'art-cover'}),opts),/slide 3.layout/);
});

test('topic cover and concept export native pictures and auditable candidate lists',async()=>{
  const input=deck(lead,concept,end);
  const plain=structuredClone(input);
  const {html,plan}=await renderReference(input,{theme:'stage'});
  assert.deepEqual(input,plain);
  assert.equal(html.match(/data-deck-native="image"/g).length,2);
  assert.deepEqual(plan.slides.map(s=>s.image?.subject),['objects','database',undefined]);
  const p=plan.slides[1];
  assert.ok(p.bodyCandidates.includes(p.composition));
  assert.ok(!p.candidates.includes(p.composition));
  assert.ok(!JSON.stringify(plan).includes('base64'));
  assert.ok(html.includes('data:image/svg'));
  const off=await renderReference(input,{theme:'stage',art:'off'});
  assert.doesNotMatch(off.html,/data:image/);
});

test('focus and example layouts win by default and can be illustrated on request',async()=>{
  const sample=deck({...lead,title:'서버 패치 점검',value:'92%',caption:'점검 완료율'});
  assert.equal((await renderReference(sample,{theme:'charcoal'})).plan.slides[0].composition,'orbit');
  assert.equal((await renderReference(sample,{theme:'charcoal',art:'illustrated'})).plan.slides[0].image.subject,'maintenance');
  const example={...concept,items:[['용도','표 분석'],['활용 예시','거래 조회']]};
  const {plan}=await renderReference(deck(lead,example,end),{theme:'stage'});
  assert.equal(plan.slides[1].composition,'worked-case');
});

test('suppress duplicate pictures only after the first picture actually fits',async t=>{
  const art=dir(t);
  for(const n of [1,2])copyFileSync(new URL('../assets/art/maintenance.jpg',import.meta.url),join(art,'slide-0'+n+'.jpg'));
  const normal=await renderReference(deck(lead,concept,end),{art});
  assert.equal(normal.plan.slides[1].image.skipped,'repeated-art');
  const long=await renderReference(deck({...lead,value:'10월 94%, 11월 97.5%'},concept,end),{art});
  assert.equal(long.plan.slides[0].image.skipped,'copy-fit');
  assert.equal(long.plan.slides[1].composition,'topic-concept');
  assert.equal(long.html.match(/<img /g).length,1);
});

test('blank or undersized artwork leaves the original readable layout in place',async t=>{
  const art=dir(t);
  const browser=await launchChromium();
  try {
    const page=await browser.newPage();
    for (const side of [599,600]) {
      const url=await page.evaluate(n=>{
        const c=document.createElement('canvas');
        c.width=c.height=n;
        return c.toDataURL();
      },side);
      writeFileSync(join(art,'slide-01.png'),Buffer.from(url.split(',')[1],'base64'));
      const {html,plan}=await renderReference(deck(lead),{theme:'paper',art});
      assert.equal(plan.slides[0].image.skipped,side===599?'size':'blank');
      assert.equal(plan.slides[0].composition,'ledger');
      assert.doesNotMatch(html,/<img /);
    }
  } finally {await browser.close()}
});
