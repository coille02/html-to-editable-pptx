// Build candidate labels from the original clauses alone. The value on a
// slide is never used to choose the subject, scenario or observation window.
const tight = s => s.normalize('NFKC').replace(/\s+/g,'');
const adverse = /아니|아닌|않|취소|대신|부결|철회|거절|반려|폐기|제외|잘못|오류|정정/;
const outcome = /^(?:정보가?)?(불일치|일치)(?:로(중단|보류|거절|반려))?(?:한|된)?(?:요청|신청)(?:은|는)?$/;

export function evidenceTerms(source, records) {
  const document=tight(source), terms=new Map();
  const review=/이전(?:하는)?방안을검토(?:한다|합니다)|이전검토(?:안|중)/.test(document)
    && !/이전(?:을|은)?(?:철회|중단|취소|거부)|검토하지않/.test(document);
  const options=/검토안|대안(?:을|으로)?제안|변경(?:은|이)?미정/.test(document);
  // Only a request that starts the process supplies an implicit name.
  // A later request for clarification is a different event.
  const actions=new Set(Array.from(source.matchAll(/(?:^|\s)([가-힣]{2,8})(?:을|를)\s*요청(?:하면|할\s*때)/g),m=>m[1]));
  function add(key,claim,column='',rate='') {
    if (!terms.has(key)) terms.set(key,[]);
    terms.get(key).push({claim,column,rate});
  }
  function pair(row,column,claim) {
    add(row+'|'+column,claim,column);
    add(column+'|'+row,claim,row);
  }
  for (const group of records) {
    if (!group.length) continue;
    const [first]=group, sentence=tight(first.sentence);
    if (adverse.test(sentence)) continue;
    const prefix=group.map((o,i)=>tight(o.sentence.slice(group[i-1]?.end??0,o.at)).replace(/^,/,''));
    const after=tight(first.sentence.slice(first.end));
    const daily=/^(?:검증에서(?:는)?|시험에서(?:는)?)?(?:매일|하루에|일일)$/.test(prefix[0]);
    const action=/^(?:을|를)(적재|처리|전송|저장|이관)(?:했다|했습니다)$/.exec(after);
    if (daily && action && /^[kmgtpe]i?b$/.test(first.unit)) {
      for (const period of ['하루','일일','매일']) {
        add(period+action[1],first);
        add(period+action[1]+'량',first);
      }
      add(action[1]+'속도',first,'','일');
    }
    const baseline=/^(초|분|ms|s)$/.test(first.unit) && /지연(?:시간)?(?:이|은|가|는)?평(?:소|시)$/.test(prefix[0]);
    if (baseline) {
      for (const period of ['평소','평시']) {
        for (const label of ['지연','지연시간']) {
          add(period+label,first);
          pair(period,label,first);
        }
      }
    }
    if (baseline && group.length===2 && first.unit===group[1].unit &&
        /^에서장애시점$/.test(prefix[1]) && /^로(?:증가|늘|상승)/.test(tight(group[1].sentence.slice(group[1].end)))) {
      for (const label of ['지연','지연시간']) pair('장애시점',label,group[1]);
    }
    const stage=/^([가-힣]{2,12})(?:을|를)([가-힣]{2,10})(?:한뒤|한후)지연(?:시간)?(?:은|는|이|가)$/.exec(prefix[0]);
    if (stage && /^(초|분|ms|s)$/.test(first.unit)) {
      for (const label of ['지연','지연시간']) pair(stage[1]+stage[2]+'후',label,first);
    }
    const estimate=/^(대안|변경안)(?:의|은|는)?예상월비용(?:은|이)?$/.exec(prefix[0]);
    if (estimate && /^(원|만원|억원)$/.test(first.unit)) {
      add(estimate[1]+'월비용',first);
      pair('월비용',estimate[1],first);
    }
    if (/^(?:데이터)?원본(?:규모|용량)(?:는|은|이|가)?$/.test(prefix[0]) && /^[kmgtpe]i?b$/.test(first.unit)) {
      for(const word of ['원본규모','원본용량']) {
        add(word,first);
        if (review) add('이전검토대상'+word,first);
      }
    }
    // A policy may govern both retention and cost, but only while there
    // is no intervening subject (e.g. a second proposal in the same line).
    const plan=/^(현행안?|기존안?|대안|변경안)(?:은|는)([가-힣A-Za-z]{2,24})(?:을|를)$/.exec(prefix[0]);
    const verb=/^(?:동안|간)?(보관|보존|유지|저장)/.exec(after);
    if (plan && verb && /^(?:개월|일|주|시간|분|초)$/.test(first.unit)) {
      const [,mode,item]=plan;
      const label=item+verb[1]+'기간';
      const scenario=mode.replace(/^(기존|현행)안$/,'$1');
      pair(scenario,verb[1]+'기간',first);
      if (/^(?:대안|변경안)$/.test(mode) && options && !/승인완료|확정됐|채택했|반려|취소|철회|부결/.test(document))
        add(label+'제안',first);
      if (/^(?:현행|기존)/.test(mode) && group.length>1 && /^(?:동안|간)?(?:보관|보존|유지|저장)(?:하며|하고|한다,?)월비용(?:은|이)?$/.test(prefix[1])) {
        add(scenario+'월비용',group[1]);
        pair(scenario,'월비용',group[1]);
      }
    }
    // A subset cannot inherit the total's label. Require the same inspection,
    // noun and result type, and keep a stopped request separate from a match.
    const header=/^(이번(?:검사|점검|감사|검증|조사))(?:에서(?:는)?|은|는)?([가-힣]{2,8}?)?(요청|신청)(?:은|는)?$/.exec(prefix[0]);
    if (!header || !/^(?:중|가운데)/.test(prefix[1]??'') || group.some(o=>o.unit!=='건')) continue;
    const [,period,explicit,noun]=header;
    const specific=explicit || (noun==='요청' && actions.size===1 ? [...actions][0] : '');
    if (specific) {
      add(specific+noun,first,period);
      add(period+'대상'+specific+noun,first,period);
      add(period+specific+noun,first,period);
      add('이번에'+period.slice(2)+'한'+specific+noun,first,period);
    }
    const detail=prefix.slice(1).map(t=>t.replace(/^(?:중|가운데)/,''));
    if (!detail.some(t=>/^정보가?(?:일치|불일치)/.test(t)) ||
        !detail.every(t=>outcome.test(t) && t.includes(noun))) continue;
    for (const [i,label] of detail.entries()) {
      const [,state,action]=outcome.exec(label);
      const claim=group[i+1];
      add('정보'+state,claim,period);
      add('정보'+state+'건수',claim,period);
      if (specific) add(specific+noun+'처리결과'+state,claim,period);
      add(period+'결과'+state,claim,period);
      if(action) {
        add(state+action,claim,period);
        add('정보'+state+'로처리'+action,claim,period);
      }
    }
  }
  return (row,column,value)=>{
    const suffix=/^\s*\d+\s*건\s*(일치|불일치)\s*$/.exec(value??'')?.[1];
    const label=row.endsWith('결과') && suffix ? row+suffix : row;
    return (terms.get(label+'|'+column)??terms.get(label)??[]).filter(e=>
      (!e.rate || value?.replace(/\s/g,'').endsWith('/'+e.rate)) &&
      (!column || column===e.column || /^(?:값|수치)$/.test(column) || (column==='건수' && e.claim.unit==='건'))
    ).map(e=>e.claim);
  };
}
