import {rect,dot,fill,line,move,repeat,shadow,ink,side,accent,glow,muted,face,paper} from './art-parts.mjs';

const shape=(d,color,w=9)=>fill(d,color)+line(d,ink,w);
const tile=(x,y,w,h,r,c)=>rect(x,y,w,h,ink,r)+rect(x+9,y+8,w-18,h-20,c,r-7);
const pin=(x,y,r,c)=>dot(x,y,r,ink)+dot(x,y-4,r-8,c);
const ticks=(n,r,length,c)=>repeat(n,i=>move(0,0,line(`M0 -${r}v${length}`,c,9),360*i/n));
const warning=(x,y,k=1)=>move(x,y,rect(-14,-68,28,89,ink,14)+dot(0,54,16,ink),0,k);

function duplicates(){
  const sheet=tile(-141,-230,282,460,25,face)+rect(-132,-211,264,400,paper,10)+
    rect(-104,-188,129,26,side,9)+rect(51,-188,55,26,muted,9)+
    repeat(5,i=>move(0,i*55-102,
      (i===2?rect(-119,-22,238,44,accent,9):'')+dot(-93,0,11,ink)+
      rect(-65,-8,[108,146,171,80,152][i],16,i===2?ink:muted,7)))+
    repeat(7,i=>dot(-102+i*34,180,8,side));
  return shadow(400,661,282)+move(232,365,sheet,-6)+move(568,365,sheet,6)+
    line('M203 379V421Q203 447 229 447H571Q597 447 597 421V379',ink,14)+
    pin(400,544,112,accent)+dot(400,540,85,ink)+
    rect(341,498,118,26,glow,9)+rect(341,553,118,26,accent,9);
}

function retention(){
  const files=repeat(3,i=>move(-18*i,53*i,shape('M211 140V109Q211 89 231 89H323L354 126H593Q611 126 611 146V352H211Z',[muted,face,accent][i])+
    line('M236 161H559',[paper,muted,glow][i],13)));
  const clock=dot(0,12,155,ink)+dot(0,0,151,accent)+dot(0,0,130,ink)+dot(0,0,121,paper)+
    ticks(12,104,13,side)+line('M0 -65V0L56 30',ink,17)+dot(0,0,16,ink)+dot(0,0,7,accent);
  return shadow(401,681,300)+shape('M95 357L176 171H661V493L583 645H95Z',side)+files+
    shape('M95 359H583L661 171V493L583 648H95Z',side)+tile(92,344,502,306,22,face)+
    tile(77,318,526,87,19,accent)+line('M100 339H562',glow,10)+
    tile(184,443,235,100,19,side)+rect(211,458,179,43,paper,10)+rect(238,478,128,10,muted,5)+
    move(571,526,clock);
}

function patching(){
  const unit=shape('M106 258L200 184H704V291L608 367H106Z',side)+
    shape('M106 258L200 184H704L608 258Z',face)+line('M154 245L213 202H635',paper,10)+
    tile(91,244,531,129,20,muted)+rect(109,263,495,89,ink,12)+
    repeat(12,i=>rect(137+i*21,279,10,55,side,5))+dot(542,306,14,accent)+dot(499,306,12,paper)+
    repeat(4,i=>line(`M${638+i*16} ${260-i*12}v58`,ink,7));
  const strip=tile(-101,-248,202,496,100,accent)+line('M-76 -129Q-82 -209 -14 -221',glow,15)+
    tile(-87,-89,174,178,27,glow)+move(0,0,line('M-43 0H43M0 -43V43',ink,32),-38)+
    repeat(2,j=>repeat(6,i=>dot((i%3-1)*40,(j?1:-1)*(130+Math.floor(i/3)*42),9,side)));
  return shadow(388,692,281)+repeat(3,i=>move(0,i*145-11,unit))+move(469,333,strip,38);
}

