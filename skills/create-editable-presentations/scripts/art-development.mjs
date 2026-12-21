import {rect,dot,fill,line,group,move,repeat,shadow,ink,side,accent,glow,muted,face,paper} from './art-parts.mjs';

const shape=(d,c,w=10)=>fill(d,c)+line(d,ink,w);
const panel=(x,y,w,h,r,c,depth=12)=>rect(x,y,w,h+depth,ink,r)+rect(x+10,y+10,w-20,h-20,c,r-10);
const jewel=(x,y,r,c=accent)=>dot(x,y+5,r+8,ink)+dot(x,y,r,c)+dot(x-r*.29,y-r*.35,r*.23,paper);
const star=(x,y,r,c=accent)=>move(x,y,
  shape('M0 -100Q12 -12 100 0Q12 12 0 100Q-12 12 -100 0Q-12 -12 0 -100Z',c,9),0,r/100);
const check=(x,y,k=1,c=accent)=>move(x,y,line('M-61 -1L-17 42L64 -48',c,28),0,k);
const pointer=(x,y,k=1)=>move(x,y,
  shape('M0 0L214 88L124 120L91 213Z',accent,14)+fill('M13 12L187 85L115 108Z',glow),0,k);

function accelerator(){
  const pins=repeat(4,i=>move(0,0,repeat(7,j=>move(64*j-192,-302,
    rect(-17,-24,34,102,ink,9)+rect(-10,-15,20,87,muted,5)+rect(-9,-13,7,70,paper,3))),i*90));
  const traces=repeat(2,i=>move(0,0,repeat(3,j=>move(-209,72*j-85,
    line('M0 0H44L77 -33H103',muted,10)+dot(0,0,12,face))),180*i));
  return shadow()+move(400,395,pins+panel(-253,-253,506,506,58,side,18)+
    rect(-232,-232,464,464,ink,40)+traces+
    shape('M-30 -193H135L35 -44H153L-105 199L-38 44H-155Z',accent)+
    fill('M-22 -180H104L-55 16H-128Z',glow)+dot(-200,199,14,accent),-3);
}

function generative(){
  return shadow(354,695,232,26)+move(311,464,
    panel(-56,-271,112,529,25,side,6)+rect(-43,-252,86,124,paper,10)+
    rect(-46,-135,92,30,accent)+rect(-30,-83,13,275,muted,6)+rect(-46,194,92,27,accent),44)+
    star(504,218,147)+star(232,183,85,paper)+star(631,401,99,glow)+star(488,526,49)+
    line('M270 297L312 329M354 118L365 157M635 109L609 142M676 289L641 278',side,20)+
    dot(154,384,17,accent)+dot(372,605,20,muted);
}

function vision(){
  const corner='M-317 -120V-223Q-317 -282 -259 -282H-163';
  return move(400,395,
    repeat(2,i=>move(0,0,line(corner+' M163 -282H259Q317 -282 317 -223V-120',ink,32)+
      line(corner+' M163 -282H259Q317 -282 317 -223V-120',muted,13),180*i))+
    panel(-259,-216,518,432,38,face)+dot(133,-115,56,accent)+
    fill('M-248 84L-98 -143L39 44L102 -22L248 104V183Q248 205 224 205H-225Q-248 205 -248 182Z',side)+
    fill('M-98 -143L-28 -47L-66 -59L-100 -23L-135 -59L-167 -39Z',paper)+
    fill('M-229 206L-45 49L55 117L139 58L248 139V182Q248 206 224 206Z',ink)+
    line('M-205 -168H14V88H-205Z',ink,22)+line('M-205 -168H14V88H-205Z',accent,12)+
    repeat(4,i=>rect(i%2?-4:-223,i>1?70:-186,36,36,ink,5)+rect(i%2?2:-217,i>1?76:-180,24,24,accent,3)));
}

