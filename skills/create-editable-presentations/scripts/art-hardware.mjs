import {rect,dot,fill,line,group,move,repeat,shadow,ink,side,muted,face,paper,accent,glow} from './art-parts.mjs';

const shape=(d,color,width=12,edge=ink)=>fill(d,color)+line(d,edge,width);
const panel=(x,y,w,h,color,r=18,b=12)=>rect(x-b,y-b,w+2*b,h+2*b,ink,r+b)+rect(x,y,w,h,color,r);
const ring=(x,y,r,color,width)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const slits=(x,y,n,gap,h,color,w=9)=>repeat(n,i=>rect(x+i*gap,y,w,h,color,w/2));
const bolts=(x,y,w,h)=>repeat(4,i=>dot(x+i%2*w,y+Math.floor(i/2)*h,9,ink)+dot(x+i%2*w,y+Math.floor(i/2)*h,4,muted));
const arrows=(d)=>line(d,ink,48)+line(d,accent,26);
const rotor=(x,y,r)=>move(x,y,dot(0,0,100,ink)+dot(0,0,89,side)+
  repeat(7,i=>group(`rotate(${i*360/7})`,shape('M-10 -14Q-65 -46 -19 -79Q5 -89 27 -75Q-9 -53 8 -19Z',i===0?glow:face,4)))+
  dot(0,0,27,ink)+dot(0,0,17,accent),0,r/100);

