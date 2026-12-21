import {test} from 'node:test';
import assert from 'node:assert/strict';
import {editPresentation} from './presentation-edit.mjs';
import {coverDirection} from './cover-direction.mjs';
import {renderReference} from './reference-layouts.mjs';
import {launchChromium} from './browser-options.mjs';

const lead={kind:'lead',title:'시범 대상',value:'85%',caption:'9월 완료율',label:'개요',body:'관측 결과'};
const slide={kind:'actions',title:'시범 연장 승인 요청',label:'검토 사항',items:[['시범','연장 여부'],['목표','완료율 90% 이상']],note:'연장 미정'};
const brief={lang:'ko',source:'원문',slides:[lead,{kind:'table',title:'월별 결과',label:'점검',rows:[['지표','8월','9월'],['완료율','81%','85%']],note:'완료 기준'},slide]};
const source='8월과 9월의 시범 결과. 완료율은 각각 81%와 85%였다. 다음 시범의 완료율 목표는 90% 이상이다.';
const edit=(text,b=brief)=>editPresentation(b,undefined,text).brief.slides;

test('only a unique final reading can accompany a bounded goal and both periods stay visible',()=>{
  const out=edit(source).at(-1);
  assert.deepEqual(out.items[1],['완료율','9월 85% · 다음 목표 90% 이상']);
  assert.equal(slide.items[1][1],'완료율 90% 이상');
  for(const tail of ['이 목표는 철회되었다.','9월 완료율 87%로 수정.','잠정 집계다.'])
    assert.deepEqual(edit(source+tail).at(-1).items,slide.items);
  const draft={...slide,items:[slide.items[0],['운영팀 목표 초안',slide.items[1][1]]]};
  assert.deepEqual(edit(source,{...brief,slides:[lead,brief.slides[1],draft]}).at(-1).items,draft.items);
});

test('headlines preserve attribution, scope, exclusions and uniqueness',()=>{
  const text='Tech Forum 2023 발표 당시 기준으로 두 가지 Cloud Box 소식을 소개한다. Cloud Box Read는 조회 기능이다. Cloud Box Write는 쓰기 기능이다.';
  const cover={...lead,title:'Tech Forum 2023 Box 발표',value:'2가지',caption:'공식 번역 아님'};
  const deck={...brief,slides:[cover,slide]};
  const first=edit(text,deck)[0];
  assert.equal(first.title,'Cloud Box\nRead · Write');
  assert.equal(first.caption,cover.caption);
  assert.equal(first.value,'Tech Forum 2023');
  const owned={...cover,title:cover.title+' · 사내 한정'};
  assert.equal(edit(text,{...deck,slides:[owned,slide]})[0].title,owned.title);
  assert.equal(edit(text+' Cloud Box Next는 제외한다.',deck)[0].title,cover.title);
  assert.equal(edit(text,{...deck,slides:[cover,{...slide,title:first.title}]})[0].title,cover.title);
});

test('requests and Korean word suffixes do not manufacture an approval',()=>{
  for (const title of ['공연장 이용 안내','반납 요청 80건']) {
    const s={...slide,title,items:[['대상','관람객'],['입장','현장 확인']]};
    const label=edit('안내문. 승인 절차는 없다.',{...brief,slides:[lead,s]})[1].label;
    assert.doesNotMatch(label,/승인|결정 요청|검토 사항/);
  }
  for(const [title,value,matched] of [['실적 1,234건','1,234건',true],['실적 1,234건','234건',false],['완료율 94%로 개선','94%',true]])
    assert.equal(coverDirection({...lead,title,value},'charcoal','ko').includes('supporting-value'),matched);
});

test('preview fits a narrow screen without scripts and leaves subsequent lead pages numbered',async()=>{
  const {html}=await renderReference({...brief,slides:[lead,{...lead,title:'후속 점검',value:'35'},slide]},{theme:'stage',art:'off'});
  assert.doesNotMatch(html,/class="source-note"/);
  const b=await launchChromium();
  try {
    const p=await b.newPage({viewport:{width:390,height:780},javaScriptEnabled:false});
    await p.setContent(html);
    const width=()=>p.evaluate(()=>document.documentElement.scrollWidth);
    assert.equal(await width(),390);
    await p.locator('summary').first().click();
    assert.equal(await width(),1280);
    await p.locator('summary').first().click();
    const last=p.locator('summary').last();
    await last.click();
    await p.evaluate(()=>scrollTo(800,document.documentElement.scrollHeight));
    assert.equal((await last.boundingBox()).x,0);
    assert.equal((await p.locator(".slide").first().boundingBox()).x,0);
    const active=await p.locator('.slide').last().boundingBox();
    assert.equal(active.width,1280);
    assert.ok(active.y<600 && active.y+active.height>80);
    await last.click();
    assert.equal(await width(),390);
    await p.setViewportSize({width:1280,height:720});
    assert.equal((await p.locator('.slide').first().boundingBox()).width,1280);
    assert.equal(await p.locator('.preview').first().isVisible(),false);
    assert.equal(await p.locator('.slide').nth(1).locator('.page-num').textContent(),'02 / 03');
    assert.equal(await p.locator('.conference').count(),1);
  } finally {await b.close()}
});

