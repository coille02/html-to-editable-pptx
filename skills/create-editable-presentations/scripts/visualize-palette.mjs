// The light web palette, composited over FAFAF9 in Chromium. Use opaque sRGB
// in both the browser and native Office charts so transparency isn't applied twice.
export const visualChart = Object.freeze({
  accent:'2E69EC', comparison:'A67AF1', neutral:'8191A9', value:'0F172A',
  caption:'455368', rule:'CFD3D9', line:'455368'
});

export const visualSchedule = Object.freeze({
  header:'EDF1F8', active:'2E69EC', simultaneous:'6938C8', inactiveParallel:'F2EEF8'
});

// Direction is meaningful for a narrow set of indicators only. Do not cast
// an arbitrary decrease (e.g. revenue) or an absent observation as a gain.
const smaller = /^(?:(?:수집|처리|검색|전송|요청|평균|최대|최소|응답|api|p\d+|request|average|mean|response)\s*)*(?:지연(?:\s*시간)?|누락률|오류율|실패율|응답\s*시간|소요\s*시간|latency|response time|error rate|failure rate|loss rate)(?:\s+(?:p\d+(?:\.\d+)?|평균))?$/i;
export function improvement(name, delta) {
  // Only the validated, compiler-calculated delta is eligible.
  return /^−\d/u.test(delta) && smaller.test(name.trim());
}

function metricRole(name, value) {
  const v=value.trim();
  if (/^(?:미측정|미집계|미정|미확인|확인 중|not measured|unknown|pending|n\/?a)$/i.test(v)) return 'unknown';
  if (/^(?:최대\s*)?\d[\d.,]*\s*(?:%|원|[만억]\s*원|초|분|시간)\s*(?:절감|단축|saved|savings)$/i.test(v)) return 'improved';
  if (/(?:용량|비용|지연|시간|누락률|오류율|storage|cost|latency)/i.test(name) &&
      /^(?:\d[\d.,]*\s*%\s*(?:증가|상승|increase)|\+\d[\d.,]*%)$/i.test(v)) return 'attention';
}

export function visualRoles(s, composition) {
  const roles={};
  if (s.kind==='metrics') {
    s.items.forEach(([name, value], i)=>{
      const role=metricRole(name,value);
      if (role) roles['item-'+(i+1)+'-value']=role;
    });
  }
  if (composition==='decision-split') {
    s.items.slice(0,2).forEach(([heading,detail],i)=>{
      if (/(?:보류|유보|연기)(?:\s*요청)?\s*$|\b(?:deferred|on hold|postponed)$/i.test(heading) ||
          /(?:보류|유보|연기)(?:\s*요청)?\s*$|\b(?:deferred|on hold|postponed)$/i.test(detail)) {
        roles['item-'+(i+1)+'-topic']=roles['item-'+(i+1)+'-field']='hold';
      }
    });
  }
  // Parallel writes are two records, not a routing decision. Only label the
  // two names when both paths are identified. Keep the junction neutral.
  if (composition==='branch-path' && s.kind==='architecture' && s.items.length===3) {
    const labels=s.items.slice(1).map(([t])=>t.trim());
    const old=labels.findIndex(t=>/^(?:기존\s*경로|(?:current|old|existing) path)$/i.test(t));
    const next=labels.findIndex(t=>/^(?:새\s*경로|신규\s*경로|new path)$/i.test(t));
    if (old!==-1 && next!==-1) {
      roles['node-'+(old+1)+'-topic']='previous';
      roles['node-'+(next+1)+'-topic']='proposed';
    }
  }
  return roles;
}
