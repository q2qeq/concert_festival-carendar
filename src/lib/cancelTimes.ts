// 취켓팅 시간표 - 예매처 규칙(src/data/cancel-rules.json)과 공연 날짜·오픈 시각으로
// 취소표가 풀릴 가능성이 큰 시각을 계산한다(2026-12-12).
// 실제 취소표를 감지하지 않는다. 규칙상 표가 돌아오는 시각만 보여 준다:
//   1) 무통장 입금 기한이 끝나 미입금 표가 자동 취소되는 시각(오픈 단계마다)
//   2) 취소 수수료가 오르기 직전(수수료를 피하려는 취소가 몰린다)
//   3) 취소 마감 직전
// 빌드(서버)와 브라우저 양쪽에서 쓴다. 날짜·시각은 모두 KST로 계산한다.

export interface DepositRule {
  afterDays: number; // 예매한 날로부터 며칠 뒤까지(0 = 예매 당일)
  time: string; // 그날 몇 시까지 입금(HH:MM)
  // 자동 취소가 기한 직후가 아니라 따로 정해진 시각에 시작되면(예스24: 다음날 밤 12시부터 순차) 그 시각
  releaseAfterDays?: number;
  releaseTime?: string;
}
export interface DeadlineRule {
  daysBefore: number; // 관람일 며칠 전까지
  weekday: string; // 그날이 평일이면 HH:MM
  saturday?: string; // 토요일이면 HH:MM
  // 일요일·공휴일이면: 'prevBusinessDay'(앞 영업일 규칙을 따름) 또는 HH:MM
  sundayHoliday?: string;
}
export interface FeeStep {
  fromDaysBefore: number; // 관람일 기준 이 날부터 (예: 9 → 관람 9일 전부터)
  label: string; // "티켓 금액의 10%"
}
export interface VendorRule {
  name: string;
  checkedAt: string;
  sources: { label: string; url: string; short?: string }[];
  deposit?: DepositRule;
  deadline?: DeadlineRule;
  fees?: FeeStep[];
}

