import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyFile,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import JSZip from 'jszip';
import {categories,vectorKey,topics,vectorArt} from './vector-art.mjs';
import {loadArtwork} from './topic-art.mjs';
import {renderReference} from './reference-layouts.mjs';
import {launchChromium} from './browser-options.mjs';

const intro={kind:'lead',label:'개요',title:'클라우드 소개',body:'기본 개념과 용도',value:'서버',caption:'인프라 구성 요소'};
const concept={kind:'actions',label:'기술',title:'클라우드 개념',note:'클라우드로 가능한 작업',
  items:[['저장소','자유로운 확장'],['용도','대규모 데이터 분석']]};
const deck=(first=intro,...body)=>({lang:'ko',source:'발표문',slides:[first,...body,{...concept,title:'확인 항목'}]});

test('all vector subjects resolve and decode in the three palette families',async t=>{
  const browser=await launchChromium();
  t.after(()=>browser.close());
  const page=await browser.newPage();
  assert.equal(topics.length,200);
  for(const title of ['주식회사 소개','투자 개요','쿠키 관리','Sales volume','비결제 서비스']) assert.equal(vectorKey(title),undefined,title);
  assert.equal(vectorKey('투자 손실'),'fin-market-loss');
  const hashes=new Set();
  for(const theme of ['navy','charcoal','yellow']){
    const sources=topics.map(([id,title])=>{
      assert.equal(vectorKey(title),id);
      const art=vectorArt(id,theme);
      hashes.add(art.sha256);
      return art.src;
    });
    await page.evaluate(async sources=>{
      for (const src of sources) {
        const img=new Image();
        img.src=src;
        await img.decode();
        if(img.naturalWidth!==1280 || img.naturalHeight!==1280) throw Error('Invalid dimensions');
      }
    },sources);
  }
  assert.equal(hashes.size,200*3);
});

test('offline selection survives unavailable providers and skipped candidates',async()=>{
  const command=join(tmpdir(),'missing-generator-'+process.pid);
  const plan=await loadArtwork(deck(),'charcoal',{command});
  assert.equal(plan.get(1).meta.origin,'vector');
  await assert.rejects(loadArtwork(deck(),'charcoal',{art:command}),/directory/);
  const kpi={...intro,title:'클라우드 이용 현황',value:'42%',caption:'이용률'};
  const unknown={...concept,title:'일반 개념'};
  assert.deepEqual([...(await loadArtwork(deck(kpi,unknown,concept),'charcoal',{art:'auto'})).keys()],[3]);
  assert.equal((await loadArtwork(deck(),'charcoal',{art:'off'})).size,0);
});