function filtering(){
  const rows=repeat(3,i=>move(0,62*i,tile(228,77,344,49,19,i===1?accent:face)+
    dot(260,100,9,ink)+line('M294 100h'+[126,225,169][i],side,11)));
  return shadow(400,709,175)+shape('M92 310A308 67 0 0 1 708 310V349H92Z',side)+rows+
    shape('M110 337L343 541V652L454 603V541L690 337Z',face)+
    fill('M486 353L407 541V618L449 599V539L677 341Z',muted)+
    line('M244 397L361 511',paper,17)+
    shape('M92 308C162 377 638 377 708 308V363C635 432 165 432 92 363Z',ink)+
    line('M113 338C201 394 591 394 686 338',accent,21)+
    tile(411,647,237,57,23,accent)+dot(444,673,10,ink)+line('M475 673h133',ink,13);
}

function rotation(){
  const loop=shape('M95 409C69 201 230 67 455 97L466 57L592 169L422 216L440 161C254 137 154 246 158 409Z',accent)+
    line('M115 345Q141 122 406 116',glow,10);
  const roll=shape('M252 290H474V536H252Q163 540 163 413T252 290Z',side)+
    line('M251 316H445M217 332H393',muted,9)+
    shape('M201 309Q217 288 252 288H481Q406 311 406 408V482Q406 541 348 566H123Q181 535 181 477V395Q181 330 201 309Z',paper)+
    repeat(5,i=>move(i===4?-10:0,i*38,dot(214,354,8,side)+rect(239,345,[142,83,127,142,85][i],16,i===2?accent:muted,7)))+
    dot(488,414,94,ink,131)+dot(488,414,85,face,122)+dot(488,414,69,muted,106)+
    dot(488,414,61,paper,97)+dot(488,414,38,ink,63)+dot(499,414,22,side,46);
  return loop+move(800,800,loop,180)+move(56,-24,roll,-2);
}

function shredding(){
  const sheet=tile(231,83,338,333,18,paper)+repeat(4,i=>move(0,50*i,dot(271,136,10,ink)+
    rect(299,126,[185,125,228,193][i],20,i===1?accent:side,8)));
  const strips=repeat(7,i=>move(217+i*60,444,
    shape('M-21 0H21V'+[180,223,157,252,193,227,165][i]+'l-42 19Z',i===2||i===5?accent:face,6)+
    rect(-8,75,16,54,i===2||i===5?glow:muted,7),(3-i)*3));
  return shadow(400,717,233)+shape('M82 357L159 245H641L718 357V475H82Z',muted)+
    rect(160,296,480,35,ink,17)+sheet+rect(152,315,496,39,muted)+
    tile(77,337,646,194,42,side)+line('M119 358H666',muted,10)+
    rect(141,428,518,72,ink,28)+strips+dot(635,391,13,accent)+dot(589,391,12,paper)+
    repeat(9,i=>rect(136+26*i,381,15,20,ink,6));
}

function structured(){
  const record=tile(103,96,594,135,30,side)+
    repeat(3,i=>move(171+161*i,162,dot(0,0,15,[paper,accent,muted][i])+rect(35,-9,87,18,face,8)));
  const branch='M400 225V376M195 376V304H605V376';
  return shadow(400,680,292)+line(branch,ink,25)+line(branch,muted,10)+record+
    repeat(3,i=>move(99+i*205,365,tile(0,0,192,290,28,i===1?accent:face)+
      rect(8,7,176,78,ink,18)+rect(50,36,92,20,[paper,accent,muted][i],9)+
      repeat(3,j=>move(0,j*52,dot(33,127,8,ink)+rect(54,117,[99,74,111][(i+j)%3],19,side,7)))));
}

function tracing(){
  const branches='M160 167V489Q160 511 182 511H367M160 284H205M243 294V381Q243 395 259 395H285M411 531V595Q411 615 431 615H498';
  const span=(x,y,w,c)=>move(x,y,tile(0,0,w,72,21,c)+line(`M24 21H${w-29}`,c===accent?glow:paper,7)+dot(23,40,7,ink));
  return shadow(412,657,292)+move(12,7,line('M113 160V599M681 163V598',muted,7)+
    line(branches,ink,23)+line(branches,muted,10)+
    span(68,119,638,face)+span(185,240,332,accent)+span(273,359,177,face)+span(342,473,306,muted)+span(481,580,173,accent)+
    repeat(4,i=>dot(112,255+i*109,10,side)));
}

