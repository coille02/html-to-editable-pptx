import {dot, fill, group, line, move, rect, repeat, shadow, ink, side, accent, glow, face, muted, paper} from './art-parts.mjs';

const shape=(path,paint,width=16)=>fill(path,paint)+line(path,ink,width);
const panel=(x,y,w,h,paint,r=24,b=14)=>rect(x,y,w,h,ink,r)+rect(x+b,y+b,w-2*b,h-2*b,paint,Math.max(0,r-b));
const pair=body=>body+group('translate(800 0) scale(-1 1)',body);
const rays=(angles,r,length,color=accent)=>angles.map(a=>move(0,0,line(`M0 -${r}v-${length}`,color,22),a)).join('');

function meeting() {
  const seat=(x,y,shirt)=>move(x,y,
    shape('M-95 143Q-96 54 0 54Q96 54 95 143L87 170H-87Z',shirt)+
    dot(0,5,70,ink)+dot(0,1,53,face)+dot(-9,-10,40,paper)+
    line('M-60 139v-13M60 139v-13',ink,11));
  return shadow(400,664,265)+seat(402,244,accent)+
    dot(400,492,298,ink,143)+dot(400,470,298,ink,137)+dot(400,470,282,paper,121)+
    dot(400,480,258,face,97)+move(410,471,panel(-67,-48,134,96,paper,9,8)+
    line('M-38 -14h76M-38 12h40',side,10),-14)+
    seat(185,486,side)+seat(615,486,side)+
    shape('M521 95H671Q704 95 704 128V205Q704 236 671 236H580L520 280L531 236Q489 236 489 203V128Q489 95 521 95Z',accent,13)+
    repeat(3,i=>dot(547+i*49,166,12,ink));
}

function partnership() {
  return shadow(400,646,220,22)+move(400,340,rays([-34,0,34],163,58))+
    shape('M144 361L262 247Q306 225 384 270L495 331L608 448Q647 491 600 510L561 510Q566 554 515 552Q516 603 460 593Q442 636 399 617L188 482Z',paper)+
    fill('M225 446L416 588Q438 606 461 578L510 549L492 576L456 585Q440 624 408 611L199 478Z',face)+
    line('M561 510l-61 -51M515 552l-53 -45M460 593l-41 -37',ink,15)+
    shape('M596 277L504 248Q450 228 404 259L287 345Q300 406 363 384L434 345L585 468L675 390Z',face)+
    line('M328 346l99 -68q28 -17 58 -10',paper,15)+
    repeat(3,i=>move(248+i*48,495+i*35,panel(-34,-55,68,110,face,34,12),37))+
    pair(shape('M76 284L188 204L279 295L159 482L76 426Z',side)+
      shape('M158 483L279 295L317 319L192 508Z',accent,12)+dot(139,395,13,paper));
}

function collaboration() {
  const piece='M-136 -133H-34C-71 -220 66 -226 33 -133H135V-36C45 -75 46 77 135 36V132H36C76 45 -76 45 -36 132H-136V33C-225 72 -225 -72 -136 -33Z';
  const tile=(x,y,a,c)=>move(x,y,move(0,24,shape(piece,side,14))+shape(piece,c,14)+
    line('M-110 -109H-61M-111 -108v48',paper,10),a,.91);
  return shadow(390,686,260)+tile(273,308,0,face)+tile(273,551,0,side)+
    tile(520,551,0,paper)+tile(583,241,13,accent);
}

function brainstorming() {
  return shadow(400,718,120,16)+move(400,320,rays([-110,-80,-47,-22,10,43,78,111],222,40,muted))+
    shape('M323 560C323 462 205 460 205 313C205 54 595 54 595 313C595 460 477 462 477 560Z',accent,20)+
    fill('M256 330C234 156 452 104 511 220Q352 178 322 410Q269 397 256 330Z',glow)+
    line('M261 289Q272 223 333 195',paper,22)+
    line('M372 568L338 332L401 390L463 332L429 568',ink,19)+
    dot(400,651,54,ink,42)+panel(304,535,192,130,face,39)+
    line('M316 592l168 -20M316 631l168 -20',side,16);
}

