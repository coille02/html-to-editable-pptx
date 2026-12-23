import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {copyBudget,longHeading,validateBrief} from './brief-validation.mjs';
import {evaluateDraft} from './draft-engine.mjs';
import {readNativeEvidence} from './native-evidence.mjs';
import {editPresentation} from './presentation-edit.mjs';

const lead={kind:'lead',label:'기술 발표',title:'S3 Tables와 Metadata 소개',
  body:'AWS re:Invent 2024 발표 당시 기준. 현재 제공 상태와 도입 효과는 다루지 않음. 예시: 거래 기록을 조회',
  value:'신기능',caption:'발표 당시 기준'};
const source=lead.title+'. '+lead.body;
const note={talk:'발표 범위를 설명합니다.',sources:['기술 발표 원문']};
const deck=(...slides)=>({lang:'ko',source:'기술 설명',slides});
const edit=(s,options)=>editPresentation(deck(s),[note],source,options);
const action={kind:'actions',label:'운영 현황',title:'운영 정책 검토',
  items:[['시범 범위','비결제 서비스의 서버 패치 사전 점검'],['결제 서비스','확대 보류 제안, 이번 시범에서 제외'],
         ['후속 검토','다음 시범 목표는 완료율 98% 이상, 담당자 미정']],
  note:'설치 성공 여부는 조사하지 않음 · 예시: 운영팀의 점검 목록을 활용'};

test('the 83-character lead keeps named products, period and limitations in editable text',()=>{
  const before=structuredClone({brief:deck(lead),notes:[note]});
  const view=edit(lead);
  assert.equal(copyBudget(lead).characters,83);
  const [s]=view.brief.slides;
  assert.equal(s.title,'S3 소개');
  assert.match(s.label,/Tables와 Metadata/);
  assert.equal(s.body,'AWS re:Invent 2024 발표 당시 기준. 현재 제공 상태와 도입 효과는 다루지 않음.');
  assert.equal(copyBudget(s).over,false);
  assert.deepEqual(view.notes,[{...note,talk:note.talk+'\n예시: 거래 기록을 조회'}]);
  validateBrief(view.brief,{sourceText:source});
  assert.deepEqual({brief:deck(lead),notes:[note]},before);
  assert.deepEqual(editPresentation(view.brief,view.notes,source),view);
});

test('split a technical subject without discarding review status or rewriting the amount',()=>{
  const x={...lead,title:'OpenSearch 보관 정책 검토',label:'가상 검토안',body:'현행 30일, 대안 14일 · 예상 월 비용 640만원',
    value:'900만원',caption:'현행 월 비용'};
  const [s]=edit(x).brief.slides;
  assert.equal(s.title,'보관 정책 검토');
  assert.match(s.label,/가상 검토안/);
  assert.match(s.label,/OpenSearch/);
  assert.equal(longHeading(s),false);
  assert.equal(s.body,x.body);
  assert.equal(s.value,x.value);
  assert.equal(s.caption,x.caption);
});

for (const count of [112,115]) test('redistribute '+count+' characters without changing condition, decision, or cells',()=>{
  const s={...action,note:action.note+(count===112?'해 현장 작업 이력을 대조':'해 센터별 현장 작업 이력을 대조')};
  const {brief,notes}=edit(s);
  assert.equal(copyBudget(s).characters,count);
  assert.equal(copyBudget(brief.slides[0]).over,false);
  assert.deepEqual(brief.slides[0].items,s.items);
  assert.equal(brief.slides[0].note,'설치 성공 여부는 조사하지 않음');
  assert.ok(notes[0].talk.endsWith(s.note.split(' · ')[1]));
  assert.deepEqual(notes[0].sources,note.sources);
});

test('scoped examples stay in view and keep a density warning when no safe move exists',()=>{
  for(const detail of ['7일 이상 보관','추가 승인 필요','패치 효과 미확인','배포는 보류 제안','외부 고객 제외',
    '미승인 상태','신규 기능은 당시 프리뷰','대안의 예상 비용','비결제 서비스 한정','확대 여부 미정']) {
    const s={...action,note:'주요 운영 정책과 적용 제한은 원문에서 제시한 항목만을 고려하여 작성 · 예시: '+detail};
    assert.ok(copyBudget(s).over);
    assert.deepEqual(edit(s),{brief:deck(s),notes:[note]});
  }
});

test('a row example stays associated with its topic when moved',()=>{
  const s={...action,note:'설치 성공 여부는 조사하지 않음. 설치 결과에 관한 근거는 별도로 확인',
    items:[...action.items,['확인 방법','검색 목록 대조 · 예시: 거래 기록을 조회']]};
  const view=edit(s);
  assert.equal(view.brief.slides[0].items[3][1],'검색 목록 대조');
  assert.match(view.notes[0].talk,/확인 방법 · 예시: 거래 기록을 조회/);
});