function outlier(){
  const cloud=[[131,499],[176,410],[249,473],[282,369],[316,544],[355,445],[406,345],[475,414],[430,516],[531,325],[554,495],[601,418],[652,533],[185,556]];
  return shadow(400,664,307)+line('M140 527L660 376',face,80)+
    line('M95 205V617H703',ink,23)+line('M95 205V617H703',side,10)+
    cloud.map(([x,y],i)=>pin(x,y,28,i%3?muted:paper)).join('')+
    repeat(5,i=>line(`M363 ${237+i*35}v12`,side,8))+
    move(363,154,repeat(8,i=>move(0,0,line('M0 -84v-22',side,11),i*45+22.5))+
      shape('M0 -73L73 0L0 73L-73 0Z',accent)+warning(0,0,.57));
}

function latency(){
  const timer=rect(-33,-318,66,113,ink,10)+tile(-73,-354,146,73,17,accent)+
    repeat(5,i=>rect(i*21-47,-342,10,39,ink,4))+
    move(152,-180,tile(-53,-85,106,65,15,muted),39)+
    dot(0,19,252,ink)+dot(0,0,251,side)+dot(0,0,238,face)+dot(0,0,218,ink)+
    ticks(30,200,16,muted)+ticks(10,200,28,paper)+
    fill('M0 0V-153A153 153 0 0 1 136 70Z',accent)+fill('M0 0V-153A153 153 0 0 1 66 -138Z',glow)+
    line('M-58 -29L142 72',paper,20)+line('M-58 -29L142 72',side,11)+pin(0,0,36,accent);
  return shadow(451,695,222)+line('M113 294H288M69 411H275M132 531H311',side,28)+
    line('M81 357H175M143 469H209',muted,16)+move(463,422,timer,7,.955);
}

function health(){
  const tube='M266 391V508C266 753 602 735 602 511V437';
  const yoke='M193 135C123 133 95 161 95 202C95 297 143 404 264 404S435 297 435 202Q435 135 340 135';
  return shadow(431,703,185)+line(tube,ink,49)+line(tube,side,29)+line(tube,muted,9)+
    line(yoke,ink,43)+line(yoke,muted,26)+line(yoke,face,10)+
    line('M119 308Q161 411 264 411Q370 411 413 308',ink,50)+
    line('M119 308Q161 411 264 411Q370 411 413 308',accent,29)+
    tile(165,89,65,96,27,side)+tile(303,89,65,96,27,side)+
    pin(602,328,126,muted)+dot(602,318,101,ink)+dot(602,318,80,accent)+
    line('M538 319H568L589 279L612 365L633 319H668',ink,16)+line('M556 270L578 253',glow,10);
}

function errorRate(){
  const partial='M363 138A270 270 0 1 0 633 408H485A122 122 0 1 1 363 286Z';
  const slice='M414 82A294 294 0 0 1 708 376H542A128 128 0 0 0 414 248Z';
  return shadow(364,696,236)+move(0,26,shape(partial,ink))+shape(partial,side)+
    line('M341 159A249 249 0 0 0 126 339',muted,13)+
    line('M173 598L273 498M363 670V540M99 408H232',ink,12)+
    move(0,23,shape(slice,side))+shape(slice,accent)+line('M437 106Q574 119 643 237',glow,14)+
    move(564,239,warning(0,0,.89),44)+dot(363,408,109,paper)+dot(325,366,26,ink)+dot(402,452,26,ink)+line('M317 460L411 355',ink,22);
}

function objective(){
  const target=repeat(6,i=>dot(0,0,280-i*46,[ink,face,side,paper,side,accent][i]));
  const dart=shape('M367 419L548 204V142L641 63L640 150L741 153L654 237H586L379 438Z',accent)+
    line('M388 418L633 165',ink,14)+line('M567 161L616 119',glow,10);
  return shadow(363,705,249)+dot(351,427,282,ink)+move(346,403,target)+
    line('M83 387A266 266 0 0 1 310 140',muted,9)+
    dot(346,403,25,ink)+move(-21,-7,dart)+line('M348 404L378 388',ink,21);
}

