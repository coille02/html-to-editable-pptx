import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFile} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import JSZip from 'jszip';
import {diagramChoice} from './body-layouts.mjs';
import {artPlan} from './topic-art.mjs';
import {renderReference} from './reference-layouts.mjs';

const page=(title,items,kind='actions')=>({kind,title,label:'서비스 운영',items,note:'실습 환경'});
const stack=page('시스템 아키텍처',[['접근 계층','사용자 인증'],['처리 계층','상품 검색'],['저장 계층','상품 색인']]);
const flow=page('로그 전달 경로',[['입력','수집 서버'],['중계','이벤트 버퍼'],['출력','검색 서버']]);
const track=page('작업 순서',[['점검 전','대상 조회','자산 대장 확인'],['점검 중','설정 변경','작업 이력 저장'],['점검 후','상태 확인','운영팀 인계']],'steps');
const deck=(...slides)=>({lang:'ko',source:'교육용 예시',slides});

test('roles in sequence are required and unverified relationships stay unconnected',()=>{
  const byRole=(title,keys)=>diagramChoice(page(title,keys.map(k=>[k,'example'])));
  assert.equal(byRole('Data flow',['Input','Buffer','Output']),'data-flow');
  assert.equal(byRole('Service architecture',['Web layer','Application layer','Data layer']),'architecture-stack');
  assert.equal(byRole('Process',['Before','During','After']),'process-track');
  assert.equal(byRole('교체 절차',['1단계','2단계','3단계']),'process-track');
  for (const invalid of [
    {...flow,title:'장비 목록'}, {...flow,items:flow.items.toReversed()}, {...flow,kind:'architecture'},
    {...flow,layout:'checklist'}, {...flow,title:'데이터 흐름 비교'}, {...stack,note:'확인 중'},
    {...track,note:'가설'.normalize('NFD')}, {...flow,note:'No direct path'},
    ...['연결되지 않음','서로 독립적','가정한 경로','Hypothetical connection','Proposed flow','Independent components'].map(note=>({...flow,note})),
    {...flow,note:'양방향'}, {...flow,note:'역순'}, {...flow,note:'흐름이 아닌 점검 항목'},
    {...track,items:track.items.toReversed()}, {...stack,items:stack.items.slice(1)}
  ]) assert.equal(diagramChoice(invalid),undefined,JSON.stringify(invalid));
  const concept={...flow,title:'S3 Tables 작동 원리와 데이터 흐름'};
  assert.deepEqual(artPlan(deck(stack,concept,track),'stage'),[]);
});

test('fixed and oversize cases keep all the copy without stray diagram marks',async()=>{
  const wide={...stack,items:[['외부 사용자 인증 계층','외부 계정 접속'],...stack.items.slice(1)]};
  const {plan,html}=await renderReference(deck(wide,{...flow,layout:'checklist'}));
  const [a,b]=plan.slides;
  assert.equal(a.bodyCandidates[0],'architecture-stack');
  assert.ok(a.bodyFallback);
  assert.equal(a.composition,'checklist');
  assert.ok(b.explicit);
  assert.equal(b.composition,'checklist');
  assert.match(html,/외부 사용자 인증 계층/);
  assert.doesNotMatch(html,/data-pptx-shape="(?:rightArrow|diamond)"/);
});

test('PowerPoint keeps native layer planes, directional links, timeline and editable text',async t=>{
  const root=await mkdtemp(join(tmpdir(),'native-diagrams-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const input=deck(stack,flow,track);
  const {html,plan}=await renderReference(input,{art:'off',theme:'blueprint'});
  assert.deepEqual(plan.slides.map(p=>p.composition),['architecture-stack','data-flow','process-track']);
  const path=join(root,'deck.html');
  await writeFile(path,html);
  await promisify(execFile)(process.execPath,[
    fileURLToPath(new URL('./export-html-editable-deck.mjs',import.meta.url)),
    path,root,'--format=pptx','--profile=powerpoint-editable'
  ]);
  const zip=await JSZip.loadAsync(await readFile(join(root,'deck.hybrid.pptx')));
  for (const [i,slide] of input.slides.entries()) {
    const xml=await zip.file('ppt/slides/slide'+(i+1)+'.xml').async('string');
    const shapes=Array.from(xml.matchAll(/<a:prstGeom prst="(\w+)"/g),m=>m[1]);
    for (const [type,count] of Object.entries([{diamond:6,line:3},{rightArrow:2,ellipse:3},{ellipse:3,line:1}][i]))
      assert.equal(shapes.filter(v=>v===type).length,count);
    assert.equal(xml.match(/<p:pic>/g)?.length,1);
    for (const phrase of slide.items.flat()) assert.ok(xml.includes('<a:t>'+phrase+'</a:t>'),phrase);
  }
});
