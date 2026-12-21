import {rect,dot,fill,line,group,move,repeat,shadow,ink,side,accent,glow,muted,face,paper} from './art-parts.mjs';

const plate=(d,c,w=10)=>fill(d,c)+line(d,ink,w);
const rail=(d,c,w)=>line(d,ink,w+18)+line(d,c,w);
const rim=(x,y,r,w,c)=>dot(x,y,r,c)+dot(x,y,r-w,ink);
const panel=(x,y,w,h,r,c)=>rect(x,y,w,h+10,ink,r)+rect(x+9,y+9,w-18,h-18,c,r-7);
const stud=(x,y,r,c=accent)=>dot(x,y+6,r+8,ink)+dot(x,y,r,c)+dot(x-r*.25,y-r*.37,r*.32,paper,r*.17);

function wireless(){
  const antenna=x=>move(x,475,rect(-28,-319,56,344,ink,27)+rect(-18,-309,36,276,side,18)+
    rect(-12,-290,8,229,muted,4)+rect(-35,-68,70,110,ink,17)+rect(-29,-58,58,20,muted,8),x<400?-10:10);
  return shadow(400,667,297,31)+antenna(177)+antenna(623)+
    plate('M73 521L167 403Q178 390 198 390H602Q622 390 633 403L727 521Z',muted)+
    fill('M108 507L181 416Q190 406 210 406H590Q609 406 619 416L692 507Z',face)+
    repeat(4,i=>line(`M${207+13*i} ${479-i*14}h${386-26*i}`,muted,6))+
    panel(67,501,666,144,43,side)+rect(89,523,622,99,ink,27)+
    repeat(4,i=>dot(147+62*i,571,15,i===2?muted:accent))+repeat(6,i=>rect(494+30*i,548,12,47,side,6))+
    rail('M208 183Q400 21 592 183',face,33)+rail('M274 256Q400 150 526 256',accent,34)+
    rail('M335 322Q400 267 465 322',accent,33)+stud(400,380,33);
}

function tower(){
  const waves=repeat(3,i=>{
    const r=107+i*83;
    return rail(`M${400-r*.73} ${257-r*.69}A${r} ${r} 0 0 0 ${400-r*.73} ${257+r*.69}`,i===2?face:accent,23);
  });
  return shadow(400,693,234)+move(0,7,waves)+group('translate(800 7) scale(-1 1)',waves)+
    rail('M259 665L489 497H315L539 665M315 497L453 388H351L489 497',muted,19)+
    rail('M249 671L400 234L551 671',face,35)+line('M349 394H451M309 504H491',ink,16)+
    panel(160,637,480,54,18,side)+rect(201,644,398,12,muted,6)+
    dot(400,258,76,ink)+dot(400,251,62,accent)+dot(382,228,24,glow,16)+dot(376,222,11,paper);
}

function satellite(){
  const wing=panel(86,-83,234,166,17,side)+repeat(4,i=>repeat(3,j=>
    rect(105+52*i,-66+46*j,46,40,ink,4)+rect(108+52*i,-63+46*j,40,22,muted,2)));
  return move(389,337,rail('M-119 0H119',muted,54)+wing+group('scale(-1 1)',wing)+
    rect(-76,-188,152,336,ink,46)+rect(-66,-169,132,302,muted,27)+
    rect(-51,-168,65,297,face,23)+rect(-34,-165,19,291,paper,8)+
    repeat(2,i=>rect(-78,-98+156*i,156,43,ink,7)+rect(-70,-91+156*i,140,27,accent,6))+
    dot(0,-158,73,ink,32)+dot(0,-161,59,face,21)+dot(0,-161,37,side,12)+
    plate('M-148 183Q0 -27 148 183Q0 276 -148 183Z',muted)+
    dot(0,185,156,ink,54)+dot(0,185,144,face,43)+dot(0,180,120,side,30)+
    line('M-78 185L0 276L78 185M0 185V273',ink,15)+stud(0,265,30)+
    rail('M-81 305Q0 368 81 305',accent,16)+rail('M-123 359Q0 460 123 359',face,18),-37,.95);
}