function announcement() {
  return shadow(388,684,217)+
    move(365,370,
      shape('M-184 60H-84L-55 273Q-47 306 -86 306H-130Q-150 306 -153 282Z',side)+
      panel(-278,-72,103,144,muted,42)+panel(-222,-100,183,200,accent,36)+
      line('M-183 -59h105',glow,16)+
      shape('M-63 -95Q69 -104 193 -207V207Q69 104 -63 95Z',paper)+
      fill('M-53 35L182 89V186Q75 101 -53 86Z',face)+
      dot(196,0,76,ink,225)+dot(194,0,57,accent,208)+dot(199,0,40,side,174)+
      dot(180,0,22,ink,66)+move(212,0,rays([53,90,127],107,57)),-15);
}

function approval() {
  return shadow(394,686,279)+
    shape('M209 382H585L709 665H85Z',paper)+
    line('M198 601H369M210 560H337',muted,15)+
    dot(549,577,86,ink,54)+dot(549,577,72,accent,42)+line('M507 575l32 23 52 -46',ink,17)+
    move(341,350,
      shape('M-112 5C-48 -21 -60 -68 -86 -127C-156 -298 156 -298 86 -127C60 -68 48 -21 112 5Z',side,20)+
      line('M-60 -183Q-55 -213 -15 -215',face,18)+
      panel(-137,-28,274,73,accent,28)+panel(-204,60,408,90,side,16)+
      panel(-219,12,438,102,accent,27)+line('M-181 44H156',glow,13),-10);
}

function contract() {
  return shadow(387,683,244)+panel(130,92,439,593,face,34)+rect(149,111,394,538,paper,15)+
    rect(192,174,148,35,ink,9)+repeat(3,i=>rect(192,265+i*53,i===2?122:229,16,muted,8))+
    line('M190 591H501',side,12)+line('M201 554C314 374 351 408 260 553C359 470 299 566 389 528',side,15)+
    move(407,529,
      shape('M0 0L-55 -126H55Z',accent)+line('M0 -16v-62',ink,11)+dot(0,-77,14,ink)+
      panel(-58,-471,116,372,side,22)+panel(-65,-163,130,65,accent,13,11)+
      line('M-29 -312v119',face,11)+panel(-68,-487,136,203,accent,29)+
      line('M-59 -445H-90V-282',ink,22)+line('M-27 -452v106',glow,13),36);
}

function tasks() {
  return shadow(399,696,199)+panel(142,122,516,580,side,45)+panel(176,158,448,506,paper,29,11)+
    dot(400,121,63,ink)+dot(400,121,46,accent)+dot(400,111,15,ink)+
    panel(263,119,274,93,accent,25)+line('M294 150H492',glow,12)+
    repeat(3,i=>move(223,251+i*132,panel(0,0,94,94,i===2?face:accent,18,10)+
      (i<2?line('M23 38L51 67L105 -4',ink,20):'')+
      rect(140,20,192,22,side,11)+rect(140,62,132,14,muted,7)));
}

function calendar() {
  return shadow(397,666,278)+panel(88,159,624,509,muted,49)+panel(88,142,624,496,paper,49)+
    rect(103,158,594,142,accent,32)+rect(103,237,594,56,accent)+line('M103 300H697',ink,15)+
    pair(dot(233,222,39,ink)+panel(197,81,72,162,side,36,11)+line('M223 113v85',face,9))+
    repeat(3,r=>repeat(5,c=>move(153+c*105,339+r*91,r===1&&c===3?
      dot(36,35,51,ink)+dot(36,35,39,accent)+line('M13 35l16 17 29 -35',ink,11):
      rect(0,4,74,58,c===0?muted:face,10))));
}

function briefcase() {
  return shadow(400,650,292)+panel(249,121,302,171,face,53,40)+
    panel(79,242,642,419,side,55,19)+rect(102,278,596,334,muted,23)+
    shape('M98 404V273Q98 217 155 217H645Q702 217 702 273V404L461 472H339Z',side,20)+
    line('M131 297V276Q131 251 158 251H611',muted,14)+
    pair(rect(166,218,61,427,ink,12)+rect(180,239,33,385,side,12)+rect(188,246,9,356,muted,4))+
    panel(321,399,158,132,accent,25)+line('M355 434H444',glow,13)+rect(372,465,56,24,ink,10);
}

