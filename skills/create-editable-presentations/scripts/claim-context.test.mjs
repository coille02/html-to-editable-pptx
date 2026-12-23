import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {validateBrief} from './brief-validation.mjs';
import {auditSource} from './source-facts.mjs';
import {approvalState} from './qa-facts.mjs';

const tasks = JSON.parse(readFileSync(new URL('../assets/benchmarks.json',import.meta.url)));
const source = id => tasks.find(t=>t.id===id).source;
const patch = source('patch');
const base = {label:'안건',title:'운영 현황',note:'검토 자료'};
const action = item => ({...base,kind:'actions',items:[item,['일정','미정']]});
const tab = (item,header=['안건','상태']) => ({...base,kind:'table',rows:[header,item,['일정','미정']]});
const brief = (slide,sourceText=patch) => validateBrief({lang:'ko',source:'기록',slides:[slide]},{sourceText});
const audit = (texts,sourceText=patch,extra={},slide) => auditSource(
  [{page:1,texts,charts:[],tables:[],notes:'',...extra}],{sourceText,brief:slide&&{slides:[slide]}});
function checkRow(row,sourceText) {
  brief(action(row),sourceText);
  brief(tab(row),sourceText);
  audit(row,sourceText);
  audit([],sourceText,{tables:[tab(row).rows]});
}

for(const row of [['다음 시범 목표','완료율 98% 이상'], ['다음 목표','98% 이상'],
  ['연장 승인','여부 미정'], ['연장 승인','여부 확인 필요'], ['다음 목표치','완료율 98% 이상'],['담당·결정','미정, 승인된 사항 없음']]) {
  test('qualifier survives separated native objects and table cells · '+row.join(' / '),()=>{
    checkRow(row,row[0]==='담당·결정'?source('reinvent'):patch);
  });
}

test('proposal describes a future decision after the trial, never a completed decision',()=>{
  const ceph=source('ceph');
  checkRow(['제안','훈련 결과 후 이전 결정'],ceph);
  checkRow(['제안','검증 후 이전 결정'],ceph);
  for(const value of ['훈련 결과 후 이전 결정 완료','훈련 결과 후 이전을 결정했다','이전 결정']){
    assert.throws(()=>brief(action(['제안',value]),ceph),/decision/);
    assert.throws(()=>audit(['제안',value],ceph),/facts.decision/);
  }
});

for(const [id,text] of [['patch','결제 확대 보류'],['patch','확대 보류'],['logs','보관 정책 변경 보류']]){
  test('ambiguous deferral needs confirmation before approval · '+text,()=>{
    const src=source(id);
    brief({...action(['안건',text]),title:text},src);
    const report=audit([text],src);
    assert.match(report.warnings.join(' '),/scope.decision/);
    assert.equal(approvalState({...report,notesCompared:true}).status,'blocked');
    assert.doesNotMatch(audit([text+' 제안'],src).warnings.join(' '),/scope.decision/);
  });
}

for(const claim of ['결제 서비스 확대 보류 완료','결제 서비스 확대 보류됨','결제 서비스 확대 보류 확정',
  '결제 서비스 확대 보류 완료 · 담당자 미정','담당자 미정 · 결제 서비스 확대 보류됨',
  '연장 승인 여부 결정됨','연장 승인 여부 결정 완료','결제 확대 보류됨 및 담당자 미정',
  '담당자 미정 및 결제 확대 보류됨','연장 승인됨','연장 승인 완료','연장 승인 결정','결제 서비스 확대를 보류했다']){
  test('no invented decision · '+claim,()=>{
    assert.throws(()=>brief(action(['제안',claim])),/decision|approval/);
    for(const [texts,extra] of [[[claim],{}],[[],{notes:claim}],[[],{tables:[tab(['제안',claim]).rows]}]])
      assert.throws(()=>audit(texts,patch,extra),/facts.(decision|metric)/);
  });
}

test('a confirmed deferral can be quoted when the source confirms that subject',()=>{
  const src='결제 서비스 확대를 보류했다.';
  checkRow(['결제 서비스','확대 보류 완료'],src);
  assert.doesNotMatch(audit(['결제 서비스 확대 보류됨'],src).warnings.join(' '),/scope.decision/);
  assert.throws(()=>audit(['교육 예산 보류 완료'],src),/facts.decision/);
});