function ethernet(){
  return shadow(418,676,237)+move(421,365,
    rail('M0 110V250Q0 359 -109 359H-154',accent,86)+line('M-20 215V261Q-20 334 -109 334H-149',glow,18)+
    plate('M-155 -54V-254H-105V-309H105V-254H155V-54Z',face)+
    rect(-104,-282,208,118,ink,9)+repeat(8,i=>rect(-94+24*i,-267,16,95,accent,3)+rect(-91+24*i,-256,7,59,glow,3))+
    rect(-132,-146,264,63,muted,10)+repeat(6,i=>rect(-111+39*i,-135,25,47,side,4))+
    plate('M-163 -74H163V30L99 137H-99L-163 30Z',side)+
    fill('M-148 -59H38L21 120H-88L-148 24Z',muted)+
    repeat(4,i=>rect(-109+i*6,100+i*31,218-i*12,28,ink,13)+rect(-95+i*6,103+i*31,147-i*9,13,side,6))+
    panel(-83,-110,166,170,24,accent)+rect(-56,-85,112,88,glow,12)+line('M-49 25H49',ink,12),31,.93);
}

function routing(){
  return shadow(405,675,206)+dot(402,654,171,ink,34)+dot(402,640,168,side,30)+dot(402,634,106,muted,17)+
    panel(367,68,66,566,27,muted)+rect(384,86,13,522,face,6)+
    move(388,215,plate('M-214 -72H142V-112L306 0L142 112V72H-214Z',accent)+
      line('M-191 -53H154L162 -75L259 -9',glow,11)+
      line('M-129 0H-42L-8 -33H95M-42 0L-8 33H43',ink,12)+
      dot(-129,0,19,ink)+dot(95,-33,17,ink)+dot(43,33,17,ink)+dot(167,0,12,ink),-6)+
    move(376,454,plate('M243 -71H-123V-109L-299 0L-123 109V71H243Z',side)+
      line('M226 -54H-137L-141 -76L-259 0',muted,11)+line('M158 0H57L21 31H-89',face,12)+
      dot(158,0,18,face)+dot(-89,31,18,accent)+dot(-143,0,12,ink),5);
}

function mesh(){
  const points=Array.from({length:6},(_,i)=>[Math.round(400+289*Math.sin(i*Math.PI/3)),Math.round(397-268*Math.cos(i*Math.PI/3))]);
  const loop='M'+points.map(p=>p.join(' ')).join('L')+'Z';
  const center=points.map(([x,y])=>`M400 397L${x} ${y}`).join('');
  const node=(x,y,r,c)=>dot(x,y+16,r,ink,r*.85)+dot(x,y-6,r,ink,r*.72)+
    dot(x,y-6,r-9,c,r*.72-9)+dot(x,y-6,r*.59,paper,r*.4)+dot(x,y-6,r*.42,side,r*.28);
  return shadow(400,684,184,30)+rail(loop,face,21)+rail(center,accent,20)+
    points.map(([x,y])=>node(x,y,71,muted)).join('')+node(400,397,104,accent);
}

function vpn(){
  const arch='M89 619V367A231 231 0 0 1 551 367V619Z';
  return shadow(400,641,314,34)+
    plate('M320 136H489A231 231 0 0 1 720 367V552L551 619V367Z',side)+
    fill('M336 144H490Q598 144 670 242H487Z',muted)+
    line('M557 568L699 513M566 465L698 426',muted,12)+
    plate(arch,face)+fill('M152 620V368A168 168 0 0 1 488 368V620Z',ink)+
    line('M183 531V375A138 138 0 0 1 459 375V531',side,17)+
    plate('M243 485L379 485L509 648H102Z',side)+
    repeat(3,i=>line(`M${311-i*4} ${503+i*50}l-2 21`,paper,12))+
    rail('M279 351V318A42 42 0 0 1 363 318V351',paper,20)+
    panel(233,342,176,120,23,accent)+dot(321,392,19,ink)+rect(311,392,20,40,ink,7)+
    plate('M421 517H603V464L741 568L603 671V617H463Z',accent)+line('M459 535H620V507L693 563',glow,12);
}

