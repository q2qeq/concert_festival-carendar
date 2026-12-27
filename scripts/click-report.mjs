// 외부 링크 클릭 집계 리포트 (api/click.js가 쌓은 Redis 카운터를 읽는다).
//   npm run clicks:report            # 최근 14일
//   npm run clicks:report -- 30      # 최근 30일
// 사이트의 /api/click-report 를 토큰으로 호출한다(REDIS_URL은 비공개 값이라 로컬에서 직접 못 읽는다).
// 토큰: 환경변수 또는 .env.local 의 CLICK_REPORT_TOKEN. 주소 바꾸려면 CLICK_REPORT_URL.
import { readFileSync, existsSync } from 'node:fs';

for (const f of ['.env.local', '.env']) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}
const days = Number(process.argv[2]) > 0 ? Number(process.argv[2]) : 14;
const token = process.env.CLICK_REPORT_TOKEN;
const base = process.env.CLICK_REPORT_URL || 'https://jikgwannyang.com';
if (!token) {
  console.error('CLICK_REPORT_TOKEN이 없습니다. .env.local 에 CLICK_REPORT_TOKEN=... 을 넣으세요.');
  process.exit(1);
}

// 주간 비교에 15일(오늘 + 7일 + 직전 7일)이 필요해서 요청한 기간보다 짧아도 15일은 받는다.
const res = await fetch(`${base}/api/click-report?days=${Math.max(days, 15)}`, { headers: { Authorization: `Bearer ${token}` } });
if (!res.ok) {
  console.error(`조회 실패: HTTP ${res.status} ${await res.text()}`);
  process.exit(1);
}
const fetched = (await res.json()).rows.map(([day, kind, event, host, n]) => ({ day, kind, event, host, n }));
// push:on은 링크 클릭이 아니라 '알림 켜기'다(host 칸 = 켠 화면). 따로 보여 주고 클릭 합계에서는 뺀다.
const alertRows = fetched.filter((r) => r.kind === 'push:on');
// promo:*는 사이트 안 '노을이 추천' 칸 클릭이다(2026-12-04부터). 따로 보여 주고 외부 링크 합계에서는 뺀다.
const promoRows = fetched.filter((r) => r.kind.startsWith('promo:'));
// push:try는 알림 버튼을 누른 것(host 칸 = '화면.기기상태', 2026-12-16부터). ok가 아닌 것은 안내 화면으로 빠진 사람이다.
const tryRows = fetched.filter((r) => r.kind === 'push:try');
// seat3d는 공연장 3D 시야에서 자리를 고른 것(host 칸 = '공연장.자리.열', 2026-12-16부터).
const seatRows = fetched.filter((r) => r.kind === 'seat3d' || r.kind === 'seat3d:vr' || r.kind === 'seat3d:save');
// seat3d:zoom = 망원 켬, seat3d:practice = '이 자리로 연습' 누름(2026-12-21부터 셈)
// seat3d:full = 전체 화면 켬, seat3d:fullgrade = 전체 화면에서 등급 칩 누름, seat3d:show = 공연 모드 켬(2026-12-27부터 셈)
const seatExtraRows = fetched.filter((r) => r.kind === 'seat3d:zoom' || r.kind === 'seat3d:practice' || r.kind === 'seat3d:full' || r.kind === 'seat3d:fullgrade' || r.kind === 'seat3d:show');
const seatTicketRows = fetched.filter((r) => r.kind === 'seat3d:ticket');
// 3D가 그려졌는지(기기.ok/blank/fail.이유, 2026-12-17부터): 휴대폰에서 안 나온다는 제보의 원인 추적용
const seatStateRows = fetched.filter((r) => r.kind === 'seat3d:state');
// practice:play는 연습 게임 한 판(event = 고른 공연, host = 단계), practice:ticket은 연습 결과 화면에서 누른 예매 클릭(2026-12-18부터).
const practiceRows = fetched.filter((r) => r.kind.startsWith('practice:'));
const allRows = fetched.filter((r) => r.kind !== 'push:on' && r.kind !== 'push:try' && !r.kind.startsWith('seat3d') && !r.kind.startsWith('promo:') && r.kind !== 'practice:play' && r.kind !== 'practice:ticket' && r.kind !== 'practice:view');
const kstDay = (offset) => new Date(Date.now() + 9 * 3600000 - offset * 86400000).toISOString().slice(0, 10);
const rows = allRows.filter((r) => r.day > kstDay(days));

