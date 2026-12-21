// Preserve the author's order. A repeated structure can be useful for
// comparisons, but an example at the end of a process is not another step.
const guide = [
  ['request',/결정 요청|판단 요청|제안|승인 여부|검토 요청|\b(?:decision|proposal|approval|request for)\b/i],
  ['limits',/가설|미확인|한계|조사 중|유실 여부|\b(?:hypothesis|unknown|under investigation)\b/i],
  ['practice',/실습|확인 방법|점검|검증|훈련|\b(?:exercise|practice|check|validation)\b/i],
  ['close',/교훈|정리|기억할|핵심 요약|다음 단계|후속|마무리|인계|\b(?:summary|takeaways?|next steps|handoff)\b/i]
];
const byKind={lead:'opening',architecture:'structure',table:'evidence',metrics:'evidence',steps:'procedure',actions:'details'};

export function reviewStory(slides, plan) {
  const issues=[], sections=[], pairs=[];
  const warn=(page,code,detail)=>issues.push({page,code,detail});
  const roles=slides.map((s,i)=>{
    const number=i+1;
    if (s.kind==='lead') {
      sections.push(number);
      return i?'section':'opening';
    }
    const title=s.title+' '+s.label;
    const request = s.kind==='actions' && s.items.some(([topic])=>guide[0][1].test(topic));
    return guide.find(([,pattern])=>pattern.test(title))?.[0] ?? (request?'request':byKind[s.kind]);
  });
  for (let i=1;i<slides.length;i++) {
    const left=slides[i-1],right=slides[i],a=plan[i-1],b=plan[i];
    if (right.kind==='lead' && left.kind==='lead') warn(i+1,'successive-openers','연속된 도입부의 목적과 본문 시작 위치 확인');
    if (right.kind==='lead'||left.kind==='lead'||a.composition!==b.composition) continue;
    const comparable=left.kind===right.kind && (left.rows
      ? JSON.stringify(left.rows[0])===JSON.stringify(right.rows[0])
      : JSON.stringify(left.items.map(row=>row[0]))===JSON.stringify(right.items.map(row=>row[0])));
    pairs.push({pages:[i,i+1],composition:b.composition,comparable});
    if (!comparable && !b.explicit && roles[i-1]!==roles[i])
      warn(i+1,'adjacent-role-change','서로 다른 목적의 두 장이 같은 구성을 사용합니다. 강조 순서를 확인하세요.');
  }
  if(slides.length>=4 && !roles.includes('evidence') && roles.includes('request') &&
     !roles.some(r=>['procedure','practice','structure','limits'].includes(r)))
    warn(1,'decision-basis','결정 요청의 근거를 어느 장에서 확인할 수 있는지 검토하세요.');
  if(slides.length>=10){
    if(!roles.slice(-3).some(r=>['close','request','practice'].includes(r)))
      warn(slides.length,'closing','마지막 세 장에서 결론이나 다음 행동 확인');
    if(sections.filter(n=>n>1).length===0 && new Set(roles.slice(1)).size<3)
      warn(1,'chapter-flow','긴 단일 흐름입니다. 구간 전환과 중간 요약 확인');
    for(let i=0;i+4<roles.length;i++){
      if(roles[i-1]!==roles[i] && roles.slice(i,i+5).every(r=>r===roles[i]))
        warn(i+5,'long-run','같은 역할이 다섯 장 이어집니다. 비교 목적 또는 구간 전환 확인');
    }
  }
  return {roles,sections,pairs,issues};
}