function lecture() {
  return shadow(389,674,294)+panel(233,113,481,372,paper,28)+
    panel(215,88,514,65,side,22)+panel(215,451,514,53,muted,17)+
    rect(431,266,204,24,muted,10)+rect(431,214,147,27,ink,10)+
    dot(577,377,43,accent)+line('M552 373l20 24 35 -45',ink,16)+
    shape('M100 622L111 449Q119 376 211 376H271Q319 378 363 410L441 351L485 409L361 508L310 487V644H168L160 619Z',side)+
    line('M445 388L543 254',side,17)+dot(454,381,36,ink)+dot(454,381,23,face)+
    shape('M175 389L240 510L280 389Z',paper,10)+line('M240 401V464',accent,23)+
    dot(225,290,92,ink)+dot(225,290,76,face)+
    fill('M145 304Q120 177 235 198Q307 194 310 284L237 248Q202 286 145 304Z',ink)+
    shape('M106 539H395L370 676H131Z',accent)+panel(77,504,348,67,side,15)+
    dot(250,620,26,ink);
}

function graduation() {
  return shadow(403,668,235)+
    shape('M200 262H600V430Q410 558 200 430Z',side)+
    line('M231 336v74q47 31 112 38',muted,14)+
    shape('M65 254L398 103L735 254L398 405Z',ink)+
    fill('M104 254L397 123L695 254L397 382Z',side)+
    fill('M104 254L398 123L304 254L397 382Z',muted)+
    line('M389 243L659 298V459',ink,30)+line('M389 243L659 298V459',accent,18)+
    dot(389,243,29,ink,20)+dot(389,239,19,accent,12)+
    shape('M645 432H673L700 548Q660 568 618 548Z',accent,13)+dot(659,440,26,ink)+
    move(371,588,
      panel(-222,-56,446,112,paper,52)+dot(178,0,43,ink,55)+dot(178,0,29,face,42)+dot(182,2,15,muted,26)+
      line('M-181 23H117',face,17)+shape('M-47 93V-53H47V93L0 61Z',accent,12)+dot(0,-6,23,ink),-12);
}

function book() {
  return shadow(400,654,288)+
    shape('M74 203H726V640H460Q398 705 340 640H74Z',side,17)+
    pair(shape('M400 616Q279 536 110 590V167Q248 128 400 197Z',face)+
      shape('M400 595Q291 497 143 540V125Q280 94 400 184Z',paper,13)+
      repeat(5,i=>line(`M192 ${218+i*57}q70 -6 149 26`,i?muted:side,i?14:24)))+
    shape('M484 141Q521 122 578 120V348L531 314L484 356Z',accent,13)+
    line('M505 162v93',glow,11);
}

function recruitment() {
  return shadow(390,695,260)+
    move(331,331,line('M136 144L344 352',ink,69)+
      move(270,278,panel(-56,-139,112,278,accent,46)+line('M-20 -101v177',glow,13),-45)+
      dot(0,0,255,ink)+dot(0,0,230,side)+dot(0,0,202,ink)+dot(0,0,190,face)+
      dot(-20,-26,157,paper)+shape('M-134 104Q-113 32 0 32Q113 32 134 104Q0 235 -134 104Z',accent)+
      dot(0,-54,81,ink)+dot(0,-54,65,paper)+
      line('M-205 -55Q-184 -136 -108 -182',muted,12));
}

function trophy() {
  return shadow(400,688,205)+pair(
    shape('M231 193H93Q93 400 285 416L275 357Q153 341 152 246H233Z',accent))+
    shape('M354 425H446Q416 564 520 574V625H280V574Q384 564 354 425Z',accent)+
    shape('M210 136H590C590 336 551 472 400 472C249 472 210 336 210 136Z',accent,19)+
    line('M254 191Q256 303 307 371',glow,24)+panel(174,94,452,73,accent,28)+line('M215 122H571',glow,10)+
    fill('M400 214L428 271L491 281L445 325L456 389L400 358L344 389L355 325L309 281L372 271Z',ink)+
    panel(211,570,378,104,side,20)+panel(179,647,442,50,muted,17)+rect(295,599,210,38,face,8);
}