// Front face with a receding top and right edge.
function casework(x,y,w,h,d,color=side) {
  return move(x,y,shape(`M0 0l${d} ${-d*.65}h${w}v${h}l${-d} ${d*.65}Z`,ink)+
    fill(`M0 0l${d} ${-d*.65}h${w}L${w} 0Z`,muted)+
    fill(`M${w} 0l${d} ${-d*.65}v${h}l${-d} ${d*.65}Z`,side)+
    panel(0,0,w,h,color,6,8)+rect(5,3,w-10,7,color===face?paper:muted,3));
}
function unit(x,y,w,h,color=face) {
  return move(x,y,panel(0,0,w,h,color,8,7)+rect(12,13,w-24,h-26,ink,7)+
    rect(22,22,12,h-44,accent,5)+slits(49,22,Math.floor((w-124)/15),15,h-44,side,8)+
    dot(w-55,h/2,8,muted)+dot(w-30,h/2,8,accent));
}
function diskReplacement() {
  return shadow(397,691,290)+casework(84,243,503,290,120,muted)+
    repeat(2,i=>repeat(2,j=>unit(105+236*j,266+83*i,222,73)))+unit(105,432,222,74)+
    rect(334,426,240,89,ink,6)+shape('M353 441H557L704 570V653H478L353 500Z',side)+
    fill('M365 449H551L681 565H492Z',face)+fill('M405 464H535L622 544H493Z',muted)+
    unit(480,574,221,78,accent)+arrows('M278 639H115L168 586M115 639L168 692M408 130H574L522 78M574 130L522 182');
}
function serverReturn() {
  return shadow(397,697,284)+shape('M114 371L395 249L684 371V585L396 706L114 585Z',muted)+
    shape('M115 369L68 303L348 187L397 251Z',face)+shape('M397 251L462 187L734 305L684 369Z',face)+
    casework(191,259,341,224,77,side)+repeat(3,i=>unit(204,270+72*i,315,64))+
    shape('M114 369L395 466V706L114 585Z',face)+shape('M395 466L684 369V585L395 706Z',muted)+
    shape('M114 369L395 466L339 548L64 440Z',paper)+shape('M395 466L684 369L734 439L462 547Z',face)+
    group('matrix(1 .4 0 1 151 511)',slits(6,0,9,14,57,ink,8))+
    arrows('M554 181Q554 119 463 119H247L291 76M247 119L291 162');
}
function bladeServer() {
  const sled=(x,y,c)=>panel(x,y,70,334,c,6,6)+rect(x+9,y+13,52,212,ink,6)+
    repeat(9,j=>rect(x+18,y+27+21*j,33,10,side,4))+dot(x+35,y+210,9,accent)+
    rect(x+14,y+247,42,67,ink,8)+rect(x+20,y+245,30,52,muted,5);
  return shadow(409,661,321)+casework(91,247,492,388,145,side)+
    slits(260,182,15,22,40,side,11)+repeat(6,i=>sled(104+i*79,274,face))+
    shape('M420 273L287 375V715L490 606V273Z',ink)+
    shape('M287 375L420 273H490L357 375Z',glow)+
    shape('M357 375L490 273V606L357 710Z',muted)+
    group('matrix(1 -.76 0 1 372 379)',rect(0,0,102,285,side,4)+repeat(4,i=>rect(13,11+i*68,76,57,ink,6)))+
    sled(287,375,accent);
}
function maintenance() {
  const wrench='M-39 -118A106 106 0 0 1 -63 -303L-64 -208L0 -173L64 -208L62 -303A106 106 0 0 1 39 -118L52 215A52 52 0 0 1 -52 215Z';
  return shadow(364,654,270)+casework(94,252,443,366,104)+repeat(3,i=>unit(111,279+109*i,406,94))+
    move(492,411,shape(wrench,accent,17)+line('M-10 -89L-17 146',glow,17)+dot(0,212,26,ink)+dot(0,212,13,face),32);
}
function physicalServer() {
  return shadow(388,684,246)+casework(169,199,287,484,174,side)+
    group('matrix(1 -.65 0 1 457 200)',rect(14,13,144,451,ink,6)+slits(37,304,6,18,116,side,10))+
    panel(190,221,245,435,ink,12,4)+repeat(3,i=>unit(201,232+72*i,222,64,i?face:accent))+
    slits(215,477,8,17,149,side,10)+dot(384,514,29,side)+ring(384,514,17,accent,8)+
    rect(368,581,33,10,muted,3)+rect(368,609,33,10,muted,3);
}
function powerSupply() {
  return shadow(407,643,295)+casework(94,298,427,328,181,muted)+
    group('matrix(1 -.65 0 1 522 298)',slits(37,45,7,18,235,ink,10))+
    group('matrix(1 0 -.65 .42 276 197)',rect(0,0,235,182,face,8)+slits(17,18,12,17,99,muted,10)+rect(17,132,139,24,accent))+
    rotor(253,462,138)+ring(253,462,99,ink,8)+line('M161 370L345 554M161 554L345 370',ink,10)+
    panel(405,344,85,101,side,7,8)+rect(411,349,73,39,accent,4)+
    shape('M403 488L421 470H480L496 488V565H403Z',ink)+
    rect(419,509,10,34,face,2)+rect(469,509,10,34,face,2)+rect(444,481,10,31,face,2);
}
const bolt='M22 -90L-63 19H-12L-32 95L66 -21H13Z';
function ups() {
  return shadow(391,671,245)+casework(136,193,339,464,112,side)+
    rect(155,218,299,166,ink,13)+rect(202,253,202,56,face,8)+
    repeat(4,i=>rect(211+i*48,261,40,40,i===3?muted:accent,5))+dot(303,348,18,accent)+
    slits(173,417,13,20,199,ink,12)+panel(488,324,130,66,ink,15)+
    panel(391,369,324,272,face,36)+rect(405,430,296,197,accent,24)+move(548,498,fill(bolt,ink),0,1.11);
}
function pdu() {
  const socket=dot(0,0,49,ink)+dot(0,0,39,face)+dot(-16,0,8,ink)+dot(16,0,8,ink)+
    rect(-7,-39,14,12,muted,3)+rect(-7,27,14,12,muted,3);
  return shadow(376,707,219)+line('M204 568V594Q204 668 354 668H572Q679 668 679 554V476',ink,38)+
    line('M204 568V594Q204 668 354 668H572Q679 668 679 554V476',side,18)+
    move(345,363,panel(-96,-291,192,600,side,25)+panel(-96,-316,169,592,muted,18,8)+
      rect(-84,-304,145,569,side,12)+panel(-75,-291,127,73,accent,6,6)+rect(-49,-277,75,18,glow,5)+
      repeat(4,i=>move(-10,-147+i*113,socket)),33,.94)+
    move(663,443,rect(-37,-125,17,77,ink,8)+rect(19,-125,17,77,ink,8)+
      panel(-54,-63,108,104,accent,18,10)+rect(-29,44,58,27,ink,7)+rect(-39,-36,78,12,glow,5),-9);
}
function coolingFan() {
  return shadow(394,697,252)+move(404,396,panel(-268,-242,557,557,side,51)+
    panel(-282,-284,550,550,muted,52)+rect(-271,-273,528,528,face,47)+
    bolts(-231,-234,446,449)+rotor(-7,-9,238)+dot(-7,-9,51,accent)+dot(-7,-9,21,ink),-7);
}
function crac() {
  return shadow(364,688,252)+casework(118,180,352,498,108,face)+
    panel(148,212,291,132,side,8,8)+repeat(4,i=>rect(159,226+i*29,269,13,muted,5))+
    rect(155,369,99,39,ink,6)+rect(165,378,58,21,accent,2)+dot(411,389,11,ink)+
    repeat(6,i=>rect(152,458+i*30,280,14,side,7))+
    arrows('M333 305H625Q708 305 708 221Q708 165 649 165M334 379H662L713 379L672 339M713 379L672 419M503 459H612Q678 459 678 523Q678 585 619 585');
}
function liquidCooling() {
  return shadow(403,668,277)+line('M437 227Q712 227 701 347L680 527Q662 608 568 618',ink,39)+
    line('M437 227Q712 227 701 347L680 527Q662 608 568 618',accent,18)+
    casework(91,180,290,477,102,side)+rotor(237,301,113)+rotor(237,539,113)+
    line('M441 151H514Q579 151 579 230V383',ink,42)+line('M441 151H514Q579 151 579 230V383',muted,18)+
    move(552,515,panel(-144,-144,288,288,muted,43)+bolts(-117,-117,234,234)+dot(0,0,125,ink)+
      shape('M0 -99Q-74 -9 -74 24A74 74 0 1 0 74 24Q74 -16 0 -99Z',accent,7)+line('M-42 23Q-41 46 -19 59',glow,12));
}
function thermalSensor() {
  return shadow(416,686,230)+casework(116,263,309,350,67,muted)+
    panel(142,298,255,278,ink,5,6)+repeat(3,i=>unit(150,311+87*i,239,79))+
    panel(439,93,154,489,face,77,17)+dot(516,549,143,ink)+dot(516,549,126,face)+
    rect(478,144,76,423,ink,38)+dot(516,549,100,ink)+dot(516,549,85,accent)+rect(492,243,48,320,accent,24)+
    line('M466 552Q466 582 495 592',glow,14)+repeat(6,i=>rect(627,128+54*i,i%2?44:73,17,ink,8));
}
function generator() {
  return shadow(406,643,313)+casework(82,303,541,296,97,side)+
    shape('M155 263V221H185V156H261V221H320V263Z',ink)+rect(197,159,52,66,muted)+rect(165,133,117,37,ink,11)+
    panel(421,191,104,75,muted,12)+rect(410,164,128,45,ink,6)+
    panel(94,318,505,254,accent,6,7)+rect(113,335,197,218,ink,6)+slits(129,350,9,19,189,side,11)+
    panel(340,342,228,188,glow,6,6)+move(452,435,fill(bolt,ink),0,.84)+
    panel(72,588,568,53,muted,9,8)+rect(113,638,89,27,ink,6)+rect(508,638,89,27,ink,6);
}
function raisedFloor() {
  const slab=(x,y,c)=>move(x,y,shape('M-156 0L0 -77L156 0V30L0 107L-156 30Z',side,8)+
    shape('M-156 0L0 -77L156 0L0 77Z',c,8));
  return shadow(400,683,250)+shape('M71 435L400 276L729 435L400 609Z',muted)+
    repeat(2,i=>move(112+i*576,445,rect(-31,-8,62,17,ink,7)+rect(-13,-170,26,176,ink)+rect(-5,-149,10,133,face)))+
    slab(400,171,face)+slab(235,253,paper)+slab(565,253,face)+
    arrows('M400 413V294L355 339M400 294L445 339')+slab(400,553,accent)+
    group('matrix(1 .5 -1 .5 400 492)',slits(8,12,8,14,98,ink,7));
}