function budget(){
  const glass='M218 152Q219 314 363 378V411Q220 480 218 634H582Q580 481 437 411V378Q580 310 582 152Z';
  const rail=tile(149,86,502,82,33,side)+line('M189 105H602',muted,10);
  return shadow(400,705,230)+rect(179,158,28,511,ink,14)+rect(593,158,28,511,ink,14)+
    line('M193 159V656M607 159V656',muted,10)+
    shape(glass,face)+fill('M255 170H540Q542 274 401 355Q257 279 255 170Z',paper)+
    fill('M286 261H516Q476 323 406 357V435H392V357Q319 322 286 261Z',accent)+
    line('M296 257H503',ink,9)+repeat(3,i=>dot(399,448+i*26,7,side))+
    shape('M243 630Q249 567 400 511Q551 567 557 630Z',accent)+warning(400,578,.55)+
    line('M242 186Q245 278 335 334M244 575Q272 500 340 468',paper,13)+rail+move(0,541,rail);
}

function threshold(){
  const peak='M97 532L179 434L252 516L373 173L508 470L576 396L705 572';
  return shadow(400,664,270)+fill(peak+'V614H97Z',face)+
    fill('M316 334L373 173L446 334Z',accent)+
    repeat(4,i=>line(`M102 ${402+54*i}H699`,muted,4))+
    line(peak,ink,27)+line('M317 332L373 173L445 332',accent,12)+
    line('M88 620H709',ink,21)+repeat(10,i=>rect(88+64*i,322,46,21,side,7))+
    pin(373,173,62,accent)+warning(373,168,.53)+
    line('M271 96L298 124M448 124L477 96M373 84V63',side,13);
}

function uptime(){
  const cal=shape('M204 132H630L726 612H596Z',side)+line('M616 181L695 583',muted,12)+
    tile(99,132,536,521,38,face)+rect(108,144,518,124,accent,23)+rect(108,214,518,60,accent)+
    line('M113 270H621',ink,14)+
    repeat(3,i=>move(204+i*162,173,pin(0,16,28,muted)+tile(-21,-90,42,119,18,side)))+
    repeat(12,i=>move(139+119*(i%4),309+105*Math.floor(i/4),
      rect(0,0,94,81,i===11?accent:paper,12)+line('M20 42L38 60L74 23',ink,13)));
  return shadow(408,673,298)+cal;
}

function timeline(){
  const route='M123 210H565C757 210 757 407 565 407H235C43 407 43 608 235 608H663';
  const marker=shape('M0 0C-27 -40 -86 -96 -86 -138A86 86 0 0 1 86 -138C86 -96 27 -40 0 0Z',accent)+
    warning(0,-136,.83)+line('M-64 -141Q-57 -191 -15 -202',glow,11);
  return shadow(400,698,277)+line(route,ink,63)+line(route,muted,36)+line(route,paper,6)+
    [[123,210],[368,210],[637,387],[230,407],[387,608]].map(([x,y])=>pin(x,y,46,paper)+dot(x,y-3,19,side)).join('')+
    pin(489,407,46,accent)+move(489,394,marker)+pin(658,608,74,accent)+line('M622 606L649 632L694 576',ink,19);
}

function cause(){
  const bone='M-87 -161L0 0L-87 161';
  return shadow(408,689,256)+move(400,401,
    repeat(3,i=>move(-113+i*119,0,line(bone,ink,31)+line(bone,muted,17)+
       (i===1?'':pin(-87,-161,28,face))+pin(-87,161,28,face)))+
    line('M-247 0H183',ink,48)+line('M-247 -5H183',face,20)+
    shape('M-214 0L-303 -103Q-346 0 -303 103Z',side)+
    line('M-292 -60Q-311 0 -292 60',muted,11)+
    shape('M147 -126Q289 -108 343 0Q289 108 147 126Q183 0 147 -126Z',accent)+
    line('M179 -99L218 -86',glow,12)+pin(230,-21,32,paper)+dot(236,-26,14,ink)+
    line('M-81 -161L6 0',accent,16)+pin(-81,-161,62,accent)+warning(-81,-165,.59),-14,.91);
}