function suitcase() {
  return shadow(405,691,222)+pair(panel(224,594,83,115,side,34)+rect(292,91,39,191,ink)+rect(303,91,17,191,muted))+
    panel(256,59,288,66,side,30)+panel(151,221,498,446,side,74)+panel(151,221,433,446,accent,70)+
    line('M192 344V302Q192 261 231 261H500',glow,14)+
    repeat(4,i=>move(228+92*i,299,rect(0,0,30,291,ink,15)+rect(7,0,23,282,glow,12)))+
    move(581,413,line('M0 -70Q-6 -196 63 -161Q88 -143 0 -70',ink,15)+
      shape('M-66 -32L-22 -81H22L66 -32V105H-66Z',paper,13)+dot(0,-36,12,ink)+
      line('M-32 12H32M-32 46H6',side,13),23);
}

function airplane() {
  const wings='M0 -326C-44 -326 -55 -252 -55 -160V-100L-315 51V117L-50 61L-36 211L-123 277V318L0 293L123 318V277L36 211L50 61L315 117V51L55 -100V-160C55 -252 44 -326 0 -326Z';
  return shadow(409,678,240)+move(433,372,
    move(0,21,shape(wings,side,18))+shape(wings,paper,18)+
    fill('M0 -310Q46 -290 46 -165L42 45L27 205L0 243Z',face)+
    fill('M-45 -78L-306 72V104L-45 48ZM45 -78L306 72V104L45 48Z',accent)+
    line('M-29 -198Q0 -221 29 -198',ink,21)+
    line('M0 184V270',ink,21)+
    fill('M-112 282L-28 220V290L-112 305ZM112 282L28 220V290L112 305Z',accent),37,.97);
}

function passport() {
  const globe=dot(0,0,112,accent)+dot(0,0,97,side)+
    line('M-105 0H105M0 -105C-69 -58 -69 58 0 105C69 58 69 -58 0 -105Z',accent,13);
  return shadow(426,689,242)+move(466,369,panel(-134,-269,268,538,paper,30)+
    rect(-119,-252,238,98,accent,16)+repeat(15,i=>rect(13+i*6,-117,i%3?3:5,122,ink)),21)+
    move(362,407,panel(-211,-269,422,544,face,38)+panel(-211,-283,413,533,side,35)+
      rect(-171,-271,16,504,ink)+move(19,-26,globe)+line('M-69 147H107',accent,18)+
      line('M-68 -194H104',muted,11)+line('M-127 -164V-228H-63',muted,9),-10);
}

function map() {
  return shadow(411,661,286)+shape('M82 292L284 202L498 294L700 210V579L498 675L284 588L82 681Z',paper,19)+
    fill('M284 214L498 305V664L284 578Z',face)+
    line('M284 214V578M498 304V663',side,11)+
    line('M129 547L258 414L382 534L502 495L654 389',muted,36)+
    line('M136 366L213 461M627 561L577 451',muted,23)+
    shape('M432 473C353 381 276 288 276 218A156 148 0 0 1 588 218C588 288 511 381 432 473Z',accent,19)+
    dot(432,223,73,ink)+dot(432,223,56,paper)+line('M319 197Q326 147 384 120',glow,15);
}

function reception() {
  return shadow(400,652,300)+move(400,313,rays([-66,-39,0,39,66],181,67))+
    panel(369,205,62,131,muted,18)+panel(293,183,214,77,accent,34)+
    shape('M138 571Q138 315 400 315Q662 315 662 571Z',accent,19)+
    fill('M440 328Q647 359 652 566H525Q591 435 440 328Z',glow)+
    line('M196 507Q215 416 308 381',paper,26)+
    panel(100,540,600,81,face,25)+panel(75,594,650,75,side,25)+rect(140,617,491,14,muted,7);
}

function home() {
  return shadow(402,682,302)+panel(491,133,101,193,muted,12)+
    shape('M147 363L400 150L653 363V659H147Z',paper,20)+
    fill('M470 231L640 345V650H534V373Z',face)+
    shape('M67 365L400 82L733 365L682 427L400 187L118 427Z',side,18)+
    line('M100 363L400 109L691 357',muted,12)+
    dot(400,337,69,ink)+dot(400,337,53,accent)+line('M400 275V393M346 337H454',ink,12)+
    panel(231,439,158,230,accent,12)+dot(350,557,13,ink)+panel(432,439,132,135,face,10)+
    line('M498 449V561',ink,12)+line('M100 669H700',ink,28);
}

