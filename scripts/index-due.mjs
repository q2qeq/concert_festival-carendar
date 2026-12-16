// 구글 서치콘솔에 색인 요청할 새 페이지를 뽑는다. 구글은 IndexNow에 참여하지 않아서
// 새 페이지는 서치콘솔 'URL 검사 → 색인 생성 요청'을 Claude in Chrome으로 눌러야 한다
// (절차는 docs/search-console-index-request.md).
//
//   npm run index:due                      요청할 주소 목록(배포된 사이트맵 기준, 우선순위 순)
//   npm run index:due -- --done <url>...   요청 접수됨으로 기록
//   npm run index:due -- --skip <url>...   요청하지 않고 아는 주소로만 기록
//   npm run index:due -- --add <url>...    크게 고친 기존 페이지를 요청 대상에 올림
//   npm run index:due -- --wait <url>...   그 주소가 배포돼 열릴 때까지 기다림(최대 12분)
//
// 기록은 git 밖의 메인 체크아웃 .routines/gsc-index-state.json에 둔다. 작업 공간(worktree)에서
// 돌려도 같은 파일을 쓴다. 처음 돌릴 때는 최근 14일 안에 나온 글·공연만 대상으로 남기고
// 나머지는 이미 아는 주소로 기록한다.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const SITE = 'https://jikgwannyang.com';
const DAILY = 10; // 서치콘솔 하루 색인 요청 한도(대략)

const commonDir = execSync('git rev-parse --path-format=absolute --git-common-dir').toString().trim();
const mainRoot = dirname(commonDir);
const STATE = join(mainRoot, '.routines', 'gsc-index-state.json');

const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() + 9 * 3600000 - n * 86400000).toISOString().slice(0, 10);

const norm = (u) => {
  let s = u.trim();
  if (s.startsWith('/')) s = SITE + s;
  if (!s.endsWith('/') && !/\.[a-z]+$/i.test(s)) s += '/';
  return s;
};

async function sitemapUrls() {
  const index = await (await fetch(`${SITE}/sitemap-index.xml`)).text();
  const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const urls = [];
  for (const m of maps) {
    const xml = await (await fetch(m)).text();
    urls.push(...[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]));
  }
  return urls;
}

function recentLocalUrls() {
  const since = daysAgo(14);
  const out = new Set();
  for (const f of readdirSync('src/content/posts')) {
    if (!f.endsWith('.mdx')) continue;
    const m = readFileSync(`src/content/posts/${f}`, 'utf8').match(/^pubDate:\s*["']?(\d{4}-\d{2}-\d{2})/m);
    if (m && m[1] >= since) out.add(`${SITE}/blog/${f.replace(/\.mdx$/, '')}/`);
  }
  const data = JSON.parse(readFileSync('src/data/events.json', 'utf8'));
  for (const e of Array.isArray(data) ? data : data.events) {
    if (e.addedAt && e.addedAt >= since) out.add(`${SITE}/events/${e.id}/`);
  }
  return out;
}

const load = () => (existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : null);
const save = (s) => writeFileSync(STATE, JSON.stringify(s, null, 2) + '\n');

const rank = (u) => {
  const p = u.slice(SITE.length);
  if (p.startsWith('/blog/')) return 0;
  if (p.startsWith('/events/')) return 1;
  if (p.startsWith('/venues/')) return 3;
  return 2;
};

const args = process.argv.slice(2);
const cmd = args[0];

// 푸시한 새 글이 배포될 때까지 기다린다(30초 간격, 최대 12분). 열리면 0, 시간이 다 되면 1로 끝난다.
if (cmd === '--wait') {
  const urls = args.slice(1).map(norm);
  if (!urls.length) {
    console.error('주소를 하나 이상 적어 주세요.');
    process.exit(1);
  }
  const deadline = Date.now() + 12 * 60000;
  const pending = new Set(urls);
  while (pending.size && Date.now() < deadline) {
    for (const u of [...pending]) {
      const res = await fetch(u, { method: 'HEAD', redirect: 'manual' }).catch(() => null);
      if (res && res.status === 200) {
        pending.delete(u);
        console.log(`배포됨: ${u}`);
      }
    }
    if (pending.size) await new Promise((r) => setTimeout(r, 30000));
  }
  if (pending.size) {
    console.error(`12분 안에 열리지 않았어요: ${[...pending].join(', ')}`);
    process.exit(1);
  }
  process.exit(0);
}

let state = load();

if (['--done', '--skip', '--add'].includes(cmd)) {
  if (!state) {
    console.error('기록 파일이 없어요. 먼저 npm run index:due 를 한 번 돌려 주세요.');
    process.exit(1);
  }
  const urls = args.slice(1).map(norm);
  if (!urls.length) {
    console.error('주소를 하나 이상 적어 주세요.');
    process.exit(1);
  }
  for (const url of urls) {
    if (cmd === '--done') {
      state.requested[url] = today;
      state.added = state.added.filter((u) => u !== url);
    } else if (cmd === '--skip') {
      if (!state.known.includes(url)) state.known.push(url);
      state.added = state.added.filter((u) => u !== url);
    } else if (!state.added.includes(url)) {
      state.added.push(url);
    }
  }
  save(state);
  console.log(`${cmd.slice(2)}: ${urls.join(', ')}`);
  process.exit(0);
}

const live = await sitemapUrls();
if (!live.length) {
  console.error('배포된 사이트맵을 읽지 못했어요.');
  process.exit(1);
}

if (!state) {
  const recent = recentLocalUrls();
  state = { known: live.filter((u) => !recent.has(u)), requested: {}, added: [] };
  save(state);
  console.log(`기록 파일을 새로 만들었어요(${STATE}). 기존 주소 ${state.known.length}개는 아는 주소로 넣었어요.`);
}

const liveSet = new Set(live);
const known = new Set(state.known);
const fresh = live.filter((u) => !known.has(u) && !state.requested[u]);
const added = state.added.filter((u) => !state.requested[u] || state.requested[u] < today);
// 직접 올린 주소 먼저, 그다음 글(최신 글 먼저)·공연·기타·공연장 순.
const due = [...added, ...fresh.filter((u) => !added.includes(u)).sort((a, b) => rank(a) - rank(b) || b.localeCompare(a))];

const doneToday = Object.values(state.requested).filter((d) => d === today).length;
console.log(`색인 요청 대기 ${due.length}개 · 오늘 접수 ${doneToday}개 · 하루 한도 약 ${DAILY}개`);
due.forEach((u, i) => {
  const mark = i < Math.max(0, DAILY - doneToday) ? '!!' : '  ';
  const note = liveSet.has(u) ? '' : '  (사이트맵에 없음 - 배포 확인)';
  console.log(`${mark} ${u}${note}`);
});
if (!due.length) console.log('새로 요청할 주소가 없어요.');
