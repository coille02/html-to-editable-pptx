import assert from 'node:assert/strict';
import {test} from 'node:test';
import {launchChromium} from './browser-options.mjs';
import {coverDirection,rateBasis} from './cover-direction.mjs';
import {renderReference} from './reference-layouts.mjs';
import {coverArt} from './theme-art.mjs';

const lead={kind:'lead',title:'서비스 운영 보고',label:'운영 기록',value:'97.5%',caption:'11월 사전 점검 완료율',body:'비결제 서비스 시범 결과'};
const deck=(...slides)=>({lang:'ko',source:'발표 자료',slides});

test('counts, status labels and repeated titles have a subordinate typographic role',()=>{
  for (const value of ['2가지','두 가지','미정','미확인','two features','pending','서비스 운영 보고']) {
    assert.match(coverDirection({...lead,value},'paper','ko'),/supporting-value/);
  }
  for (const value of ['120TB','14일','80건','4%']) {
    assert.doesNotMatch(coverDirection({...lead,title:'시범 완료율 94%',value},'paper','ko'),/supporting-value/);
  }
  assert.equal(coverDirection({...lead,layout:'type-cover'},'stage','ko'),'');
  assert.equal(coverDirection({...lead,kind:'actions'},'stage','ko'),'');
});

test('a performance report frames actual percentages using the pinned reference with editable data',async()=>{
  const sample=deck({...lead,title:'서버 패치 사전 점검'});
  const art=await coverArt(sample,'charcoal','');
  assert.equal(art.name,'orbit');
  assert.ok(art.src.startsWith('data:image/jpeg;base64,'));
  const {html,plan}=await renderReference(sample,{theme:'charcoal',art:'auto'});
  assert.equal(plan.slides[0].composition,'orbit');
  assert.match(html,/class="slide [^"]*report-rate/);
  assert.match(html,/>97\.5%</);
  assert.match(html,/>11월 사전 점검 완료율</);
  assert.doesNotMatch(html,/s1-basis/);
  const off=await renderReference(sample,{theme:'charcoal',art:'off'});
  assert.doesNotMatch(off.html,/data:image/);
  assert.notEqual(off.plan.slides[0].composition,'orbit');
});

test('the keynote title leads the date, with light concept pages and space for both lines',async()=>{
  const sample=deck(
    {...lead,title:'Amazon S3\nTables와 Metadata',value:'2024',caption:'AWS re:Invent 발표 기준',body:'표 데이터 분석과 객체 메타데이터 관리'},
    {kind:'actions',title:'S3 Tables와\n거래 기록 분석',label:'사용 예시',items:[['저장소','표 데이터 저장'],['활용 예시','분석 팀의 거래 기록 조회']],note:'발표 당시의 활용 예시'},
    {kind:'actions',label:'확인 사항',title:'다음 점검',items:[['내용','기록 확인'],['조치','결과 확인']],note:'검토 중'});
  const {html}=await renderReference(sample,{theme:'stage',art:'illustrated'});
  const browser=await launchChromium();
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    await page.setContent(html);
    const result=await page.evaluate(()=>{
      const q=s=>document.querySelector(s);
      const font=s=>parseFloat(getComputedStyle(q(s)).fontSize);
      const box=s=>q(s).getBoundingClientRect();
      return {
        type:[font('.lead h1 span'),font('.lead h1 span:nth-child(2)'),font('.lead .value')],
        cover:getComputedStyle(q('.lead')).backgroundColor,
        background:getComputedStyle(q('.lead')).backgroundImage,
        pearl:getComputedStyle(q('.concept')).backgroundColor,
        gap:box('.concept .rule').top-box('.concept h1').bottom,
        folio:!q('.lead .page-num') || box('.lead .page-num').right===box('.concept .page-num').right,
        clear:box('.lead h1').right<box('.lead img').left && box('.lead img').bottom<box('.lead footer').top
      };
    });
    const [title,subtitle,date]=result.type;
    assert.ok(title>subtitle && subtitle>date);
    assert.equal(result.cover,'rgb(250, 250, 249)');
    assert.equal(result.background,'none');
    assert.ok(result.folio && result.clear);
    assert.equal(result.pearl,'rgb(250, 250, 249)');
    assert.ok(result.gap>=16);
  }finally{await browser.close()}
});

test('no achievement ring for forecasts, thresholds, repeated values, dates or explicit layouts',async()=>{
  for(const delta of [{caption:'다음 목표'},{caption:'승인 미확인'},{value:'4개월'},{value:'101%'},
    {title:'Forecast rate'},{title:'운영 성과 97.5%'},{value:'미정'},{body:'계획 기준'}]){
    assert.equal((await coverArt(deck({...lead,...delta}),'charcoal','')).name,'band');
  }
  assert.deepEqual(await coverArt(deck({...lead,layout:'type-cover'}),'charcoal',''),{});
});

