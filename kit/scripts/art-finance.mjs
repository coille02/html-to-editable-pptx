import {rect,dot,fill,line,move,group,repeat,shadow,ink,side,accent,glow,muted,face,paper} from './art-parts.mjs';

export const entries=[
  ['fin-cafe-payment','카페 매장 결제',/(?:카페|커피숍)\s*(?:(?:매장|현장)\s*)?결제|\b(?:caf[eé]|coffee shop) (?:in[- ]store )?payments?\b/i,cafe],
  ['fin-atm','현금 인출',/현금\s*(?:자동\s*)?인출|자동\s*입출금기|\b(?:ATMs?|cash withdrawals?)\b/i,atm],
  ['fin-refund','결제 환불',/결제\s*(?:환불|취소)|환불\s*(?:처리|요청|정책|금액)|\b(?:refunds?|payment reversal)\b/i,refund],
  ['fin-split-bill','더치페이',/더치\s*페이|분할\s*결제|나눠\s*내기|\b(?:split(?:ting)? (?:the )?bills?|split payments?)\b/i,split],
  ['fin-cashback','카드 캐시백',/캐시\s*백(?!업|엔드|그라운드)|결제\s*리워드|\bcash[- ]?back\b/i,cashback],
  ['fin-installments','할부 결제',/(?:카드|무이자)\s*할부|할부\s*(?:결제|납부|수수료)|\b(?:instalments?|installments?|BNPL)\b/i,installments],
  ['fin-voucher','모바일 상품권',/상품권|기프티콘|기프트\s*카드|\b(?:gift cards?|gift vouchers?|e-vouchers?)\b/i,voucher],
  ['fin-qr-payment','QR 결제',/QR\s*(?:코드\s*)?결제|\bQR (?:code )?payments?\b/i,qrPayment],
  ['fin-transit-fare','교통카드 결제',/교통\s*카드|교통비\s*결제|승차\s*요금|\b(?:transit (?:fare|card|payment)|fare gate)s?\b/i,transit],
  ['fin-cash-register','금전 등록기',/금전\s*등록기|계산대\s*정산|\bcash registers?\b/i,register],
  ['fin-central-bank','중앙은행',/중앙\s*은행|한국은행|연방\s*준비\s*제도|\b(?:central banks?|Federal Reserve|Bank of Korea)\b/i,bank],
  ['fin-interest-rate','금리 변동',/금리\s*(?:변동|조정|인상|인하)|기준\s*금리|대출\s*금리|\binterest rates?\b/i,rates],
  ['fin-bullion','금 투자',/(?:^|[\s·/])금\s*투자(?!자)|금괴|골드\s*바|\b(?:gold (?:investments?|bars?|bullion))\b/i,bullion],
  ['fin-bonds','채권 투자',/채권\s*(?:투자|시장|발행|수익률)|국채\s*(?:투자|금리|발행)|\b(?:bond (?:investments?|market|issuance)|government bonds?)\b/i,bonds],
  ['fin-mortgage','주택 담보 대출',/주택\s*(?:담보\s*)?대출|주담대|\b(?:mortgages?|home loans?)\b/i,mortgage],
  ['fin-student-loan','학자금 대출',/학자금\s*(?:대출|상환|지원)|등록금\s*대출|\b(?:student|tuition) loans?\b/i,tuition],
  ['fin-tax','세금 신고',/세금\s*(?:신고|납부|계산)|소득세|부가가치세|연말\s*정산|\b(?:tax (?:returns?|filing|payments?)|income tax)\b/i,tax],
  ['fin-payroll','급여 지급',/급여\s*(?:지급|이체|정산|명세)|월급\s*(?:지급|이체|입금)|\b(?:payroll|paychecks?|salary payments?)\b/i,payroll],
  ['fin-pension','퇴직 연금',/(?:퇴직|국민|개인|노후)\s*연금|연금\s*(?:수령|지급)|\b(?:pensions?|retirement funds?)\b/i,pension],
  ['fin-maturity','예금 만기',/(?:예금|적금|채권|대출)\s*만기|만기\s*상환|\b(?:bond|deposit|loan) maturity\b/i,maturity],
  ['fin-credit-score','신용 점수',/신용\s*(?:점수|등급|평가)|\bcredit (?:scores?|ratings?|scoring)\b/i,credit],
  ['fin-market-loss','주가 하락',/(?:주가|증시|주식|주식\s*시장|주가지수)(?:이|가|은|는)?\s*(?:하락|급락|폭락|손실)|투자\s*손실|\b(?:(?:stock )?market (?:crash|decline|plunge)|investment losses|stock losses)\b/i,loss],
  ['fin-dividends','배당 수익',/배당\s*(?:수익|지급|소득|투자|금|률)|\bdividends?\b/i,dividends],
  ['fin-bull-market','강세장',/강세장|상승장|황소장|\bbull markets?\b/i,bull],
  ['fin-donation','기부금 전달',/기부금|기부\s*(?:캠페인|모금|결제)|\b(?:donations?|charitable giving)\b/i,donation],
  ['fin-crowdfunding','크라우드 펀딩',/크라우드\s*펀딩|공동\s*모금|\bcrowd[- ]?funding\b/i,crowdfunding],
  ['fin-cheque','은행 수표',/(?:은행|자기앞|당좌)\s*수표|수표\s*(?:발행|결제)|\b(?:cheques?|bank checks?|checkbooks?)\b/i,cheque],
  ['fin-ipo','기업 공개',/기업\s*공개(?!\s*(?:채용|모집|입찰))|신규\s*상장|상장\s*기념|\b(?:IPO|initial public offering|opening bell)\b/i,ipo]
];

