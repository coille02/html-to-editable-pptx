import test from 'node:test';
import assert from 'node:assert/strict';
import {bodyChoice} from './body-layouts.mjs';
import {validateBrief} from './brief-validation.mjs';
import {refineMeaning,refineMeaningNotes} from './presentation-meaning.mjs';

const deck=(...slides)=>({lang:'ko',source:'소개 자료',slides});
function refine(input,sourceText) {
  const before=structuredClone(input);
  validateBrief(input,{sourceText});
  const output=refineMeaning(input,sourceText);
  validateBrief(output,{sourceText,expectedSlides:input.slides.length});
  assert.deepEqual(input,before);
  assert.deepEqual(refineMeaning(output,sourceText),output);
  return output;
}

const route={kind:'architecture',label:'구조',title:'지점별 구성안',note:'같은 지점 안에서 전송',
  items:[['클러스터','지점별 독립 구성'],['백업 서버','각 지점의 비결제 백업 데이터 전송'],
    ['게이트웨이','같은 지점의 백업 서버에서 데이터 수신']]};
const transfer='지점별로 독립된 클러스터를 두고 각 지점의 백업 서버가 해당 지점의 게이트웨이로 전송한다.';

test('a scoped server transfer keeps both endpoints and their full descriptions',()=>{
  const [slide]=refine(deck(route),transfer).slides;
  assert.equal(bodyChoice(slide,'branch-path').composition,'transfer');
  assert.deepEqual(slide.items.map(a=>a[0]),['클러스터','송신 · 백업 서버','수신 · 게이트웨이']);
  assert.deepEqual(slide.items.map(a=>a[1]),route.items.map(a=>a[1]));
  const sensor={...route,items:[['온도 기록','실험실'],['센서','기록 전송'],['저장소','기록 수신']]};
  assert.equal(bodyChoice(refine(deck(sensor),'센서가 저장소에 기록을 전송한다.').slides[0],'branch-path').composition,'transfer');
});

test('reversed, negated, ambiguous, explicit and branching routes are left alone',()=>{
  for (const source of ['게이트웨이가 백업 서버로 전송한다.','백업 서버가 게이트웨이로 전송하지 않는다.',
    '백업 서버가 게이트웨이와 보관소에 각각 전송한다.',transfer+' 게이트웨이가 백업 서버로 전송한다.',
    '백업 서버가 전송한다. 게이트웨이가 수신한다.']) assert.deepEqual(refine(deck(route),source),deck(route));
  const branch={...route,items:[route.items[0],['일치','기록 전송'],['불일치','기록 수신']]};
  assert.equal(bodyChoice(refine(deck(branch),transfer).slides[0],'branch-path').composition,'fork');
  const pinned=deck({...route,layout:'topology-map'});
  assert.deepEqual(refineMeaning(pinned,transfer),pinned);
  assert.deepEqual(refineMeaning(deck(route),''),deck(route));
  assert.deepEqual(refineMeaning({...deck(route),lang:'en'},transfer),{...deck(route),lang:'en'});
});

const proposal={kind:'actions',title:'검증 후 전환 판단 제안',label:'검토 사항',note:'검증 진행 여부 심의',
  items:[['연구팀 제안','3주간 검증 진행'],['결정 요청','검증 결과 확인 후 전환 여부 결정'],['예산','미정']]};
test('separate the proposed trial from the later decision without moving the budget',()=>{
  const source='기술 심의. 연구팀은 3주 동안 검증을 진행하고 결과를 확인한 뒤 전환 여부를 결정하자고 제안했다. 예산은 미정이다.';
  const [slide]=refine(deck(proposal),source).slides;
  assert.equal(slide.label,'연구팀 제안');
  assert.deepEqual(slide.items,[['이번 심의','3주간 검증 진행'],['검증 결과 확인 후','전환 여부 결정'],['예산','미정']]);
  for (const altered of [source.replace('확인한 뒤','확인하기 전'),source.replace('전환','도입'),
    source.replace('제안했다','제안하지 않았다')]) assert.deepEqual(refine(deck(proposal),altered),deck(proposal));
});

const title={kind:'lead',title:'Tech Forum 제품 발표',label:'개요',body:'분석과 검색',caption:'기능 소개',value:'신기능'};
const products={kind:'architecture',title:'발표 기능',label:'구조',note:'발표 당시 기준',items:[
  ['Atlas','제품군'],['Atlas Query','로그 분석'],['Atlas Search','파일 검색']]};
