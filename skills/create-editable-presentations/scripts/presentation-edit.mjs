// Derive captions only from the document being rendered. Never modify the
// submitted brief or use another case's values as defaults.
import {selectDesign} from './design-selector.mjs';
import {rateBasis} from './cover-direction.mjs';
import {refineMeaning, refineMeaningNotes} from './presentation-meaning.mjs';
import {fitCopy,fitHeadings} from './copy-flow.mjs';
import {restoreScope} from './restore-scope.mjs';

function role(s) {
  const words=[s.title,...(s.items??[]).map(([key])=>key)].join(' ');
  if (/승인(?: 검토)? 요청|승인 여부/.test(words)) return '승인 검토';
  if (/활용|예시|거래 기록 조회/.test(words)) return '활용 예시';
  if (/제안/.test(words)) return '운영 제안';
  if (/원인|조사|미완료/.test(words)) return '조사 현황';
  if (/제외|범위/.test(words)) return '적용 범위';
  if (/검증|훈련/.test(words)) return '검증 범위';
  if (/비교|차이/.test(words)) return '비교 기준';
  if (/결정 요청|판단 요청/.test(words)) return '결정 요청';
  return ({steps:'진행 순서',table:'집계 결과',metrics:'주요 수치',architecture:'구성 요소'})[s.kind]??'주요 항목';
}

function pairedHeadline(s,source,slides) {
  const first=/^([A-Za-z][\w .:-]+?)\s+((?:19|20)\d\d)\s*발표 당시 기준으로 두 가지 ([A-Za-z][\w -]+?) 소식을 소개/.exec(source);
  if (!first || !s.title.startsWith(first[1]+' '+first[2])) return s;
  const [,event,date,product]=first;
  // Preserve any qualifier, speaker credit or translation notice.
  const family=product.split(' ').at(-1);
  const tail=s.title.replace(event+' '+date,'').replace(/^의?\s*/,'');
  if (![product,family].some(n=>[n+' 소식',n+' 발표'].includes(tail)) ||
      !['2가지','두 가지',family+' 소식'].includes(s.value)) return s;
  const statements=source.split(/[.?!]\s+/).filter(t=>t.startsWith(product+' '));
  if (statements.length!==2 || statements.some(t=>/제외|않|아니|대신|무관|취소/.test(t))) return s;
  const names=statements
    .map(t=>/^([a-zA-Z0-9-]{2,12})(?:는|은)\s/.exec(t.slice(product.length+1))?.[1]).filter(Boolean);
  if(names.length!==2 || names[0]===names[1]) return s;
  const title=product+'\n'+names.join(' · ');
  const key=v=>v.normalize('NFKC').replace(/\s/g,'').toLowerCase();
  if (slides.slice(1).some(t=>key(t.title)===key(title))) return s;
  const body=s.caption==='발표 당시 기준'?s.body.replace(/^발표 당시 기준 · /,''):s.body;
  return {...s,title,body,value:event+' '+date,caption:s.caption==='두 가지 소개'?'발표 당시 기준':s.caption};
}

// The same closing question can refer to different measures. Require a
// unique, month-labelled series and a single explicitly bounded next goal.
function decisionContext(slides,source) {
  const end=slides.at(-1);
  if (end.kind!=='actions' || end.layout || !/(?:^|\s)연장(?:\s|$|을|하)/.test([end.title,...end.items.flat()].join(' '))) return end;
  const goals=[...source.matchAll(/다음\s*시범의\s*(\S+율)\s*목표는\s*(\d+(?:\.\d+)?%\s*(?:이상|이하|초과|미만))(?:이다|입니다)[.。]/g)];
  if (goals.length!==1 || source.split('목표').length!==2 || !/(?:^|[.。])\s*$/.test(source.slice(0,goals[0].index)) ||
      /철회|초안|폐기|취소|정정|가정|무효|잠정|미합의|목표.{0,12}(?:미정|보류|재검토|변경|아직)/.test(source) ||
      /철회|초안|폐기|취소|정정|잠정/.test(JSON.stringify(slides))) return end;
  const [,metric,goal]=goals[0];
  const rates=source.split(/[!。?\n]|\.(?!\d)/).filter(t=>t.includes(metric) && /\d%/.test(t));
  if (rates.length!==2 || /수정|보정|재집계|오류|추정/.test(rates.join(' '))) return end;
  const measures=slides.filter(s=>s.kind==='table' && s.rows[0].length===3)
    .flatMap(s=>s.rows.slice(1).filter(([label])=>label.endsWith(metric)).map(row=>[s.rows[0],row]));
  if (measures.length!==1) return end;
  const [[,before,now],[,previous,current]]=measures[0];
  const months=[before,now].map(m=>/^(?:(\d{4})년\s*)?(1[012]|[1-9])월$/.exec(m));
  if (!months.every(Boolean) || months[0][1]!==months[1][1] || +months[0][2]>=+months[1][2] ||
      ![previous,current].every(n=>/^\d+(?:\.\d+)?%$/.test(n)) || slides[0].value!==current ||
      !rates.some(r=>r.trim().startsWith(metric+'은 각각 '+previous+'와 '+current)) ||
      !source.includes(months[0][2]+'월과 '+months[1][2]+'월') ||
      /목표/.test(end.title+' '+end.note) || end.note.includes(current)) return end;
  const actual=months[1][2]+'월 '+metric+' '+current;
  const targets=end.items.filter(row=>row.join(' ').includes('목표'));
  if (!targets.length) {
    // Repeat only a goal explicitly attached to the next trial elsewhere.
    const earlier=slides.slice(1,-1).flatMap(s=>s.items??[]).filter(r=>r.join(' ').includes('목표'));
    if (earlier.length!==1) return end;
    const [[label,detail]]=earlier;
    if (label==='다음 시범' && detail===metric+' 목표 '+goal)
      return {...end,note:[actual,'다음 목표 '+goal,end.note].join(' · ')};
    if (label==='다음 목표' && detail==='제안: '+metric+' '+goal)
      return {...end,note:[actual,'다음 목표 제안 '+goal,end.note].join(' · ')};
    return end;
  }
  if (targets.length!==1 || !/^(?:다음 시범 )?목표$/.test(targets[0][0]) || !targets[0][1].includes(metric+' '+goal) ||
      !/^(?:사전 점검 |점검 |다음 시범 )?\S+율 \d+(?:\.\d+)?%\s*(?:이상|이하|초과|미만)$/.test(targets[0][1])) return end;
  return {...end,items:end.items.map(r=>r===targets[0]?[metric,
    months[1][2]+'월 '+current+' · 다음 목표 '+goal]:r)};
}