const shape=(d,color,width=10,edge=ink)=>fill(d,color)+line(d,edge,width);
const panel=(x,y,w,h,color,r=22,b=10)=>rect(x,y,w,h,ink,r)+rect(x+b,y+b,w-2*b,h-2*b,color,r-b);
const shine=(x,y,s=1,c=paper)=>move(x,y,fill('M0 -43 Q6 -5 38 0 Q6 5 0 43 Q-6 5 -38 0 Q-6 -5 0 -43',c),0,s);
const coin=(x,y,r,a=0)=>move(x,y,
  dot(6,10,99,ink)+dot(0,0,96,ink)+dot(0,0,87,glow)+dot(0,0,72,accent)+
  fill('M-36 0 L0 -49 36 0 0 49Z',ink)+fill('M0 -28 L19 0 0 28Z',glow)+shine(-56,-54,.53),a,r/100);
const pile=(x,y,n,s=1)=>move(x,y,repeat(n,i=>move(0,-31*i,
  rect(-94,-31,188,33,ink)+dot(0,0,94,ink,31)+rect(-85,-32,170,32,accent)+dot(0,0,85,accent,23)+
  line('M-58 -6 v18 M-42 -3 v18 M46 -3 v18',ink,4)+dot(0,-29,94,ink,30)+dot(0,-31,84,glow,24)+dot(0,-31,61,accent,14))),0,s);
const card=(x,y,a,s)=>move(x,y,panel(-156,-94,312,202,side,25)+panel(-156,-102,312,196,accent,25)+
  fill('M-90 84 L33 -92 H104 L-19 84Z',glow)+panel(-117,-49,70,55,face,12,6)+
  line('M-95 -40 v37 M-116 -22 h20 M-70 -41 v38 M-68 -22 h16 M-114 49 h76 M-12 49 h36',ink,8)+
  dot(78,37,24,ink)+dot(101,37,24,side),a,s);
const note=(x,y,a,s)=>move(x,y,panel(-200,-100,400,200,face,16)+panel(-175,-76,350,152,paper,35,6)+
  repeat(2,i=>dot(i?120:-120,0,23,side)+dot(i?120:-120,0,10,face))+
  dot(0,0,68,ink)+dot(0,0,57,accent)+fill('M-29 0 L0 -43 29 0 0 43Z',ink),a,s);
const percent=(x,y,s,color=ink,bg=accent)=>move(x,y,line('M-58 74 L58 -74',color,28)+
  repeat(2,i=>move(i?55:-55,i?50:-50,dot(0,0,40,color)+dot(0,0,16,bg))),0,s);

