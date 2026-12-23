// A narrow pass over already validated Korean briefs. The caller still validates
// the resulting copy against the original source, including all numbers.
const compact = s => s.normalize('NFC').replace(/\s+/g,'');
const single = xs => xs.length===1 ? xs[0] : undefined;
const year = /(?<!\d)(?:19|20)\d\d(?:\s*년)?(?!\d)/u;
const owner = /담당|책임자|실무자|인력|선임|배치|선정|정해야|맡기|맡을/;
const assignment = /(?:담당자|책임자|담당\s*(?:팀|부서))(?:을|를)?\s*(?:지정|선정|배정)/;
const preview = /프리뷰|미리\s*보기|preview/i;
const excluded = /^(.{2,42}?)(?:은|는|을|를) (?:(?:이|이번) )?(?:소개|발표|설명|자료|문서|범위)에서 (?:다루지 않|제외)(?:는다|습니다|한다|합니다|했다|했습니다)$/;
const topics = scope => scope.split(/(?:와|과| 및|,|·)\s+/).map(t=>t.trim()).filter(t=>t.length>=2);
const mentions = (s,scope) => topics(scope).some(t=>compact(s).includes(compact(t.replace(/^(?:현재|실제)\s+/,''))));

// Only a directed statement binding both named endpoints can change a tree.
// Keep both endpoint names AND descriptions, including location constraints.
function transfer(s, facts) {
  const [scope,[from,send],[to,receive]]=s.items;
  if (from===to || !/(전송|송신|발송|보냄)$/.test(send) || !/(수신|받음)$/.test(receive) ||
      /분기|양방향|역방향|가설|추정|미확인|일치|실패|성공/.test([s.title,s.note,from,to].join(' ')) ||
      /송신|발신|출발|수신|목적지/.test(from+to)) return s;
  const a=compact(from), b=compact(to);
  if (a.includes(b)||b.includes(a)) return s;
  const route=single(facts.filter(line=>line.includes(a)&&line.includes(b)&&/전송|송신|발송/.test(line)));
  if (!route || /않|미전송|불가|실패|분기|양방향|대신|아니|중단|취소|또는|거나|각각|가정/.test(route)) return s;
  const [before,after,...others]=route.split(a);
  if (others.length || before.includes(b) || !after?.includes(b)) return s;
  const [between,tail,...extra]=after.split(b);
  if (extra.length || !/^(?:가|이|는|은|에서)(?:[가-힣A-Za-z0-9]{1,15}의)?$/.test(between) ||
      !/^(?:으로|로|에|에게)(?:(?:데이터|파일|기록|메시지|로그)(?:를|을)?)?(?:전송|송신|발송)(?:한다|했다|합니다|했습니다|함)?$/.test(tail)) return s;
  return {...s,items:[scope,['송신 · '+from,send],['수신 · '+to,receive]]};
}

// A request to consider a trial cannot also be a request to decide its
// outcome today. Keep the proponent, duration and unresolved items.
function staged(s, facts) {
  const [[who,proposal],[request,next],...rest]=s.items;
  if (!/제안$/.test(who) || !/^(?:결정|판단|승인)\s*요청$/.test(request)) return s;
  const match=/^((훈련|시범|시험|실험|테스트|평가|검증)\s*결과\s*(?:확인|검토|분석)\s*(?:후|뒤))\s+(.+?\s*여부)\s*(결정|판단)$/.exec(next);
  if (!match || !proposal.includes(match[2])) return s;
  const [,when,stage,what,verb]=match;
  const fact=single(facts.filter(f=>f.includes(stage)&&f.includes(compact(what))));
  if (!fact || /않|아니|취소|철회|거절|반려|승인했/.test(fact)) return s;
  const timing=/(?:결과를?(?:확인|검토|분석)(?:한)?(?:뒤|후)|결과에따라)/.exec(fact);
  if (!timing || fact.indexOf(stage)>timing.index ||
      !fact.slice(timing.index+timing[0].length).startsWith(compact(what)) ||
      !/(?:결정|판단)(?:하자고|하자는|할것을|하기를)제안/.test(fact)) return s;
  // A proposal may exist even though it is explicitly off the agenda.
  const agenda=facts.filter(f=>f.includes('심의'));
  if (agenda.some(f=>/제외|아니|아닌|않|취소|철회|보류|다음|지난|별도|추후|대상외/.test(f))) return s;
  const now=agenda.some(f=>/심의용|심의$/.test(f))?'이번 심의':'우선 검토';
  return {...s,label:s.label==='검토 사항'?who:s.label,
    items:[[s.label==='검토 사항'?now:now+' · '+who,proposal],[when,what+' '+verb],...rest]};
}