const sum = (key) => {
  const m = new Map();
  for (const r of rows) m.set(r[key] || '(공연 페이지 밖)', (m.get(r[key] || '(공연 페이지 밖)') ?? 0) + r.n);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const total = rows.reduce((a, r) => a + r.n, 0);
console.log(`최근 ${days}일 외부 링크 클릭 ${total}회\n`);

// 성과 기준: 공연 페이지에서 나간 예매 클릭. 오늘은 하루가 안 끝났으니 어제까지 7일로 비교한다.
const isTicket = (r) => r.kind.startsWith('ticket');
const isShuttle = (r) => r.kind === 'shuttle' || r.host.includes('shuttle');
const count = (list) => list.reduce((a, r) => a + r.n, 0);
const between = (from, to) => allRows.filter((r) => r.day >= kstDay(from) && r.day <= kstDay(to) && isTicket(r) && r.event);
const thisWeek = count(between(7, 1));
const lastWeek = count(between(14, 8));
const change = lastWeek > 0 ? `${thisWeek >= lastWeek ? '+' : ''}${Math.round(((thisWeek - lastWeek) / lastWeek) * 100)}%` : '비교 불가';
console.log('[성과 기준: 공연 페이지 예매 클릭]');
console.log(`  ${kstDay(7)} ~ ${kstDay(1)}  ${thisWeek}회`);
console.log(`  ${kstDay(14)} ~ ${kstDay(8)}  ${lastWeek}회 (변화 ${change})`);
console.log('  공연 상세 방문자 100명당 예매 클릭 = 예매 클릭 / Vercel route /events/[id] 방문자 x 100\n');

const byEvent = new Map();
for (const r of rows.filter((x) => x.event)) {
  const x = byEvent.get(r.event) ?? { ticket: 0, shuttle: 0, other: 0 };
  x[isTicket(r) ? 'ticket' : isShuttle(r) ? 'shuttle' : 'other'] += r.n;
  byEvent.set(r.event, x);
}
console.log('[공연별 클릭: 예매 / 셔틀 / 그 밖]');
[...byEvent.entries()]
  .sort((a, b) => b[1].ticket - a[1].ticket || b[1].shuttle + b[1].other - a[1].shuttle - a[1].other)
  .slice(0, 20)
  .forEach(([id, x]) => console.log(`  ${String(x.ticket).padStart(4)} / ${String(x.shuttle).padStart(3)} / ${String(x.other).padStart(3)}  ${id}`));
console.log();

{
  const recentAlerts = alertRows.filter((r) => r.day > kstDay(days));
  const total = recentAlerts.reduce((a, r) => a + r.n, 0);
  const bySrc = new Map();
  for (const r of recentAlerts) bySrc.set(r.host, (bySrc.get(r.host) ?? 0) + r.n);
  console.log(`[알림 켜기: 켠 화면별] 최근 ${days}일 ${total}회 (2026-11-21부터 셈. event=공연 페이지, practice-*=연습 페이지)`);
  [...bySrc.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(`  ${String(n).padStart(5)}  ${k}`));
  console.log();
}

{
  const recent = tryRows.filter((r) => r.day > kstDay(days));
  const total = recent.reduce((a, r) => a + r.n, 0);
  const by = new Map();
  for (const r of recent) by.set(r.host, (by.get(r.host) ?? 0) + r.n);
  console.log(`[알림 버튼 누름: 화면.기기상태] 최근 ${days}일 ${total}회 (2026-12-16부터 셈. ok=바로 켤 수 있음, ios-install=아이폰 홈 화면 추가 필요, inapp-*=앱 안 브라우저)`);
  [...by.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(`  ${String(n).padStart(5)}  ${k}`));
  console.log();
}

{
  const recent = seatRows.filter((r) => r.day > kstDay(days));
  const total = recent.reduce((a, r) => a + r.n, 0);
  const by = new Map();
  for (const r of recent) { const k = (r.kind === 'seat3d:vr' ? '실사 ' : r.kind === 'seat3d:cmp' ? '비교 ' : r.kind === 'seat3d:save' ? '이미지 저장 ' : '') + r.host; by.set(k, (by.get(k) ?? 0) + r.n); }
  console.log(`[3D 시야: 공연장.자리.열] 최근 ${days}일 ${total}회 (2026-12-16부터 셈)`);
  [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).forEach(([k, n]) => console.log(`  ${String(n).padStart(5)}  ${k}`));
  // 3D에서 자리를 골라 본 뒤 같은 페이지에서 예매 버튼을 누른 횟수(2026-12-17부터 셈)
  const st = seatTicketRows.filter((r) => r.day > kstDay(days));
  const byEv = new Map();
  for (const r of st) byEv.set(r.event, (byEv.get(r.event) ?? 0) + r.n);
  console.log(`  3D 시야 뒤 예매 클릭 ${st.reduce((a, r) => a + r.n, 0)}회${byEv.size ? ': ' + [...byEv.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(', ') : ''}`);
  const ss = new Map();
  for (const r of seatStateRows.filter((x) => x.day > kstDay(days))) ss.set(r.host, (ss.get(r.host) ?? 0) + r.n);
  const ex = seatExtraRows.filter((r) => r.day > kstDay(days));
  const sum = (k) => ex.filter((r) => r.kind === k).reduce((a, r) => a + r.n, 0);
  const practEv = new Map();
  for (const r of ex.filter((x) => x.kind === 'seat3d:practice')) practEv.set(r.event, (practEv.get(r.event) ?? 0) + r.n);
  console.log(`  전체 화면 켬 ${sum('seat3d:full')}회 · 그 안에서 등급 넘김 ${sum('seat3d:fullgrade')}회 · 공연 모드 ${sum('seat3d:show')}회(2026-12-27부터 셈) · 망원 켬 ${sum('seat3d:zoom')}회 · '이 자리로 연습' ${sum('seat3d:practice')}회${practEv.size ? ': ' + [...practEv.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(', ') : ''} (2026-12-21부터 셈)`);
  if (ss.size) console.log(`  3D 시야 상태(기기.결과): ${[...ss.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  console.log();
}

{
  const recent = promoRows.filter((r) => r.day > kstDay(days));
  const total = recent.reduce((a, r) => a + r.n, 0);
  const by = new Map();
  for (const r of recent) { const k = `${r.kind.slice(6).padEnd(4)}  ${r.event}`; by.set(k, (by.get(k) ?? 0) + r.n); }
  console.log(`[사이트 안 공연 칸 클릭: top=노을이 추천 맨 위 칸, feed=목록 사이 카드, venue=공연장 페이지 위쪽 공연(12/22부터), region=공연 없는 공연장의 같은 지역 공연(12/22부터)] 최근 ${days}일 ${total}회 (2026-12-04부터 셈)`);
  [...by.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(`  ${String(n).padStart(5)}  ${k}`));
  console.log();
}

{
  const recent = practiceRows.filter((r) => r.day > kstDay(days));
  const plays = recent.filter((r) => r.kind === 'practice:play');
  const tix = recent.filter((r) => r.kind === 'practice:ticket');
  const total = (xs) => xs.reduce((a, r) => a + r.n, 0);
  const byEv = new Map();
  for (const r of plays) { const k = r.event || '(공연 없이)'; const v = byEv.get(k) ?? { play: 0, ticket: 0 }; v.play += r.n; byEv.set(k, v); }
  for (const r of tix) { const k = r.event || '(공연 없이)'; const v = byEv.get(k) ?? { play: 0, ticket: 0 }; v.ticket += r.n; byEv.set(k, v); }
  console.log(`[연습 게임: 공연별 판 수 / 결과 화면 예매 클릭] 최근 ${days}일 ${total(plays)}판 · 예매 클릭 ${total(tix)}회 (2026-12-18부터 셈)`);
  console.log(`  3D 시야에서 구역을 들고 온 판 ${total(plays.filter((r) => r.host.endsWith('-sv3')))}판 (2026-12-21부터 셈)`);
  const views = recent.filter((r) => r.kind === 'practice:view');
  console.log(`  결과 화면 '잡은/노린 자리 시야 보기' ${total(views)}회 (잡은 ${total(views.filter((r) => r.host.startsWith('got')))} · 노린 ${total(views.filter((r) => r.host.startsWith('want')))}, 2026-12-21부터 셈)`);
  [...byEv.entries()].sort((a, b) => b[1].play - a[1].play).slice(0, 15).forEach(([k, v]) => console.log(`  ${String(v.play).padStart(5)} / ${String(v.ticket).padStart(3)}  ${k}`));
  console.log();
}

for (const [title, key, limit] of [['링크 종류', 'kind', 20], ['목적지 호스트', 'host', 15], ['공연별 상위', 'event', 20], ['날짜별', 'day', days]]) {
  console.log(`[${title}]`);
  sum(key).slice(0, limit).forEach(([k, n]) => console.log(`  ${String(n).padStart(5)}  ${k}`));
  console.log();
}