function cafe(){
  return shadow()+panel(132,231,536,432,muted,25)+panel(158,256,475,383,face,18)+
    panel(197,293,388,251,side,17)+line('M233 381 l51 -48 M236 438 l97 -98',muted,17)+
    repeat(5,i=>move(90+i*124,132,
      shape('M20 0 H144 L124 124 Q124 194 62 194 Q0 194 0 124Z',i%2?paper:accent,9)+
      fill('M6 123 H118 Q118 187 62 187 Q6 187 6 123Z',i%2?face:glow)))+
    panel(119,109,594,52,side,18)+rect(90,546,596,54,ink,14)+
    move(268,486,shape('M-97 -66 H97 L70 180 H-70Z',paper)+rect(-113,-97,226,45,ink,14)+
      shape('M-88 -14 H88 L77 99 H-77Z',accent)+move(0,43,dot(0,0,29,ink,43)+line('M-4 -37 C-30 -8 25 5 3 37',glow,6),30))+
    card(514,553,-13,1.19);
}
function atm(){
  return shadow()+panel(94,101,612,583,side,45)+panel(94,90,612,560,muted,45)+
    rect(117,113,566,514,face,27)+panel(149,154,322,211,side)+
    fill('M166 292 L279 164 H345 L176 353 Q159 353 159 333Z',muted)+
    line('M315 207 v93 M268 258 l47 47 47 -47',accent,24)+panel(500,161,148,72,ink,18)+rect(517,187,113,17,accent,8)+
    repeat(6,i=>rect(505+i%3*49,266+Math.floor(i/3)*46,39,34,side,8))+
    panel(148,401,506,107,side)+rect(170,426,462,55,ink,12)+
    repeat(3,i=>note(399,539+i*30,0,1.01))+line('M189 440 H612',accent,14)+shine(530,566,.64);
}
function refund(){
  return shadow(398,663)+move(388,338,
    shape('M-184 -115 C-13 -352 322 -235 321 18 Q305 -129 89 -154 Q-35 -158 -101 -51 L-7 -8 -261 19 -239 -170Z',accent,13)+
    line('M-194 -79 Q-82 -219 73 -204',glow,14),-7)+
    line('M157 564 Q328 784 579 573',side,17)+note(403,480,-12,1.36)+shine(524,399,.72);
}
function split(){
  const half=shape('M-202 -207 H120 V-163 L86 -130 120 -98 86 -63 120 -30 86 5 120 39 86 73 120 107 86 141 120 174 V207 H-202Z',face)+
    rect(-161,-167,189,43,side,9)+repeat(3,i=>rect(-161,-80+i*42,166-i*16,15,muted,6));
  return shadow()+move(272,393,half,-9,.93)+move(527,393,half,171,.93)+
    coin(204,524,113,-11)+coin(592,264,113,14)+line('M347 130 l-32 -47 M415 136 l17 -57 M398 669 l-13 51 M464 661 l30 45',accent,20);
}
function cashback(){
  return shadow()+card(396,477,-11,1.69)+
    line('M232 283 l-11 -19 M360 81 l-5 -17 M538 287 l21 -42',side,15)+
    coin(201,186,82,-25)+coin(391,247,121,12)+coin(597,147,79,25)+shine(341,170)+shine(503,365);
}
function installments(){
  return shadow()+panel(100,141,600,450,muted,44)+panel(100,117,600,452,face,44)+
    rect(110,127,580,129,accent,36)+rect(110,206,580,52,accent)+line('M114 257 H685',ink,10)+
    repeat(3,i=>panel(192+181*i,73,54,124,side,27,9))+
    repeat(12,i=>rect(149+i%6*88,295+Math.floor(i/6)*77,65,51,i%3===2?accent:muted,12))+
    repeat(3,i=>pile(205+i*195,637,4,.9));
}
function voucher(){
  const ticket='M-290 -162 H290 V-61 A61 61 0 0 0 290 61 V162 H-290 V61 A61 61 0 0 0 -290 -61Z';
  return shadow(400,665)+move(400,413,
    move(0,21,shape(ticket,side))+shape(ticket,accent)+
    repeat(6,i=>rect(130,-151+i*54,11,30,ink,5))+repeat(7,i=>rect(176,-103+32*i,58,9+i%3*3,ink,3))+
    panel(-174,-41,209,152,paper,13,8)+
    shape('M-72 -43 C-212 -62 -128 -195 -72 -43 C-17 -194 72 -64 -72 -43Z',glow)+
    panel(-190,-53,242,55,face,12,8)+rect(-91,-44,43,148,side),-17);
}
function qrPayment(){
  const mark=panel(0,0,102,102,paper,19,16)+rect(31,31,40,40,ink,6);
  return shadow(396,701,206)+move(395,382,panel(-213,-300,434,623,side,56)+panel(-219,-310,430,614,face,55)+
    rect(-85,-289,165,25,ink,13)+rect(-180,-209,354,383,paper,22)+
    move(-147,-171,mark)+move(37,-171,mark)+move(-147,9,mark)+
    line('M-11 -154 v70 M-132 -30 h97 M22 -34 h45 v64 h60 M5 13 v90 h44 M102 83 h29 v31',ink,24)+
    rect(-169,206,332,64,accent,22)+line('M-25 235 l16 16 30 -34',ink,11)+
    line('M-293 -8 H280',ink,29)+line('M-293 -10 H280',accent,18)+shine(190,-10),-7,.96);
}
function transit(){
  return shadow(390,681,312)+shape('M113 285 L290 153 H398 L254 285 V666 H113Z',face)+
    shape('M254 285 L398 153 V540 L254 666Z',side)+panel(103,279,160,397,muted,18)+
    dot(183,357,55,ink)+line('M153 363 l30 -29 30 29 M183 338 v45',accent,14)+
    line('M349 437 L567 620 M349 437 L626 417 M349 437 L302 619',ink,41)+
    line('M349 433 L567 616 M349 433 L626 413 M349 433 L302 615',face,24)+
    dot(349,437,50,ink,63)+dot(349,432,34,accent,48)+
    card(546,205,17,.98)+repeat(3,i=>move(466,286+i*32,line('M-47 0 Q0 35 47 0',side,13-i*2)));
}
function register(){
  return shadow(414,709,299)+panel(423,94,235,148,side)+rect(450,122,180,84,ink,12)+
    repeat(4,i=>rect(475+i*36,140,19,43,accent,6))+rect(498,241,77,79,ink)+
    panel(177,116,171,265,face,15)+repeat(4,i=>rect(205,151+i*29,99-i%2*42,11,side,5))+
    shape('M93 496 L156 273 H625 L694 496Z',muted)+
    repeat(15,i=>rect(179+i%5*92,299+Math.floor(i/5)*61,71,45,i%5===4?accent:ink,12))+
    panel(91,479,605,147,side)+panel(109,518,570,136,ink,16)+
    repeat(4,i=>note(183+142*i,574,90,.39))+
    panel(74,594,644,101,accent,20)+rect(302,622,187,34,ink,13);
}