function lounge() {
  return shadow(401,684,297)+line('M598 183V663',side,29)+line('M596 183V663',muted,11)+panel(490,633,215,53,muted,21)+
    line('M654 239v96',muted,11)+dot(654,340,17,side)+dot(597,244,48,glow)+
    shape('M520 92H668L722 254H467Z',accent)+fill('M537 107H581L567 242H494Z',glow)+
    line('M196 570L175 678M482 570L504 678',ink,43)+line('M196 570L175 675M482 570L504 675',side,21)+
    panel(129,236,414,344,side,101)+panel(164,267,344,288,face,76)+
    panel(114,454,445,174,side,42)+panel(158,454,363,108,accent,44)+
    panel(78,385,137,216,side,65)+panel(463,385,137,216,side,65)+
    dot(147,451,44,muted)+dot(532,451,44,muted)+line('M203 353Q207 311 252 311',paper,18);
}

function plant() {
  const leaf=(x,y,a,c,s=1)=>move(x,y,
    shape('M0 0C-133 -37 -93 -192 0 -247C93 -192 133 -37 0 0Z',c)+
    line('M0 0V-155',ink,13)+line('M-7 -106l-32 -36M5 -63l33 -37',ink,9),a,s);
  return shadow(401,688,190)+line('M399 514Q429 388 373 229M401 444L294 378M407 406L514 304',side,25)+
    leaf(383,301,-12,accent,.93)+leaf(466,354,54,side,1.02)+leaf(332,407,-54,face,1.06)+
    shape('M222 475H578L535 665Q531 689 502 689H298Q273 689 265 665Z',side,19)+
    fill('M242 515H483L457 680H294Q276 680 273 645Z',muted)+
    panel(191,438,418,108,accent,26)+line('M223 469H540',glow,12);
}

function laundry() {
  return shadow(400,688,243)+panel(147,86,516,613,side,42)+panel(139,76,487,601,face,36)+
    rect(155,93,454,120,paper,19)+line('M154 222H611',ink,17)+panel(185,122,169,61,muted,12,10)+
    dot(531,149,46,ink)+dot(531,149,32,accent)+line('M531 149l9 -23',ink,10)+dot(422,149,13,ink)+
    dot(381,439,188,ink)+dot(381,439,171,paper)+dot(381,439,146,ink)+dot(381,439,123,side)+
    fill('M260 456Q320 391 382 454Q451 511 500 455A121 121 0 0 1 260 456Z',accent)+
    line('M306 394Q318 359 361 348',paper,16)+dot(439,406,16,face)+dot(413,363,10,face)+
    panel(548,382,43,120,muted,17,10);
}

function alarm() {
  return shadow(395,691,236)+pair(
    line('M250 555L172 685M229 234L169 145',ink,37)+line('M250 555L172 685M229 234L169 145',side,18)+
    move(195,159,shape('M-122 45C-120 -127 120 -127 122 45Z',accent,18)+
      line('M-77 3Q-56 -40 9 -47',glow,14),-39))+
    line('M400 172V110M356 106H444',side,29)+dot(400,404,268,ink)+
    dot(400,394,245,side)+dot(400,394,217,ink)+dot(400,394,199,paper)+
    repeat(12,i=>move(400,394,line('M0 -170v19',muted,16),30*i))+
    line('M305 322L400 394L507 287',ink,29)+line('M400 394l58 87',accent,15)+
    dot(400,394,33,ink)+dot(400,394,18,accent);
}

function coffee() {
  return shadow(381,662,294)+repeat(3,i=>move(258+i*98,249,line('M0 0C47 -60 -45 -71 0 -147',i===1?side:muted,23),0,i===1?1.22:.86))+
    dot(383,617,305,ink,65)+dot(383,607,290,face,53)+dot(383,609,216,muted,30)+
    line('M501 393C744 255 752 534 511 546',ink,77)+
    line('M501 393C744 255 752 534 511 546',accent,44)+
    shape('M134 341Q135 618 357 618Q579 618 579 341Z',accent,20)+
    line('M193 414Q207 498 276 537',glow,24)+dot(357,342,232,ink,70)+
    dot(357,342,211,paper,53)+dot(357,352,186,side,38)+dot(357,361,163,ink,28);
}