function chatbot(){
  const bubble='M235 133H565Q711 133 711 277V445Q711 591 565 591H367L190 700L213 589Q89 569 89 444V279Q89 133 235 133Z';
  return move(0,15,shape(bubble,ink))+shape(bubble,face)+
    line('M400 240V129',ink,26)+jewel(400,113,39)+
    rect(138,313,524,123,ink,45)+rect(148,324,504,94,accent,37)+
    panel(180,222,440,284,104,side,11)+rect(203,249,394,233,ink,85)+
    repeat(2,i=>rect(283+i*190,307,44,78,accent,22))+
    line('M362 410Q400 446 438 410',paper,14)+line('M271 542H470',muted,10);
}

function training(){
  const spread='M92 408Q239 348 400 431Q561 348 708 408V638Q554 593 400 680Q246 593 92 638Z';
  return shadow()+move(0,32,shape(spread,side))+shape(spread,paper)+
    fill('M400 431Q561 348 701 412V627Q536 584 400 671Z',face)+line('M400 433V674',ink,12)+
    repeat(2,i=>move(400,466,group('scale('+(i?-1:1)+' 1)',
      repeat(3,j=>move(0,58*j,line('M-247 0Q-150 -21 -52 22',muted,13))))))+
    shape('M214 222V337Q400 446 586 337V222Z',side)+
    shape('M78 199L400 72L722 199L400 323Z',ink)+
    fill('M101 198L400 86L700 198L399 169Z',side)+
    line('M400 190L633 239V420',ink,29)+line('M400 190L633 239V420',accent,16)+
    shape('M611 421H655L680 545Q635 566 586 545Z',accent)+jewel(633,411,31)+jewel(400,186,22);
}

function rag(){
  const volume=(x,y,c)=>move(x,y,
    shape('M490 0H64A64 64 0 0 0 64 128H490V109H460V19H490Z',c)+
    fill('M457 21H154V107H457Q433 63 457 21Z',paper)+
    line('M440 47H213M440 78H280',muted,9)+rect(70,6,20,116,ink));
  return shadow(365,693,264,32)+volume(100,532,side)+volume(154,397,accent)+
    shape('M103 146Q103 94 155 94H432Q485 94 485 146V254Q485 305 432 305H369L310 376L283 305H155Q103 305 103 254Z',face)+
    repeat(3,i=>dot(191+i*66,201,20,ink))+
    shape('M383 220Q383 165 438 165H657Q712 165 712 220V369Q712 420 657 420H614L622 496L517 420H438Q383 420 383 369Z',ink)+
    star(545,294,110)+star(630,232,38,paper);
}

function inference(){
  const bulb='M294 524C294 435 171 409 171 271A229 209 0 0 1 629 271C629 411 506 441 506 524Z';
  const branch='M358 525V384L284 310V247M442 525V384L516 310V247M400 391V174';
  return shadow(400,707,143,19)+shape(bulb,accent,15)+
    fill('M188 269Q200 94 413 74Q282 130 268 259Q260 353 313 422Q185 356 188 269Z',glow)+
    line(branch,ink,21)+jewel(284,237,28,paper)+jewel(516,237,28,paper)+jewel(400,172,41,paper)+
    dot(400,641,57,ink)+panel(281,498,238,155,44,side)+
    repeat(3,i=>move(400,524+i*44,rect(-116,-12,232,26,face,12)+rect(-76,-11,31,23,paper,8),-5))+
    line('M96 123L132 158M81 355L119 344M704 123L668 158M719 355L681 344',side,20);
}

function tuning(){
  return shadow()+move(400,384,
    panel(-271,-264,542,528,48,side,31)+rect(-250,-244,500,487,face,34)+
    [72,-111,-25].map((h,i)=>move(157*(i-1),0,
      rect(-18,-190,36,380,ink,18)+rect(-8,h,16,180-h,accent,8)+
      repeat(9,j=>rect(-59,44*j-179,j%2?14:24,7,muted,3))+
      panel(-64,h-53,128,106,22,i===1?accent:side,12)+rect(-48,h-28,96,13,paper,6)+
      move(0,h,line('M-27 8H27M-27 23H27',ink,6))
    )).join(''),-9);
}