const examples={kind:'table',title:'팀별 활용 예시',label:'자료',note:'사용 예시',rows:[
  ['팀','용도'],['지원 팀','요청 파일 검색'],['관리 팀','오류 로그 분석']]};
const closing={kind:'actions',title:'후속 과제',label:'검토 사항',note:'후속 확인',source:'발표 요약',items:[
  ['제안','현재 가격 확인'],['요청','관리 팀 담당자 지정'],['미결','승인은 제시되지 않음']]};
const announcement='Tech Forum 2022 발표 당시의 제품을 소개한다. Atlas Query는 로그 분석 도구다. 관리 팀은 오류 로그 분석에 활용한다. '+
  'Atlas Search는 파일 검색 기능으로 당시 프리뷰였다. 지원 팀은 요청 파일 검색에 활용한다. 현재 가격은 이 발표에서 다루지 않는다.';
const intro=deck(title,products,examples,closing);

test('restore the event date and the right preview status and close with paired examples',()=>{
  const output=refine(intro,announcement);
  const [cover,family,table,last]=output.slides;
  assert.equal(cover.title,'Tech Forum 2022 제품 발표');
  assert.deepEqual(family.items[1],products.items[1]);
  assert.equal(family.items[2][0],'Atlas Search (당시 프리뷰)');
  assert.deepEqual(table,examples);
  assert.equal(last.note,'현재 가격 제외');
  assert.equal(last.source,closing.source);
  assert.deepEqual(last.items,[['Atlas Query','관리 팀 · 오류 로그 분석'],['Atlas Search (당시 프리뷰)','지원 팀 · 요청 파일 검색']]);
  const notes=intro.slides.map((_,i)=>({sources:['자료'],talk:i<3?'발표 기준입니다.':
    '제품을 소개합니다. 현재 가격 확인을 제안합니다. 관리 팀 담당자를 지정해 주세요.'}));
  const before=structuredClone(notes);
  const revised=refineMeaningNotes(notes,intro,output);
  assert.deepEqual(notes,before);
  assert.deepEqual(revised.slice(0,3),notes.slice(0,3));
  assert.deepEqual(revised[3].sources,notes[3].sources);
  assert.match(revised[3].talk,/Atlas Query.*Atlas Search.*제품을 소개합니다/);
  assert.doesNotMatch(revised[3].talk,/담당자|제안/);
});

test('different events, contradictory status and sourced actions cannot trigger inference',()=>{
  for (const source of [announcement.replace('Tech Forum','Dev Camp'),announcement+' Tech Forum 2023 발표 당시의 변화.'])
    assert.deepEqual(refine(intro,source).slides[0],title);
  for (const source of [announcement.replace('프리뷰였다','프리뷰가 아니었다'),announcement.replace('당시 프리뷰였다','현재 프리뷰다'),
    announcement+' Atlas Search는 이후 정식 출시됐다.']) assert.deepEqual(refine(intro,source).slides[1],products);
  for (const source of [announcement+' 담당자를 지정한다.',announcement+' 후속 실험을 제안했다.',
    announcement.replace('다루지 않는다','다룬다')]) assert.deepEqual(refine(intro,source).slides.at(-1),closing);
  const custom={...closing,layout:'checklist'};
  assert.deepEqual(refineMeaning(deck(title,products,custom),announcement).slides.at(-1),custom);
  const extra={...closing,items:[...closing.items,['구성','테스트 데이터'] ]};
  assert.deepEqual(refine(deck(title,products,extra),announcement).slides.at(-1),extra);
});

test('a single inspection can headline its documented subset without turning it into a trend',()=>{
  const one={kind:'table',label:'자료',title:'월별 관찰 현황',note:'회수 완료는 미집계',
    rows:[['구분','이번 점검'],['반납 요청','80건'],['정보 일치','74건'],['불일치 중단','6건']]};
  const source='담당자가 반납을 요청하면 대조한다. 이번 점검에서는 요청 80건 중 정보가 일치한 요청은 74건, 불일치로 중단한 요청은 6건이었다.';
  const output=refine(deck(one),source);
  assert.equal(output.slides[0].title,'반납 요청 80건 중 6건 중단');
  assert.deepEqual(output.slides[0].rows,one.rows);
  const notes=[{talk:'월별 관찰 현황을 봅니다.',sources:['기록']}];
  assert.doesNotMatch(refineMeaningNotes(notes,deck(one),output)[0].talk,/월별/);
  for (const prefix of ['매월 기록한다.','5월 점검.','월별로 점검한다.'])
    assert.deepEqual(refine(deck(one),prefix+source),deck(one));
  const unrelated=source.replace('중단한 요청','보류한 요청');
  assert.equal(refine(deck(one),unrelated).slides[0].title,'이번 점검 결과');
});

