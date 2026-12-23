import {copyBudget,longHeading} from './brief-validation.mjs';

const key=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,'');

function topicHeading(slide,titles) {
  if (!longHeading(slide) || slide.title.includes('\n')) return slide;
  const {title,label}=slide;
  const pair=/^([a-zA-Z][\w.+-]*) ([a-zA-Z][\w.+-]*(?:와|과| 및) [a-zA-Z][\w.+-]*) (소개|비교|개요|안내)$/.exec(title);
  const product=/^([A-Z][\w.+-]*(?: [A-Z][\w.+-]*)?) ((?:[가-힣]+ ){1,4}(?:검토|제안|계획|개요|절차|검증|비교|소개|현황|분석|결과|범위|정책))$/.exec(title);
  let heading=title.replace(/에 (?:대한|관한) (검토|분석|요약|설명|보고|제안|소개)$/, ' $1');
  let topic;
  if (pair) {
    heading=pair[1]+' '+pair[3];
    topic=pair[2];
  } else if (product) {
    heading=product[2];
    topic=product[1];
  }
  if (heading===title || titles.has(key(heading)) || key(label)===key(title)) return slide;
  const next={...slide,title:heading};
  if (topic && !label.split(/\s*·\s*/u).includes(topic)) {
    next.label=label+' · '+topic;
    if (copyBudget(next).over) next.label=topic+' '+label;
  }
  if (longHeading(next) || key(next.label).length>32 || key(next.label)===key(heading)) return slide;
  return next;
}

const protectedCopy=/동의|요건|거부|반려|부결|가결|허용|금지|까지|이후|이전|부터|때만|내년|작년|올해|반기|분기|시간|실측|한도|이내|이외|시행|\p{N}|[%％₩$]|사례|가상|모의|가정|당시|기준|현재|당초|조건|한정|제외|포함|대상|범위|예외|가설|미[가-힣]|아직|조사|확인 중|추후|조건부|시범|만 적용|불포함|취소|검토|예정|제안|승인|결정|보류|요청|철회|확정|실적|예상|추정|전망|계획|목표|달성|담당|기간|여부|완료|실패|중단|불가|이상|이하|초과|미만|필요|제한|없|않|아님|못|아니|제공|프리뷰|preview|only|not|pending|proposed/iu;

function trimSupplement(text) {
  const last=/(?: · |\n|(?<=[.!?。])\s+)((?:사용 예시|예시|예를 들어)(?:[:：,]|\s)[^·\n]+)$/u.exec(text);
  if (!last || !text.slice(0,last.index).trim()) return;
  const extra=last[1];
  if (/(?:조회|대조|열람|검색|활용|시연|분류|정렬|비교|실습)[.。]?$/.test(extra) &&
      !protectedCopy.test(extra) && !/[.!?。]\s+/.test(extra))
    return [text.slice(0,last.index),extra];
}

function fitBody(slide,note) {
  const field=slide.kind==='lead'?'body':'note';
  if (!note?.talk || !copyBudget(slide).over) return [slide,note];
  let text=slide[field];
  const moved=[];
  while (copyBudget({...slide,[field]:text}).over) {
    const split=trimSupplement(text);
    if (!split) break;
    moved.unshift(split[1]);
    text=split[0];
  }
  if (copyBudget({...slide,[field]:text}).over) {
    const shorter=text.replace(/(현황|정책|절차|설명|참고|제안|결과|항목|계획|검토|사례|미정|범위|단계|기준|대상|예시)입니다[.。]?$/u,'$1');
    if (shorter!==text) {
      moved.unshift(text);
      text=shorter;
    }
  }
  const view={...slide,[field]:text};
  if (slide.kind==='actions' && copyBudget(view).over) {
    view.items=slide.items.slice();
    for(const [i,[topic,detail]] of slide.items.entries()) {
      const split=trimSupplement(detail);
      if (!split || protectedCopy.test(topic)) continue;
      view.items[i]=[topic,split[0]];
      moved.push(topic+' · '+split[1]);
      if (!copyBudget(view).over) break;
    }
  }
  if (!moved.length) return [slide,note];
  const talk=[note.talk,...moved.filter(s=>!note.talk.split('\n').includes(s))].join('\n');
  return [view,{...note,talk}];
}

export function fitHeadings(brief) {
  const titles=new Set(brief.slides.map(s=>key(s.title)));
  const slides=brief.slides.map(s=>{
    if (s.layout || s.kind==='cover') return s;
    const candidate=topicHeading(s,titles);
    titles.add(key(candidate.title));
    return candidate;
  });
  return {...brief,slides};
}

export function fitCopy({brief,notes}) {
  const editedNotes=notes?.slice();
  const slides=brief.slides.map((s,i)=>{
    if (s.layout || s.kind==='cover') return s;
    const [slide,note]=fitBody(s,notes?.[i]);
    if (note) editedNotes[i]=note;
    return slide;
  });
  return {brief:{...brief,slides},notes:editedNotes};
}
