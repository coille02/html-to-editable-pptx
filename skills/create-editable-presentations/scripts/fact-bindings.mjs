// Resolve labels before consulting a point's value. A chart cache and its
// workbook are two copies of the same assertion, never corroborating evidence.
import {evidenceTerms} from './evidence-terms.mjs';
const clean = text => String(text).normalize('NFKC').toLowerCase()
  .replace(/(?:한|된|하고|되고)?\s*(?:이후|뒤)(?=\s|[에은는,.:]|$)/g,' 후')
  .replace(/([가-힣0-9])(?:에서는|에는|으로|에서|은|는|을|를|이|가|의|에)(?=[\s,.:]|$)/g,'$1')
  .replace(/\b(?:the|was|were|is|are)\b/g,' ')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
  .replace(/(?<=[가-힣]) +(?=[가-힣])/g,'');
function timeBasis(q) {
  if(!/^[kmgtpe]i?b$/.test(q.unit))return;
  return /^\s*\/\s*(초|분|시간|일|주|월|년)/.exec(q.sentence.slice(q.end))?.[1]
    ?? (/(?:매일|하루에?|일일)$/.test(q.context) ? '일' : undefined);
}
function matches(s,label) {
  if (label.length===1 || !/[가-힣]/.test(label)) return (' '+s+' ').includes(' '+label+' ');
  if (/^\d+[가-힣]/.test(label)) return (' '+s).includes(' '+label);
  const positive=s.replaceAll('불'+label,'').replaceAll('미'+label,'').replaceAll('비'+label,'');
  // 센터1 is not 센터10.
  return /\d$/.test(label) ? (positive+' ').includes(label+' ') : positive.includes(label);
}

// Hints are for the reviewer only. A matching number never authorizes a label.
function hints(observations) {
  const quotes=new Set();
  for(const o of observations) {
    const from=Math.max(0,o.at-55);
    quotes.add('#'+(o.index+1)+' “'+o.sentence.slice(from,from+110)+'”');
    if(quotes.size===2)break;
  }
  return [...quotes].join(' ')+' Check subject, period and unit against the source or supply --facts.';
}

function axis(labels) {
  const keys = [...new Set(labels.map(clean))].filter(Boolean);
  const phrases=labels.map(label=>[clean(label),label.split(/\s+/).map(clean).filter(Boolean)]);
  return (text,expanded) => {
    let hits = keys.filter(key=>matches(text,key));
    // A caption may reorder terms. Require every one in the same measurement.
    if (!hits.length && expanded) hits=phrases.filter(([,terms])=>terms.length &&
      terms.every(term=>matches(expanded,term))).map(([key])=>key);
    // A short name may be embedded in a longer one. Separate labels in
    // the same clause, however, do not establish an unambiguous association.
    const best = hits.filter(key=>!hits.some(other=>other!==key && other.includes(key)));
    return best.length === 1 ? best[0] : undefined;
  };
}

// Prefix periods and suffix periods are equally valid in English.
// Isolate the suffix from the next measurement's prefix ("4s before to 8s after").
const boundary=/[,→]|\s+(?:아닌|아니라|아니고|말고)\s+|\b(?:and|then|to|but)\b/i;
export function suffixPeriod(after) {
  return /^\s*(before|after)\b/i.exec(after)?.[1].toLowerCase();
}