export type CancelKind = 'deposit' | 'fee' | 'deadline';
export interface CancelTime {
  kind: CancelKind;
  at: string; // ISO +09:00, 표가 돌아올 것으로 보는 시각(알림 기준)
  title: string;
  sub: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const DAY = 86400_000;
// "YYYY-MM-DD" + "HH:MM" (KST) → ms
export const kstMs = (date: string, time = '00:00') => Date.parse(`${date}T${time}:00+09:00`);
// ms → KST "YYYY-MM-DD"
export const kstDate = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => kstDate(kstMs(date) + n * DAY);
const isoOf = (ms: number) => {
  const d = new Date(ms + 9 * 3600_000);
  return `${d.toISOString().slice(0, 16)}:00+09:00`;
};
const dow = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const W = ['일', '월', '화', '수', '목', '금', '토'];
export const fmtAt = (iso: string) => {
  const ms = Date.parse(iso);
  const d = kstDate(ms);
  const t = new Date(ms + 9 * 3600_000);
  return `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}(${W[dow(d)]}) ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`;
};

// 취소 마감 시각. 일요일·공휴일 처리는 규칙을 따르고, 앞 영업일로 미루는 경우 하루씩 당긴다.
export function deadlineAt(rule: DeadlineRule, showDate: string, holidays: Set<string>): string | null {
  let day = addDays(showDate, -rule.daysBefore);
  for (let guard = 0; guard < 10; guard++) {
    const w = dow(day);
    const off = w === 0 || holidays.has(day);
    if (!off) {
      const time = w === 6 ? rule.saturday : rule.weekday;
      if (!time) return null;
      return isoOf(kstMs(day, time));
    }
    if (rule.sundayHoliday && rule.sundayHoliday !== 'prevBusinessDay') return isoOf(kstMs(day, rule.sundayHoliday));
    if (rule.sundayHoliday !== 'prevBusinessDay') return null;
    day = addDays(day, -1);
  }
  return null;
}

export interface CancelInput {
  showDate: string; // 관람일
  stages: { label: string; at: string }[]; // 오픈 단계
  rule: VendorRule;
  holidays: Set<string>;
}

// 공연 하루(관람일)의 시간표. 지난 시각도 넣고, 거르는 건 화면 쪽에서 한다.
export function cancelTimes({ showDate, stages, rule, holidays }: CancelInput): CancelTime[] {
  const out: CancelTime[] = [];
  const showStart = kstMs(showDate);

  // 1) 무통장 입금 기한: 오픈 당일 예매분이 가장 많으니 오픈 단계마다 한 줄.
  if (rule.deposit) {
    for (const s of stages) {
      const openDay = kstDate(Date.parse(s.at));
      const dep = rule.deposit;
      const due = kstMs(addDays(openDay, dep.afterDays), dep.time);
      const release = dep.releaseTime ? kstMs(addDays(openDay, dep.releaseAfterDays ?? dep.afterDays), dep.releaseTime) : due + 60_000;
      if (release >= showStart) continue;
      out.push({
        kind: 'deposit',
        at: isoOf(release), // 기한이 지나 자동 취소분이 돌아오기 시작하는 시각
        title: '미입금 표 자동 취소',
        sub: `${s.label} 무통장 입금 기한 · 무통장 결제가 되는 상품만`,
      });
    }
  }

  // 2) 수수료가 오르기 직전: 각 구간이 시작되기 전날 밤.
  if (rule.fees?.length) {
    const steps = rule.fees.slice().sort((a, b) => b.fromDaysBefore - a.fromDaysBefore);
    for (const f of steps) {
      const stepStart = kstMs(addDays(showDate, -f.fromDaysBefore));
      out.push({
        kind: 'fee',
        at: isoOf(stepStart - 60 * 60_000), // 구간이 바뀌기 1시간 전(전날 23:00)
        title: '수수료 오르기 전 취소',
        sub: `${fmtAt(isoOf(stepStart)).slice(0, -6)}부터 ${f.label}`,
      });
    }
  }

  // 3) 취소 마감 직전.
  if (rule.deadline) {
    const d = deadlineAt(rule.deadline, showDate, holidays);
    if (d) {
      out.push({
        kind: 'deadline',
        at: isoOf(Date.parse(d) - 30 * 60_000), // 마감 30분 전
        title: '취소 마감 직전',
        sub: `${fmtAt(d)} 취소 마감`,
      });
    }
  }

  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

// 공연 날짜 목록(여러 날 공연은 날마다 시간표가 다르다).
export function showDates(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end && out.length < 31; d = addDays(d, 1)) out.push(d);
  return out;
}

// 캘린더 파일(.ics). 시각마다 알람 두 개(10분 전·정각).
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');
const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
export function cancelIcs(artist: string, url: string, items: (CancelTime & { uid: string })[]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//직관냥//KO', 'CALSCALE:GREGORIAN'];
  for (const x of items) {
    const ms = Date.parse(x.at);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${x.uid}@jikgwannyang.com`,
      `DTSTAMP:${utc(ms)}`,
      `DTSTART:${utc(ms)}`,
      `DTEND:${utc(ms + 20 * 60_000)}`,
      `SUMMARY:${esc(`취켓팅 · ${artist} · ${x.title}`)}`,
      `DESCRIPTION:${esc(`${x.sub}\n예매처 규칙으로 계산한 시각이에요. 공연별 공지가 우선이에요.\n${url}`)}`,
      `URL:${url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`${artist} 취켓팅 10분 전`)}`, 'TRIGGER:-PT10M', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`${artist} 취켓팅`)}`, 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// 구글 캘린더 추가 링크(한 줄씩). 안드로이드 구글 캘린더 앱은 .ics 파일을 바로 열지 못하는 경우가 많다.
export function cancelGoogleUrl(artist: string, url: string, x: CancelTime): string {
  const ms = Date.parse(x.at);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE'
    + `&text=${encodeURIComponent(`취켓팅 · ${artist} · ${x.title}`)}`
    + `&dates=${utc(ms)}/${utc(ms + 20 * 60_000)}`
    + `&details=${encodeURIComponent(`${x.sub}\n${url}`)}`;
}