function bank(){
  const column=panel(6,0,87,287,muted,16)+rect(16,11,50,258,face,8)+
    line('M35 37 v201 M52 37 v201',muted,7)+panel(-6,-13,110,43,face,13,8)+panel(-7,250,112,44,face,13,8);
  return shadow(400,693,321)+rect(152,310,493,310,side)+repeat(4,i=>move(144+i*137,311,column))+
    panel(109,583,578,62,face,12)+panel(68,630,662,60,muted,14)+
    shape('M80 274 L399 86 718 274 V318 H80Z',ink)+shape('M117 266 L399 107 679 266Z',face,7,muted)+
    rect(91,275,616,32,accent,6)+coin(400,214,85)+shine(363,156,.55);
}
function rates(){
  const arrow=shape('M-48 228 V-94 H-105 L0 -231 105 -94 H48 V228Z',accent)+
    fill('M-29 211 V-112 H-62 L0 -191 V211Z',glow);
  return shadow(397,682,299)+move(183,344,arrow,0,.95)+move(620,448,arrow,180,.95)+
    move(401,390,dot(0,12,184,ink)+dot(0,0,177,muted)+dot(0,0,158,face)+percent(0,0,1.29,ink,face),-3);
}
function bullion(){
  const bar=shape('M0 0 L26 -116 135 -182 H313 L338 -69 228 0Z',accent,11)+
    shape('M26 -116 L135 -182 H313 L207 -116Z',glow,8)+shape('M207 -116 L313 -182 L338 -69 228 0Z',side,9)+
    fill('M43 -101 H118 L47 -16 H24Z',glow)+line('M149 -70 h31 M143 -47 h42',side,7);
  return shadow(400,616,326)+move(75,585,repeat(3,i=>repeat(3-i,j=>move(i*120+j*240,-i*130,bar))),0,.79)+
    shine(351,278,1.02)+shine(539,431,.9)+shine(515,177,1,accent);
}
function bonds(){
  return shadow(410,687,261)+move(395,358,
    panel(-286,-190,572,398,muted,23)+panel(-286,-207,572,398,face,23)+panel(-259,-181,518,348,paper,30,8)+
    repeat(4,i=>move(i%2?222:-222,i>1?129:-143,dot(0,0,24,side)+dot(0,0,13,face)))+
    rect(-137,-137,274,31,side,9)+rect(-80,-88,160,15,muted,6)+
    repeat(3,i=>rect(-178,-34+i*33,293-i*18,13,muted,6))+
    line('M-172 102 q75 -89 45 5 q46 -40 48 -8 h45',ink,9),-10)+
    move(541,487,shape('M-93 180 L-59 31 H56 L91 180 0 126Z',side)+
      repeat(16,i=>move(0,0,dot(0,-83,25,ink)+dot(0,-79,21,accent),22.5*i))+
      dot(0,0,90,accent)+dot(0,0,76,ink)+dot(0,0,65,glow)+
      fill('M0 -43 L13 -15 45 -12 21 10 28 41 0 25 -28 41 -21 10 -45 -12 -13 -15Z',side),-13);
}
function mortgage(){
  return shadow()+panel(467,143,90,181,side,12)+
    shape('M125 358 L354 156 589 358 V617 H125Z',muted)+fill('M133 357 L354 167 476 279 V607 H133Z',face)+
    line('M87 389 L355 150 618 388',ink,72)+line('M87 380 L355 141 618 379',accent,47)+
    panel(190,406,111,210,side,14)+dot(272,516,10,accent)+panel(342,382,97,103,paper,13,9)+
    line('M390 388 v88 M348 433 h84',ink,8)+
    move(581,482,shape('M-252 -33 H0 V33 H-122 V77 H-171 V33 H-195 V92 H-252Z',accent)+
      dot(0,0,114,ink)+dot(0,0,103,accent)+dot(0,0,65,ink)+dot(0,0,53,face)+line('M-217 -12 H-74',glow,9),-29);
}
function tuition(){
  return shadow(399,687,287)+pile(267,622,6,1.34)+pile(501,639,4,1.22)+
    shape('M195 224 H601 V388 Q404 510 195 389Z',side)+fill('M204 251 L311 285 V417 Q235 405 204 381Z',muted)+
    shape('M61 236 L398 91 735 235 398 376Z',ink)+
    fill('M86 236 L400 105 701 235 392 287Z',side)+
    line('M400 229 L665 271 V441',ink,31)+line('M400 224 L665 266 V441',accent,17)+
    shape('M654 408 L628 532 Q663 555 702 532 L676 408Z',accent)+
    dot(665,411,26,ink)+dot(665,410,18,glow)+dot(399,224,28,accent,14)+shine(321,517,.85);
}
function tax(){
  return shadow()+move(312,369,
    panel(-185,-259,391,544,muted,27)+panel(-197,-273,391,544,face,27)+
    rect(-152,-225,297,43,side,8)+percent(-64,-66,.85,ink,face)+
    repeat(3,i=>rect(49,-134+49*i,91,17,muted,6))+
    repeat(3,i=>panel(-151,53+57*i,43,43,paper,9,6)+rect(-82,65+57*i,175,16,side,6)),-9)+
    move(560,499,panel(-140,72,280,92,ink,17)+rect(-125,118,250,26,muted,5)+
      shape('M-104 72 Q-104 13 -43 9 Q-21 0 -55 -86 C-134 -242 134 -242 55 -86 Q21 0 43 9 Q104 13 104 72Z',accent)+
      line('M-48 -120 Q-69 -161 -13 -171',glow,13)+rect(-128,53,256,41,side,13),10);
}
function payroll(){
  return shadow()+shape('M110 334 L404 109 690 334 V650 H110Z',side)+
    note(391,274,-14,1.21)+note(413,321,7,1.22)+
    shape('M110 331 L402 514 690 331 V652 H110Z',accent)+shape('M110 653 L353 479 Q403 441 450 478 L690 653Z',glow)+
    line('M167 597 l102 -72',paper,13)+coin(404,493,77);
}
function pension(){
  const bag='M265 248 L203 128 Q260 104 302 137 T394 131 T486 147 L423 248 C685 467 655 672 368 665 C55 688 15 485 265 248Z';
  return shadow(393,683,297)+shape(bag,accent,13)+
    fill('M292 268 Q92 441 172 564 Q167 431 320 273Z M262 151 L298 225 H330 L313 163Z',glow)+
    line('M264 245 Q334 261 425 245 M395 252 q82 37 69 95',ink,26)+line('M266 240 Q334 254 422 240',side,11)+
    dot(336,475,116,ink)+dot(336,475,105,glow)+dot(336,475,86,accent)+
    line('M336 413 V481 L380 502',ink,19)+
    line('M610 661 V239 C610 145 717 160 710 234',ink,55)+line('M610 651 V239 C610 145 717 160 710 234',face,32)+
    panel(575,612,71,66,side,16)+line('M594 330 h32',muted,12);
}
function maturity(){
  const bulb='M-194 0 H194 C187 171 27 151 27 237 C27 315 197 312 194 474 H-194 C-197 312 -27 315 -27 237 C-27 151 -187 171 -194 0Z';
  return shadow(398,700,254)+move(400,151,repeat(2,i=>panel(i?187:-228,0,41,485,muted,18,7))+
    shape(bulb,face,13)+fill('M-140 93 H140 Q116 122 0 204 Q-118 125 -140 93Z',accent)+
    fill('M-166 471 Q0 292 166 471Z',accent)+line('M-156 55 q19 49 72 83 M-153 417 q15 -42 68 -72',paper,15)+
    repeat(3,i=>dot(0,215+i*37,9,accent))+
    repeat(2,i=>panel(-264,i?459:-62,528,75,side,23)+rect(-244,i?476:-45,481,17,muted,7)))+
    coin(399,200,75,7)+pile(582,652,4,1.05);
}
function credit(){
  return shadow(394,687)+dot(396,409,295,ink)+dot(396,396,282,muted)+dot(396,394,268,face)+
    repeat(11,i=>move(396,394,shape('M-37 -237 L37 -237 28 -176 -28 -176Z',i>6?accent:side,6,face),-110+i*22))+
    shape('M370 373 L552 263 422 418Z',ink)+dot(396,394,53,ink)+dot(396,394,34,accent)+
    card(393,552,0,.79);
}
function loss(){
  const candles=[[0,100],[54,141],[61,96],[151,124],[230,87],[282,120]];
  return shadow(397,697,281)+candles.map(([y,h],i)=>move(119+i*82,171+y,
    line('M0 -49 V'+(h+42),ink,12)+panel(-28,0,56,h,i%3===2?face:side,12,8))).join('')+
    line('M93 145 L309 317 395 268 651 569',ink,58)+
    line('M93 143 L309 315 395 266 651 567',accent,36)+
    shape('M507 583 L687 635 684 447Z',accent)+coin(220,542,114,19);
}
function dividends(){
  const leaf=shape('M0 0 Q-177 1 -189 -128 Q-25 -147 0 0Z',accent)+line('M-4 -4 L-137 -93',ink,10);
  return shadow(402,692)+line('M397 582 V172 M395 430 Q324 345 207 279 M397 402 Q531 286 567 220',muted,33)+
    line('M397 582 V172 M395 430 Q324 345 207 279 M397 402 Q531 286 567 220',ink,20)+
    move(395,493,leaf,-3,.83)+move(410,467,leaf,120,.83)+
    coin(193,252,94,-14)+coin(400,157,103)+coin(590,221,91,17)+
    shape('M250 526 H548 L507 673 H292Z',side)+fill('M275 543 H350 L368 659 H299Z',muted)+panel(216,494,367,71,accent,19);
}