function opticalDisc() {
  return shadow(399,693,265)+dot(400,402,296,ink)+dot(400,389,293,ink)+dot(400,389,280,muted)+
    move(400,389,repeat(2,i=>group(`rotate(${i*180})`,
      fill('M0 0L-219 -158A270 270 0 0 1 86 -256Z',face)+
      fill('M0 0L-96 -253A270 270 0 0 1 -30 -268Z',paper)+
      fill('M0 0L156 -220A270 270 0 0 1 256 -85Z',accent)+
      fill('M0 0L199 -183A270 270 0 0 1 224 -151Z',glow)))+
      repeat(5,i=>ring(0,0,252-i*11,side,3))+dot(0,0,92,side)+dot(0,0,81,face)+dot(0,0,60,ink)+dot(0,0,43,paper));
}
function nvme() {
  return shadow(410,628,250)+move(403,394,
    panel(-319,-91,623,213,ink,19)+panel(-319,-117,623,213,side,14,9)+
    rect(303,-96,28,173,ink,4)+repeat(12,i=>rect(296,-89+i*13,29,9,accent,2))+
    dot(-281,-10,27,accent)+dot(-281,-10,15,ink)+repeat(3,i=>panel(-229+i*143,-84,122,149,ink,7,3)+
      rect(-222+i*143,-77,108,11,muted,5))+repeat(6,i=>rect(207,-84+i*27,61,16,i%2?face:accent,4)), -31);
}
function motherboard() {
  return shadow(405,690,257)+move(409,400,panel(-263,-280,533,575,ink,23)+
    panel(-275,-291,533,566,side,19)+bolts(-247,-265,478,505)+
    repeat(4,i=>line(`M${-166+i*21} -168V${7-i*12}L${-98+i*21} ${75-i*12}H146`,muted,6))+
    repeat(3,i=>panel(-296,-209+83*i,67,63,face,6,6))+
    panel(-186,-231,218,218,muted,11)+rect(-162,-207,170,170,ink,8)+rect(-142,-187,130,130,face,6)+
    repeat(4,i=>panel(80+39*i,-229,21,239,i===1||i===3?accent:face,4,7))+
    repeat(3,i=>panel(-209,107+51*i,298,26,i===1?muted:face,3,6))+
    dot(171,168,58,ink)+dot(171,168,47,face)+dot(171,168,37,muted),-5);
}
function raid() {
  return shadow(404,637,312)+casework(80,260,565,345,76,muted)+
    rect(97,281,530,250,ink,10)+repeat(5,i=>move(111+102*i,297,
      rect(0,0,95,219,i===3?accent:face,9)+rect(10,11,75,111,side,8)+
      slits(21,26,4,15,77,ink,9)+rect(12,143,71,59,ink,10)+rect(21,153,53,26,muted,6)))+
    rect(102,544,487,43,side,8)+repeat(5,i=>dot(127+32*i,565,10,i===3?accent:face))+
    dot(552,565,14,accent);
}
function tapeLibrary() {
  const tape=(x,y,c)=>panel(x,y,111,57,c,4,5)+rect(x+8,y+8,95,19,ink,4)+
    slits(x+11,y+35,8,8,13,side,4)+rect(x+84,y+35,16,13,ink);
  return shadow(400,687,240)+casework(158,171,415,500,92,side)+
    rect(172,193,387,450,ink,7)+repeat(3,i=>repeat(6,j=>tape(186+i*124,202+j*73,face)))+
    panel(346,163,49,523,muted,7,7)+rect(361,175,18,500,ink,7)+
    panel(305,324,134,136,side,10)+panel(330,346,88,89,accent,8)+
    line('M401 392H584V492',ink,63)+line('M401 392H584V492',accent,41)+
    line('M501 542V489H667V542',ink,29)+tape(527,511,accent);
}
const cube=(x,y,r,c=accent)=>move(x,y,shape('M0 -100L91 -51V52L0 101L-91 52V-51Z',c,11)+
  fill('M-84 -51L0 -94L84 -51L0 -8Z',c===accent?glow:paper)+
  fill('M6 4L85 -41V49L6 92Z',c===accent?accent:muted)+
  line('M-89 -51L0 -2L89 -51M0 -2V99',ink,10),0,r/100);
