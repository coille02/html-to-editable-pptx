// Advisory review of visible copy on a single slide. Pass one entry per logical
// text block, not one per line of a wrapped label. Exclude notes and hidden text.
const quoted = /`[^`]*`|"[^"]*"|'[^']*'|“[^”]*”|‘[^’]*’|「[^」]*」|『[^』]*』|«[^»]*»/gu;
const bullet = /^\s*(?:[•▪●◆▶✓✔→]|[-–—*](?=\s)|\d{1,3}[.)](?=\s))\s*/u;
const greeting = /^(?:(?:경청|참석|참여|시청)해\s*주셔서\s*)?(?:감사합니다|감사드립니다|고맙습니다|안녕하세요|반갑습니다|수고하셨습니다)[.!。！]*$/u;
const command = /^(?:[$#>]\s|[\w.-]+@\S+[$#]\s|(?:sudo|curl|git|kubectl|docker|npm|node|python3?|echo|printf)\s+[-./\w"'`])/iu;

// Match familiar predicates at clause boundaries. A bare 다 would also flag
// nouns such as 캐나다 and comparisons such as 기준보다.
const ending = /(?:[가-힣]니다|세요|십시오|합시다|봅시다|[한된본준는낸든린핀킨친춘간진긴인운른힌]다|[했됐였었았]다|[있없놓높낮크작같쉽]다|이다|아니다|다르다|필요하다|가능하다|어렵다|여부다|별도다)(?=\s*(?:[.。!！]|$|\([^()]*\)\s*$))/u;

function visibleText(text) {
  return text.normalize('NFKC').replace(/[\u200B\u00AD\uFEFF]/gu, '')
    .replace(bullet, '').replace(/\s+/gu, ' ').trim();
}

function checkEnding(text) {
  const prose = text.replace(quoted, ' ').trim();
  if (ending.test(prose)) return 'copy.sentence';
  // A decimal, abbreviation, English word, URL or unit should not trigger this.
  if (/[가-힣][.。]$/u.test(prose) && !/\.\.|\d\s*[가-힣]{1,3}[.。]$/u.test(prose) &&
      (prose.match(/[가-힣]/gu) || []).length >= 4) return 'copy.period';
}

function comparisonKey(text) {
  // Keep figures, signs, bounds, units and conditions. Match simple variants of
  // the same phrase without guessing whether two statements are equivalent.
  return text.toLowerCase().replace(/[.!。！]+$/u, '')
    .replace(/(?:입니다|합니다|한다)$/u, '')
    .replace(/([가-힣]{2})(?:을|를|은|는|이|가|의)(?=\s)/gu, '$1')
    .replace(/[\s·,]/gu, '');
}

/** Return suggestions only. Never modify the supplied content or reject a slide. */
export function reviewKoreanSlide({ title = '', subtitle = '', body = [], labels = [] } = {}) {
  const findings = [];
  const seen = new Map();
  const review = (field, raw) => {
    if (typeof raw !== 'string') return;
    const text = visibleText(raw);
    if (!/[가-힣]/u.test(text) || greeting.test(text) || command.test(text)) return;
    if (!/[가-힣]/u.test(text.replace(quoted, ''))) return;

    const code = checkEnding(text);
    if (code) {
      const message = code === 'copy.period'
        ? '짧은 구절의 끝에 마침표가 필요한지 확인하세요.'
        : '화면에는 대상과 동작을 짧게 쓰고, 자세한 설명은 발표자 노트로 옮기는 방안을 검토하세요.';
      findings.push({ code, field, text: raw, message });
    }

    const key = comparisonKey(text);
    const syllables = (key.match(/[가-힣]/gu) || []).length;
    if (syllables < 4 || /[?？]$/u.test(text)) return;
    const previous = seen.get(key);
    if (!previous) {
      seen.set(key, field);
    } else {
      // Parallel tables and diagrams routinely share brief captions.
      const content = [previous, field].every(role => /^(body|labels)\[/.test(role));
      if (content && syllables < 6) return;
      if (previous.startsWith('labels[') && field.startsWith('labels[') && syllables < 8) return;
      findings.push({
        code: 'copy.duplicate', field, text: raw,
        message: `${previous}와 문구가 겹칩니다. 한 곳에만 두거나 새로운 근거를 추가하세요.`,
      });
    }
  };
  review('title', title);
  review('subtitle', subtitle);
  for (const [name, entries] of Object.entries({ body, labels })) {
    if (Array.isArray(entries)) entries.forEach((text, i) => review(`${name}[${i}]`, text));
  }
  return findings;
}