function bull(){
  const horn=shape('M-112 15 Q-359 24 -312 -217 Q-258 -85 -93 -104Z',accent,12)+
    fill('M-298 -144 Q-247 -63 -145 -79 L-152 -49 Q-268 -56 -298 -144Z',glow);
  return shadow(400,698,205)+move(400,322,horn+group('scale(-1 1)',horn)+
    shape('M-124 75 Q-246 147 -307 31 Q-205 -17 -124 75 M124 75 Q246 147 307 31 Q205 -17 124 75Z',muted)+
    shape('M-197 -33 Q-179 -168 -3 -158 Q183 -168 197 -33 L124 216 H-124Z',side,15)+
    fill('M0 -149 Q157 -156 188 -33 L118 216 H0Z',ink)+
    fill('M0 -121 L47 -53 0 59 -47 -53Z',muted)+
    fill('M-144 15 L-59 66 Q-133 95 -144 15 M144 15 L59 66 Q133 95 144 15Z',glow)+
    panel(-157,141,314,157,face,78)+dot(-79,205,23,ink)+dot(79,205,23,ink)+
    line('M-55 246 A75 75 0 1 0 55 246',ink,46)+line('M-55 246 A75 75 0 1 0 55 246',accent,26));
}
function donation(){
  return shadow(396,688,276)+
    shape('M156 500 L274 425 Q302 406 366 425 L512 480 637 409 C693 381 744 443 690 488 L483 639 Q443 669 369 645 L233 603 H156Z',face,12)+
    shape('M286 427 Q322 402 367 416 L498 465 Q548 484 516 526 Q501 544 465 537 L365 506',paper,11)+
    panel(86,443,130,217,side,24)+dot(153,594,19,accent)+
    shape('M397 411 C-42 164 275 -13 397 158 C542 -24 807 193 397 411Z',accent,13)+
    line('M248 209 Q256 142 319 155',glow,19)+shine(526,217,.87);
}
function crowdfunding(){
  return shadow(400,692)+panel(204,332,392,345,muted,78)+rect(217,340,346,301,face,66)+
    pile(312,610,4,.85)+pile(470,610,6,.85)+coin(399,545,95,14)+
    panel(194,295,412,83,side,24)+rect(262,315,276,23,ink,11)+
    line('M252 245 l41 35 M399 222 v46 M543 247 l-43 32',muted,15)+
    coin(183,178,80,-23)+coin(400,127,76)+coin(615,178,80,23)+line('M239 469 v-38 M530 586 v-33',paper,11);
}
function cheque(){
  const pen=shape('M-207 -37 H173 L265 0 173 37 H-207Z',glow)+panel(-218,-45,394,90,side,14)+
    rect(-187,-31,267,19,muted,6)+rect(81,-37,29,74,accent)+line('M-167 -39 v-22 H-44',ink,14)+
    fill('M265 0 L223 16 V-16Z',ink);
  return shadow(395,672,301)+move(396,434,
    panel(-297,-128,594,334,side,18)+panel(-297,-156,594,342,muted,18)+panel(-297,-181,594,348,face,18)+
    rect(-252,-137,153,35,side,7)+panel(98,-134,152,64,paper,10,6)+line('M-248 -39 H242 M-248 20 H81',muted,8)+
    repeat(19,i=>rect(-249+11*i,83,4+2*(i%2),31,ink))+
    line('M22 115 C129 94 99 0 71 76 S119 114 127 78 Q121 106 170 88',ink,8),-5)+
    move(602,285,pen,109,.86);
}
function ipo(){
  return shadow(402,678,315)+panel(101,533,587,117,side,30)+rect(130,557,530,26,muted,12)+
    dot(353,139,68,ink)+dot(353,139,45,accent)+dot(353,139,25,ink)+
    shape('M115 480 Q194 423 194 329 C194 116 511 116 511 329 Q511 423 590 480Z',accent,14)+
    fill('M208 427 Q236 378 236 304 Q240 230 327 205 Q290 258 290 324 Q289 392 267 427Z',glow)+
    panel(91,446,519,88,accent,37)+line('M129 469 H548',glow,11)+
    line('M704 614 L536 352',ink,46)+line('M704 614 L536 352',muted,23)+
    move(555,371,panel(-103,-48,206,96,side,23)+rect(-79,-32,31,64,face,8),-34)+
    line('M129 308 l-56 -12 M165 230 l-47 -47 M538 222 l52 -65 M587 282 l74 -30',accent,23)+shine(318,296,1.1);
}
