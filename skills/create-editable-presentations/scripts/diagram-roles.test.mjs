import {test} from 'node:test';
import assert from 'node:assert/strict';
import {diagramRoles} from './body-layouts.mjs';
import {renderReference} from './reference-layouts.mjs';
import {launchChromium} from './browser-options.mjs';

const routes={kind:'actions',label:'데이터 적재',title:'센터별 저장 경로',
  items:[['동부','중계 A → 원본 저장소'],['서부','중계 B → 원본 저장소']],note:'원본은 센터별로 보관'};
const owners={kind:'steps',label:'입고 검사',title:'신청 대조 절차',note:'원본과 대조 기록 보관',
  items:[['수집기','입력 수집','입고 내역과\n창고 신청 기록'],['검사기','신청번호 대조','승인 유형 판정'],
    ['수집기','현장 알림','확인 대상만 검사 요청서 생성']]};
const scope={kind:'architecture',label:'점검 범위',title:'저장소와 관리 서버',
  items:[['운영 점검','점검 대상 확인'],['저장 장치','디스크 점검'],['관리 서버','정족수 점검']],note:'장비별 담당자 확인'};
const branch={kind:'architecture',label:'요청 처리',title:'요청 분류',
  items:[['요청 분류기','요청 길이 판단'],['짧은 요청','일반 처리'],['긴 요청','별도 처리']],note:'입력에 따라 처리 경로 선택'};

test('matching roles require a common target or the same actor before and after the check',()=>{
  const route=items=>diagramRoles({...routes,items},'paired-routes');
  assert.equal(route(routes.items)['item-2-detail'],'destination');
  assert.equal(route([routes.items[0],['서부','중계 B → 별도 저장소']]),undefined);
  assert.equal(route([['A','A → case'],['B','B → CASE']]),undefined);
  assert.equal(diagramRoles(owners,'conditional-handoff')['item-3-value'],'owner');
  for(const names of [['A','B','C'],['A','A','A']]){
    const items=owners.items.map(([,action,d],i)=>[names[i],action,d]);
    assert.equal(diagramRoles({...owners,items},'conditional-handoff'),undefined);
  }
  for(const c of ['process','two-stage','month-plan','bar-comparison','cost-bars','comparison-table'])
    assert.equal(diagramRoles(owners,c),undefined);
});

test('storage follows the role even when the checks change order, never the success state',()=>{
  const roles=(a,b)=>diagramRoles({...scope,items:[scope.items[0],[a,'확인'],[b,'확인']]},'scope-map');
  assert.equal(roles('MON 과반','OSD 장애')['node-2-topic'],'storage');
  assert.equal(roles('OSD 장애','MON 과반')['node-2-topic'],'management');
  assert.equal(roles('SSD','HDD'),undefined);
  assert.equal(roles('MON 정상','OSD 장애'),undefined);
  assert.equal(roles('Gateway','Unrelated'),undefined);
});

test('branch color requires a choice and respects an explicit layout',()=>{
  assert.equal(diagramRoles(branch,'branch-path')['arm-a'],'path-a');
  assert.equal(diagramRoles({...branch,layout:'branch-path'},'branch-path'),undefined);
  for(const detail of ['두 경로에 동시 기록','분류하지 않음','병렬 처리','dual write','no routing'])
    assert.equal(diagramRoles({...branch,items:[['분류기',detail],...branch.items.slice(1)]},'branch-path'),undefined);
  assert.equal(diagramRoles({...branch,title:'Routing',items:[['Queue','Select a target'],['Small','A'],['Large','B']]},'branch-path')['arm-b'],'path-b');
});

test('status results, parallel writes and calendar quarters do not imply color roles',()=>{
  const result={...scope,items:[['결과','상태별 표시'],['MON','정상'],['OSD','실패']]};
  assert.equal(diagramRoles(result,'scope-map'),undefined);
  assert.equal(diagramRoles({...scope,items:[['점검','명령어'],['MON','정상'],['OSD','실패']]},'scope-map'),undefined);
  assert.equal(diagramRoles({...branch,label:'두 경로에 동시 기록'},'branch-path'),undefined);
  assert.equal(diagramRoles({...branch,note:'Parallel writes'},'branch-path'),undefined);
  for(const title of ['1분기 실적','분기별 매출','전분기 지표']){
    const sales={...branch,title,items:[['실적','지표'],['국내','거래 수'],['해외','거래 수']]};
    assert.equal(diagramRoles(sales,'branch-path'),undefined);
  }
});

test('warm role colors survive theme specificity and remain native, with neutral results',async t=>{
  const slides=[{kind:'cover',label:'기술 소개',title:'처리 경로'},routes,owners,scope,branch];
  const brief={lang:'ko',source:'원문',slides};
  const {html,plan}=await renderReference(brief,{theme:'stage'});
  assert.deepEqual(plan.slides.map(p=>p.composition),['type-cover','paired-routes','conditional-handoff','scope-map','branch-path']);
  const browser=await launchChromium();
  t.after(()=>browser.close());
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  await p.setContent(html);
  const marked=p.locator('[data-diagram-role]');
  assert.equal(await marked.count(),24);
  assert.equal(await p.locator('[data-diagram-role]:not([data-deck-editability=required])').count(),0);
  const colors=await marked.evaluateAll(els=>els.map(el=>{
    const style=getComputedStyle(el);
    return (el.dataset.deckNative==='text'?style.color:style.backgroundColor).match(/\d+/g).map(n=>Number(n).toString(16).padStart(2,'0')).join('');
  }));
  assert.deepEqual(colors,[
    '455368','2563eb','235bd8','455368','2563eb','235bd8',
    '235bd8','235bd8','f2eef8','6938c8','235bd8','235bd8',
    '5f6e85','5f6e85','5f6e85','5f6e85','ebf4f0','096350','f2eef8','6938c8',
    '2563eb','7c3aed','235bd8','6938c8'
  ]);
  assert.equal(await p.locator('.judge ~ .task').evaluate(el=>getComputedStyle(el).color),'rgb(15, 23, 42)');
  assert.equal(await p.locator('.branch-path .detail[data-diagram-role]').count(),0);
  const manual=await renderReference(brief,{theme:'navy'});
  assert.doesNotMatch(manual.html,/ data-diagram-role="/);
});
