import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderReference} from './reference-layouts.mjs';
import {readFile} from 'node:fs/promises';

const load=async key=>JSON.parse(await readFile(new URL('../assets/collection67/'+key+'/brief.json',import.meta.url)));
const options={style:'conference',edition:'studio',art:'off'};

test('Source-based count diagram only splits an affirmative, same-unit comparison',async()=>{
  const brief=await load('conference');
  const {html,plan}=await renderReference(brief,options);
  assert.equal(plan.slides[2].treatment,'consolidation');
  assert.equal((html.match(/data-deck-id="s3-event-/g)??[]).length,80);
  assert.match(html,/>80회</);
  assert.match(html,/>1회</);
  brief.slides[2].value='1건';
  const {html:other}=await renderReference(brief,options);
  assert.ok(!other.includes('data-deck-id="s3-event-'));
  assert.match(other,/>1건</);
});

test('Studio keeps the earlier statement order, terms and page source. Classic remains selectable.',async()=>{
  const brief=await load('decision');
  const studio=await renderReference(brief,{...options,style:'yellow-editorial'});
  const classic=await renderReference(brief,{...options,edition:'classic',style:'yellow-editorial'});
  for(const output of [studio,classic]){
    assert.deepEqual(output.plan.slides.map(p=>p.page),[1,2,3,4]);
    for(const term of [...brief.slides[2].items.flat(),brief.source])assert.ok(output.html.includes(term),term);
  }
  assert.equal(studio.plan.slides[2].treatment,'interview');
  assert.ok(!classic.plan.slides.some(p=>p.treatment));
  await assert.rejects(renderReference(brief,{...options,edition:'missing'}),/edition/);
});

test('A matching unit cannot turn an unrelated daily limit or a goal into measured savings',async()=>{
  const brief=await load('conference');
  for (const line of ['하루 조회 한도 80회','별도 부하 시험 목표 80회','요청별로 조회하면 70회']) {
    brief.slides[2].body=line+'\n먼저 도착한 요청이 결과 공유';
    const {html}=await renderReference(brief,options);
    assert.ok(!html.includes('data-deck-id="s3-event-'));
  }
});

test('Technical flows retain the required one and two directional native links',async()=>{
  const steps={kind:'actions',label:'처리 순서',title:'입력을 해석한 뒤 응답 생성',
    items:[['해석기','입력 문맥 해석'],['생성기','출력 토큰 생성']],note:'결합 구성에서 측정한 최대 속도'};
  const routes={kind:'actions',label:'데이터 적재',title:'서로 다른 두 수집 경로',
    items:[['애플리케이션','직접 전송 → 로그 테이블'],['데이터베이스','변경분 복제 → 복제 테이블']],note:'자동 복제는 미리 보기'};
  const slides=[{kind:'cover',label:'설계',title:'수집 시스템'},steps,routes];
  const {html}=await renderReference({lang:'ko',source:'원문',slides},{...options,style:'technical-diagram',theme:'stage'});
  const arrows=Array.from(html.matchAll(/<section[^>]*>([\s\S]*?)<\/section>/gu),m=>(m[1].match(/data-pptx-shape="rightArrow"/g)??[]).length);
  assert.deepEqual(arrows,[0,1,2]);
});