function cicd(){
  const loop='M400 400C313 268 278 220 212 220C69 220 69 580 212 580C344 580 456 220 588 220C731 220 731 580 588 580C522 580 487 532 400 400Z';
  const cross='M347 470C418 372 455 292 493 274';
  return shadow(400,651,273,28)+move(0,21,line(loop,ink,99))+line(loop,ink,100)+
    line(loop,muted,77)+line(loop,face,42)+line(cross,ink,99)+line(cross,accent,79)+
    shape('M419 257L563 217L528 362Z',accent)+shape('M395 536L239 590L284 431Z',side)+
    dot(218,400,65,face)+dot(582,400,65,face)+line('M204 370L173 399L204 430M231 430L262 399L231 370',ink,16)+
    check(581,399,.62,ink);
}

function rpa(){
  return shadow()+move(345,345,
    [ink,side].map((c,i)=>move(0,i?0:16,dot(0,0,i?226:237,c)+repeat(10,j=>move(0,0,
      rect(i?-44:-54,i?-279:-289,i?88:108,100,c,14),36*j)))).join('')+
    dot(0,0,208,muted)+dot(0,0,189,ink)+dot(0,0,167,face)+
    repeat(3,i=>move(0,0,line('M0 -78V-121',ink,20),-90+i*45))+
    dot(0,0,33,accent))+
    move(346,355,shape('M0 0L351 122L230 174L342 288L274 353L165 238L102 349Z',accent,17)+
      fill('M28 20L314 122L219 156Z',glow)+line('M172 176L295 301',glow,14));
}

function scheduled(){
  return shadow()+panel(91,147,535,492,38,face,24)+rect(101,158,515,119,accent,27)+
    rect(101,231,515,52,accent)+line('M103 284H615',ink,12)+
    repeat(3,i=>move(196+i*164,174,dot(0,26,40,ink)+rect(-24,-81,48,129,side,24)+rect(-14,-68,12,91,muted,6)))+
    repeat(3,i=>repeat(4,j=>rect(142+j*114,328+i*92,68,51,i+j===1?side:muted,10)))+
    move(540,520,dot(0,12,183,ink)+dot(0,0,174,accent)+dot(0,0,149,ink)+dot(0,0,139,paper)+
      repeat(12,i=>move(0,0,rect(-5,-126,10,i%3?13:22,muted,5),30*i))+
      line('M0 -82V0L67 44',ink,23)+jewel(0,0,18));
}

function tests(){
  const flask='M293 131V299L101 589Q55 678 157 678H643Q745 678 699 589L507 299V131Z';
  return shadow(400,697,286,28)+move(0,15,shape(flask,ink))+shape(flask,face,14)+
    fill('M247 421Q326 388 401 418Q491 454 553 421L676 604Q701 654 640 654H160Q99 654 124 604Z',accent)+
    fill('M248 423Q325 387 401 418Q492 452 552 422L575 456Q488 482 398 451Q302 429 217 470Z',glow)+
    line('M327 176V302L163 552',paper,19)+panel(253,80,294,78,34,muted,5)+
    rect(283,98,160,12,paper,6)+dot(416,252,32,accent)+dot(457,192,15,side)+dot(365,339,18,muted)+
    check(396,542,1.37,ink)+dot(554,517,20,glow)+dot(584,588,13,paper);
}

function branch(){
  const trunk='M236 140V621';
  const fork='M236 504C236 364 557 465 557 282V174';
  const node=(x,y,c)=>move(x,y,dot(0,14,88,ink)+dot(0,0,87,ink)+dot(0,0,73,c)+dot(0,0,40,ink)+dot(0,6,30,paper));
  return shadow(386,700,225,25)+line(trunk+fork,ink,84)+line(trunk,muted,55)+line(fork,accent,55)+
    move(-7,-7,line(fork,glow,11))+line('M222 182V420',face,12)+
    node(236,147,face)+node(236,608,face)+node(557,174,accent);
}