// A pending decision is not a rejection. Only replace an unqualified
// status when a single source sentence explicitly leaves both choices open.
function pendingDecision(s,source,slides) {
  if(s.kind!=='actions' || s.layout || !/^제안\s*[·/]\s*요청,?\s*(?:미승인|상태)$/.test(s.note) ||
      !s.items.some(([,v])=>/연장 승인(?: 여부)?(?:와|과) 담당자 지정/.test(v)) ||
      source.split('승인').length!==2 || source.split('담당자').length!==2 ||
      !/(?:^|[.。]\s*)연장 승인 여부와 담당자는 아직 정해지지 않았(?:다|습니다)[.。]?\s*$/.test(source) ||
      /반려|부결|거절|철회|취소|보류 결정/.test(source)) return s;
  const proposed='시범 연장과 담당자 지정 검토';
  const refocus=s.title==='연장과 확대 결정 요청' && source.includes('확대는 보류하자고 제안') &&
    s.items.some(([,v])=>v.includes('확대는 보류')) &&
    !slides.some(t=>t.title.replace(/\s/g,'')===proposed.replace(/\s/g,''));
  return {...s,title:refocus?proposed:s.title,note:'연장 승인 여부와 담당자 미정'};
}

// Replay runs must keep the editorial rules of their recorded version.
export function editPresentation(original,notes,source,{version,theme}={}) {
  if (original.lang!=='ko' || !source?.trim()) return {brief:original,notes};
  const fit=version===undefined || ['0.6.5','0.6.6','0.6.7','0.6.8','0.6.9'].includes(version);
  const input=fit ? fitHeadings(original) : original;
  const brief=refineMeaning(input,source);
  const slides=brief.slides.slice();
  const heading=source.trim().split(/[.。\n]/)[0].trim();
  const sourceName=heading.length<=32 && /(?:사례|기록|회고|검토안|계획안|보고서|자료)$/.test(heading) ? heading : undefined;
  const closing=pendingDecision(decisionContext(slides,source),source,slides);
  const view={...brief,slides:slides.map((slide,i)=>{
    if (slide.layout) return slide;
    const s=i===slides.length-1 ? closing : i===0 && slide.kind==='lead' ? pairedHeadline(slide,source.trim(),slides) : slide;
    const label=s.label==='검토 사항'?role(s):s.label;
    return {...s,label:label && label.length<=12 ? label : s.label};
  })};
  if(brief.source==='원문' && sourceName) view.source=sourceName;
  const base={brief:view,notes:notes?refineMeaningNotes(notes,input,view):undefined};
  if (version==='0.6.1') return base;
  const report=selectDesign(original,{sourceText:source,theme}).theme==='charcoal' ? refineReport(base,source.trim()) : base;
  if (version==='0.6.2') return report;
  const scoped=restoreScope(report,source);
  return fit ? fitCopy(scoped) : scoped;
}

