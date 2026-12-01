// 2026 직관 정산의 '직관 유형'과 도장. 고른 공연에서 셀 수 있는 것만으로 정한다.
export interface WrapPick { id: string; a: string; d: string; v: string; k: 'kr' | 'intl' | 'fest' }
export type Pose = 'watch' | 'wave' | 'cheer' | 'sleep' | 'search' | 'heart' | 'shock' | 'ticket';
export interface WrapFacts {
  picked: WrapPick[];
  total: number;
  venues: number;
  topVenue: [string, number] | null;
  busy: [number, number] | null; // [월, 횟수]
  intl: number;
  kr: number;
  fest: number;
}
export interface WrapType { name: string; line: string; pose: Pose }

// 위에서부터 먼저 맞는 것 하나. 비율은 날짜·구분을 아는 공연(목록에서 고른 것)만으로 계산한다.
export function typeOf(s: WrapFacts): WrapType {
  const known = s.picked.length;
  if (s.total <= 2) return { name: '한 방 직관러', line: '꼭 보고 싶은 공연만 골라 갔어요', pose: 'heart' };
  if (s.total >= 10) return { name: '직관이 본업', line: `올해만 ${s.total}번, 공연장이 두 번째 집이에요`, pose: 'cheer' };
  if (s.fest >= 2 && s.fest / known >= 0.4) return { name: '페스티벌 체질', line: `페스티벌만 ${s.fest}번 다녀왔어요`, pose: 'cheer' };
  if (s.topVenue && s.topVenue[1] >= 3) return { name: '단골 관객', line: `${s.topVenue[0]}에만 ${s.topVenue[1]}번 갔어요`, pose: 'sleep' };
  if (s.venues >= 5) return { name: '공연장 탐험가', line: `서로 다른 공연장 ${s.venues}곳을 다녔어요`, pose: 'search' };
  if (known && s.intl / known >= 0.7) return { name: '내한 사냥꾼', line: `내한공연을 ${s.intl}번 챙겼어요`, pose: 'ticket' };
  if (known && s.kr / known >= 0.7) return { name: '국내파 직관러', line: `국내 가수 공연을 ${s.kr}번 챙겼어요`, pose: 'heart' };
  return { name: '잡식 직관러', line: '장르를 가리지 않고 다녔어요', pose: 'wave' };
}

// 작은 도장. 조건에 맞는 것만, 앞에서부터 카드에 들어가는 만큼 보여 준다.
export function stampsOf(s: WrapFacts, ticketing: string | null): string[] {
  const out: string[] = [];
  if (ticketing === 'cancel') out.push('취켓팅 생존');
  if (ticketing === 'win') out.push('한 번에 성공');
  if (ticketing === 'lose') out.push('내년엔 설욕');
  const days = [...new Set(s.picked.map((e) => Date.parse(e.d) / 86400000))].sort((a, b) => a - b);
  if (days.some((d, i) => i > 0 && d - days[i - 1] === 1)) out.push('이틀 연속 직관');
  if (s.busy && s.busy[1] >= 3) out.push(`${s.busy[0]}월에만 ${s.busy[1]}번`);
  if (s.fest >= 1) out.push(`페스티벌 ${s.fest}`);
  if (s.intl >= 1) out.push(`내한 ${s.intl}`);
  if (s.kr >= 1) out.push(`국내 ${s.kr}`);
  return out;
}