function bicycle() {
  const wheel=x=>move(x,493,dot(0,0,163,ink)+dot(0,0,138,face)+dot(0,0,122,paper)+
    repeat(10,i=>move(0,0,line('M0 -120V0',muted,7),i*36))+dot(0,0,31,ink));
  const frame='M227 493L322 304H538L402 493H227L322 304L402 493M538 304L580 493';
  return shadow(400,656,291)+wheel(227)+wheel(580)+
    line('M580 493L505 209Q492 169 532 169H609M402 493L287 215M241 214H337',ink,33)+
    line('M289 217L323 304M241 214H337M538 304L505 209Q492 169 532 169H609',muted,18)+
    line(frame,ink,45)+line(frame,accent,23)+line('M563 170H615',side,29)+
    dot(402,493,46,ink)+dot(402,493,26,face)+line('M402 493l40 66h33',ink,17);
}

function umbrella() {
  return shadow(405,699,178)+move(407,369,
    line('M0 -291V247C0 353 -147 354 -147 257',ink,43)+line('M0 -50V224',muted,15)+line('M0 186V247C0 353 -147 354 -147 257',accent,23)+
    shape('M-318 33C-283 -348 283 -348 318 33Q240 -51 160 33Q0 -49 -160 33Q-240 -51 -318 33Z',accent,20)+
    shape('M-160 33Q-139 -191 0 -253Q139 -191 160 33Q0 -49 -160 33Z',paper,16)+
    line('M-250 -85Q-209 -164 -140 -181',glow,21),-12);
}

function lunch() {
  const rice=dot(0,0,31,ink)+dot(0,0,23,paper)+dot(0,0,12,accent);
  return shadow(401,659,274)+move(400,391,
    panel(-294,-199,588,463,side,67)+panel(-294,-230,588,451,accent,62)+
    panel(-254,-190,291,371,paper,42,13)+panel(55,-190,199,177,face,33,13)+panel(55,7,199,174,face,33,13)+
    repeat(3,i=>move(-181+i*75,106,rice))+
    fill('M-166 38Q-250 -24 -183 -108Q-98 -161 -62 -94Q26 -68 -9 -5Q-44 62 -166 38Z',face)+
    dot(-108,-49,65,accent)+dot(-128,-69,19,glow)+
    repeat(3,i=>move(114+i*40,-80-i*15,line('M0 0l15 -34',side,53)+line('M0 0l15 -34',muted,29)))+
    repeat(3,i=>dot(119+36*i,79+(i%2)*34,34,i%2?side:ink)),-10);
}

function gift() {
  return shadow(400,679,273)+pair(
    shape('M401 258C379 107 222 32 186 155Q160 268 401 258Z',accent,18)+
    shape('M359 234Q246 115 229 174Q216 222 359 234Z',glow,12))+
    panel(129,302,542,375,side,35,18)+rect(148,325,426,332,muted,14)+
    panel(88,248,624,137,face,27,17)+rect(110,270,489,51,paper,13)+
    panel(338,248,124,429,accent,15)+rect(367,272,23,372,glow,9)+
    dot(400,241,64,ink)+dot(400,241,48,accent)+dot(387,226,15,glow);
}