test('manual layouts, previous versions and unsplittable titles remain unchanged',()=>{
  for (const version of ['0.6.5','0.6.6','0.6.7','0.6.8','0.6.9']) assert.deepEqual(edit(lead,{version}),edit(lead));
  for (const version of ['0.6.3','0.6.4']) assert.deepEqual(edit(lead,{version}),{brief:deck(lead),notes:[note]});
  for (const s of [{...lead,layout:'type-cover'},{...lead,title:'긴 이름의 단일 제품 식별자와 기준 기간을 반드시 유지',body:'개요'}])
    assert.deepEqual(edit(s),{brief:deck(s),notes:[note]});
  const collision=deck({...lead,body:'요약'},{...action,title:'S3 소개'});
  assert.equal(editPresentation(collision,[note,note],source).brief.slides[0].title,lead.title);
  assert.equal(editPresentation(deck(lead),undefined,source).brief.slides[0].body,lead.body);
});

test('draft builds without a model retry and keeps the unedited inputs and exported notes',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'copy-flow-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const input=join(dir,'source.txt');
  await writeFile(input,source);
  const data=JSON.stringify({...deck(lead),notes:[note]});
  const options={design:'reference',lang:'ko',expectedSlides:1,format:'compact'};
  const result=await evaluateDraft(data,{options,source:input,sourceText:source,shorten:true},dir);
  assert.equal(result.category,null,JSON.stringify(result));
  assert.equal(result.build,'passed');
  assert.equal(result.copy[0].over,false);
  const read=async path=>JSON.parse(await readFile(join(dir,path),'utf8'));
  assert.deepEqual(await read('brief.json'),deck(lead));
  assert.deepEqual(await read('notes.json'),[note]);
  const presented=await read('out/presented.json');
  assert.deepEqual(presented,edit(lead));
  const [page]=await readNativeEvidence(join(dir,'out/deck.hybrid.pptx'),{notes:presented.notes});
  assert.match(page.notes,/예시: 거래 기록을 조회/);
  assert.doesNotMatch(page.texts.join(' '),/거래 기록을 조회/);
  for (const part of ['Tables와 Metadata','S3 소개','2024','도입 효과는 다루지 않음']) assert.ok(page.texts.join(' ').includes(part));
});

test('keep decisions, consent, reporting dates and limits in visible copy',()=>{
  const s={kind:'lead',label:'운영 정책',title:'고객 서비스 권한 확대',value:'전환',caption:'운영 방식 변경'};
  for(const text of ['법무팀 동의가 있을 때만 허용','이사회에서 확대안 부결','내년 상반기부터 시행',
    '계정당 월 한 번까지 허용','결제 정보는 외부 전송 금지','실측 처리 시간은 두 시간','동의 이후에만 검색']) {
    for(const prefix of ['참고','예시']) {
      const body='신규 고객에게 서비스 사용 권한을 부여하고 운영팀은 권한 변경 이력과 고객별 사용 기록을 정기적으로 대조합니다. '+prefix+': '+text;
      const view=edit({...s,body});
      assert.equal(view.brief.slides[0].body,body);
      assert.deepEqual(view.notes,[note]);
    }
  }
});

test('shortening a product title preserves a single reporting period on the first edit',()=>{
  const source='OpenSearch 기록. 이번 점검에서 접수 9건 중 확인한 접수는 8건이었다.';
  const slide={kind:'table',label:'자료',title:'OpenSearch 월별 관찰 현황',note:'이번 점검',
    rows:[['구분','이번 점검'],['접수','9건'],['확인','8건']]};
  const view=editPresentation(deck(slide),[{...note,talk:slide.title+'을 봅니다.'}],source);
  assert.equal(view.brief.slides[0].title,'이번 점검 결과');
  assert.equal(view.notes[0].talk,'OpenSearch 이번 점검 결과를 봅니다.');
  assert.deepEqual(editPresentation(view.brief,view.notes,source),view);
});

test('density feedback references only slides still over budget after editing',async()=>{
  const second={kind:'actions',label:'운영',title:'현장 작업을 시작하기 전에 승인 여부를 확인하는 방법',
    items:[['승인','이력 대조'],['점검','상태 확인']],note:'결정 전'};
  const options={design:'reference',lang:'ko',expectedSlides:2,format:'compact'};
  const result=await evaluateDraft(JSON.stringify({...deck(lead,second),notes:[note,note]}),
    {options,sourceText:source+'. '+second.title,shorten:true});
  assert.equal(result.category,'density');
  assert.match(result.feedback,/slides 2/);
  assert.doesNotMatch(result.feedback,/slide 1/);
});
