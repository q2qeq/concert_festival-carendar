// 공연 페이지별 최근 28일 방문자 수를 src/data/event-views.json 에 쓴다.
//   VERCEL_TOKEN=... node scripts/record-event-views.mjs
// 연도별 일정 페이지(/schedule/2027/)의 '많이 찾는 공연' 카드 순서에 쓴다.
// 매일 GitHub Action(.github/workflows/traffic-daily.yml)이 일별 방문 기록과 같이 돌린다.
// 환경변수는 record-traffic-daily.mjs 와 같다.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'event-views.json');
const token = process.env.VERCEL_TOKEN;
const teamId = process.env.VERCEL_TEAM_ID || 'team_qHlwZT4tZiKEmOEeMZnVMGmJ';
const projectId = process.env.VERCEL_PROJECT_ID || 'prj_cqYtIXOTPbIKWy1GWgE2e8yE1JUN';
const base = process.env.VERCEL_API_BASE || 'https://api.vercel.com';
const DAYS = 28;
if (!token) {
  console.error('VERCEL_TOKEN이 없습니다.');
  process.exit(1);
}

const until = new Date(Date.parse(new Date().toISOString().slice(0, 10)) - 1000); // 어제(UTC) 끝
const since = new Date(until.getTime() - DAYS * 86400000 + 1000);
const qs = new URLSearchParams({
  teamId,
  projectId,
  by: 'requestPath',
  since: since.toISOString(),
  until: until.toISOString(),
  filter: "startswith(requestPath, '/events/')",
  limit: '100', // Vercel API 상한(2026-12 기준 100 넘으면 400)
});
const res = await fetch(`${base}/v1/query/web-analytics/visits/aggregate?${qs}`, { headers: { Authorization: `Bearer ${token}` } });
if (!res.ok) {
  console.error(`Vercel 조회 실패: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  process.exit(1);
}
const views = {};
for (const d of (await res.json()).data ?? []) {
  const m = String(d.requestPath ?? '').match(/^\/events\/([a-z0-9][a-z0-9_-]*)\/?$/i);
  if (m && m[1] !== 'archive' && d.visitors > 0) views[m[1]] = (views[m[1]] ?? 0) + d.visitors;
}
const sorted = Object.fromEntries(Object.entries(views).sort((a, b) => b[1] - a[1]));
writeFileSync(OUT, JSON.stringify({ days: DAYS, until: until.toISOString().slice(0, 10), visitors: sorted }, null, 2) + '\n');
console.log(`공연 ${Object.keys(sorted).length}개 기록 (${since.toISOString().slice(0, 10)} ~ ${until.toISOString().slice(0, 10)})`);