// Retain the period as the cover label, even if a model abbreviated the
// year. Never infer a year from unrelated dates or an incomplete series.
function periodCover(s,source) {
  if(s.label!=='개요')return s;
  const dates=/^((?:19|20)\d\d년) (1[0-2]|[1-9])월과 (1[0-2]|[1-9])월에 [^.\n]+시범 운영(?:했다|했습니다)[.。]/.exec(source);
  if (!dates || +dates[2]+1!==+dates[3] || !s.caption.startsWith(dates[3]+'월 ')) return s;
  const label=dates[1]+' '+dates[2]+'~'+dates[3]+'월';
  const range=/(?:\d{4}년 )?\d{1,2}~\d{1,2}월/g;
  const spans=s.body.match(range)??[];
  if (spans.length!==1 || ![label,label.split(' ')[1]].includes(spans[0]) ||
      !s.body.includes(spans[0]+' ') || !/(시범|점검|대상)/.test(s.body)) return s;
  let body=s.body.replace(spans[0]+' ','').replace(/시범 운영(?:했다|했습니다)?\.$/,'시범 운영');
  if (/연장 승인 여부와 담당자는 아직 정해지지 않았/.test(source))
    body=body.replace(/연장 여부를 결정합니다\.$/,'연장 여부 검토');
  if (!body.trim() || /^\s*[·/]/.test(body)) return s;
  // Split only at semantic boundaries, never in the middle of a service or product name.
  const title=s.title.replace(/^(\S+(?: \S+){0,2} 서비스) (서버 패치 사전 점검)$/,'$1\n$2');
  const parts=body.split(' · ');
  if (parts.length===3 && parts.slice(0,2).join(' · ').length<26)
    body=parts.slice(0,2).join(' · ')+'\n'+parts[2];
  return {...s,title,label,body};
}

function refineReport(base,source) {
  const {brief,notes}=base;
  const [lead]=brief.slides;
  if (lead?.kind!=='lead' || lead.layout || !rateBasis(brief,source)) return base;
  // "Not investigated" asserts less than "not measured". Correct the
  // speaker notes too, while keeping the downstream source audit unchanged.
  const scope=/(?:^|[.。]\s*)패치 설치의? 성공 여부는 조사하지 않았(?:다|습니다)[.。]/.test(source) &&
    !/측정|이후 결과|설치 실패|성공률/.test(source);
  const proposal=/(?:^|[.。]\s*)운영팀은 [^.。]+더 점검하고 [^.。]+확대는 보류하자고 제안(?:했다|했습니다)[.。]/.test(source) &&
    !/반려|철회|부결|거절/.test(source);
  const slides=brief.slides.map((s,i)=>{
    if (!i) return periodCover(s,source);
    if (s.layout) return s;
    if (scope && s.kind==='table' && /미조사\.$/.test(s.note)) return {...s,note:s.note.slice(0,-1)};
    if (s.kind!=='actions') return s;
    let {label,note,items}=s;
    if (proposal && s.title==='운영팀 제안')
      items=items.map(([k,v])=>[k,v.replace(/^제안[:：]\s*/, '')]);
    if (proposal && label==='적용 범위' && items.some(([k])=>k==='결정 요청'))
      items=items.map(([k,v])=>[k,k==='결정 요청'?v.replace(/^요청[:：]\s*/, ''):v]);
    note=note.replace(/(미정|미확정)\.$/,'$1');
    const proposals=items.filter(([key])=>key==='운영팀 제안');
    if (proposal && proposals.length===2 && proposals.some(([,v])=>/\d+주 (?:연장|추가 점검)$/.test(v)) &&
        proposals.some(([,v])=>/확대 보류$/.test(v)) && ['승인 검토','운영 제안'].includes(label)) {
      label='운영팀 제안';
      items=items.map(([k,v])=>[k!=='운영팀 제안'?k:v.endsWith('보류')?'확대 보류안':'시범 연장안',v]);
    }
    if (scope && items.some(([,v])=>v.includes('패치 설치 성공 여부'))) {
      if (/^(?:제외·미확인 명시|결과와 한계를 분리|원인·성과는 미확정)$/.test(note))
        note='점검 완료율로 패치 설치 성공 여부를 판단할 수 없음';
      items=items.map(([k,v])=>[k==='미측정 결과' && /설치 성공 여부/.test(v)?'조사 범위':k,
        v==='패치 설치 성공 여부와 결과는 미조사'?'패치 설치 성공 여부 미조사':v]);
    }
    return {...s,label,items,note};
  });
  const corrected=scope && Array.isArray(notes)?notes.map((n,i)=>{
    if (slides[i]?.layout || typeof n?.talk!=='string') return n;
    const talk=n.talk.replace(/(^|[.。]\s*|,\s*|기준이며 )((?:패치의? )?설치(?:의)? 성공 여부)(?:와 이후 결과)?는 측정하지 않았(다|습니다)(?=[.。]|$)/g,
      '$1$2는 조사하지 않았$3').replace('패치 설치의 성공 여부와 미측정 결과는 확인되지 않았습니다.','패치 설치의 성공 여부는 조사하지 않았습니다.');
    return talk===n.talk?n:{...n,talk};
  }):notes;
  return {brief:{...brief,slides},notes:corrected};
}
