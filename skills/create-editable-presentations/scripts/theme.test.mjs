import test from 'node:test';
import assert from 'node:assert/strict';
import {launchChromium} from './browser-options.mjs';
import {renderReference} from './reference-layouts.mjs';
import {selectDesign} from './design-selector.mjs';
import {coverArt} from './theme-art.mjs';

const brief=(title,...more)=>({lang:'ko',source:'운영 기록',slides:[
  {kind:'lead',label:'검토',title,body:'점검 결과',value:'4주',caption:'검토 기간'},...more]});

test('detects intent despite Korean typography, excludes disability and planned uptime',async ()=>{
  for(const [title,theme] of [
    ['장애인 접근성 조사','neutral'],['서비스 중단 없는 배포 절차','blueprint'],
    ['도서관 무인 반납기 도입\n승인 요청','yellow'],['장비 도입 검토'.normalize('NFD'),'yellow'],
    ['수질 감시 시스템 장애.','alert']
  ])assert.equal(selectDesign(brief(title)).theme,theme);
  assert.equal(selectDesign(brief('주간 정리'),{sourceText:'시스템 장애\n조치 중'}).theme,'alert');
  assert.equal(selectDesign(brief('주간 정리',{label:'도입 심의',title:'다음 조치'})).theme,'yellow');
  const art=await coverArt(brief('서버리스 함수 배포 절차'),'blueprint','');
  assert.equal(art.name,'schematic');
});

test('native schedules only emphasize active cells and dark figures keep light text',async()=>{
  const browser=await launchChromium();
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const schedule={kind:'table',label:'일정',title:'월별 계획',rows:[
      ['단계','10월','11월'],['시범','진행','중단'],['조사','중단','진행']],note:'두 달 기준'};
    for(const theme of ['alert','charcoal']){
      const {html,plan}=await renderReference(brief('서비스 운영 실적',schedule),{theme});
      assert.equal(plan.slides[1].layout,'monthly-schedule');
      await page.setContent(html);
      const [a,b,c,d]=await page.locator('td:not(:first-child)').evaluateAll(cells=>cells.map(e=>getComputedStyle(e).backgroundColor));
      assert.equal(a,d);assert.equal(b,c);assert.notEqual(a,b);
      assert.equal(await page.locator('.note').evaluate(e=>getComputedStyle(e).color),'rgb(255, 255, 255)');
    }
    const hero={kind:'metrics',layout:'hero-stat',label:'비용',title:'예산 검토',
      items:[['현행','900만원','월 단위'],['대안','640만원','추정']],note:'복원 비용 제외'};
    const {html}=await renderReference(brief('예산',hero),{theme:'paper'});
    await page.setContent(html);
    assert.equal(await page.locator('.metrics .value').first().evaluate(e=>getComputedStyle(e).color),'rgb(255, 221, 18)');
  }finally{await browser.close()}
});
