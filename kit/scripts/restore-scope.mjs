// Restore only explicit source predicates. Ambiguous claims stay in the
// draft for the final object audit. Never infer a zero, a rate or a decision.
const tight=s=>s.replace(/\s+/g,'');
const only=items=>items.length===1 ? items[0] : undefined;
const sentences=s=>s.trim().split(/[.。\n!?](?!\d)/).map(t=>t.trim()).filter(Boolean);

function proposal(lines) {
  const m=only(lines.map(line=>/^([가-힣]{2,12}팀)(?:은|는|이|가) (([가-힣]{2,8}) 비용과 (?:소요 )?시간)을 먼저 측정하자고 제안(?:했다|했습니다)$/.exec(line)).filter(Boolean));
  if (!m || lines.some(t=>/철회|취소|부결|반려|승인|보류|거절|확정됐|측정하지|미측정|실측|측정했/.test(t))) return;
  const [,team,pair,activity]=m;
  const cost=activity+' 비용';
  const excluded=lines.some(t=>t==='예상 금액에 '+cost+'은 포함하지 않았다'||t==='예상 금액에 '+cost+'을 포함하지 않았다');
  const matches=s=>[tight(pair),tight(cost)+'·시간',tight(cost)+'·소요시간'].includes(tight(s));
  return {
    slide(s) {
      if (s.kind==='metrics' && s.items.some(([k,v,d])=>matches(k) && v==='미측정' && d===team+' 측정 제안')) {
        const items=s.items.map(row=>matches(row[0]) && row[1]==='미측정' && row[2]===team+' 측정 제안'
          ? [row[0],'우선 측정 제안',team] : row);
        const title=s.title==='비용 해석과 측정 공백' ? '비용 비교와 측정 제안' : s.title;
        const note=excluded && s.note===cost+' 포함 총액 미확인' ? '예상 금액에서 '+cost+' 제외' : s.note;
        return {...s,title,note,items};
      }
      if (s.kind!=='actions') return s;
      const items=s.items.map(([k,v])=>{
        if (k!=='측정 현황' || !/ (?:모두 )?미측정$/.test(v) || !matches(v.replace(/ (?:모두 )?미측정$/,''))) return [k,v];
        return excluded ? ['산정 범위','예상 금액에서 '+cost+' 제외'] : ['측정 제안',pair+' 우선 측정'];
      });
      return {...s,items};
    },
    talk(t) {
      const old=team+'은 아직 측정하지 않은 '+pair+'을 먼저 확인하자고 제안했습니다.';
      return t===old ? team+'은 '+pair+'을 먼저 측정하자고 제안했습니다.' : t;
    }
  };
}

function skippedCount(lines) {
  const m=only(lines.map(line=>/^((?:실제 )?([가-힣]{2,8}) 완료 건수)는 집계하지 않았(?:다|습니다)$/.exec(line)).filter(Boolean));
  if (!m) return;
  const [,subject,action]=m;
  const final=(action.charCodeAt(action.length-1)-0xac00)%28;
  const rate=action+([0,4].includes(final)?'율':'률');
  if (lines.some(line=>line!==m[0] && (tight(line).includes(tight(subject.replace('실제 ',''))) ||
      line.includes(action+'율') || line.includes(action+'률') || /원인|사유|사후 집계/.test(line)))) return;
  const claim=subject+'와 '+rate+'은 측정하지 않았';
  const grounded=subject+'는 집계하지 않았습니다.';
  return sentence=>{
    if (sentence===claim+'습니다.') return grounded;
    if (lines.some(t=>t.includes('불일치'))) {
      if (sentence===claim+'고, 불일치 원인은 확인되지 않았습니다.')
        return grounded+' 이 기록만으로는 불일치 원인을 알 수 없습니다.';
      const tail='원인과 실제 '+action+' 결과는 아직 확인되지 않았습니다.';
      if (sentence.endsWith(', '+tail))
        return sentence.slice(0,-tail.length)+'이 기록만으로는 원인과 실제 '+action+' 결과를 알 수 없습니다.';
    }
    return sentence;
  };
}

export function restoreScope(base,source) {
  const lines=sentences(source), proposed=proposal(lines), count=skippedCount(lines);
  if (!proposed && !count) return base;
  const {brief,notes}=base;
  const slides=brief.slides.map(s=>!s.layout && proposed ? proposed.slide(s) : s);
  const corrected=notes?.map((n,i)=>{
    if (!n?.talk || slides[i]?.layout) return n;
    const talk=n.talk.replace(/[^.。!?\n]+[.。!?]/g,sentence=>{
      const t=sentence.trimStart();
      const result=proposed?.talk(t)??t;
      return sentence.slice(0,sentence.length-t.length)+(count?.(result)??result);
    });
    return talk===n.talk?n:{...n,talk};
  });
  return {brief:{...brief,slides},notes:corrected};
}
