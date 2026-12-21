import {entries as finance} from './art-finance.mjs';
import {entries as hardware} from './art-hardware.mjs';
import {entries as network} from './art-network.mjs';
import {entries as operations} from './art-operations.mjs';
import {entries as development} from './art-development.mjs';
import {entries as everyday} from './art-everyday.mjs';
import {paletteFor} from './design-selector.mjs';
import {infrastructure} from './art-infrastructure.mjs';
import {payments} from './art-payments.mjs';
import {systems} from './art-systems.mjs';
import {digest} from './preflight-kit.mjs';

// Match the subject of the headline. Specific phrases outrank general nouns.
// Captions and body text can mention unrelated technologies.
const base = [
  ['fraud','이상 거래 탐지',/이상\s*거래|부정\s*결제|\b(?:fraud|fds)\b/i],
  ['fingerprint','지문 인증',/지문\s*(?:인식|인증)|생체\s*인증|\b(?:fingerprints?|biometrics?)\b/i],
  ['key','암호 키',/암호(?:화)?\s*키|(?:^|[\s·/])키\s*(?:교체|관리|회전)|\b(?:kms|key rotation|encryption keys?)\b/i],
  ['vault','금고',/금고(?!형)|비밀\s*저장소|\bvaults?\b/i],
  ['identity','본인 확인',/본인\s*(?:확인|인증)|신원\s*인증|전자\s*신분증|\b(?:identity (?:verification|check|card)|digital identity|kyc)\b/i],
  ['lock','접근 제어',/접근\s*제어|데이터\s*보안|암호화|인증\s*보안|\b(?:access control|encryption|authentication)\b/i],
  ['wallet','전자 지갑',/(?:디지털|전자|모바일)\s*지갑|\bwallets?\b/i],
  ['terminal','결제 단말기',/결제\s*단말|카드\s*리더|\b(?:pos terminal|card reader|payment terminal)s?\b/i],
  ['transfer','송금',/송금|계좌\s*이체|\b(?:remittances?|(?:bank|money|wire) transfers?)\b/i],
  ['receipt','영수증',/영수증|\breceipts?\b/i],
  ['settlement','정산',/(?:^|\s)(?:가맹점\s*)?정산|\bsettlements?\b/i],
  ['currency','환전',/환전|외환|환율|\b(?:currency exchange|forex|exchange rates?)\b/i],
  ['savings','저축',/저축|정기\s*예금|적금|\b(?:savings accounts?|bank deposits?|term deposits?)\b/i],
  ['investment','주식 투자',/(?:^|[\s·/]|국내|해외|미국)주식(?!회사)|증권|투자\s*포트폴리오|\b(?:stock market|equities|investment portfolio)\b/i],
  ['insurance','보험',/보험(?:료|금|사|의|상품|\s|$)|\binsurance\b/i],
  ['payment','간편 결제',/(?:^|[\s·/]|간편|모바일|온라인|카드|해외|정기|오프라인)결제(?!일)|\bpayments?\b/i],
  ['balancing','부하 분산',/부하\s*분산|로드\s*밸런|\b(?:gslb|load balanc\w*)\b/i],
  ['dns','도메인 이름 해석',/도메인\s*이름|\b(?:powerdns|dns|name resolution)\b/i],
  ['fiber','광케이블',/광\s*(?:케이블|통신|섬유)|\b(?:optical fib(?:er|re)|fib(?:er|re) optic)\b/i],
  ['firewall','방화벽',/방화벽|\b(?:firewalls?|waf)\b/i],
  ['gateway','게이트웨이',/게이트웨이|\b(?:gateways?|rgw)\b/i],
  ['switch','네트워크 스위치',/(?:네트워크|이더넷|랙)\s*스위치|\b(?:network|ethernet|tor) switch(?:es)?\b/i],
  ['rack','서버 랙',/서버\s*랙|랙\s*(?:서버|배치)|\b(?:rack servers?|server racks?)\b/i],
  ['datacenter','데이터 센터',/데이터\s*센터|전산실|\b(?:idc|data ?centers?)\b/i],
  ['drive','하드 디스크',/하드\s*디스크|디스크\s*교체|\b(?:hdd|hard drives?|hard disks?)\b/i],
  ['disk','블록 스토리지',/(?:^|[\s·/])디스크|블록\s*스토리지|\b(?:disks?|block storage|storage volumes?)\b/i],
  ['backup','백업',/백업|\bbackups?\b/i],
  ['cache','캐시 서버',/캐시\s*(?:서버|저장|계층|구조|무효화)|\b(?:redis|memcached|cache|caching)\b/i],
  ['database','데이터베이스',/데이터베이스|관계형\s*저장소|\b(?:databases?|dbms|postgres(?:ql)?|mysql|rdbms)\b/i],
  ['container','컨테이너',/컨테이너(?!\s*(?:물류|운송|선박|화물|부두))|도커|\b(?:docker|containers?(?! (?:ship|freight|port)))\b/i],
  ['cluster','클러스터',/클러스터|쿠버네티스|오브젝트\s*스토리지|\b(?:k8s|kubernetes|ceph|clusters?|object storage)\b/i],
  ['cloud','클라우드',/클라우드|\bcloud\b/i],
  ['agent','AI 에이전트',/(?:AI|인공지능|자율)\s*에이전트|\b(?:AI agents?|agentic AI)\b/i],
  ['speech','음성 인식',/음성\s*(?:인식|전사)|회의\s*녹음|\b(?:speech (?:to text|recognition)|transcription|asr)\b/i],
  ['embeddings','벡터 임베딩',/임베딩|벡터\s*검색|\b(?:embeddings?|vector search)\b/i],
  ['neural','신경망',/신경망|딥러닝|언어\s*모델|\b(?:neural networks?|deep learning|llms?|language models?)\b/i],
  ['robot','로봇',/로봇|\brobot(?:s|ics)?\b/i],
  ['gpu','그래픽 처리 장치',/그래픽\s*처리\s*장치|\b(?:gpus?|cuda)\b/i],
  ['recovery','재해 복구',/재해\s*복구|복구\s*훈련|\bdisaster recovery\b/i],
  ['audit','감사 로그',/감사\s*(?:로그|이력|기록)|보안\s*감사|\baudit(?:s|ing)?\b/i],
  ['alerting','장애 알림',/장애\s*알림|경보\s*시스템|\balerts?\b|\balerting\b/i],
  ['pipeline','데이터 파이프라인',/(?:데이터|처리|수집|배포|학습|로그|CI\/CD)\s*파이프라인|\b(?:(?:data|processing|deployment|ci\/cd) pipelines?|etl)\b/i],
  ['streaming','스트리밍',/스트리밍|이벤트\s*스트림|\b(?:streaming|kafka)\b/i],
  ['search','검색 엔진',/검색\s*(?:엔진|서비스)|\b(?:opensearch|elasticsearch|search engine)\b/i],
  ['logs','로그 수집',/(?:^|[\s·/])로그\s*(?:분석|전송|수집|처리)|\b(?:logging|log (?:collection|processing))\b/i],
  ['monitoring','모니터링',/모니터링|관측\s*가능성|\b(?:monitoring|observability|prometheus)\b/i],
  ['deployment','서비스 배포',/(?:서비스|앱|코드|애플리케이션|컨테이너|자동|서버|소프트웨어|모델)\s*배포|\b(?:deployments?|rollout|CI\/CD)\b/i],
  ['automation','자동화',/자동화|\bautomation\b/i]
];

