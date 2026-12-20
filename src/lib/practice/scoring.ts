// 티켓팅 연습의 즉시 판정(빠름·보통·늦음)과 전체 도전 등급

export type Tone = 'good' | 'ok' | 'slow' | 'warn';
// 예매하기: 오픈 순간부터 날짜·회차를 고르고 예매하기를 누를 때까지(미리 고를 수 있는 예매처는 버튼만)
export function judgeBtn(ms: number, preselect: boolean): { tone: Tone; label: string } {
  const base = preselect ? 0 : 700;
  if (ms < base + 250) return { tone: 'good', label: '번개같아요' };
  if (ms < base + 600) return { tone: 'good', label: '빨라요' };
  if (ms < base + 1300) return { tone: 'ok', label: '보통이에요' };
  return { tone: 'slow', label: '늦었어요' };
}
export function judgeCaptcha(ms: number): { tone: Tone; label: string } {
  if (ms < 3000) return { tone: 'good', label: '번개같아요' };
  if (ms < 4500) return { tone: 'good', label: '빨라요' };
  if (ms < 7000) return { tone: 'ok', label: '보통이에요' };
  return { tone: 'slow', label: '늦었어요' };
}
export function judgeSecure(ms: number): { tone: Tone; label: string } {
  if (ms < 2500) return { tone: 'good', label: '번개같아요' };
  if (ms < 4500) return { tone: 'good', label: '빨라요' };
  if (ms < 8000) return { tone: 'ok', label: '보통이에요' };
  return { tone: 'slow', label: '늦었어요' };
}
// 전체 도전 점수 → 등급 이름
export function gradeFor(total: number) {
  if (total >= 9000) return '피켓팅 신';
  if (total >= 7500) return '티켓팅 고수';
  if (total >= 5500) return '티켓팅 중수';
  if (total >= 3000) return '티켓팅 초보';
  return '오늘은 손이 느렸어요';
}