function review(){
  return shadow()+move(342,395,
    panel(-232,-277,464,554,44,face,20)+rect(-221,-266,442,86,side,32)+rect(-221,-221,442,46,side)+
    repeat(3,i=>dot(-164+i*41,-217,10,i?face:accent))+
    repeat(5,i=>move(-166,77*i-118,
      line('M-13 0H13'+(i%3?'M0 -13V13':''),ink,9)+rect(47,-9,[241,163,283][i%3],18,i%3?muted:side,7))),-9)+
    shape('M318 461Q318 389 390 389H640Q712 389 712 461V568Q712 643 640 643H524L427 714V643H390Q318 643 318 571Z',ink)+
    check(516,516,1.23);
}

function editor(){
  return shadow(400,660,296,30)+panel(71,138,658,504,45,side,22)+
    rect(88,155,624,463,ink,30)+rect(102,238,134,364,side,17)+
    repeat(3,i=>dot(133+i*44,193,13,i?muted:accent))+
    rect(280,167,180,52,side,18)+rect(305,187,111,12,face,6)+rect(485,187,164,12,side,6)+
    repeat(6,i=>rect(i%3?152:126,278+i*51,i%3?54:80,12,i===2?accent:face,6))+
    line('M391 337L298 420L391 503M569 337L662 420L569 503',paper,32)+
    line('M512 299L447 541',accent,32);
}

function debug(){
  const leg='M117 244Q112 335 223 335M94 420H217M129 598Q113 503 223 503';
  return shadow()+move(352,395,repeat(2,i=>group('scale('+(i?-1:1)+' 1)',
    move(-352,-395,line(leg,ink,35)+line('M225 99L286 192',ink,30)+jewel(225,99,24))))+
    dot(0,-164,127,ink)+dot(0,-170,109,side)+rect(-196,-135,392,418,ink,189)+
    rect(-180,-122,360,380,accent,164)+line('M-149 -34H149M0 -31V254',ink,25)+
    dot(-85,61,41,ink)+dot(-82,165,27,ink)+dot(91,61,41,ink))+
    move(485,490,shape('M-51 -61C-176 -137 -117 -298 -44 -298V-177H44V-298C126 -298 172 -130 51 -61V177A51 51 0 0 1 -51 177Z',face,15)+
      line('M-27 -56V115',paper,15)+dot(0,174,25,ink),37,.97);
}

function command(){
  return shadow(398,667,265,31)+move(400,396,
    panel(-294,-228,588,457,50,muted,24)+rect(-268,-203,536,406,side,30)+
    rect(-252,-187,504,374,ink,18)+fill('M-249 -170Q-249 -184 -235 -184H238L-249 68Z',side)+
    line('M-170 -98L-57 0L-170 98',accent,41)+rect(-12,81,179,36,paper,9)+
    rect(183,-4,18,121,muted,5),-10);
}

function mobile(){
  const tile=(x,y,c,k,icon)=>move(x,y,panel(-66,-66,132,132,32,c,10)+icon,-12,k);
  return shadow()+move(320,403,
    panel(-177,-292,354,584,56,side,22)+rect(-155,-269,310,536,face,42)+
    rect(-74,-258,148,28,ink,14)+rect(-66,237,132,12,ink,6)+
    repeat(2,j=>repeat(2,i=>rect(-121+i*132,-44+j*132,110,110,i===j?muted:side,25))),-12)+
    tile(221,285,accent,.91,fill('M-18 -34L37 0L-18 34Z',ink))+
    tile(393,226,paper,1,star(0,0,49))+
    tile(583,148,side,1.12,dot(0,0,37,paper)+dot(0,0,20,side))+
    tile(613,381,accent,1.31,shape('M-37 -24H37V28H-37Z',paper,6)+line('M-37 -24L0 5L37 -24',ink,7));
}