for(const row of [['연장 승인','완료'],['연장 승인','담당자 미정'],['담당·결정','승인 완료'],
  ['결제 확대 보류','완료'],['결제 확대 보류','완료했습니다'],['결제 서비스 확대','보류 완료']]) {
  test('an adjacent status cannot hide a completed decision · '+row.join(' / '),()=>{
    assert.throws(()=>brief(action(row)),/decision|approval/);
    assert.throws(()=>audit(row),/facts.(decision|metric)/);
    assert.throws(()=>audit([],patch,{tables:[tab(row).rows]}),/facts.(decision|metric)/);
  });
}

for(const texts of [['실적','98%','다음 시범 목표'],['다음 시범 목표','완료율 98% 이상 달성'],
  ['목표','실제 완료율 98% 이상'],['목표','완료율 98% 이상','달성했습니다'],['다음 목표','완료율 98% 이상','달성'],['목표','98% 이상','실적'],
  ['완료율 98% 이상','다음 시범 목표'],['다음 시범 목표','지표 현황','완료율 98% 이상']]){
  test('reject incorrect or unrelated goal context · '+texts.join(' / '),()=>{
    assert.throws(()=>audit(texts),/facts.target/);
  });
}

test('a table column applies only to its own value and cannot erase a conflicting row status',()=>{
  const rows=[['구분','목표','실적'],['완료율','98% 이상','97.5%'],['검토','미정','미정']];
  brief({...base,kind:'table',rows});
  audit([],patch,{tables:[rows]});
  for(const bad of [[rows[0],['완료율','97.5%','98% 이상'],rows[2]],
    [rows[0],['실제 완료율','98% 이상','97.5%'],rows[2]]]){
    assert.throws(()=>brief({...base,kind:'table',rows:bad}),/target/);
    assert.throws(()=>audit([],patch,{tables:[bad]}),/facts.(target|binding)/);
  }
});

for(const [src,label,value] of [['다음 시범의 예상 완료율은 86%이다.','예상 완료율','86%'],
    ['대안의 월 비용 전망은 30만원이다.','비용 전망','30만원'],
    ['예측 지연은 18초다.','예측 지연','18초'],['The forecast is 76%.','Forecast','76%']]){
  test('forecasts cannot be presented as observed values or targets · '+label,()=>{
    checkRow([label,value],src);
    for(const invalid of ['실적','실측','Actual','목표']){
      assert.throws(()=>brief(action([invalid,value]),src),/forecast|estimate/);
      assert.throws(()=>audit([invalid,value],src),/facts.target/);
      assert.throws(()=>audit([],src,{notes:invalid+' '+value}),/facts.target/);
    }
  });
}

for(const [heading,row] of [
  [['항목','값','구분'],['완료율','98% 이상','다음 시범 목표']],
  [['항목','상태','수치'],['완료율','목표','98% 이상']]
]){
  test('a dedicated status column describes its own value · '+heading.join('/'),()=>{
    const rows=[heading,row,['일정','미정','미정']];
    brief({...base,kind:'table',rows});
    audit([],patch,{tables:[rows]});
    const bad=[heading,row.map(s=>s.includes('목표')?'실적':s),rows[2]];
    assert.throws(()=>brief({...base,kind:'table',rows:bad}),/target/);
    assert.throws(()=>audit([],patch,{tables:[bad]}),/facts.(target|binding)/);
  });
}

test('the proposal state in a dedicated table column applies only to a prospective decision',()=>{
  const rows=[['항목','내용','상태'],['이전','훈련 결과 후 이전 결정','제안'],['예산','일정','미정']];
  const src=source('ceph');
  brief({...base,kind:'table',rows},src);
  audit([],src,{tables:[rows]});
  rows[1][1]='훈련 결과 후 이전 결정 완료';
  assert.throws(()=>brief({...base,kind:'table',rows},src),/decision/);
  assert.throws(()=>audit([],src,{tables:[rows]}),/facts.decision/);
});

test('an already checked card cannot cover a different occurrence of the same quantity',()=>{
  const metrics={kind:'metrics',items:[['완료율','98% 이상','목표']]};
  audit(metrics.items[0],patch,{},metrics);
  assert.throws(()=>audit([...metrics.items[0],'실적','98% 이상'],patch,{},metrics),/facts.target/);
});

test('a source ledger cannot turn a forecast into an observation',()=>{
  const quote='예상 복구 시간 18초';
  const facts={version:1,metrics:[{name:'복구 시간',unit:'초',values:{'*':18},quote}]};
  audit(['예상 복구 시간 18초'],quote,{});
  const run=notes=>auditSource([{page:1,texts:[],charts:[],tables:[],notes}],{sourceText:quote,facts});
  run('예상 복구 시간 18초');
  assert.throws(()=>run('실제 복구 시간 18초'),/facts.target/);
});