test('deduplicate the artwork itself and package the vector with a real PNG preview',async t=>{
  const root=await mkdtemp(join(tmpdir(),'local-art-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const sample=deck(intro,concept);
  const {plan,html}=await renderReference(sample,{theme:'charcoal',art:'auto'});
  assert.equal(plan.slides[0].image.origin,'vector');
  assert.equal(plan.slides[1].image.skipped,'repeated-art');
  for (const [i,id] of ['maintenance','processors'].entries())
    await copyFile(new URL('../assets/art/'+id+'.jpg',import.meta.url),join(root,'slide-0'+(i+1)+'.jpg'));
  const provided=await renderReference(sample,{theme:'charcoal',art:root});
  for(const slide of provided.plan.slides.slice(0,2)){
    assert.equal(slide.image.origin,'local');
    assert.equal(slide.image.skipped,undefined);
  }
  const path=join(root,'deck.html');
  await writeFile(path,html);
  await promisify(execFile)(process.execPath,[fileURLToPath(new URL('./export-html-editable-deck.mjs',import.meta.url)),path,root,'--format=pptx','--profile=powerpoint-editable']);
  const zip=await JSZip.loadAsync(await readFile(join(root,'deck.hybrid.pptx')));
  assert.match(await zip.file('ppt/slides/slide1.xml').async('string'),/svgBlip/);
  assert.equal(zip.file(/^ppt\/media\/.*\.svg$/).length,1);
  const bitmaps=await Promise.all(zip.file(/^ppt\/media\/.*\.png$/).map(f=>f.async('nodebuffer')));
  assert.equal(bitmaps.filter(img=>img.readUInt32BE(16)===1280 && img.readUInt32BE(20)===1280 && img.length>4096).length,1);
});

test('hardware photographs are opt-in, explicit illustrations override them and short follow-up checks stay large',async()=>{
  for(const [title,theme,subject,layout] of [
    ['IDC 서버 반납 점검','blueprint','hw-server-return','facility'],['백업의 Ceph 이전 검토','yellow','hw-ceph','storage']
  ]){
    assert.equal(vectorKey(title),subject);
    const input=deck({...intro,title});
    const {plan}=await renderReference(input,{theme,art:'auto'});
    assert.equal(plan.slides[0].composition,layout);
    const illustrated=await renderReference(input,{theme,art:'illustrated'});
    assert.equal(illustrated.plan.slides[0].image.subject,subject);
    assert.equal(illustrated.plan.slides[0].composition,'topic-cover');
  }
  const flow={...concept,title:'로그 전달 경로',items:[['입력','수집 서버'],['중계','이벤트 버퍼'],['출력','검색 서버']]};
  const check={...concept,title:'점검 항목',items:[['권한','접근 제어'],['장치','오류 기록'],['지연','시각 대조']]};
  const {plan}=await renderReference({lang:'ko',source:'실습',slides:[flow,check]});
  assert.deepEqual(plan.slides.map(s=>s.composition),['data-flow','review-columns']);
});

test('category counts exclude color variants, modifiers and three-dimensional substitutes',()=>{
  assert.deepEqual(categories.map(([,rows])=>rows.length),[40,40,30,30,30,30]);
  assert.equal(new Set(topics.map(t=>t[0])).size,200);
  for(const [id,title] of topics) assert.equal(vectorKey(title.normalize('NFD')+' 개념'),id,title);
  for(const title of ['블로그 보관 방법','카탈로그 삭제','아날로그 필터 설계','중복 로그인 방지',
    '캐시 백엔드 설계','중소기업 공개채용','의료 서비스의 지속적 제공','Continuous delivery of health care',
    '응답 지연 없음','패킷 손실 없음','임계값 초과 없음','투자 손실 없음','주가 하락 없음',
    'No investment losses','Zero packet loss','No threshold breach']) assert.equal(vectorKey(title),undefined,title);
  for (const [title,id] of [['캐시 백업 전략','backup'],['백업타임 단축','backup'],['서점 매장 결제','payment'],
    ['약국 매장 결제 단말기','terminal'],['Stock market plunge','fin-market-loss'],['중복 로그 분석','ops-duplicate-logs']])
    assert.equal(vectorKey(title),id,title);
});

test('a relevant local scene may replace its vector without taking over a report',async()=>{
  for(const [title,key] of [['카페 결제','fin-cafe-payment'],['중복 로그 분석','ops-duplicate-logs'],['디스크 교체','hw-disk-replacement']]){
    const map=await loadArtwork(deck({...intro,title}),'navy',{art:'auto'});
    assert.equal(map.get(1).meta.subject,key);
    assert.equal(map.get(1).meta.origin,'bundled');
    assert.equal((await loadArtwork(deck({...intro,title,value:'12%'}),'navy',{art:'auto'})).size,0);
  }
});

test('each icon is a separate picture. User art takes precedence even on a later slide',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'icon-test-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const group={...concept,title:'매장 결제의 구성 요소',items:[['전자 지갑','거래 ID'],['영수증','주문 번호'],['결제 단말기','접수 시각']]};
  const brief=deck({...intro,layout:'type-cover'},group,concept);
  const {plan,html}=await renderReference(brief,{theme:'navy',art:'auto'});
  assert.deepEqual(plan.slides[1].image.subjects,['wallet','receipt','terminal']);
  assert.equal(plan.design.palette,'navy');
  assert.equal(html.match(/data-deck-native="image"/g).length,3);
  await copyFile(new URL('../assets/art/maintenance.jpg',import.meta.url),join(folder,'slide-03.jpg'));
  const local=await renderReference(brief,{theme:'navy',art:folder});
  assert.equal(local.plan.slides[1].image,undefined);
  assert.equal(local.plan.slides[2].image.origin,'local');
});

test('icons must preserve findings and the direction of the claim',async()=>{
  const evidence={...concept,title:'Findings overview',items:[['Database','Observed 900 ms'],['Cache','Suspected saturation'],['Cloud','Unknown impact']]};
  const loss={...concept,title:'Investment losses overview',items:[['Equities','Domestic shares'],['Bond market','Government debt']]};
  const opt={theme:'navy',art:'auto'};
  assert.equal((await renderReference(deck(intro,evidence),opt)).plan.slides[1].composition,'evidence-review');
  assert.equal((await renderReference(deck(intro,loss),opt)).html.includes(vectorArt('investment','navy').src),false);
});