function bandwidth(){
  return shadow(400,646,265,33)+
    fill('M80 415A320 300 0 0 1 720 415V586Q720 652 654 652H146Q80 652 80 586Z',ink)+
    fill('M96 418A304 288 0 0 1 704 418V569Q704 626 647 626H153Q96 626 96 569Z',muted)+
    fill('M119 418A281 267 0 0 1 681 418V560Q681 603 638 603H162Q119 603 119 560Z',face)+
    fill('M161 486V435A239 239 0 0 1 639 435V486Z',ink)+
    repeat(11,i=>move(400,435,rect(-19,-221,38,60,i>6?accent:paper,8),-80+16*i))+
    plate('M347 457L572 287L411 520Z',accent)+dot(396,475,64,ink)+stud(396,466,39,muted)+
    repeat(5,i=>rect(232+i*69,562,60,18,i===4?muted:side,6));
}

const packet=(x,y,s,c=accent)=>move(x,y,
  plate('M-91 -50L0 -97L91 -50V51L0 99L-91 51Z',c)+
  fill('M-83 -48L0 -90L83 -48L0 -6Z',c===accent?glow:paper)+
  fill('M0 0L86 -45V48L0 92Z',side)+line('M-88 -49L0 0L88 -49M0 0V92',ink,9),0,s);

function packetLoss(){
  return shadow(421,659,230)+rail('M84 346H718',muted,17)+
    line('M645 274L718 346L645 418',ink,31)+line('M645 274L718 346L645 418',muted,13)+
    packet(173,346,1.13,face)+packet(536,346,.99,face)+
    line('M314 214L418 318M418 214L314 318',ink,43)+line('M314 214L418 318M418 214L314 318',accent,23)+
    line('M332 384V445M394 392V415M468 432V471',muted,14)+move(398,559,packet(0,0,1.01),19);
}

function failover(){
  const link='M134 470V331Q134 225 243 225H551Q665 225 665 331V470';
  return shadow(394,645,228)+rail(link,accent,42)+line('M126 336Q126 215 244 215H488',glow,9)+
    plate('M594 353H736L665 444Z',accent)+rail('M129 500H296M505 500H665',muted,42)+
    plate('M279 442H335V558H279Z',face)+plate('M521 442H465V558H521Z',face)+
    line('M382 407L400 451L368 497L410 536L389 589',ink,28)+
    line('M382 407L400 451L368 497L410 536L389 589',accent,13)+
    [134,665].map(x=>panel(x-75,436,150,147,26,side)+rect(x-52,460,104,63,ink,10)+
      repeat(3,i=>dot(x-31+31*i,549,8,i?face:accent))+rect(x-41,473,82,37,muted,6)).join('');
}

function malware(){
  const legs=rail('M251 355H168L110 265M220 434H84M253 534H160L111 640',muted,27)+
    rail('M356 191Q348 117 268 104',face,18)+stud(259,102,27);
  return shadow(410,693,225)+legs+group('translate(800 0) scale(-1 1)',legs)+
    dot(400,288,146,ink)+dot(400,283,128,side)+
    fill('M305 227L373 252Q352 315 305 267Z M495 227L427 252Q448 315 495 267Z',glow)+
    rect(195,307,410,377,ink,185)+
    repeat(2,i=>group(i?'translate(800 0) scale(-1 1)':'',
      plate('M392 309H292Q193 306 193 434Q193 638 392 674Z',accent,13)+
      line('M222 433Q222 338 297 338H358',glow,16)+dot(289,423,36,ink)+dot(327,530,28,ink)));
}

function phishing(){
  const hook='M503 187V352A113 113 0 1 1 277 352V327';
  return shadow(363,704,245,28)+line('M503 71V140',ink,27)+line('M503 71V140',muted,11)+
    move(355,498,panel(-247,-161,494,314,29,face)+
      fill('M-235 133L-37 -17Q0 -43 37 -17L235 133Z',muted)+
      line('M-234 127L-30 -25H30L234 127',side,11)+
      plate('M-237 -125Q-236 -151 -209 -151H209Q236 -151 237 -125L30 48Q0 72 -30 48Z',paper)+
      dot(-99,-93,41,ink)+dot(-99,-93,30,muted),15)+
    rail(hook,accent,38)+line('M494 230V353Q487 428 429 440',glow,9)+
    plate('M254 383L283 258L354 359L305 347L300 389Z',accent)+
    dot(503,164,67,ink)+rim(503,164,55,27,accent)+dot(503,164,17,face)+
    line('M601 266L664 220M619 330H706M607 390L668 435',muted,17);
}

