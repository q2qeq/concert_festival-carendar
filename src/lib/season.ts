// 연말 정산(/2026/) 입구를 보여 주는 기간. 이 날(KST)이 지나면 상단 띠·메뉴·홈 칸이 빠진다.
export const WRAP_UNTIL = '2027-01-10';
export const wrapSeason = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10) <= WRAP_UNTIL;
