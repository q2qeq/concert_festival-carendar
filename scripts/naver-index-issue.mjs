// 네이버 서치어드바이저에 수집 요청할 새 주소가 생기면 사용자에게 알린다(2026-12-16 사용자 요청).
// 서치어드바이저는 Claude in Chrome으로 열리지 않아 사용자가 직접 '요청 > 웹 페이지 수집'에 넣어야 한다.
//
// GitHub 이슈 하나("네이버 수집 요청")를 체크리스트로 쓴다. 매일 Action(naver-index.yml)이 돌며
//  - 배포된 사이트맵에 새로 생긴 주소를 체크리스트에 더하고, 새 주소가 있으면 @사용자 댓글로 알린다.
//  - 사용자가 체크한 주소는 요청 끝으로 기록한다. 이슈를 닫으면 남은 주소도 모두 끝으로 본다.
//  - 남은 주소가 없으면 이슈를 닫는다.
// 기록: src/data/naver-index-state.json (known = 알릴 필요 없는 주소, requested = 요청 끝낸 날, pending = 알린 주소)
//
//   node scripts/naver-index-issue.mjs          (GITHUB_TOKEN, GITHUB_REPOSITORY 필요)
//   node scripts/naver-index-issue.mjs --dry    이슈는 건드리지 않고 새 주소만 출력
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://jikgwannyang.com';
const STATE = 'src/data/naver-index-state.json';
const TITLE = '네이버 수집 요청';
const NOTIFY = 'q2qeq'; // 알림 받을 GitHub 계정(저장소 주인)
const dry = process.argv.includes('--dry');
const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

async function sitemapUrls() {
  const index = await (await fetch(`${SITE}/sitemap-index.xml`)).text();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const urls = [];
  for (const m of maps) urls.push(...[...(await (await fetch(m)).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]));
  return urls;
}

const rank = (u) => {
  const p = u.slice(SITE.length);
  return p.startsWith('/blog/') ? 0 : p.startsWith('/events/') ? 1 : p.startsWith('/venues/') ? 3 : 2;
};

const live = await sitemapUrls();
if (!live.length) {
  console.error('배포된 사이트맵을 읽지 못했어요.');
  process.exit(1);
}

let state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : null;
if (!state) {
  // 처음엔 지금 있는 주소를 모두 아는 주소로 둔다. 그동안은 IndexNow가 네이버에 알려 왔다.
  state = { known: [...live].sort(), requested: {}, pending: [] };
  if (!dry) writeFileSync(STATE, JSON.stringify(state, null, 2) + '\n');
  console.log(`기록 파일을 새로 만들었어요. 기존 주소 ${live.length}개는 알리지 않아요.`);
  process.exit(0);
}

const seen = new Set([...state.known, ...Object.keys(state.requested), ...state.pending]);
const fresh = live.filter((u) => !seen.has(u)).sort((a, b) => rank(a) - rank(b) || b.localeCompare(a));
if (dry) {
  console.log(`새 주소 ${fresh.length}개 · 알린 뒤 남은 주소 ${state.pending.length}개`);
  fresh.forEach((u) => console.log(`  ${u}`));
  process.exit(0);
}

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY;
if (!token || !repo) {
  console.error('GITHUB_TOKEN·GITHUB_REPOSITORY가 필요해요(--dry로는 확인만 할 수 있어요).');
  process.exit(1);
}
const gh = async (path, method = 'GET', body) => {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`GitHub ${method} ${path} ${res.status}: ${await res.text()}`);
  return res.json();
};

const open = (await gh('/issues?state=open&per_page=100')).find((i) => !i.pull_request && i.title.startsWith(TITLE));

// 사용자가 한 일 반영: 체크한 주소는 끝, 이슈를 닫았으면 남은 주소도 끝.
let pending = [...state.pending];
if (open) {
  for (const m of (open.body ?? '').matchAll(/^- \[([ xX])\] (\S+)/gm)) {
    if (m[1] !== ' ' && pending.includes(m[2])) {
      state.requested[m[2]] = today;
      pending = pending.filter((u) => u !== m[2]);
    }
  }
} else if (pending.length) {
  for (const u of pending) state.requested[u] = today;
  console.log(`이슈가 닫혀 있어 남은 ${pending.length}개를 요청 끝으로 기록했어요.`);
  pending = [];
}
// 사이트맵에서 빠진 주소(지운 페이지)는 알릴 필요가 없다.
const liveSet = new Set(live);
pending = pending.filter((u) => liveSet.has(u));
pending.push(...fresh);
state.pending = pending;

const body = [
  `서치어드바이저 → 요청 → 웹 페이지 수집에 넣을 주소예요. 넣은 주소는 체크하고, 다 넣었으면 이슈를 닫아 주세요.`,
  '',
  ...pending.map((u) => `- [ ] ${u}`),
  '',
  `<sub>scripts/naver-index-issue.mjs가 매일 갱신해요. 마지막 갱신 ${today}.</sub>`,
].join('\n');
const title = `${TITLE} ${pending.length}건`;

if (pending.length) {
  const issue = open
    ? await gh(`/issues/${open.number}`, 'PATCH', { title, body })
    : await gh('/issues', 'POST', { title, body });
  if (fresh.length) {
    const list = fresh.map((u) => `- ${u.slice(SITE.length)}`).join('\n');
    await gh(`/issues/${issue.number}/comments`, 'POST', { body: `@${NOTIFY} 새 주소 ${fresh.length}개가 생겼어요.\n\n${list}` });
  }
  console.log(`이슈 #${issue.number}: 남은 ${pending.length}개 · 새로 알림 ${fresh.length}개`);
} else if (open) {
  await gh(`/issues/${open.number}`, 'PATCH', { state: 'closed', title, body });
  console.log(`남은 주소가 없어 이슈 #${open.number}을 닫았어요.`);
} else {
  console.log('새 주소가 없어요.');
}

writeFileSync(STATE, JSON.stringify(state, null, 2) + '\n');