// A measurement belongs to its local clause, not to every label in a
// sentence. Handle both "at peak 5s" and "5s at peak, 2s at idle".
function observations(text, split, quantities) {
  const sentences=split(text);
  return sentences.map((sentence,index)=>{
    const claims=quantities(sentence);
    return claims.map((q,i)=>{
      const left=sentence.slice(claims[i-1]?.end??0,q.at);
      const right=sentence.slice(q.end,claims[i+1]?.at);
      const suffix=/^\s*(?:(?:at|in|during|after|before|for|on)\b.*|\([^()]+\))/i.exec(right.split(boundary)[0]);
      const local=left.split(boundary).at(-1).replace(/^\s*(?:동안\s*)?(?:보관|보존|유지|저장)(?:하고|하며)\s+/,'');
      const postfix=!local.trim() && /^\s+([a-z][a-z -]{1,30})\s*$/i.exec(right.split(boundary)[0]);
      const context=clean(local+' '+(suffix?.[0]||postfix?.[1]||''));
      let pairContext=context;
      // Korean measurements often precede the action (e.g. 3GB를 전송했다).
      const duration=/^(?:초|분|시간|일|주|개월)$/.test(q.unit) && /^(?:간|\s*동안|\s*(?:보관|보존|유지|저장))/.test(right);
      const verb=/^(?:을|를|간|\s*동안)\s*([가-힣]{2,10}?)(?:했(?:다|고|습니다)|하며|하고|한다|합니다)(?=[\s,]|$)/.exec(right);
      const durationVerb=duration && /^\s*(보관|보존|유지|저장)(?:했|하|합)/.exec(right);
      if (verb) pairContext+=' '+verb[1]+(duration?'':'량');
      else if (durationVerb) pairContext+=' '+durationVerb[1];
      if (duration) pairContext+='기간';
      // In “지연이 평소 5초에서 장애 시점 26초로” only 지연 is shared.
      if (i===1 && q.unit===claims[0].unit && /^에서\s+[^,]+$/.test(left) &&
          !/[가-힣](?:이|가|은|는|도)\s/.test(left) && /^로/.test(right)) {
        const topic=/^([^,]+?)(?:은|는|이|가)\s/.exec(sentence.slice(0,claims[0].at));
        if (topic) pairContext=clean(topic[1])+' '+pairContext;
      }
      // A separately stated total may inherit its subject only from a
      // contiguous, same-unit list that actually adds up to the total.
      if (!i && index && /^(?:합계|총계|total|sum)$/.test(context)) {
        const previous=sentences[index-1],items=quantities(previous);
        // A list's first site is not the owner of its combined total.
        const heading=items.length && /^([^,]+?)(?:은|는)\s+\S/.exec(previous.slice(0,items[0].at));
        if (heading && items.length>1 && items.every(o=>o.unit===q.unit) &&
          Number(items.reduce((sum,o)=>sum+o.n,0).toPrecision(12))===q.n)
          pairContext=clean(heading[1]+' '+context);
      }
      const label=local.trim().replace(/\s+(?:총|약|집계|실적)$/,'').replace(/([가-힣A-Za-z])\s+(\d+)$/,'$1$2');
      const tail=clean(label.split(/\s+/).at(-1));
      return {...q,context,pairContext,tail,sentence,index,change:/^\s*(?:증가|감소|하락|상승|increase|decrease)/i.test(right),clock:q.unit==='분' && /\d+시\s*$/.test(left)};
    }).filter(o=>!o.clock);
  });
}