function ddos(){
  const arrow=plate('M-127 -24H14V-60L113 0L14 60V24H-127Z',muted)+line('M-100 -9H18',face,9);
  const crest='M510 91Q604 157 717 166V353Q717 575 510 695Q303 575 303 353V166Q416 157 510 91Z';
  return shadow(503,700,198)+move(213,191,arrow,27,.95)+move(185,370,arrow,0,.89)+move(213,551,arrow,-27,.95)+
    plate(crest,muted,13)+move(510,365,move(-510,-365,fill(crest,ink)),0,.91)+
    move(510,365,move(-510,-365,fill(crest,accent)),0,.8)+
    fill('M510 158Q574 207 660 216V351Q660 512 510 607Z',glow)+
    dot(510,363,114,ink)+dot(510,363,80,face)+line('M447 300L573 426',ink,34);
}

function mfa(){
  return shadow(390,700,270)+panel(121,66,347,626,60,side)+
    rect(145,84,299,587,ink,44)+rect(155,98,279,562,face,36)+
    rect(228,90,134,38,ink,17)+rect(245,103,67,9,muted,5)+dot(334,107,7,side)+
    rect(235,625,119,12,ink,6)+
    repeat(3,j=>repeat(3,i=>dot(216+i*78,436+j*65,23,muted)))+
    plate('M269 176H659Q704 176 704 220V310Q704 357 659 357H431L343 413V357H269Q225 357 225 314V220Q225 176 269 176Z',accent)+
    line('M247 233V222Q247 198 272 198H606',glow,10)+
    repeat(6,i=>dot(297+62*i+(i>2?25:0),268,21,ink))+
    dot(560,551,117,ink)+dot(560,544,100,paper)+dot(560,544,85,side)+
    line('M508 544L545 581L614 504',accent,30);
}

function certificate(){
  return shadow(397,672,269)+move(386,376,
    panel(-252,-273,502,547,26,face)+rect(-222,-244,442,486,paper,14)+
    line('M-197 -162V-219H-143M197 -162V-219H143M-197 162V219H-143',muted,11)+
    rect(-120,-173,240,40,side,11)+rect(-166,-71,332,17,muted,8)+
    rect(-166,-25,332,17,muted,8)+rect(-166,21,201,17,muted,8)+
    line('M-154 155Q-83 49 -94 145Q-99 182 -44 128L-33 147H-11',side,12),-7)+
    move(570,512,plate('M-75 66L-113 209L-50 178L-11 220L26 67Z',side)+
      plate('M76 65L123 194L59 171L24 219L-12 68Z',muted)+
      repeat(12,i=>move(0,0,rect(-47,-122,94,244,ink,16),15*i))+
      repeat(12,i=>move(0,0,rect(-41,-111,82,222,accent,12),15*i))+
      dot(0,0,90,ink)+dot(0,0,79,glow)+line('M-42 -4L-12 29L45 -33',ink,21),-8,.93);
}

function iris(){
  const corner='M-302 -125V-201Q-302 -256 -247 -256H-163';
  return move(400,399,repeat(4,i=>group(`scale(${i%2?1:-1} ${i<2?1:-1})`,rail(corner,muted,22)))+
    plate('M-327 0Q0 -402 327 0Q0 402 -327 0Z',face,16)+
    fill('M-290 -2Q0 -346 290 -2Q0 295 -290 -2Z',paper)+
    dot(0,0,176,ink)+dot(0,-5,155,side)+
    repeat(28,i=>move(0,-5,line(`M0 -139V-${i%2?102:91}`,i%2?muted:accent,12),i*360/28))+
    dot(0,-5,82,ink)+dot(-34,-43,28,paper)+dot(24,27,12,face)+
    rail('M-205 201H205',accent,17)+dot(-202,201,17,glow));
}