function snapshot(s, facts, source) {
  if (s.compare || s.rows[0].length!==2 || !/^(?:월별|월간)\s*(?:(?:관찰|점검|집계|검사|조사|측정)\s*)?(?:현황|결과|건수|실적)$/.test(s.title) ||
      /매달|매월|월별|월간|\d\s*월/.test(source+' '+s.rows.flat().join(' '))) return s;
  const [[,period],[total,n],...rest]=s.rows;
  if (!/^(?:이번|단일|1회)\s*(?:점검|검사|조사|검증|실험|측정|감사)$/.test(period)) return s;
  const fact=single(facts.filter(f=>f.includes(compact(period)) && f.includes(compact(n))));
  if (!fact || !s.rows.slice(1).every(([,v])=>/^\d+\s*건$/.test(v))) return s;
  const exception=single(rest.filter(([k])=>/(?:중단|거절|반려|실패|취소)$/.test(k)));
  const subject=total.trim().split(/\s+/).at(-1);
  let title=period+' 결과';
  const whole=compact(total);
  const request=whole.slice(0,-subject.length);
  const supported=['','을','를'].some(p=>compact(source).includes(request+p+subject));
  if (exception && supported && /^(?:요청|신청|접수|주문|작업|처리|거래)$/.test(subject)) {
    const [key,count]=exception;
    const result=key.slice(-2);
    const subset=fact.split(subject+compact(n)+'중');
    const outcome=compact(count);
    if (subset.length===2 && !/않|아니|미정|예상|추정|목표/.test(subset[1]) &&
        [result+'한'+subject+'은'+outcome,result+'된'+subject+'은'+outcome,
          result+'한'+subject+'는'+outcome,result+'된'+subject+'는'+outcome].some(v=>subset[1].includes(v))) {
      title=total+' '+n+' 중 '+count+' '+result;
    }
  }
  return {...s,title};
}

// Bind an event year only to the matching title prefix. A year from an
// unrelated example, another release or a calendar range is insufficient.
function datedCover(s, lines) {
  if (year.test([s.title,s.body,s.value,s.caption].join(' '))) return s;
  const statement=single(lines.filter(t=>/(?<!\d)(?:19|20)\d\d(?:\s*년)?\s*발표\s*당시/.test(t)));
  const years=new Set(lines.join(' ').match(/(?<!\d)(?:19|20)\d\d(?!\d)/g));
  if (!statement || years.size!==1 || /아닌|아니|제외|대신|비교|달라|다른/.test(statement)) return s;
  const date=year.exec(statement);
  const event=statement.slice(0,date.index).trim();
  if (!event || !s.title.startsWith(event+' ') || date.index>60 ||
      !/^\s*발표\s*당시(?:의\s|\s*기준)/.test(statement.slice(date.index+date[0].length))) return s;
  return {...s,title:event+' '+date[0]+s.title.slice(event.length)};
}

// Pair each feature with its own assertion. A family-level or present-day
// preview mention must never supply a historical status to a sibling.
function featurePair(s, lines) {
  if (s.kind!=='architecture') return;
  const [[parent],...children]=s.items;
  if (children[0][0]===children[1][0] || !children.every(([name])=>name.startsWith(parent+' '))) return;
  const pair=children.map(([name,detail])=>{
    const line=single(lines.filter(t=>t.startsWith(name)&&/^(?:은|는|이|가)\s/.test(t.slice(name.length))));
    if (!line || children.some(([other])=>other!==name && line.includes(other))) return;
    // Limit the predicate to this subject or its descriptive apposition.
    // A second clause may be talking about a different feature.
    const past=/^(?:은|는|이|가) (?:[^,，]*(?:기능으로|제품으로|서비스로|도구로|저장소로) )?당시\s*(프리뷰|미리\s*보기|preview)(?:였|이었)(?:다|습니다)$/i.exec(line.slice(name.length));
    const label=past && !preview.test(name+' '+detail) ? name+' (당시 '+past[1]+')' : name;
    return {name,label,detail,line};
  });
  if (pair.every(Boolean)) return pair;
}

// Sometimes the parent caption repeats one child's purpose plus its class
// noun. Keep that noun with the child if only its source sentence says so.
function productOverview(s,pair,lines) {
  const [[name,caption]]=s.items;
  const items=[[name,caption],...pair.map(p=>[p.label,p.detail])];
  const match=/^(.{4,20}) (저장소|도구|장치|모듈|서비스)$/.exec(caption);
  if (!match || !lines.some(t=>t.includes(name) && /발표 당시.*소개/.test(t))) return {...s,items};
  const [,purpose,noun]=match;
  const own=single(pair.filter(p=>p.detail.endsWith(purpose)));
  const evidence=single(lines.filter(t=>t.includes(noun)));
  if (own && own.line===evidence && purpose.split(/\s+/).every(word=>evidence.includes(word)) &&
      !/아니|대신|제외|않/.test(evidence)) {
    items[0][1]='발표 당시 소개된 기능';
    items[1+pair.indexOf(own)][1]+=' '+noun;
  }
  return {...s,items};
}