function frontend(){
  return shadow()+panel(84,131,628,457,39,face,24)+
    rect(96,143,604,92,side,26)+rect(96,191,604,46,side)+
    repeat(3,i=>dot(132+i*40,190,11,i?muted:accent))+
    rect(271,169,388,41,face,20)+rect(126,268,240,268,ink,16)+
    fill('M136 467L224 348L272 420L307 385L356 452V523H136Z',muted)+dot(291,321,29,accent)+
    rect(402,271,203,31,ink,9)+repeat(2,i=>rect(402,338+i*40,256-i*48,14,muted,7))+
    rect(402,434,228,80,accent,17)+rect(425,466,117,14,ink,6)+
    move(510,467,shape('M0 0L212 96L125 116L186 185L139 227L80 151L32 227Z',paper,13)+fill('M8 14L114 111L35 201Z',face));
}

function api(){
  const plug=(c,pins)=>line('M0 310V214',ink,65)+line('M-8 310V224',muted,15)+
    rect(-67,156,134,96,ink,19)+repeat(3,i=>rect(-53,178+i*24,106,10,side,5))+
    (pins?repeat(2,i=>panel(-88+i*135,-49,41,143,19,face,0)):'')+
    shape('M-143 57H143V106Q143 196 40 196H-40Q-143 196 -143 106Z',c)+
    panel(-167,40,334,62,20,c,4)+line('M-100 125Q-90 153 -59 154',pins?glow:paper,12);
  return shadow()+move(400,398,move(0,30,plug(accent,true))+move(0,-40,plug(muted,false),180)+
    repeat(2,i=>move(0,0,line('M169 0H232M160 -49L208 -79M160 49L208 79',ink,17),180*i)),-44);
}

function packages(){
  const cube=(x,y,k,c)=>move(x,y,
    shape('M0 -103L102 -51V61L0 112L-102 61V-51Z',c)+
    fill('M4 6L97 -42V57L4 104Z',side)+fill('M-92 -51L0 -97L92 -51L0 -5Z',paper)+
    line('M-99 -50L0 0L99 -50M0 0V110',ink,8),0,k);
  return shadow(400,706,277,28)+
    shape('M155 360L400 246L645 360L400 476Z',ink)+cube(287,208,.93,face)+cube(555,164,.79,accent)+
    cube(449,309,1.04,accent)+
    shape('M147 352L400 469L653 352V590L400 708L147 590Z',muted)+
    shape('M147 352L400 469V708L147 590Z',face)+
    shape('M147 352L400 469L318 565L67 446Z',accent)+shape('M653 352L400 469L482 565L733 446Z',glow)+
    line('M528 605L605 568M562 564L605 544',ink,14);
}

function lowcode(){
  const corner='M113 149H377V252C277 191 277 371 377 310V413H274C335 513 155 513 216 413H113Z';
  const foot='M113 413H216C155 513 335 513 274 413H377V516C477 455 477 635 377 574V677H113Z';
  const free='M-132 -132H132V132H29C90 32 -90 32 -29 132H-132V29C-232 90 -232 -90 -132 -29Z';
  return shadow(396,699,282,27)+
    move(0,15,shape(foot,ink)+shape(corner,ink)+move(754,826,shape(corner,ink),180))+
    shape(foot,face)+shape(corner,side)+move(754,826,shape(corner,muted),180)+
    line('M164 207H250M164 247H222',face,15)+
    move(570,216,move(0,15,shape(free,side))+shape(free,accent)+
      line('M-72 -65H17M-72 -25H51',ink,15),12,.98)+pointer(500,254,.98);
}