test('the final decision can repeat a qualified proposal, never a rejected example',()=>{
  const end={...slide,items:[['운영팀 제안','4주 연장'],['결정','연장 승인 여부']]};
  for (const [item,expected] of [[['다음 목표','제안: 완료율 90% 이상'],true],[['목표 예시','완료율 목표 90% 이상 · 미적용'],false]]) {
    const b={...brief,slides:[...brief.slides.slice(0,-1),{...slide,title:'범위',items:[slide.items[0],item]},end]};
    assert.equal(edit(source,b).at(-1).note.includes('다음 목표 제안 90% 이상'),expected);
    assert.equal(edit(source+'실제 시범에서는 이 목표를 사용하지 않는다.',b).at(-1).note,end.note);
  }
});

test('moving the event to a date line preserves the technical presentation design',async()=>{
  const edited={...lead,title:'저장소 업데이트',value:'Tech Conference 2024',caption:'발표 당시 기준'};
  const process={kind:'actions',label:'절차',title:'데이터 처리 절차',items:[['입력','데이터 수집'],['확인','기록 검토'],['저장','기록 보관']],note:'기능의 흐름'};
  const payload={lang:'ko',source:'원문',slides:[edited,process]};
  const originalBrief={...payload,slides:[{...edited,title:'Tech Conference 2024 저장소 발표'},process]};
  const {plan}=await renderReference(payload,{originalBrief,art:'off'});
  assert.equal(plan.design.theme,'stage');
  assert.equal(plan.design.mode,'auto');
});

test('state an open decision clearly without turning a refusal into a pending request',()=>{
  const text='범위 확대는 보류하자고 제안했다. 연장 승인 여부와 담당자는 아직 정해지지 않았다.';
  for(const note of ['제안·요청 상태','제안·요청 미승인','제안·요청, 미승인']) {
    const last={...slide,title:'연장과 확대 결정 요청',note,items:[['요청','연장 승인과 담당자 지정'],['제안','범위 확대는 보류']]};
    const b={...brief,slides:[lead,last]};
    assert.equal(edit(text,b)[1].note,'연장 승인 여부와 담당자 미정');
    assert.equal(edit(text,b)[1].title,'시범 연장과 담당자 지정 검토');
    for (const other of ['이전 안건은 반려됐다. '+text,text+' 이후 반려됐다.',text.replace('담당자','일정')])
      assert.equal(edit(other,b)[1].note,note);
  }
});

test('report edits preserve the original input, prior release and other explicit themes',()=>{
  const raw='2027년 8월과 9월에 사전 점검을 시범 운영했다. 8월에는 대상 100건 중 81건을 완료했고 9월에는 80건 중 68건을 완료했다. 완료율은 각각 81%와 85%였다. 패치 설치의 성공 여부는 조사하지 않았다. 운영팀은 3주 더 점검하고 서비스 확대는 보류하자고 제안했다.';
  const testBrief=structuredClone(brief);
  const [first,table,last]=testBrief.slides;
  first.body='8~9월 시범 운영';
  table.rows.splice(1,0,['대상','100건','80건'],['완료','81건','68건']);
  last.label='운영 제안';
  last.items=[['운영팀 제안','시범 3주 연장'],['운영팀 제안','서비스 확대 보류']];
  const notes=[{talk:'패치 설치 성공 여부는 측정하지 않았습니다.'}];
  const saved=structuredClone({brief:testBrief,notes});
  const run=(text=raw,opts={})=>editPresentation(testBrief,notes,text,{theme:'charcoal',...opts});
  const out=run();
  assert.equal(out.brief.slides[0].label,'2027년 8~9월');
  assert.deepEqual(out.brief.slides[2].items.map(r=>r[0]),['시범 연장안','확대 보류안']);
  assert.equal(out.notes[0].talk,'패치 설치 성공 여부는 조사하지 않았습니다.');
  for (const options of [{version:'0.6.1'},{theme:'stage'},{theme:'yellow'}]){
    const untouched=run(raw,options);
    assert.equal(untouched.brief.slides[0].label,'개요');
    assert.deepEqual(untouched.notes,notes);
  }
  assert.deepEqual(run(raw+' 설치 시각을 측정했다.').notes,notes);
  assert.deepEqual(run(raw.replace('조사하지 않았다','조사했다')).notes,notes);
  assert.deepEqual(run(raw.replace('2027년 ','')).brief.slides[0],first);
  assert.deepEqual({brief:testBrief,notes},saved);
});