// An informational presentation with an explicit scope exclusion can end
// with a comparison of the two described uses. Do not discard authored
// decisions, numerical rows, additional topics or explicit layout choices.
function compareUses(s, slides, lines, source) {
  if (!s.items.some(([,v])=>assignment.test(v)) || owner.test(source) ||
      !/소개|발표|설명/.test(source) || /요청(?!\s*(?:파일|로그|데이터|기록))|제안|결재|승인|의결|지정|배정|후속|다음 단계/.test(source)) return s;
  const scope=single(lines.map(t=>excluded.exec(t)?.[1]).filter(Boolean));
  const pair=single(slides.map(slide=>featurePair(slide,lines)).filter(Boolean));
  if (!pair || !scope || /\d/.test(s.title+s.note+scope) || !s.items.some(([,v])=>mentions(v,scope)) ||
      !s.items.every(([k,v])=>/^(?:제안|요청|결정 요청|미결|후속 확인)$/.test(k) &&
        !/\d/.test(v) && (assignment.test(v)||mentions(v,scope)||/제시되지 않/.test(v)))) return s;
  const examples=slides.filter(t=>t.kind==='table' && /예시|활용/.test(t.title) && t.rows[0].length===2)
    .flatMap(t=>t.rows.slice(1));
  // A named example takes precedence over proximity. If two products
  // appear together or competing examples disagree, use the original detail.
  const uses=lines.filter(t=>/예시|활용/.test(t) && !/않|아니|대신|제외/.test(t));
  const items=pair.map(({name,label,line,detail})=>{
    const named=uses.filter(t=>t.includes(name));
    const next=lines[lines.indexOf(line)+1];
    const text=named.length ? single(named) : uses.includes(next) ? next : undefined;
    const sibling=pair.find(p=>p.name!==name);
    const example=text && !text.includes(sibling.name) && single(examples.filter(([team,value])=>
      compact(text).startsWith(compact(team)) &&
      value.split(/\s+/).filter(t=>t.length>=2 && text.includes(t)).length>=2));
    return [label,example ? example.join(' · ') : detail];
  });
  return {...s,label:'용도 비교',title:'기능별 활용 목적',items,note:scope+' 제외'};
}

export function refineMeaning(brief, sourceText) {
  if (brief.lang!=='ko' || !sourceText?.trim()) return brief;
  const source=sourceText.normalize('NFC');
  const lines=source.split(/[!。?;\n]|\.(?!\d)/).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean);
  const facts=lines.map(compact);
  const slides=brief.slides.map((s,i)=>{
    if (Object.hasOwn(s,'layout')) return s;
    if (!i && s.kind==='lead') return datedCover(s,lines);
    if (s.kind==='architecture') {
      const pair=featurePair(s,lines);
      if (pair?.some(p=>p.name!==p.label)) return productOverview(s,pair,lines);
      return transfer(s,facts);
    }
    if (s.kind==='actions') {
      const close=i===brief.slides.length-1 ? compareUses(s,brief.slides,lines,source) : s;
      return close===s?staged(s,facts):close;
    }
    if (s.kind==='table') return snapshot(s,facts,source);
    return s;
  });
  // A new title must not collide with another takeaway.
  const titles=slides.map(s=>compact(s.title).toLowerCase());
  return {...brief,slides:slides.map((s,i)=>titles.indexOf(titles[i])===titles.lastIndexOf(titles[i])?s:brief.slides[i])};
}

export function refineMeaningNotes(notes, originalBrief, refinedBrief) {
  if (!Array.isArray(notes) || originalBrief.lang!=='ko') return notes;
  return notes.map((note,i)=>{
    const a=originalBrief.slides[i], b=refinedBrief.slides[i];
    if (!a || !b || typeof note?.talk!=='string') return note;
    let talk=note.talk;
    if (a.kind==='actions' && b.label==='용도 비교' && b.items.length===2 &&
        a.items.some(row=>assignment.test(row.join(' '))) && !b.items.some(row=>assignment.test(row.join(' ')))) {
      const scope=b.note.replace(/ 제외$/,'');
      const keep=talk.split(/(?<=[.!?。])\s+/).filter(line=>!assignment.test(line) &&
        !(mentions(line,scope) && /제안|요청/.test(line)) && !/승인.*도입 결정.*미결/.test(line));
      const comparison=b.items.map(([label,use])=>{
        const name=label.replace(/ \(당시 [^()]+\)$/,'');
        const [team,example]=use.split(' · ');
        return example ? team+'의 ‘'+example+'’에 해당하는 기능은 '+name+'입니다.' :
          name+'의 용도는 '+use+'입니다.';
      }).join(' ');
      talk=[comparison,...keep].join(' ');
    } else if (a.kind==='table' && /월별|월간/.test(a.title) && !/월별|월간/.test(b.title)) {
      // Only a repeated heading is safe to correct. A speaker may be
      // warning explicitly against interpreting this as a monthly figure.
      if (!/아니|아닌|아닙|않|구분|비교|달리|대신|말고|제외/.test(talk)) {
        if (b.title.endsWith('결과')) talk=talk.replaceAll(a.title+'을', b.title+'를');
        talk=talk.replaceAll(a.title,b.title);
      }
    }
    return talk===note.talk?note:{...note,talk};
  });
}