test('the same number can be observed for one metric and a target for a different one',()=>{
  const src='점검 완료율 목표는 90%다. 설치 성공률 실적은 90%다.';
  audit(['점검 완료율 목표 90%','설치 성공률 실적 90%'],src);
  assert.throws(()=>audit(['점검 완료율 실적 90%'],src),/facts.target/);
});

test('an unrelated source cannot confirm a completed deferral through a shared action verb',()=>{
  const src='교육 확대를 보류했다. 결제 확대 보류 제안.';
  assert.throws(()=>audit(['결제 확대 보류 완료'],src),/facts.decision/);
  assert.throws(()=>brief(action(['결제 확대','보류 완료']),src),/decision/);
});

test('the same future action labels work inside an entire action block',()=>{
  const items=[['보류 제안','4주 복구 훈련 진행'],['제안','훈련 결과 후 이전 결정'],['미정','예산·이전 일정']];
  const src=source('ceph');
  brief({...base,kind:'actions',items},src);
  audit(items.flat(),src);
});

test('a shared verb or service label cannot transfer a deferral proposal',()=>{
  const src='결제 서비스 확대 보류 제안. 확정된 결정은 없다.';
  assert.match(audit(['결제 서비스 확대 보류'],src).warnings.join(' '),/scope.decision/);
  for(const value of ['결제 서비스 확대 보류 완료','결제 서비스 확대 보류됨','신규 서비스 확대 보류',
    '신규 서비스 확대 보류 완료','비결제 서비스 확대 보류']) {
    assert.throws(()=>audit([value],src),/facts.decision/);
    assert.throws(()=>brief(action(['안건',value]),src),/decision/);
  }
});

test('status binds one named value column alongside a separate unit or comment',()=>{
  const rows=[['지표','값','구분','비고'],['완료율','98% 이상','목표','다음 시범'],['일정','미정','미정','미정']];
  brief({...base,kind:'table',rows});
  audit([],patch,{tables:[rows]});
  rows[1][2]='실적';
  assert.throws(()=>brief({...base,kind:'table',rows}),/target/);
  assert.throws(()=>audit([],patch,{tables:[rows]}),/facts.target/);
});

test('ambiguous status columns cannot exempt two measurements',()=>{
  for(const [header,row] of [
    [['항목','이전','이후','상태'],['완료율','98% 이상','97.5%','목표']],
    [['항목','구분','값','상태'],['완료율','실적','98% 이상','목표']]]){
    const rows=[header,row,['검토','미정','미정','미정']];
    assert.throws(()=>brief({...base,kind:'table',rows}),/target/);
    assert.throws(()=>audit([],patch,{tables:[rows]}),/facts.(target|binding)/);
  }
});

test('an unrelated neighboring card does not overwrite a self-contained projection or quantity',()=>{
  audit(['다음 시범 목표','98% 이상','실적','97.5%']);
  audit(['실적','다음 시범 완료율 목표 98% 이상']);
  audit(['현행 실적','대안의 예상 월 비용 640만원'],source('logs'));
  audit(['예상 월 비용','640만원','실적','900만원'],source('logs'));
});

test('a split deferral subject survives across consecutive native objects',()=>{
  const src='결제 서비스 확대 보류 제안. 확정된 결정은 없다.';
  assert.match(audit(['결제 서비스','확대 보류'],src).warnings.join(' '),/scope.decision/);
  assert.throws(()=>audit(['신규 서비스','확대 보류'],src),/facts.decision/);
  assert.throws(()=>audit(['결제 서비스 확대 보류 확정','미정'],src),/facts.decision/);
});

test('a separate title role in a brief can qualify its displayed target',()=>{
  const slide={kind:'cover',label:'다음 시범 목표',title:'완료율 98% 이상'};
  brief(slide);
  audit([slide.label,slide.title]);
  assert.throws(()=>brief({...slide,title:'완료율 98% 이상 달성'}),/target/);
});

test('a generic table heading does not become part of the decision subject',()=>{
  const src='결제 서비스 확대 보류 제안. 확정된 결정은 없다.';
  for (const header of ['내용','비고','상태']) {
    const rows=[['안건',header],['결제 서비스','확대 보류'],['일정','미정']];
    brief({...base,kind:'table',rows},src);
    assert.match(audit([],src,{tables:[rows]}).warnings.join(' '),/scope.decision/);
    rows[1][0]='신규 서비스';
    assert.throws(()=>audit([],src,{tables:[rows]}),/facts.decision/);
  }
});

