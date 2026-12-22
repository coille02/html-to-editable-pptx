// Lead intent outranks supporting details. Each field contributes at most once
// per theme, so repeating a keyword in a table cannot dominate the decision.
const rules = [
  ['alert', /장애(?!인|물).{0,10}(?:회고|분석|발생|원인|복구|보고|조사|경위|대응(?!\s*(?:절차|자동화|매뉴얼)))|(?:서비스|운영|시스템|네트워크)\s*장애(?=$|[.!?。…])|사후\s*(?:분석|검토)|사고\s*(?:분석|보고|회고)|서비스\s*중단(?!\s*(?:없|방지|예방|대비))|\b(?:post[ -]?mortem|outage(?! (?:drill|response|prevention))|incident(?:$| (?:review|report|analysis|update))|root cause analysis)\b/im],
  ['paper', /비용|요금|저장비|지출|단가|원가|손익|절감액|(?:정책|대안|가격|성능|옵션).{0,8}비교|비교\s*분석|\b(?:costs?|pricing|expenses?|savings|tco|financial (?:analysis|report)|budget review|(?:vendor|policy|price|performance) comparison|trade[ -]?offs?)\b/i],
  ['yellow', /(?:도입|이전|전환|투자|구매|증설|마이그레이션).{0,8}(?:검토|심의|제안|승인|결정|타당성)|도입안|경영진|임원\s*보고|의사\s*결정\s*요청|\b(?:business case|executive (?:brief|summary|proposal)|(?:adoption|migration|investment|purchase) (?:proposal|decision|approval|plan)|approval request)\b/i],
  ['stage', /키노트|[컨콘]퍼런스|기술\s*(?:소개|발표|세미나)|신(?:제품|기능|규\s*기능)|신기술|주요\s*발표|\b(?:re:invent|keynote|conference|summit|product launch|new features?|launch highlights?)\b/i],
  ['blueprint', /자동화|아키텍처|토폴로지|구성도|운영\s*방법|절차|워크플로|단계별|파이프라인|(?:처리|연동|작업|배포|데이터)\s*(?:흐름|구조|과정)|\b(?:automation|automated|architecture|topology|workflows?|pipelines?|procedures?|runbook|playbook|network diagram|system map|how to)\b/i],
  ['charcoal', /사전\s*점검|패치|점검\s*(?:실적|현황|완료|시범)|시범\s*(?:운영|결과)|운영\s*(?:현황|보고|지표|실적|성과|점검|리포트)|실적\s*보고|완료율|달성률|\b(?:kpis?|slo|sla|status report|performance review|operations? (?:report|review)|operational metrics|patch(?:ing|es| (?:assessment|status|checks?|rollout))|(?:security|server|system) patch|pre[ -]?check|pilot results?)\b/i],
];
export const themeNames = Object.freeze([...rules.map(([name])=>name), 'neutral', 'navy']);
export const paletteFor = theme => theme==='yellow' ? 'yellow' : ['charcoal','alert'].includes(theme) ? 'charcoal' : 'navy';

export const validArt = (design, mode) => mode === undefined ||
  (design === 'reference' && ['auto','off','illustrated'].includes(mode));

export const validCover = (design, cover) => cover === undefined ||
  (design === 'reference' && ['yellow','warm'].includes(cover));
export const validTheme = (design, theme) => theme === undefined ||
  (design === 'reference' && (theme === 'auto' || themeNames.includes(theme)));

export function selectDesign(brief, {sourceText='', theme='auto'}={}) {
  if (theme !== 'auto') {
    if (!themeNames.includes(theme)) throw Error('Choose --theme=auto or ' + themeNames.join(', '));
    return {theme,mode:'explicit',signals:['user-choice']};
  }
  const [lead={},...rest]=brief.slides;
  // Normalize each field without merging unrelated headings.
  const clean = s => String(s ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ');
  const lines = a => a.map(clean).join('\n');
  const fields=[
    ['headline',20,clean(lead.title)],
    ['summary',5,lines([lead.label,lead.body,lead.caption])],
    ['headings',6,lines(rest.flatMap(s=>[s.label,s.title]))],
    ['source',4,lines(sourceText.split(/\r?\n/))],
    ['details',2,lines(brief.slides.flatMap(s=>[s.note,...(s.items||s.rows||[]).flat()]))],
  ];
  let best=0, choice={theme:'neutral',mode:'auto',signals:['fallback']};
  for (const [name,pattern] of rules) {
    let score=0;
    const signals=[];
    for (const [code,weight,text] of fields) {
      if (!pattern.test(text)) continue;
      score+=weight;
      signals.push(code);
    }
    if (name==='blueprint' && brief.slides.some(s=>s.kind==='architecture'||s.kind==='steps')) {
      score+=2;
      signals.push('flow');
    }
    if (score>best) {
      best=score;
      choice={theme:name,mode:'auto',signals};
    }
  }
  return choice;
}