function ceph() {
  const node=(x,y)=>move(x,y,shadow(0,91,116,20)+casework(-109,-46,180,121,45,muted)+
    rect(-94,-28,151,85,ink,6)+slits(-80,-13,6,16,55,side,9)+dot(31,14,12,accent));
  return line('M400 162L190 560H610ZM400 162V405L190 560M400 405L610 560',side,28)+
    line('M400 162V405L190 560M400 405L610 560',accent,13)+node(400,159)+node(185,566)+node(615,566)+
    cube(400,385,111);
}
function osd() {
  return shadow(410,654,265)+move(339,383,panel(-206,-249,411,522,side,32)+panel(-206,-271,406,520,muted,34)+
    bolts(-177,-242,345,464)+dot(-4,-59,175,ink)+dot(-4,-59,157,face)+ring(-4,-59,115,muted,9)+
    dot(-4,-59,56,ink)+dot(-4,-59,38,muted)+dot(-4,-59,21,paper)+
    rect(-157,155,275,50,ink,4)+slits(-145,166,15,16,25,accent,10),-11)+cube(545,506,192);
}
function cephMonitor() {
  const node=(x,y)=>move(x,y,dot(0,0,58,ink)+dot(0,0,44,face)+dot(0,0,23,side));
  return shadow(400,665,242)+line('M400 134L143 580H657Z',side,23)+node(400,134)+node(143,580)+node(657,580)+
    shape('M90 387Q400 42 710 387Q400 732 90 387Z',face,18)+
    dot(400,387,145,ink)+dot(400,387,125,accent)+dot(400,387,80,ink)+dot(445,339,29,paper);
}
function objectStorage() {
  return shadow(400,693,221)+shape('M126 285H674L600 615Q400 757 200 615Z',muted,15)+
    fill('M148 301H578L527 646Q357 693 208 607Z',face)+
    dot(400,285,284,ink,112)+dot(400,279,267,paper,100)+dot(400,286,245,ink,83)+
    cube(286,248,108,face)+cube(475,181,118)+cube(520,301,85,face)+
    shape('M124 281Q405 463 676 281L668 340Q407 524 133 340Z',accent,12)+
    line('M145 378C-15 648 815 697 655 378',ink,21)+line('M145 378C-15 648 815 697 655 378',muted,9)+
    rect(313,561,176,51,ink,22)+rect(326,574,150,13,side,5);
}
function versioning() {
  return shadow(378,690,258)+repeat(3,i=>move(308+68*i,312+77*i,panel(-200,-217,385,422,i===2?paper:side,22)+
    rect(-170,-187,137,24,i===2?accent:muted,10)+rect(-170,-141,220,13,i===2?side:face,6)))+
    cube(430,498,125)+dot(592,540,139,ink)+dot(592,540,122,accent)+
    repeat(4,i=>move(592,540,rect(-6,-110,12,20,ink,5),i*90))+
    line('M592 475V540L640 575',ink,18)+dot(592,540,15,ink);
}
function erasureCoding() {
  const piece=(x,y,c)=>panel(x,y,81,102,c,6,8)+rect(x+10,y+11,61,12,c===accent?glow:muted,4);
  return shadow(400,679,290)+cube(400,190,115)+line('M400 310V409M127 498V409H672V498M236 498V409M345 498V409M454 498V409M563 498V409',side,18)+
    dot(400,406,34,ink)+dot(400,406,20,accent)+repeat(6,i=>piece(87+109*i,494,i>3?accent:face))+
    line('M88 627V646H495V627M523 627V646H713V627',side,11);
}
function replication() {
  return shadow(399,692,285)+arrows('M296 206Q132 206 132 410L83 360M132 410L181 360M503 206Q671 206 671 410L621 360M671 410L719 360')+
    cube(400,215,121)+cube(221,538,141,face)+cube(576,538,141,face)+line('M369 535H430',muted,18);
}
function fileStorage() {
  return shadow(396,662,280)+shape('M107 580V206Q107 180 138 180H308L386 254H609Q638 254 638 282V580Z',accent)+
    move(168,227,panel(0,0,326,369,muted,12,10),-12)+
    move(263,131,panel(0,0,330,433,paper,12,10)+rect(27,33,87,37,accent,6)+
      repeat(4,i=>rect(28,93+36*i,270-32*(i%2),16,muted,7)),7)+
    shape('M108 608L74 387Q69 353 99 353H306L361 398H688Q723 398 713 435L655 620Q649 641 624 641H142Q114 641 108 608Z',accent,15)+
    line('M105 397H276L332 441H665',glow,14)+rect(155,518,191,67,ink,11)+rect(168,532,165,39,face,5);
}
function utilization() {
  return shadow(405,658,270)+shape('M114 436A286 286 0 0 1 686 436Z',face,16)+
    line('M161 398A240 240 0 0 1 522 228',side,47)+line('M557 254Q622 310 638 398',accent,47)+
    shape('M362 416L586 288L419 454Z',ink)+dot(400,432,59,ink)+dot(400,432,37,accent)+
    unit(100,465,600,154,muted)+slits(157,499,10,31,86,accent,19);
}
function snapshot() {
  return shadow(390,689,286)+repeat(3,i=>move(369,296+126*i,
    shape('M-267 0L0 -135L267 0V32L0 164L-267 32Z',side,10)+
    shape('M-267 0L0 -135L267 0L0 135Z',i===0?accent:face,11)))+
    move(502,345,shape('M-193 -71H-97L-64 -127H64L94 -71H193V163H-193Z',ink,14)+
      rect(-179,-57,358,205,side,10)+dot(0,40,118,ink)+dot(0,40,96,face)+dot(0,40,75,ink)+
      dot(0,40,54,side)+dot(-23,15,21,paper)+rect(118,-38,42,25,accent,4));
}
function coldStorage() {
  const ray=line('M0 0V-180M-47 -129L0 -91L47 -129',ink,37)+line('M0 0V-180M-47 -129L0 -91L47 -129',accent,21);
  return shadow(404,678,279)+shape('M143 274H650V632H143Z',muted)+rect(158,292,400,323,face)+
    panel(104,195,586,122,side,12)+rect(117,208,551,31,muted,7)+
    panel(199,348,161,60,muted,8,7)+rect(219,364,121,28,ink,6)+
    move(541,491,repeat(6,i=>group(`rotate(${i*60})`,ray))+dot(0,0,38,ink)+dot(0,0,25,glow));
}