test('a purpose specific to one feature should not describe its entire family',()=>{
  const mixed={...products,items:[['Atlas','로그 분석 도구'],...products.items.slice(1)]};
  const source=announcement.replace('당시의 제품','당시의 Atlas 제품');
  const [family]=refine(deck(mixed),source).slides;
  assert.deepEqual(family.items.slice(0,2),[['Atlas','발표 당시 소개된 기능'],['Atlas Query','로그 분석 도구']]);
  const [shared]=refine(deck(mixed),source+' Atlas는 로그 분석 도구다.').slides;
  assert.deepEqual(shared.items.slice(0,2),mixed.items.slice(0,2));
});

test('preserve a speaker’s warning against reading a single check as monthly',()=>{
  const source='이번 점검에서 접수 9건 중 확인한 접수는 8건이었다.';
  const slide={kind:'table',label:'자료',title:'월별 관찰 현황',note:'이번 점검',
    rows:[['구분','이번 점검'],['접수','9건'],['확인','8건']]};
  const notes=[{talk:'월별 관찰 현황이 아니라 이번 점검 결과입니다.',sources:['기록']}];
  const changed=refine(deck(slide),source);
  assert.equal(changed.slides[0].title,'이번 점검 결과');
  assert.deepEqual(refineMeaningNotes(notes,deck(slide),changed),notes);
  const distinction={...slide,title:'월별 집계와 구분한 점검 결과'};
  assert.deepEqual(refine(deck(distinction),source),deck(distinction));
});

test('a preview limited to a subfeature does not qualify a released product',()=>{
  const source=announcement.replace('도구다','도구로 정식 출시됐고, 자동 최적화 기능만 당시 프리뷰였다');
  const result=refine(intro,source).slides;
  assert.equal(result[1].items[1][0],'Atlas Query');
  assert.equal(result[3].items[0][0],'Atlas Query');
});

test('explicit product names override the order of the examples',()=>{
  const source=announcement.replace('관리 팀은 오류 로그 분석에 활용한다','지원 팀은 Atlas Search를 요청 파일 검색에 활용한다')
    .replace('지원 팀은 요청 파일 검색에 활용한다','관리 팀은 Atlas Query를 오류 로그 분석에 활용한다');
  const output=refine(intro,source);
  assert.deepEqual(output.slides.at(-1).items,refine(intro,announcement).slides.at(-1).items);
  const notes=refineMeaningNotes(intro.slides.map(()=>({talk:'담당자 지정 요청입니다.'})),intro,output);
  assert.match(notes.at(-1).talk,/관리 팀.*Atlas Query.*지원 팀.*Atlas Search/);
});

test('an explicit staffing mandate is retained even when phrased differently',()=>{
  const source=announcement+' 팀별로 담당 인력을 정해야 한다. 도입 일정은 미정이다.';
  const mandate={...closing,title:'팀별 담당 인력 선정',items:[['요청','관리 팀 담당자 지정'],['미결','도입 일정 미정']]};
  const input=deck(title,products,examples,mandate);
  const output=refine(input,source);
  assert.deepEqual(output.slides.at(-1),mandate);
  assert.deepEqual(refine(intro,source).slides.at(-1),closing);
  const notes=input.slides.map(()=>({talk:'담당자를 지정해야 합니다.'}));
  assert.deepEqual(refineMeaningNotes(notes,input,output),notes);
});

test('a deferred proposal does not override an explicit agenda exclusion',()=>{
  const source='이번 심의에서는 검증을 다루지 않는다. 연구팀은 3주 동안 검증을 진행하고 결과를 확인한 뒤 전환 여부를 결정하자고 제안했다.';
  assert.deepEqual(refine(deck(proposal),source),deck(proposal));
});

test('a comparison year cannot become the cover date',()=>{
  const old='Tech Forum 2022 발표 당시와 달라진 내용을 정리했다.';
  for (const source of [old,old+' Tech Forum 2025를 기준으로 소개한다.',announcement+' Tech Forum 2025를 기준으로 소개한다.'])
    assert.deepEqual(refine(deck(title),source),deck(title));
});