function roles(){
  const person=(x,y,s,c)=>move(x,y,
    panel(-96,-108,192,206,36,c)+dot(0,-39,42,ink)+
    fill('M-64 56Q-60 -2 0 4Q60 -2 64 56Q0 78 -64 56Z',ink)+
    dot(-6,-46,30,side)+fill('M-52 50Q-45 12 0 15Q33 15 47 40Z',side),0,s);
  return shadow(396,688,301)+rail('M400 285V456M157 456V381H643V456',muted,23)+
    person(400,215,1.11,accent)+
    plate('M337 137L320 77L363 98L400 58L437 98L480 77L463 137Z',accent)+line('M350 120H450',glow,9)+
    [157,400,643].map((x,i)=>person(x,542,.98,face)+
      repeat(3,j=>rect(x-61+j*43,660,36,20,j<=i?side:muted,6))).join('');
}

function password(){
  const star=repeat(3,i=>move(0,0,line('M0 -29V29',ink,16),i*60));
  return shadow(389,663,255)+move(380,397,
    panel(-312,-182,624,364,50,muted)+rect(-294,-164,588,310,paper,33)+
    repeat(3,i=>dot(-252+38*i,-117,11,i===0?accent:side))+
    line('M-280 -79H280',muted,8)+panel(-250,-37,500,128,22,glow)+
    repeat(5,i=>move(-185+i*73,28,star))+line('M181 -11V65',ink,10),-8)+
    move(546,476,plate('M-36 -70L161 64L69 84L124 186L61 218L8 117L-55 183Z',side,13)+
      fill('M-21 -40L115 57L34 62L-39 145Z',accent),-8);
}

function redaction(){
  return shadow(402,680,255)+move(395,388,
    panel(-221,-299,453,584,21,muted)+rect(-199,-279,410,539,paper,9)+
    rect(-162,-239,124,136,face,11)+dot(-100,-194,33,muted)+
    fill('M-153 -115Q-101 -206 -47 -115Z',side)+
    repeat(3,i=>rect(-12,-229+50*i,180-i*12,17,muted,8))+
    repeat(5,i=>rect(-164,-54+i*61,326-(i%2)*72,20,muted,7))+
    rect(-154,-208,110,32,ink,3)+rect(-164,-65,194,44,ink,5)+
    rect(-70,57,226,44,ink,5)+rect(-164,179,157,44,ink,5),-6)+
    move(564,419,plate('M-47 -221H47V150L26 212H-26L-47 150Z',accent)+
      rect(-32,-201,17,319,glow,5)+rect(-49,-229,98,69,ink,11)+rect(-37,-219,74,20,side,6)+
      rect(-52,117,104,39,ink,7)+fill('M-25 203H25V240L-25 257Z',ink),37);
}

function intrusion(){
  return shadow(397,688,234)+dot(399,401,316,ink)+dot(399,387,308,muted)+
    move(399,387,dot(0,0,285,ink)+repeat(3,i=>rim(0,0,258-82*i,7,side))+
      repeat(8,i=>move(0,0,line('M0 -257V-34',side,7)+line('M0 -275V-254',face,9),45*i))+
      fill('M0 0V-255A255 255 0 0 1 232 -106Z',side)+
      fill('M0 0L132 -218A255 255 0 0 1 232 -106Z',muted)+
      line('M0 0L233 -108',accent,15)+stud(0,0,25)+
      dot(-123,-76,17,paper)+dot(-71,161,13,paper)+dot(132,108,17,face)+
      dot(167,-101,58,ink)+rim(167,-101,47,10,accent)+dot(167,-101,21,glow));
}

