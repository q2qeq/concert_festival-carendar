// 구글 서치콘솔 실적을 날마다 CSV로 쌓는다(2026-12-16). 서치콘솔 화면 내보내기를 기다리느라
// 주간 성과 판정이 미뤄지던 것을 없애려는 것이다. 매일 GitHub Action(gsc-daily.yml)이 돌린다.
//
//   src/data/gsc-daily.csv    date,clicks,impressions,ctr,position            (사이트 전체 하루 합계)
//   src/data/gsc-pages.csv    date,page,clicks,impressions,ctr,position       (페이지별, 노출 있는 것 전부)
//   src/data/gsc-queries.csv  date,query,page,clicks,impressions,ctr,position (검색어·페이지별, 하루 상위 500줄)
//
// 필요한 값: 환경변수 GSC_SERVICE_ACCOUNT = 구글 클라우드 서비스 계정 키(JSON 전체).
// 그 서비스 계정 이메일을 서치콘솔 속성 https://jikgwannyang.com/ 의 사용자(제한된 권한이면 충분)로 넣어야 한다.
// 준비 절차는 docs/search-console-api.md.
//
// 서치콘솔은 2~3일 늦게 확정되므로 3일 전까지만 적는다. 빠진 날은 다음 실행이 채운다(첫 실행은 2026-10-15부터).
//   node scripts/record-gsc-daily.mjs            빠진 날 채우기
//   node scripts/record-gsc-daily.mjs --dry      받기만 하고 파일에 안 씀
import { createSign } from 'node:crypto';
import { existsSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://jikgwannyang.com/';
const FIRST_DAY = '2026-10-15';
const MAX_DAYS_PER_RUN = 120;
const QUERY_ROWS = 500;
const FILES = {
  daily: ['src/data/gsc-daily.csv', 'date,clicks,impressions,ctr,position'],
  pages: ['src/data/gsc-pages.csv', 'date,page,clicks,impressions,ctr,position'],
  queries: ['src/data/gsc-queries.csv', 'date,query,page,clicks,impressions,ctr,position'],
};
const dry = process.argv.includes('--dry');

const raw = process.env.GSC_SERVICE_ACCOUNT;
if (!raw) {
  console.log('GSC_SERVICE_ACCOUNT가 없어 건너뜀(docs/search-console-api.md 준비 절차 참고).');
  process.exit(0);
}
const key = JSON.parse(raw);

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

async function accessToken() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: key.client_email,
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${head}.${claim}`);
  const jwt = `${head}.${claim}.${b64url(signer.sign(key.private_key))}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  if (!res.ok) throw new Error(`토큰 발급 실패 ${res.status}: ${await res.text()}`);
  return (await res.json()).access_token;
}

async function query(token, day, dimensions, rowLimit) {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate: day, endDate: day, dimensions, rowLimit, dataState: 'final' }),
  });
  if (!res.ok) throw new Error(`서치콘솔 조회 실패 ${day} ${dimensions.join('+')} ${res.status}: ${await res.text()}`);
  return (await res.json()).rows ?? [];
}

const kstDay = (offset) => new Date(Date.now() + 9 * 3600000 - offset * 86400000).toISOString().slice(0, 10);
const nextDay = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const path = (u) => (u.startsWith(SITE) ? `/${u.slice(SITE.length)}` : u);
const nums = (r) => [r.clicks, r.impressions, (r.ctr * 100).toFixed(2), r.position.toFixed(1)];

function lastDate(file) {
  if (!existsSync(file)) return null;
  const lines = readFileSync(file, 'utf8').trim().split('\n');
  return lines.length > 1 ? lines.at(-1).slice(0, 10) : null;
}

for (const [file, header] of Object.values(FILES)) {
  if (!dry && !existsSync(file)) writeFileSync(file, `${header}\n`);
}

const last = lastDate(FILES.daily[0]);
const until = kstDay(3);
let day = last ? nextDay(last) : FIRST_DAY;
const token = await accessToken();
let done = 0;
while (day <= until && done < MAX_DAYS_PER_RUN) {
  const [total] = await query(token, day, [], 1);
  const pages = await query(token, day, ['page'], 1000);
  const queries = (await query(token, day, ['query', 'page'], 5000))
    .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks)
    .slice(0, QUERY_ROWS);
  const t = total ?? { clicks: 0, impressions: 0, ctr: 0, position: 0 };
  const dailyLine = [day, ...nums(t)].join(',');
  const pageLines = pages.map((r) => [day, cell(path(r.keys[0])), ...nums(r)].join(','));
  const queryLines = queries.map((r) => [day, cell(r.keys[0]), cell(path(r.keys[1])), ...nums(r)].join(','));
  if (dry) {
    console.log(dailyLine, `· 페이지 ${pageLines.length}줄 · 검색어 ${queryLines.length}줄`);
  } else {
    // 합계 줄을 마지막에 쓴다. 도중에 실패해도 다음 실행이 그날을 다시 받는다(페이지·검색어 줄이 겹치지 않게 지운 뒤).
    for (const k of ['pages', 'queries']) {
      const f = FILES[k][0];
      const kept = readFileSync(f, 'utf8').split('\n').filter((l) => l && !l.startsWith(`${day},`));
      writeFileSync(f, `${kept.join('\n')}\n`);
    }
    if (pageLines.length) appendFileSync(FILES.pages[0], `${pageLines.join('\n')}\n`);
    if (queryLines.length) appendFileSync(FILES.queries[0], `${queryLines.join('\n')}\n`);
    appendFileSync(FILES.daily[0], `${dailyLine}\n`);
  }
  console.log(`${day}: 클릭 ${t.clicks} · 노출 ${t.impressions} · 페이지 ${pageLines.length} · 검색어 ${queryLines.length}`);
  day = nextDay(day);
  done += 1;
}
if (!done) console.log(`새로 적을 날이 없어요(마지막 ${last}, 확정된 날 ${until}).`);