test('a separate status cell qualifies the decision in its own row',()=>{
  const table=row=>({...base,kind:'table',rows:[['안건','내용','상태'],row,['일정','범위','미정']]});
  for(const row of [['연장','승인','미정'],['결제 서비스 확대','보류','제안']]){
    const slide=table(row);
    brief(slide);
    audit([],patch,{tables:[slide.rows]});
  }
  for(const row of [['결제 서비스 확대','보류','완료'],['연장','승인','완료']]){
    const slide=table(row);
    assert.throws(()=>brief(slide),/decision|approval/);
    assert.throws(()=>audit([],patch,{tables:[slide.rows]}),/facts.(decision|metric)/);
  }
});

test('a proposal label qualifies only a supported subject and a prospective action',()=>{
  checkRow(['보류 제안','결제 서비스 확대를 보류합니다']);
  audit([],patch,{notes:'보류 제안 결제 서비스 확대를 보류합니다'});
  for(const text of ['교육 예산을 보류합니다','결제 서비스 확대를 보류했습니다']){
    const row=['보류 제안',text];
    assert.throws(()=>brief(tab(row)),/decision/);
    assert.throws(()=>audit([],patch,{tables:[tab(row).rows]}),/facts.decision/);
    assert.throws(()=>audit(row),/facts.decision/);
  }
});

test('the subject and completion marker survive a split deferral',()=>{
  const src='결제 서비스 확대를 보류했다. 교육 예산은 미정이다.';
  checkRow(['결제 서비스 확대','보류 완료'],src);
  checkRow(['결제 서비스 확대 보류','처리 완료'],src);
  assert.throws(()=>audit(['교육 예산','보류됨'],src),/facts.decision/);
  for(const [row,evidence] of [[['교육 예산','보류 완료'],src],[['결제 서비스 확대 보류','처리 완료'],patch]]){
    assert.throws(()=>brief(tab(row),evidence),/decision/);
    assert.throws(()=>audit(row,evidence),/facts.decision/);
    assert.throws(()=>audit([],evidence,{tables:[tab(row).rows]}),/facts.decision/);
  }
});

for(const separator of [' / ',' · ']){
  test('an undecided owner cannot qualify a separate deferral'+separator+'미정',()=>{
    const text='결제 확대 보류'+separator+'담당자 미정';
    const completed='결제 확대 보류 완료'+separator+'담당자 미정';
    brief(action(['안건',text]));
    assert.throws(()=>brief(action(['안건',completed])),/decision/);
    for(const run of [s=>audit([s]),s=>audit([],patch,{notes:s}),s=>audit([],patch,{tables:[tab(['안건',s]).rows]})]){
      assert.match(run(text).warnings.join(' '),/scope.decision/);
      assert.throws(()=>run(completed),/facts.decision/);
      assert.doesNotMatch(run('결제 확대 보류 제안'+separator+'담당자 미정').warnings.join(' '),/scope.decision/);
    }
  });
}

for(const [src,metric,value] of [
  ['예상 복구 시간은 18초다.','복구 시간','18초'],
  ['시범에서 85%를 달성했고 다음 예상 완료율은 86%다.','완료율','86%'],
  ['시범에서 85%를 달성했고 다음 완료율은 86%로 예상한다.','완료율','86%'],
  ['복구 시간은 18초일 것으로 전망한다.','복구 시간','18초']
]){
  test('a forecast retains its own qualifier across adjacent objects · '+src,()=>{
    checkRow(['예상 '+metric,value],src);
    if (value==='86%') checkRow(['시범 실적','85%'],src);
    const row=['실제 '+metric,value];
    assert.throws(()=>brief(tab(row),src),/forecast/);
    assert.throws(()=>audit(row,src),/facts.target/);
    assert.throws(()=>audit([],src,{tables:[tab(row).rows]}),/facts.target/);
    assert.throws(()=>audit([],src,{notes:row.join(' ')}),/facts.target/);
  });
}

test('a completion adverb does not turn a confirmed deferral into a pending proposal',()=>{
  for (const suffix of ['이미 완료','벌써 처리 완료']){
    const row=['결제 서비스 확대','보류',suffix];
    const rows=[['안건','내용','상태'],row,['일정','범위','미정']];
    assert.throws(()=>brief({...base,kind:'table',rows}),/decision/);
    assert.throws(()=>audit(row),/facts.decision/);
    assert.throws(()=>audit([],patch,{tables:[rows]}),/facts.decision/);
    assert.throws(()=>audit([],patch,{notes:row.join(' ')}),/facts.decision/);
    audit(row,'결제 서비스 확대를 보류했다.');
  }
});