export const entries=[
  ['hw-disk-replacement','디스크 교체',/(?:디스크|드라이브|HDD|SSD)(?:를|을)?\s*(?:교체|핫\s*스왑)|(?:교체용|핫스왑)\s*(?:디스크|드라이브)|\b(?:(?:disk|drive|hdd|ssd) (?:replacement|swap|hot[- ]?swap)|(?:replac(?:e|ing)|hot[- ]?swap) (?:a |the )?(?:failed |faulty )?(?:disk|drive|hdd|ssd)s?)\b/i,diskReplacement],
  ['hw-server-return','서버 반납',/서버(?:\s*장비)?(?:를|의)?\s*(?:반납|회수|반출|폐기|철거)|(?:반납|회수|폐기)\s*(?:대상\s*)?서버|\b(?:servers? (?:returns?|decommission(?:ing)?|retirement)|(?:return(?:ing)?|decommission(?:ing)?) (?:the )?servers?)\b/i,serverReturn],
  ['hw-blade-server','블레이드 서버',/블레이드\s*(?:서버|섀시)|\bblade (?:servers?|chassis)\b/i,bladeServer],
  ['hw-server-maintenance','서버 정비',/(?:서버|하드웨어)\s*(?:정비|점검|유지\s*보수|수리)|\b(?:server|hardware) (?:maintenance|repairs?|inspection)\b/i,maintenance],
  ['hw-ups','무정전 전원 장치',/무정전\s*(?:전원|전력)|\buninterruptible power suppl(?:y|ies)\b|(?:^|[\s(/])UPS\b(?!\s*(?:ground|shipping|delivery))/i,ups],
  ['hw-power-supply','전원 공급 장치',/전원\s*공급\s*(?:장치|모듈)|파워\s*서플라이|\b(?:PSUs?|power suppl(?:y(?: units?)?|ies))\b/i,powerSupply],
  ['hw-pdu','전원 분배 장치',/전원\s*분배\s*(?:장치|기)|랙\s*전원|\b(?:PDUs?|power distribution units?)\b/i,pdu],
  ['hw-cooling-fan','서버 냉각 팬',/(?:서버|냉각|쿨링)\s*팬|\b(?:cooling|server|chassis) fans?\b/i,coolingFan],
  ['hw-room-cooling','전산실 항온항습기',/항온\s*항습기|(?:IDC|전산실|데이터\s*센터)\s*(?:공조|냉방)|\b(?:CRAC|CRAH|data ?center air conditioning)\b/i,crac],
  ['hw-liquid-cooling','액체 냉각',/(?:액체|액침|수랭|수냉)\s*(?:냉각|쿨링)|(?:서버|데이터\s*센터)\s*수[랭냉]|\b(?:liquid|immersion|water) cooling\b/i,liquidCooling],
  ['hw-temperature','서버 온도',/(?:서버|전산실|랙|IDC)\s*(?:온도|과열)|온도\s*센서|\b(?:(?:server|rack) (?:temperature|overheating)|temperature sensors?)\b/i,thermalSensor],
  ['hw-generator','비상 발전기',/(?:비상|예비|디젤)\s*(?:용\s*)?발전기|\b(?:emergency|backup|diesel|standby) generators?\b/i,generator],
  ['hw-raised-floor','전산실 이중 바닥',/이중\s*(?:바닥|마루)|액세스\s*플로어|\braised (?:access )?floors?\b/i,raisedFloor],
  ['hw-optical-disc','광디스크',/광\s*디스크|블루레이\s*디스크|\b(?:optical discs?|cd-rom|blu-ray discs?)\b/i,opticalDisc],
  ['hw-nvme','NVMe SSD',/솔리드\s*스테이트\s*드라이브|\b(?:NVMe|SSDs?|solid[- ]state drives?)\b/i,nvme],
  ['hw-motherboard','서버 메인보드',/메인\s*보드|마더\s*보드|\b(?:motherboards?|mainboards?|system boards?)\b/i,motherboard],
  ['hw-raid','RAID 디스크 배열',/디스크\s*배열|(?:^|\s)레이드\s*(?:구성|설정|컨트롤러)|\b(?:RAID(?:[- ]?\d+| arrays?| controllers?| storage|(?=\s*(?:구성|설정|복구|장애|디스크|$)))|disk arrays?)\b/i,raid],
  ['hw-tape-library','테이프 라이브러리',/테이프\s*(?:라이브러리|보관함|저장\s*장치)|\b(?:LTO|tape librar(?:y|ies))\b/i,tapeLibrary],
  ['hw-ceph-osd','Ceph OSD',/오브젝트\s*스토리지\s*데몬|\b(?:ceph[- ]?osds?|object storage daemons?|OSD\s*(?:노드|장애|교체|복구))(?![a-z])/i,osd],
  ['hw-ceph-monitor','Ceph 모니터 데몬',/(?:Ceph|세프)\s*모니터(?!링)|\bceph[- ]mon(?:itors?)?\b/i,cephMonitor],
  ['hw-object-versioning','객체 버전 관리',/(?:객체|오브젝트|버킷|S3)\s*버전\s*(?:관리|제어|닝)|\b(?:object|bucket|s3) versioning\b/i,versioning],
  ['hw-erasure-coding','이레이저 코딩',/이레이[저셔]\s*코딩|삭제\s*코딩|소거\s*부호|\berasure cod(?:ing|es?)\b/i,erasureCoding],
  ['hw-replication','데이터 복제',/(?:데이터|스토리지|객체|오브젝트|Ceph)\s*(?:복제|레플리케이션)|\b(?:data|storage|object|ceph) replication\b/i,replication],
  ['hw-file-storage','파일 스토리지',/파일\s*(?:스토리지|저장소)|\b(?:file storage|CephFS|network[- ]attached storage|NAS)\b/i,fileStorage],
  ['hw-storage-utilization','스토리지 사용률',/(?:스토리지|디스크|저장\s*공간)\s*(?:사용[률량]|용량|점유율|부족)|\b(?:storage|disk) (?:capacity|utili[zs]ation|usage|space)\b/i,utilization],
  ['hw-snapshot','스토리지 스냅샷',/(?:스토리지|볼륨|디스크|RBD|백업)\s*스냅샷|\b(?:storage|volume|disk|rbd) snapshots?\b/i,snapshot],
  ['hw-cold-storage','콜드 스토리지',/콜드\s*스토리지|저빈도\s*저장소|\b(?:cold storage|archive storage|S3 Glacier)\b/i,coldStorage],
  ['hw-object-storage','오브젝트 스토리지',/(?:오브젝트|객체)\s*(?:스토리지|저장소|저장\s*장치)|(?:S3|스토리지)\s*버킷|\b(?:object storage|object stores?|s3 buckets?)\b/i,objectStorage],
  ['hw-ceph','Ceph 스토리지',/세프\s*(?:스토리지|클러스터)|\bceph\b/i,ceph],
  ['hw-physical-server','물리 서버',/(?:물리|베어\s*메탈|타워형?|IDC|데이터\s*센터)\s*서버(?!리스)|\b(?:physical|bare[- ]metal|tower|IDC) servers?\b/i,physicalServer]
];