const auth = new Set(['fingerprint','key','identity','lock']);
export const categories = [
  ['금융·결제', [...finance,...base.slice(0,16).filter(([id])=>!auth.has(id))]],
  ['서버·스토리지', [...hardware,...base.slice(22,32)]],
  ['네트워크·보안', [...network,...base.filter(([id])=>auth.has(id)),...base.slice(16,22)]],
  ['관측·장애 대응', [...operations,...base.slice(38,46)]],
  ['AI·자동화·개발', [...development,...base.slice(32,38),...base.slice(46)]],
  ['업무·생활', everyday]
];
export const topics = categories.flatMap(([,rows])=>rows);
const catalog = new Map(topics.map(row=>[row[0],row]));
const norm = text => text.normalize('NFC').toLowerCase().replace(/\s+/gu,'');
const names = new Map(topics.map(([id,name])=>[norm(name),id]));

export function vectorKey(title,context='') {
  title=title.normalize('NFC').replace(/비결제|non[- ]payment/gi,' ');
  // The exact label always works, including English case and Korean spacing.
  let key=names.get(norm(title));
  if (!key) {
    let longest=0;
    for(const [id,,pattern] of topics) {
      const hit=pattern.exec(title);
      if (!hit) continue;
      // A task on a specific device is more useful than a longer site name.
      if (id==='hw-server-return' || id==='hw-disk-replacement') return id;
      const length=norm(hit[0]).length;
      if (length>longest) { key=id; longest=length; }
    }
  }
  if (key==='fin-market-loss' && /(?:하락|급락|손실|폭락)(?:이|은|도)?\s*없|\b(?:no|without|zero) (?:investment |stock |market )?(?:loss(?:es)?|crash|decline)\b/i.test(title)) return;
  if (key==='ops-latency' && /지연(?:이|은|도)?\s*없|\b(?:no|without) (?:request )?(?:latency|delays?)\b/i.test(title)) return;
  if (key==='ops-threshold' && /(?:초과|돌파|경보)(?:가|는|도)?\s*없|\b(?:no|zero|without) threshold\b/i.test(title)) return;
  if (key==='net-packet-loss' && /(?:손실|유실|드롭)(?:이|은|도)?\s*없|\b(?:no|zero|without) (?:dropped )?packets?\b/i.test(title)) return;
  if (key==='investment' && /손실|하락|하향|손해|급락|폭락|수익률|\b(?:loss(?:es)?|crash|decline|plunge|drop|decrease|negative)\b/i.test(title+' '+context)) return;
  return key;
}

const palettes = {
  navy: ['#102746','#38557a','#ffdd12','#ffed95','#8498b4'],
  yellow: ['#17191c','#494b54','#ffb800','#fff28c','#9b926d'],
  charcoal: ['#17191c','#505561','#ffdd12','#fff29b','#9398a6']
};
export function vectorArt(key,theme) {
  const body=catalog.get(key)?.[3]?.()??infrastructure(key)??payments(key)??systems(key);
  if (!body) throw Error('Unknown vector subject.');
  const [INK,SIDE,ACCENT,GLOW,MUTED]=palettes[paletteFor(theme)];
  const colors={INK,SIDE,ACCENT,GLOW,MUTED,FACE:'#e1e9f3',PAPER:'#ffffff'};
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="1280" viewBox="0 0 800 800">'+
    body.replace(/\b(INK|SIDE|ACCENT|GLOW|MUTED|FACE|PAPER)\b/g,token=>colors[token])+'</svg>';
  return {src:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),width:1280,height:1280,sha256:digest(svg),vector:key};
}
