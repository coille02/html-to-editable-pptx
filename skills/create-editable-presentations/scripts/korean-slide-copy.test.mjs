import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewKoreanSlide } from './korean-slide-copy.mjs';

const fields = (input, code) => reviewKoreanSlide(input)
  .filter(issue => issue.code === code).map(issue => issue.field);

test('report sentence endings across visible roles, including an embedded sentence', () => {
  const input = {
    title: '분기별 실적을 비교합니다',
    subtitle: '신청 목표는 2,000명입니다. 기간은 3개월',
    body: ['상담 예약을 확인해 주세요.', '행사 일정을 검토하십시오', '접수 완료'],
    labels: ['다음 달부터 적용됩니다', '신규 방문이 늘었습니다.'],
  };
  assert.deepEqual(fields(input, 'copy.sentence'),
    ['title', 'subtitle', 'body[0]', 'body[1]', 'labels[0]', 'labels[1]']);
  for (const issue of reviewKoreanSlide(input)) {
    assert.deepEqual(Object.keys(issue).sort(), ['code', 'field', 'message', 'text']);
    assert.ok(issue.message && issue.text);
  }
});

test('flag plain declaratives without requiring punctuation', () => {
  const body = ['결과를 확인한다', '오후에 갱신된다.', '변화를 살펴본다', '차이가 있다.',
    '비용은 별도다.', '오류를 찾는다', '계획을 세운다', '대응을 멈춘다.', '대상은 회원이다'];
  assert.deepEqual(fields({ body }, 'copy.sentence'), body.map((_, i) => `body[${i}]`));
});

test('ignore questions, greetings, quotes, commands, place names and short labels', () => {
  const body = [
    '참여율은 얼마나 개선됐나?', '누가 확인할까', '검토합니다?', '감사합니다.',
    '경청해 주셔서 감사합니다!', '안녕하세요', '“오늘 등록합니다.”', '「상담을 신청하세요」',
    '원문 인용 “지금 변경합니다.”', '로그의 `입력하세요` 메시지', '$ echo 상담을 요청합니다',
    '예약 증가', '지난달보다', '보다', '캐나다', '바다', '2026. 7. 10.', '운영 가이드 v1.2',
    '1.25%', '허용 범위 0.1%p', 'Server is ready.', '테스트 example.org', '노드 10대.',
  ];
  assert.deepEqual(reviewKoreanSlide({ body }), []);
  assert.deepEqual(reviewKoreanSlide({ body: ['“수락”을 선택합니다.'] })[0].code, 'copy.sentence');
});

test('separate stray terminal periods from sentences', () => {
  const input = { title: '신청자 수 비교.', body: ['운영 기간 연장。', '담당자를 지정합니다.'] };
  assert.deepEqual(fields(input, 'copy.period'), ['title', 'body[0]']);
  assert.deepEqual(fields(input, 'copy.sentence'), ['body[1]']);
});

test('compare normalized slide copy across roles, including list items', () => {
  const data = {
    title: '서비스 점검 일정',
    subtitle: '서비스\n점검일정.',
    body: ['• 예약 요청 처리', '예약 요청을 처리합니다.', '정기 점검 계획 수립', '2. 정기 점검 계획 수립'],
    labels: ['서비스\u200b점검 일정', '요청 수'],
  };
  const original = structuredClone(data);
  assert.deepEqual(fields(data, 'copy.duplicate'), ['subtitle', 'body[1]', 'body[3]', 'labels[0]']);
  assert.deepEqual(data, original);
});

test('do not conflate new evidence, direction, units, bounds or repeated numeric cells', () => {
  const data = {
    title: '분기별 비용 변화',
    subtitle: '분기별 비용 변화 1.3% 감소',
    body: ['승인 후 수동 실행', '승인 후 자동 실행', '예상 비용 +5%', '예상 비용 -5%',
      '제안 금액 1.1억 원', '제안 금액 11억 원', '응답률 목표 5% 이상', '응답률 목표 5% 이하',
      '증가 폭 5%', '증가 폭 5%p', '처리 건수 3건', '처리 건수 4건'],
    labels: ['10%', '10%', '5개월', '5개월', '주간 합계', '주간 합계', '요청 건수', '요청 건수'],
  };
  assert.deepEqual(reviewKoreanSlide(data), []);
});

test('distinguish parallel captions from longer explanations', () => {
  const title = '회원 가입';
  const body = ['회원 가입', '초기 비용', '초기 비용', '신청 누락 항목 점검', '신청 누락 항목 점검'];
  assert.deepEqual(fields({ title, body }, 'copy.duplicate'), ['body[0]', 'body[4]']);
});

test('one slide per call, ignoring non-visible and empty content', () => {
  assert.deepEqual(reviewKoreanSlide(), []);
  assert.deepEqual(reviewKoreanSlide({ notes: '변경합니다.', body: [null, 3, '', ' '] }), []);
  const slide = { title: '운영 시간 변경' };
  assert.deepEqual(reviewKoreanSlide(slide), []);
  assert.deepEqual(reviewKoreanSlide(slide), []);
});

test('short timeline labels can repeat in the table, explanations still get checked', () => {
  const body = ['현장 적용', '시범 구간별 이용량 점검'];
  const labels = ['현장 적용', '시범 구간별 이용량 점검'];
  assert.deepEqual(fields({body, labels}, 'copy.duplicate'), ['labels[1]']);
  assert.deepEqual(fields({body: labels, labels: body}, 'copy.duplicate'), ['labels[1]']);
});