function maintenance(){
  const post=tile(-42,138,84,533,16,muted)+line('M-20 167V605',face,10)+tile(-84,621,168,57,19,side);
  const gate=tile(83,0,634,129,21,accent)+
    repeat(4,i=>move(127+i*139,8,fill('M0 109L57 0H125L68 109Z',ink)))+
    line('M105 17H692',glow,7)+dot(107,67,8,ink)+dot(690,67,8,ink);
  const lamp=pin(0,161,62,accent)+dot(0,157,35,glow)+dot(0,157,20,accent);
  return shadow(400,689,315)+move(197,0,post+lamp)+move(603,0,post+lamp)+
    line('M400 78V148M300 115L334 159M500 115L466 159',side,20)+
    move(0,203,gate)+move(0,398,gate);
}

function postmortem(){
  const book='M102 170Q230 114 400 204Q570 114 698 170V595Q545 555 400 635Q255 555 102 595Z';
  const page=repeat(4,i=>rect(155,385+i*39,[182,140,177,97][i],13,muted,6))+
    rect(154,219,118,23,side,8)+line('M155 318H201L227 275L257 350L286 317H336',ink,17);
  const lens=rect(89,-34,197,69,muted,28)+tile(127,-43,180,86,37,side)+
    line('M157 -23H271',muted,9)+pin(0,0,153,accent)+dot(0,-4,125,ink)+dot(0,-4,111,face)+
    move(0,0,shape('M-71 52L0 -76L71 52Z',accent,8)+warning(0,3,.47),-49)+line('M-88 -31Q-80 -67 -48 -83',paper,13);
  return shadow(391,691,298)+tile(76,178,648,471,27,side)+move(0,25,shape(book,muted))+
    shape(book,paper)+fill('M400 211L434 195V610L400 628Z',face)+
    line('M400 207V626',ink,9)+page+move(298,0,page)+move(454,376,lens,49,.93);
}

function restoration(){
  const cord='M400 132C581 67 733 219 668 400C733 581 581 733 400 668C219 733 67 581 132 400C67 219 219 67 400 132Z';
  const band=shape('M-63 -255Q0 -271 63 -255L39 -123Q0 -135 -39 -123Z',side)+
    line('M-45 -237Q0 -247 44 -237',muted,11);
  return shadow(400,698,233)+line(cord,ink,29)+line(cord,muted,14)+
    move(400,400,dot(0,13,268,ink)+dot(0,0,264,ink)+dot(0,0,252,accent)+dot(0,0,231,glow)+
      dot(0,0,195,accent)+dot(0,0,134,ink)+dot(0,-2,121,paper)+
      repeat(4,i=>move(0,0,band,i*90+45))+
      line('M-62 5L-19 48L69 -40',ink,29));
}

function saturation(){
  const casePath='M82 515A318 318 0 0 1 718 515V592Q718 647 661 647H139Q82 647 82 592Z';
  const dial='M116 515A284 284 0 0 1 684 515V584Q684 614 648 614H152Q116 614 116 584Z';
  return move(0,-38,shadow(400,691,295)+move(0,26,shape(casePath,ink))+shape(casePath,muted)+shape(dial,ink)+
    line('M115 448Q161 273 331 231',face,9)+
    repeat(17,i=>move(400,514,rect(-14,-252,28,64,i<11?side:i<14?glow:accent,9)+
      rect(-5,-168,10,i%4?16:32,i<11?muted:paper,4),-88+i*11))+
    shape('M378 482L600 384L420 539Z',accent,6)+
    pin(400,513,56,face)+dot(400,511,27,side)+dot(391,502,8,paper));
}