// Preserve the order and the governing phrase of a relationship. An
// endpoint, a subset and a period cannot be inferred from a matching value.
export function countPair(text,claims) {
  const [a,b]=claims;
  return claims.length===2 && /^(?:건|개|회|명|곳|대)$/.test(a.unit) && a.unit===b.unit &&
    /^(?:중|가운데)$/.test(text.slice(a.end,b.at).trim());
}
function relationships(records) {
  const subsets=[],durations=[],windows=[];
  let prior;
  for (const group of records) {
    const previous=prior;
    prior=undefined;
    if (!group.length) continue;
    const [a,b]=group, sentence=a.sentence;
    const disputed=/않|아닌|아니|아닙|못[했한하합]|미달|실패|취소|정정|목표|예상|예정|가정|계획|전망|제외/.test(sentence);
    const prefix=sentence.slice(0,a.at).trim(), suffix=sentence.slice(a.end).trim();
    if (!disputed && countPair(sentence,group) && a.n>=b.n && b.n>=0 && Number.isInteger(a.n) && Number.isInteger(b.n)) {
      const actor=/^(?:.*?에서\s+)?([A-Za-z][\w.-]*|[가-힣]{2,12})(?:가|이|은|는)\s+/u.exec(prefix);
      const subject=prefix.replace(/(?:는|은|가|이)$/,'').split(/\s+/);
      const noun=subject.at(-1), kind=subject.at(-2);
      const evaluation=/^(?:평가|시험|벤치마크|테스트)$/.test(noun);
      const labels=[clean(prefix.replace(/([a-z])(?:은|는|가|이)\s/ig,'$1 '))];
      if (evaluation && !actor && kind) labels.push(clean(subject.slice(0,-1).join(' ')));
      if (actor && kind) {
        const owner=clean(actor[1]);
        const description=prefix.slice(actor[0].length);
        if (description.split(/\s+/).length===2) labels.push(clean(owner+' '+description));
        // Keep attribution only for a direct evaluation or a short active clause.
        // A reporter may be quoting a different organization's results.
        if (evaluation && /^(?:(?:발표에서 |직접 )?(?:비교한|실시한|진행한|수행한|공개한) )?\S+ \S+$/.test(description)) {
          prior={owner,noun};
          labels.push(clean(owner+' '+kind));
        }
      } else if (evaluation && previous?.noun===noun && subject.length===2) {
        // An adjacent parallel sentence may elide the same evaluator.
        labels.push(clean(previous.owner+' '+kind));
      }
      subsets.push({labels,group});
    }
    if (!/^(?:초|분|시간|ms|s|일|주|개월)$/.test(a.unit)) continue;
    if (group.length===2 && a.unit===b.unit && sentence.slice(a.end,b.at).trim()==='에서' &&
        /^(?:으)?로\s*(?:줄|늘|단축|감소|증가|개선|변경)/.test(sentence.slice(b.end))) {
      const phrase=clean(prefix);
      durations.push({disputed,labels:[phrase,phrase.replace(/(?:소요)?시간$/,'')],group});
    }
    if (!disputed && group.length===1 && /(?:이란|란|정의는|기준은)\s*최근$/.test(prefix)) {
      const event=/^(?:안에|이내에?)\s*([가-힣]{2,12})한\s+[가-힣]+(?:이다|입니다)$/.exec(suffix);
      if (event) {
        const subject=prefix.replace(/(?:이란|란|정의는|기준은)\s*최근$/,'').trim();
        windows.push({label:event[1]+'기록조회기간',subject,claim:a});
      }
    }
  }
  return (r,c,part,title)=>{
    if (part!==undefined) return /^(?:공개)?(?:결과|실적|수치|건수|값)$/.test(c)
      ? subsets.filter(o=>o.labels.includes(r)).map(o=>o.group[part]) : [];
    if (!c) {
      const subject=/^(.+?)의\s*(?:기준|정의|조건)$/.exec(title?.trim()??'')?.[1];
      const matches=o=>!subject || o.subject===subject || o.subject.endsWith(' '+subject);
      return windows.filter(o=>o.label===r && matches(o)).map(o=>o.claim);
    }
    const index=/^(?:기존|변경전|개선전|적용전)$/.test(c)?0:/^(?:변경후|개선후|적용후)$/.test(c)?1:-1;
    return index<0?[]:durations.filter(o=>o.labels.includes(r)).map(o=>({...o.group[index],disputed:o.disputed}));
  };
}