export const entries=[
  ['net-wireless','무선 공유기',/무선\s*(?:공유기|라우터|랜|액세스\s*포인트)|와이파이|\b(?:wi[- ]?fi|wireless (?:routers?|access points?)|wlan)\b/i,wireless],
  ['net-tower','이동통신 기지국',/이동\s*통신\s*기지국|통신\s*철탑|(?:5G|LTE)\s*기지국|\b(?:cell(?:ular)? towers?|(?:5g|lte) base stations?)\b/i,tower],
  ['net-satellite','위성 통신',/위성\s*(?:통신|인터넷|망)|통신\s*위성|\bsatellite (?:networks?|communications?|internet|links?)\b/i,satellite],
  ['net-ethernet','이더넷 케이블',/(?:이더넷|랜|UTP)\s*(?:케이블|커넥터)|랜선(?!\s*(?:여행|투어|모임|집들이|친구))|\b(?:rj[- ]?45|ethernet cables?|lan cables?)\b/i,ethernet],
  ['net-routing','네트워크 라우팅',/(?:네트워크|패킷|IP)\s*라우팅|라우팅\s*(?:테이블|경로|프로토콜)|\b(?:bgp|ospf|(?:network|packet|ip) routing|routing (?:tables?|protocols?))\b/i,routing],
  ['net-mesh','메시 네트워크',/(?:메시|메쉬)\s*(?:네트워크|망)|네트워크\s*토폴로지|\b(?:mesh networks?|mesh topology|network topology)\b/i,mesh],
  ['net-vpn','가상 사설망',/가상\s*사설\s*(?:망|네트워크)|보안\s*터널|\b(?:vpn|virtual private networks?|secure tunnels?)\b/i,vpn],
  ['net-bandwidth','네트워크 대역폭',/(?:네트워크|회선|통신)\s*대역폭|(?:인터넷|회선)\s*속도|\b(?:network bandwidth|internet speed|bandwidth tests?|speed tests?)\b/i,bandwidth],
  ['net-packet-loss','패킷 손실',/패킷\s*(?:손실|유실|드롭)|\b(?:packet (?:loss|drops?)|dropped packets?)\b/i,packetLoss],
  ['net-failover','회선 이중화',/(?:회선|망|네트워크)\s*이중화|우회\s*회선|\b(?:network|link|wan) (?:failover|redundancy)\b/i,failover],
  ['net-malware','악성 코드',/악성\s*(?:코드|소프트웨어|프로그램)|멀웨어|컴퓨터\s*바이러스|\b(?:malware|computer virus(?:es)?|malicious code)\b/i,malware],
  ['net-phishing','피싱 메일',/피싱\s*(?:이?메일|공격)|스피어\s*피싱|\b(?:spear[- ]?)?phishing\b/i,phishing],
  ['net-ddos','디도스 방어',/디도스|분산\s*서비스\s*거부|\b(?:ddos|distributed denial of service)\b/i,ddos],
  ['net-mfa','다중 인증',/(?:다중(?:\s*요소)?|다요소|다단계|이중|2단계|2차)\s*인증|일회용\s*비밀번호|\b(?:mfa|2fa|otp|one[- ]time pass(?:word|code)s?|multi[- ]?factor authentication|two[- ](?:factor authentication|step verification))\b/i,mfa],
  ['net-certificate','디지털 인증서',/(?:전자|디지털|공동|보안|TLS|SSL)\s*인증서|인증서\s*(?:발급|갱신|만료)|\b(?:digital|tls|ssl|x\.509) certificates?\b/i,certificate],
  ['net-iris','홍채 인식',/홍채\s*(?:인식|인증|스캔)|\biris (?:recognition|scans?|scanning|authentication)\b/i,iris],
  ['net-roles','역할 기반 권한 관리',/역할\s*기반\s*(?:권한|접근)|사용자\s*권한|권한\s*(?:부여|분리|위임)|\b(?:rbac|role[- ]based access|user permissions?)\b/i,roles],
  ['net-password','비밀번호 입력',/비밀\s*번호\s*(?:입력|관리|정책|변경|재설정)|패스워드\s*(?:입력|관리|정책)|\bpassword (?:entry|fields?|managers?|management|polic(?:y|ies)|resets?)\b/i,password],
  ['net-redaction','개인정보 마스킹',/(?:개인\s*정보|민감\s*정보|데이터)\s*(?:마스킹|비식별)|\b(?:data masking|(?:pii|document|data) redaction)\b/i,redaction],
  ['net-intrusion','침입 탐지',/침입\s*(?:탐지|감지)|네트워크\s*위협\s*탐지|\b(?:intrusion detection|network threat detection)\b/i,intrusion]
];