const src='2025년 8월과 9월에 백업 점검을 시범 운영했다. 8월에는 점검 대상 100건 중 94건을 완료했고 9월에는 80건 중 72건을 완료했다. 완료율은 각각 94%와 90%였다.';
const sample=()=>deck({...lead,caption:'9월 완료율',title:'백업 점검 시범',body:'2025년 8~9월 시범 운영',value:'90%'},
  {kind:'table',label:'자료',title:'월별 점검',rows:[['기간','8월','9월'],['점검 대상','100건','80건'],['점검 완료','94건','72건'],['완료율','94%','90%']],note:'점검 완료 기준'});

test('sample sizes are native, source-bound and exact on an unseen period and subject',async()=>{
  const brief=sample();
  assert.equal(rateBasis(brief,src),'80건 중 72건 완료');
  const {html,plan}=await renderReference(brief,{theme:'charcoal',sourceText:src,art:'auto'});
  assert.equal(plan.slides[0].composition,'orbit');
  assert.match(html,/data-deck-id="s1-basis" data-deck-native="text"[^>]*><span data-pptx-line="">80건 중 72건 완료</);
  assert.doesNotMatch(html,/240건|234건|97\.5%/);
});

test('no sample size from conflicting counts, wrong years, duplicate columns or implied rates',()=>{
  for (const text of ['',src.replace('72건','71건'),src.replace('9월에는','7월에는'),
    src.replace('72건을 완료했다','72건을 완료하지 않았다'),src+' 이후 집계를 정정했다.',
    src.replace('2025년','2024년'),src+' 2026년부터 변경.',src.split('완료율')[0],
    src+' 9월 80건 중 72건을 완료했다.',src.replace('9월에는','9월에는 목표로')])
    assert.equal(rateBasis(sample(),text),'',text);
  for(const edit of [
    ([a])=>a.value='91%',([a])=>a.caption='9월 목표 완료율',([a])=>a.body='예상치',
    ([,b])=>b.rows[2][2]='70건',([,b])=>b.rows[0][1]='9월',([,b])=>b.rows.push(b.rows[1]),
    ([,b])=>b.title='월별 목표',([,b])=>b.rows[0][2]='2023년 9월',a=>a.push(a[1])]){
    const b=sample(); edit(b.slides);
    assert.equal(rateBasis(b,src),'',String(edit));
  }
  const b=sample();b.slides[1].rows[2][2]='71건';
  assert.equal(rateBasis(b,src.replace('72건','71건')),'');
});

test('a first-page summary uses the available space without enlarging an unconfirmed value', async () => {
  const first={...lead,title:'서버 패치 사전 점검',value:'미정',caption:'배포 일정'};
  const browser=await launchChromium();
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    for (const slide of [first,{...first,layout:'type-cover'}]) {
      const {html}=await renderReference(deck(slide),{art:'off'});
      await page.setContent(html);
      const result=await page.evaluate(()=>{
        const title=document.querySelector('h1'), body=document.querySelector('.body');
        return {
          title:parseFloat(getComputedStyle(title).fontSize),
          value:parseFloat(getComputedStyle(document.querySelector('.value')).fontSize),
          lines:[...title.children].map(x=>x.textContent),
          clear:title.scrollWidth<=title.clientWidth && title.getBoundingClientRect().bottom<=body.getBoundingClientRect().top
        };
      });
      assert.equal(result.lines.join(' '),first.title);
      assert.ok(result.clear);
      if (slide.layout) assert.equal(result.title,60);
      else assert.ok(result.title>=78 && result.value<result.title/2);
    }
  } finally {await browser.close()}
});

test('illustrated standalone headings use the title-and-picture reference, separate from KPI covers',async()=>{
  const title='Ceph 스토리지 도입 검토';
  const {html,plan}=await renderReference(deck({kind:'cover',title,label:'인프라 제안'}),{art:'illustrated'});
  assert.equal(plan.slides[0].referencePage,9);
  assert.ok(!plan.slides[0].image.skipped);
  const browser=await launchChromium();
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    await page.setContent(html);
    const heading=await page.locator('h1').evaluate(el=>({
      text:el.innerText.replace(/\s+/g,' '), size:parseFloat(getComputedStyle(el).fontSize),
      clear:el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=document.querySelector('.illustration').getBoundingClientRect().left
    }));
    assert.equal(heading.text,title);
    assert.ok(heading.size>=78 && heading.clear);
  } finally {await browser.close()}
});