export function factBindings(source, {pages,split,quantities,fail,warnings,links}) {
  const records=observations(source,split,quantities);
  const scoped=evidenceTerms(source,records);
  const relations=relationships(records);
  const notes=pages.map(p=>{
    const observationsInNotes=observations(p.notes||'',split,quantities);
    return {page:p.page,records:observationsInNotes,relations:relationships(observationsInNotes)};
  });
  // Short, explicit labels can survive as a sentence, adjacent shapes,
  // or a label plus an explanatory line and a value. A missing brief
  // must not make these observations interchangeable.
  const literals=records.flat();
  function checkLabel(label,q,where) {
    // In "8건은 정보가 일치했고" the governing predicate follows the count.
    const state=q.unit==='건' && /^(?:은|는|의|이|가)?\s*정보(?:가|는)?\s*(불일치|일치)(?:했|합|하였|한|함)/.exec(q.sentence.slice(q.end));
    if(state) label='정보'+state[1];
    if (q.change || /^[+-]/.test(q.raw) || !label || label.length<2 ||
        /^(?:\d+|(?:\d{4}년\s*)?(?:\d{1,2}(?:월|분기)|q[1-4])|\d{4}년)$/.test(label)) return;
    // Keep the explicit site in “요청은 센터1 총 8건”, including in notes.
    if (label===q.context && /[a-z가-힣]\d+$/.test(q.tail)) label=q.tail;
    const scopedClaims=scoped(label,'',q.sentence.slice(q.at));
    const candidates=literals.filter(o=>o.unit===q.unit && (o.context===label || o.tail===label ||
      o.pairContext!==o.context && clean(o.pairContext)===label || scopedClaims.includes(o)));
    const rate=timeBasis(q);
    if(rate && candidates.length && !candidates.some(o=>timeBasis(o)===rate))
      warnings.add('[facts.unresolved] '+where+' '+label+' has no matching source time basis for /'+rate+'.');
    if (new Set(candidates.map(o=>o.n)).size===1 && candidates[0].n!==q.n)
      fail('binding',where,label+' shows '+q.raw+' but the source reports '+candidates[0].raw+'.');
  }
  function independent(p) {
    const where='slide '+p.page;
    for (const o of notes.find(n=>n.page===p.page).records.flat()) checkLabel(o.context,o,where+'.notes');
    for (const [i,t] of p.texts.entries()) {
      for (const o of observations(t,split,quantities).flat()) {
        let label=o.context;
        if (!label || /^(?:총|약|total|about)$/.test(label)) {
          const labels=[];
          for (let j=i-1;j>=0 && j>=i-2;j--) {
            if (quantities(p.texts[j]).length) break;
            const candidate=clean(p.texts[j]);
            if (literals.some(s=>s.tail===candidate || s.context===candidate) ||
                scoped(candidate,'',t).some(s=>s.unit===o.unit)) labels.push(candidate);
          }
          if (labels.length>1) {
            warnings.add('[facts.unresolved] '+where+'.text['+i+'] Multiple preceding labels. Check the shape positions for '+o.raw+'.');
            continue;
          }
          label=labels[0];
        }
        checkLabel(label,o,where+'.text['+i+']');
      }
    }
  }
  function grid(page, rowLabels, columnLabels, chartLocation) {
    const row=axis(rowLabels),column=axis(columnLabels);
    function attach(sentences) {
      return sentences.flatMap(claims=>{
        let r,c;
        return claims.map(q=>{
          // Only extend a table's literal match for a locally attached predicate.
          const expand=!chartLocation && (!columnLabels.length || q.pairContext!==q.context);
          const a=row(q.context,expand && q.pairContext),b=column(q.context);
          // Share the other dimension only across measurements in the
          // same sentence and only if this measurement has a local label.
          if (a) r=a;
          if (b) c=b;
          return {...q,r:a??(b?r:undefined),c:b??(a?c:undefined),directRow:a,directColumn:b};
        });
      });
    }
    const original=attach(records), spoken=notes.map(p=>({page:p.page,claims:attach(p.records),relations:p.relations}));
    if (chartLocation) {
      const warn=message=>warnings.add('[facts.unresolved] '+chartLocation+' '+message);
      // A temporal suffix is insufficient evidence for the named subject.
      // An explicit shared descriptor on each source row must survive too.
      const input=clean(source);
      for (const label of rowLabels) {
        const subject=clean(label.replace(/\b(before|after)\b/ig,''));
        if (subject && /\b(before|after)\b/i.test(label) && !matches(input,subject))
          warn('Unverified category subject: '+label+'.');
      }
      const descriptors=rowLabels.map(label=>original.find(o=>o.directRow===clean(label))?.tail);
      const shared=descriptors[0];
      if(rowLabels.length>1 && shared && descriptors.every(d=>d===shared) && !rowLabels.some(label=>clean(label)===shared)) {
        for(const label of columnLabels) if(!matches(input,clean(label)) && !clean(label).includes(shared))
          warn('Check series '+label+' against source descriptor '+shared+'.');
      }
      const local=spoken.find(s=>s.page===page)?.claims??[];
      const repeated=local.filter(o=>o.context && !o.directRow &&
        original.some(s=>s.directRow && s.n===o.n && s.unit===o.unit));
      if (new Set(repeated.map(o=>o.context)).size>1 && !local.some(o=>o.directRow))
        warn('Speaker notes repeat the measurements with unrecognized labels.');
    }
    return (q, rowLabel, columnLabel, where, attributed, value, title) => {
      const r=clean(rowLabel), c=clean(columnLabel);
      const both=o=>o.r===r && o.c===c;
      function candidates(list) {
        if (!columnLabels.length) return list.filter(o=>o.directRow===r);
        const joint=list.filter(both);
        if (joint.length) {
          // Prefer a local "March 45" in an enumerated series to
          // "March orders by region: West 12". Never resolve ties by
          // looking for the number printed on the slide.
          const adjacent=joint.filter(o=>o.context.endsWith(r)||o.context.endsWith(c));
          return adjacent.length ? adjacent : joint;
        }
        // In a matrix the row alone cannot distinguish a target column
        // from results. Use a partial match only on a single-axis grid.
        if(rowLabels.length>1 && columnLabels.length>1) return [];
        // A shared series title alone cannot identify one category.
        return list.filter(o=>(o.directRow===r && !o.c && (rowLabels.length>1||columnLabels.length===1)) ||
          (o.directColumn===c && !o.r && (columnLabels.length>1||rowLabels.length===1)));
      }
      const name=[rowLabel,columnLabel].filter(Boolean).join(' / ');
      const warn=reason=>warnings.add('[facts.unresolved] '+where+' '+name+' '+reason);
      function verify(found, origin) {
        if (!found.length) return false;
        if (found.some(o=>o.disputed)) {
          warn('has a negated or qualified endpoint in '+origin+'. '+hints(found.filter(o=>o.disputed)));
          return false;
        }
        const same=found.filter(o=>!q.unit || q.unit===o.unit);
        const scope=same.length ? same : found;
        const unique=new Set(scope.map(o=>o.n+o.unit));
        if (unique.size!==1) {
          warn('has more than one matching observation in '+origin+'. '+hints(scope));
          return false;
        }
        const expected=scope[0];
        if (!same.length || q.n!==expected.n)
          fail('binding',where,name+' shows '+q.raw+' and '+origin+' reports '+expected.raw+'.');
        const rate=value && timeBasis({...q,sentence:value,context:''});
        if (rate && !scope.some(o=>timeBasis(o)===rate)) {
          warn('has no matching source time basis for /'+rate+'.');
          return false;
        }
        return true;
      }
      const linked=chartLocation ? [] : relations(r,c,q.part,title);
      const structured=q.part!==undefined || linked.length>0;
      const direct=q.part===undefined ? candidates(original) : [];
      // Keep contradictory measurements of the same type visible even
      // when a separate share or count mentions both of the axis labels.
      const evidence=structured ? linked.concat(direct.filter(d=>linked.some(o=>o.unit===d.unit))) :
        direct.length || chartLocation ? direct : scoped(r,c,value);
      const verified=verify(evidence,'the source');
      if ((structured || !direct.length) && verified) {
        const expected=evidence.find(o=>!q.unit || o.unit===q.unit);
        links.push({where,label:name,observation:expected.raw,sentence:expected.index+1});
      }
      if (!q.unit && verified && !attributed) warn('has no independently verified display unit.');
      for (const note of spoken) {
        // A summary slide may describe a chart on a later slide. Consult
        // other pages only when the source gives a unique, same-unit pair.
        const here=page===note.page;
        if (!here && !verified) continue;
        if (structured) verify(note.relations(r,c,q.part,title),'the speaker notes section on slide '+note.page);
        if (q.part!==undefined) continue;
        const local=candidates(note.claims);
        const related=here ? local : local.filter(o=>(o.unit===q.unit || !original.some(v=>v.unit===o.unit && v.r===r)) &&
          ((o.directRow===r && rowLabels.length>1) || (o.directColumn===c && columnLabels.length>1)));
        verify(related,'the speaker notes section on slide '+note.page);
      }
      if (!evidence.length && (q.part!==undefined || !attributed || /[a-z가-힣]\d/i.test(name))) {
        const possible=literals.filter(o=>o.n===q.n && (!q.unit || o.unit===q.unit));
        warn('cannot be bound to a unique source observation. '+hints(possible));
      }
      return verified;
    };
  }
  return {grid,independent};
}