export const entries=[
  ['dev-ai-accelerator','AI 가속기',/(?:AI|인공지능|신경망)\s*(?:가속|연산\s*칩|반도체|칩)|신경망\s*처리\s*장치|\b(?:AI acceleration|AI accelerators?|AI chips?|NPUs?|TPUs?|neural processing units?)\b/i,accelerator],
  ['dev-generative-ai','생성형 AI',/생성형\s*(?:AI|인공지능)|이미지\s*생성\s*모델|\b(?:generative AI|genAI|AI image generation)\b/i,generative],
  ['dev-computer-vision','컴퓨터 비전',/컴퓨터\s*비전|객체\s*(?:검출|탐지|인식)|이미지\s*인식|\b(?:computer vision|object detection|image recognition)\b/i,vision],
  ['dev-chatbot','대화형 챗봇',/챗봇|대화형\s*(?:AI|인공지능)|\b(?:chatbots?|conversational AI)\b/i,chatbot],
  ['dev-ai-training','AI 모델 학습',/(?:AI|인공지능|머신러닝|모델)\s*(?:모델\s*)?(?:학습|훈련)|\b(?:model training|training (?:an? )?(?:AI )?model|AI training|machine learning)\b/i,training],
  ['dev-rag','검색 증강 생성',/검색\s*증강\s*생성|\b(?:RAG|retrieval[- ]augmented generation)\b/i,rag],
  ['dev-inference','AI 추론',/(?:AI|인공지능|모델|LLM)\s*추론|추론\s*엔진|\b(?:(?:AI|model|LLM) inference|inference engine)\b/i,inference],
  ['dev-fine-tuning','모델 미세 조정',/파인\s*튜닝|(?:모델|LLM)\s*미세\s*조정|하이퍼파라미터\s*튜닝|\b(?:fine[- ]?tuning|hyperparameter tuning)\b/i,tuning],
  ['dev-cicd','지속적 통합과 배포',/지속적\s*(?:통합(?!\s*교육)|배포)|(?:소프트웨어|코드)\s*지속적\s*제공|\b(?:CI\s*[/·-]\s*CD|continuous (?:integration|delivery(?! of\b)|deployment))\b/i,cicd],
  ['dev-rpa','업무 프로세스 자동화',/(?:업무|로봇\s*프로세스|사무)\s*(?:프로세스\s*)?자동화|\b(?:RPA|robotic process automation|business process automation)\b/i,rpa],
  ['dev-scheduled-job','작업 스케줄링',/(?:배치|작업)\s*(?:스케줄|예약)|예약\s*작업|크론\s*잡|\b(?:scheduled jobs?|job scheduling|cron ?jobs?)\b/i,scheduled],
  ['dev-test-automation','테스트 자동화',/테스트\s*자동화|자동화\s*테스트|단위\s*테스트|\b(?:test automation|automated testing|unit test(?:s|ing)?)\b/i,tests],
  ['dev-git','Git 브랜치',/깃\s*(?:브랜치|저장소)|브랜치\s*(?:전략|관리|병합)|버전\s*관리|\b(?:git|version control|branch merging)\b/i,branch],
  ['dev-code-review','코드 리뷰',/코드\s*(?:리뷰|검토)|풀\s*리퀘스트|\b(?:pull requests?|code reviews?)\b/i,review],
  ['dev-editor','코드 편집기',/코드\s*(?:편집기|에디터|작성)|소스\s*코드|프로그래밍|(?:^|[\s·/])코딩|\b(?:code editor|source code|programming|coding|software development)\b/i,editor],
  ['dev-debugging','버그 수정',/디버깅|버그\s*(?:수정|해결|분석)|\b(?:debugging|bug fix(?:es|ing)?)\b/i,debug],
  ['dev-cli','명령줄 인터페이스',/명령줄|명령행|셸\s*스크립트|\b(?:CLI|command[- ]line|shell scripts?)\b/i,command],
  ['dev-mobile-app','모바일 앱',/모바일\s*(?:앱|애플리케이션)|앱\s*개발|\b(?:mobile apps?|mobile applications?|app development)\b/i,mobile],
  ['dev-frontend','웹 프런트엔드',/프(?:런|론)트엔드|웹\s*(?:개발|페이지|브라우저)|\b(?:front[- ]?end|web development|web browser)\b/i,frontend],
  ['dev-api','API 연동',/API\s*(?:연동|통합|개발|연결|호출)|\b(?:REST(?:ful)? API|API (?:integration|calls?|development))\b/i,api],
  ['dev-package-manager','패키지 관리',/패키지\s*(?:관리|설치|의존성)|의존성\s*관리|\b(?:package manag(?:er|ement)|dependency management|npm|pip install)\b/i,packages],
  ['dev-low-code','로우코드 개발',/(?:로우|노)\s*코드\s*(?:개발|플랫폼|도구)|\b(?:low|no)[- ]code\b/i,lowcode]
];
