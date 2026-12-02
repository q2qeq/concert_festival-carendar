// 연말 정산(/2026/) 입구를 보여 주는 기간. 이 날(KST)이 지나면 상단 띠·메뉴·홈 칸이 빠진다.
export const WRAP_UNTIL = '2027-01-10';
export const wrapSeason = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10) <= WRAP_UNTIL;

// 크리스마스 차림(고양이 모자·목도리, 눈, 전구 줄)을 보여 주는 기간(KST, 2026-12-03 사용자 결정: 12/25까지)
export const XMAS_FROM = '2026-12-01';
export const XMAS_UNTIL = '2026-12-25';
export const xmasSeason = () => { const d = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); return d >= XMAS_FROM && d <= XMAS_UNTIL; };