export const entries=[
  ['life-meeting','팀 회의',/(?:팀|임원|정기|주간|기획|전략)\s*회의|회의실|\b(?:team meetings?|boardroom|staff meetings?)\b/i,meeting],
  ['life-partnership','업무 협약',/업무\s*(?:협약|제휴)|전략적?\s*제휴|파트너십|(?:^|\s)악수|\b(?:business partnerships?|handshakes?|strategic alliances?)\b/i,partnership],
  ['life-collaboration','팀 협업',/팀\s*(?:협업|워크)|부서\s*간\s*협업|퍼즐\s*조각|\b(?:team collaboration|teamwork|puzzle pieces?)\b/i,collaboration],
  ['life-brainstorming','아이디어 발상',/아이디어\s*(?:발상|도출|회의)|브레인스토밍|(?:^|\s)전구(?!역)|\b(?:brainstorming|light bulbs?|ideation)\b/i,brainstorming],
  ['life-announcement','사내 공지',/사내\s*(?:공지|방송)|확성기|\b(?:company announcements?|megaphones?)\b/i,announcement],
  ['life-approval','문서 결재',/문서\s*(?:결재|승인)|결재\s*(?:도장|절차)|직인\s*날인|\b(?:approval stamps?|document approvals?|rubber stamps?)\b/i,approval],
  ['life-contract','계약서 서명',/계약서\s*(?:서명|작성)|계약\s*체결|\b(?:contract signing|signing a contract|signed contracts?)\b/i,contract],
  ['life-tasks','업무 체크리스트',/업무\s*(?:체크리스트|목록)|할\s*일\s*목록|\b(?:task checklists?|to[- ]do lists?)\b/i,tasks],
  ['life-calendar','일정 관리',/일정\s*(?:관리|조율|계획)|월간\s*일정|달력|\b(?:calendars?|schedule management)\b/i,calendar],
  ['life-briefcase','서류 가방',/서류\s*가방|업무용\s*가방|\bbriefcases?\b/i,briefcase],
  ['life-lecture','직무 교육',/(?:직무|사내|직원|신입사원)\s*교육|강의실|\b(?:staff training|employee training|classroom lectures?)\b/i,lecture],
  ['life-graduation','졸업식',/졸업식|학사모|학위\s*수여|\b(?:graduation|graduation caps?|diplomas?)\b/i,graduation],
  ['life-book','독서 활동',/독서\s*(?:활동|모임|교육)|펼친\s*책|\b(?:open books?|book clubs?|reading books?)\b/i,book],
  ['life-recruitment','인재 채용',/(?:인재|신입|직원|경력)\s*채용|인재\s*발굴|\b(?:recruitment|talent acquisition|candidate search)\b/i,recruitment],
  ['life-trophy','우승 트로피',/우승\s*(?:트로피|컵)|시상식|\b(?:troph(?:y|ies)|awards? ceremon(?:y|ies))\b/i,trophy],
  ['life-suitcase','여행 가방',/여행\s*(?:가방|짐)|출장\s*준비|\b(?:suitcases?|travel luggage)\b/i,suitcase],
  ['life-airplane','항공 여행',/항공\s*여행|비행기|국제선\s*탑승|\b(?:airplanes?|air travel|passenger aircraft)\b/i,airplane],
  ['life-passport','여권 발급',/여권\s*(?:발급|갱신|검사)|해외\s*여행\s*여권|\bpassports?\b/i,passport],
  ['life-map','여행 지도',/(?:여행|관광|안내)\s*지도|\b(?:tourist maps?|travel maps?|folded maps?)\b/i,map],
  ['life-reception','호텔 프런트',/호텔\s*(?:프런트|프론트|체크인)|호출\s*벨|\b(?:hotel reception|service bells?|hotel check[- ]in)\b/i,reception],
  ['life-home','단독 주택',/(?:단독|전원)\s*주택|\b(?:detached houses?|single[- ]family homes?)\b/i,home],
  ['life-lounge','거실 안락의자',/안락의자|거실\s*인테리어|\b(?:armchairs?|living rooms?)\b/i,lounge],
  ['life-plant','실내 화분',/실내\s*(?:화분|식물)|반려\s*식물|\b(?:houseplants?|potted plants?)\b/i,plant],
  ['life-laundry','드럼 세탁기',/(?:^|\s|드럼)세탁기|빨래하기|\b(?:washing machines?|doing laundry)\b/i,laundry],
  ['life-alarm','알람 시계',/알람\s*시계|기상\s*알람|\balarm clocks?\b/i,alarm],
  ['life-coffee','커피 한 잔',/커피\s*(?:한\s*잔|잔|타임|브레이크)|\b(?:coffee breaks?|coffee cups?|cups? of coffee)\b/i,coffee],
  ['life-bicycle','자전거 출퇴근',/자전거|\b(?:bicycles?|bike commuting|cycling to work)\b/i,bicycle],
  ['life-umbrella','비 오는 날의 우산',/(?:^|\s)우산(?!형)|\bumbrellas?\b/i,umbrella],
  ['life-lunch','점심 도시락',/도시락|\b(?:lunch ?box(?:es)?|packed lunch(?:es)?)\b/i,lunch],
  ['life-gift','선물 상자',/선물\s*(?:상자|포장)|\b(?:gift boxes|gift box|wrapped gifts?)\b/i,gift]
];