export const entries=[
  ['ops-duplicate-logs','중복 로그 분석',/중복(?:된)?\s*로그(?!인)|(?<![가-힣])로그\s*중복|\b(?:duplicate logs?|log deduplication)\b/i,duplicates],
  ['ops-log-retention','로그 보관 기간',/(?<![가-힣])로그\s*(?:보관|보존|장기\s*저장|아카이빙)|\blog (?:retention|archiv(?:e|ing))\b/i,retention],
  ['ops-server-patching','서버 패치',/서버\s*(?:(?:OS|보안|정기|운영\s*체제)\s*)?패치|\bserver (?:os |security )?patch(?:es|ing)?\b/i,patching],
  ['ops-log-filter','로그 필터링',/(?<![가-힣])로그\s*(?:필터|선별)|\blog filter(?:s|ing)?\b/i,filtering],
  ['ops-log-rotation','로그 순환',/(?<![가-힣])로그\s*(?:파일\s*)?(?:순환|회전|로테이션)|\b(?:logrotate|log rotation)\b/i,rotation],
  ['ops-log-purge','로그 파기',/(?<![가-힣])로그\s*(?:자동\s*)?(?:파기|삭제|폐기)|\blog (?:purge|purging|deletion)\b/i,shredding],
  ['ops-log-parsing','로그 파싱',/(?<![가-힣])로그\s*(?:파싱|구조화|정규화)|구조화(?:된)?\s*로그(?!인)|\b(?:log parsing|structured logs?)\b/i,structured],
  ['ops-tracing','분산 추적',/분산\s*(?:추적|트레이싱)|요청\s*추적|\b(?:distributed tracing|request tracing|trace spans?)\b/i,tracing],
  ['ops-outlier','이상치 탐지',/이상치\s*(?:탐지|검출|분석)|이상\s*징후\s*탐지|\b(?:anomaly|outlier) detection\b/i,outlier],
  ['ops-latency','응답 지연 시간',/응답\s*(?:지연|시간|속도)|요청\s*지연|지연\s*시간|\b(?:response time|request latency|p(?:95|99) latency)\b/i,latency],
  ['ops-health-check','서비스 상태 점검',/(?:서비스|서버|시스템)\s*상태\s*(?:점검|확인|검사)|헬스\s*체크|\bhealth checks?\b/i,health],
  ['ops-error-rate','서비스 오류율',/(?:오류|에러|실패)\s*(?:율|률|비율)|\b(?:error|failure) rates?\b/i,errorRate],
  ['ops-slo','서비스 수준 목표',/서비스\s*(?:수준|레벨)\s*목표|\b(?:slo|service[- ]level objectives?)\b/i,objective],
  ['ops-error-budget','오류 예산',/(?:오류|에러)\s*(?:예산|버짓)|\berror budgets?\b/i,budget],
  ['ops-threshold','임계값 초과',/임계(?:값|치)\s*(?:초과|돌파|경보)|\bthreshold (?:breach|exceeded|violation)\b/i,threshold],
  ['ops-uptime','서비스 가동률',/(?:서비스|서버|시스템)\s*(?:가동률|가용성|가동\s*시간)|(?<![가-힣])업타임|\b(?:uptime|service availability)\b/i,uptime],
  ['ops-incident-timeline','장애 타임라인',/(?:장애|사고)\s*(?:타임라인|경과|발생\s*시각)|\bincident (?:timeline|chronology)\b/i,timeline],
  ['ops-root-cause','장애 원인 분석',/(?:장애|근본|근원)\s*원인\s*(?:분석|규명|파악)|\b(?:root cause analysis|rca)\b/i,cause],
  ['ops-maintenance','정기 점검',/정기\s*점검|점검\s*시간|서비스\s*점검|\b(?:scheduled maintenance|maintenance window)\b/i,maintenance],
  ['ops-postmortem','장애 사후 분석',/(?:장애|사고)\s*(?:사후\s*분석|회고|보고서)|포스트모템|\b(?:incident report|post[- ]?mortem)\b/i,postmortem],
  ['ops-restoration','서비스 복구',/(?:서비스|장애)\s*(?:복구|정상화)|\b(?:service restoration|incident recovery)\b/i,restoration],
  ['ops-saturation','자원 포화도',/(?:자원|리소스|서버|시스템)\s*(?:포화|과부하)|\b(?:resource saturation|server overload|system overload)\b/i,saturation]
];
