// 공연 데이터 점검. 사람이 틀리기 쉬운 항목을 한 번에 훑어 "고칠 것" 목록으로 보여준다.
//   node scripts/audit-events.mjs          # 로컬 데이터만 검사 (빠름, 네트워크 없음)
//   node scripts/audit-events.mjs --links  # 예매·공식 링크까지 HEAD/GET으로 열어 확인 (느림)
// 종료 코드: ERROR가 있으면 1, WARN/INFO만 있으면 0.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const events = JSON.parse(readFileSync(join(root, 'src/data/events.json'), 'utf8'));
const venues = JSON.parse(readFileSync(join(root, 'src/data/venues.json'), 'utf8'));
const venuesSrc = readFileSync(join(root, 'src/lib/venues.ts'), 'utf8');
// venues.ts의 별칭 표를 그대로 읽어 별칭 때문에 거짓 경고가 나지 않게 한다.
const aliasBlock = venuesSrc.match(/VENUE_ALIASES[^{]*\{([\s\S]*?)\n\};/)?.[1] ?? '';
const aliasKeys = new Set([...aliasBlock.matchAll(/^\s*'([^']+)'\s*:/gm)].map((m) => m[1]));

const today = new Date().toISOString().slice(0, 10);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const out = { ERROR: [], WARN: [], INFO: [] };
const missingVenues = new Map(); // 공연장 정보가 없는 곳은 공연 건별이 아니라 공연장별로 묶는다
const add = (level, e, msg) => out[level].push(`${e.id}: ${msg}`);

const ids = new Map();
for (const e of events) {
  if (ids.has(e.id)) add('ERROR', e, `id 중복`);
  ids.set(e.id, true);

  if (!ISO.test(e.startDate) || !ISO.test(e.endDate)) { add('ERROR', e, `날짜 형식 이상 (${e.startDate} ~ ${e.endDate})`); continue; }
  if (e.endDate < e.startDate) add('ERROR', e, `종료일이 시작일보다 빠름`);

  const upcoming = e.endDate >= today;
  const active = upcoming && e.status !== 'cancelled';

  if (e.endDate >= today && e.status !== 'cancelled' && !venues[e.venue] && !aliasKeys.has(e.venue)) {
    missingVenues.set(e.venue, (missingVenues.get(e.venue) ?? 0) + 1);
  }

  if (e.posterUrl) {
    if (!e.posterUrl.startsWith('http') && !existsSync(join(root, 'public', e.posterUrl))) add('ERROR', e, `포스터 파일 없음 ${e.posterUrl}`);
    if (!e.posterSourceUrl) add('WARN', e, `포스터 출처(posterSourceUrl) 없음`);
  }

  if (e.ticketOpenAt && Number.isNaN(Date.parse(e.ticketOpenAt))) add('ERROR', e, `ticketOpenAt 파싱 불가 (${e.ticketOpenAt})`);

  if (!active) continue;

  if (!e.sources || e.sources.length === 0) add('WARN', e, `출처(sources) 없음`);
  if (e.facts) {
    if (!ISO.test(e.facts.checkedAt ?? '')) add('ERROR', e, `facts.checkedAt(확인한 날짜) 없음`);
    if (!e.facts.source?.url || !e.facts.source?.label) add('ERROR', e, `facts.source(출처) 없음`);
    if (/시작$/.test(e.facts.startTime ?? '')) add('ERROR', e, `facts.startTime에 "시작"을 빼고 적기 (화면에서 붙음)`);
  }
  // 자동 게시(셔틀 스캔)는 지난해 공연을 올해로 잘못 올린 사례가 있었다(테디 스윔스 2025-11-15 -> 2026으로 게시).
  // 출처·예매 링크 URL 어디에도 공연 연도 단서(2026/2027, NOL 상품번호 26xxxxxx)가 없으면 사람이 날짜를 대조해야 한다.
  if (/자동 발견|자동 게시/.test(e.note ?? '')) {
    const urls = [...(e.sources ?? []).map((x) => x.url), ...(e.ticketLinks ?? []).map((x) => x.url), e.ticketUrl ?? ''].join(' ');
    const yr = e.startDate.slice(0, 4);
    // 기사 URL 날짜는 공연 전년도(예: 2027-01 공연을 2026-10에 발표)일 수 있어 전년도까지 인정한다.
    if (!urls.includes(yr) && !urls.includes(String(Number(yr) - 1)) && !/products\/26\d{6}/.test(urls) && !(e.updates ?? []).some((u) => u.date.startsWith('2026'))) {
      add('WARN', e, `자동 게시인데 출처에서 ${yr}년 근거를 못 찾음 - 예매 페이지 날짜와 대조 필요`);
    }
  }
  if (!e.description) add('INFO', e, `소개(description) 없음`);
  if (!e.posterUrl) add('INFO', e, `포스터 없음`);

  const hasLinks = (e.ticketLinks?.length ?? 0) > 0 || Boolean(e.ticketUrl);
  // 티켓오픈 시각이 이미 지났는데 예매 링크가 비어 있으면 갱신이 누락됐을 가능성이 크다.
  if (e.ticketOpenAt && Date.parse(e.ticketOpenAt) < Date.now() && !hasLinks) add('WARN', e, `티켓오픈(${e.ticketOpenAt.slice(0, 16)})이 지났는데 예매 링크 없음`);
  if (e.ticketingAnnounced && !e.ticketOpenDate && !hasLinks) add('INFO', e, `티켓팅 공지 표시만 있고 오픈 일정·링크 없음`);
  // 곧 열리는 공연인데 예매처가 없으면 사용자에게 가장 아픈 구멍이다.
  const days = (Date.parse(e.startDate) - Date.now()) / 86400000;
  if (days <= 60 && !hasLinks && !(e.ticketOpenAt && Date.parse(e.ticketOpenAt) >= Date.now())) add('WARN', e, `공연 ${Math.ceil(days)}일 전인데 예매 링크 없음 - npm run events:gaps 의 찾는 순서대로 확인`);
  // 공지·오픈 예정 글을 예매 버튼으로 쓰면 글이 내려갔을 때 엉뚱한 목록으로 넘어간다(5SOS·FKJ, 2026-11-17).
  for (const u of [e.ticketUrl, ...(e.ticketLinks ?? []).map((t) => t.url)].filter(Boolean)) {
    if (/\/contents\/notice\/|ticket\.yes24\.com\/Notice|\/csoon\/|\/help\/notice\/|\/display\/upcoming/.test(u)) add('WARN', e, `예매 링크가 공지 주소임 - 상품 페이지로 바꾸고 공지는 sources로: ${u}`);
  }
  // 가격은 note가 아니라 prices에 있어야 화면에 나온다.
  if (hasLinks && !(e.prices?.length)) add('INFO', e, `예매 중인데 티켓 가격(prices) 없음`);

  // 소개문은 사이트 문체(해요체)로 쓴다. "~이다."·"~열린다."·"~습니다." 같은 문장 끝이 섞이면 알린다.
  // 명사로 끝나는 짧은 소개("서울 공연.")는 괜찮다.
  const plain = (e.description ?? '').split(/(?<=[.!?])\s+/).map((t) => t.trim()).filter((t) => /다[.!]?$/.test(t));
  if (plain.length) add('WARN', e, `소개문(description)이 해요체가 아님: "${plain[0].slice(-24)}" 외 ${plain.length - 1}문장 - "~요."로 바꿔 주세요`);

  // 화면에 나오는 칸에 작업 기록이 들어가면 안 된다(2026-12-01). 확인 기록은 watchLog·scanNote에 둔다.
  const shown = [
    e.description,
    ...(e.updates ?? []).map((u) => u.text),
    ...(e.shuttleBus ?? []).map((s) => s.note),
    ...(e.merch ?? []).map((m) => m.note),
  ];
  const internal = shown.find((t) => t && /워치|셔틀 스캔|DROPPED|비노출|event.merch|officialSns|mdUrl|Claude|3단계는|재확인했|반영하지 않|미기재/.test(t));
  if (internal) add('ERROR', e, `화면에 나오는 문장에 작업 기록이 있음(watchLog·scanNote로 옮기기): "${internal.slice(0, 40)}"`);

  for (const u of e.updates ?? []) {
    if (!ISO.test(u.date)) add('ERROR', e, `updates 날짜 형식 이상 (${u.date})`);
    else if (u.date > today) add('WARN', e, `updates에 미래 날짜 (${u.date})`);
  }
}

// 같은 날·같은 공연장·비슷한 이름 = 중복 등록 의심
for (let i = 0; i < events.length; i++) for (let j = i + 1; j < events.length; j++) {
  const a = events[i], b = events[j];
  if (a.startDate !== b.startDate || a.venue !== b.venue) continue;
  const n = (s) => s.toLowerCase().replace(/\(.*?\)|[^a-z0-9가-힣]/g, '');
  const x = n(a.artist), y = n(b.artist);
  if (x && y && (x === y || x.includes(y) || y.includes(x))) add('WARN', a, `${b.id}와 같은 날·같은 장소·비슷한 이름 (중복 의심)`);
}

// 사람이 쓴 검색 제목(seoTitle) 점검(2026-12-03). 틀처럼 보이면 AI 티가 나서 거부당했다.
{
  const BANNED = /총정리|완벽|한눈에|꿀팁|역대급|드디어|모든 것|꼭 알아야|!|[\u{1F300}-\u{1FAFF}]/u;
  const live = events.filter((e) => e.seoTitle && e.endDate >= today);
  for (const e of live) {
    const t = e.seoTitle;
    // 검색 결과 폭 기준: 한글 등 넓은 글자 2칸, 영문·숫자·기호 1칸. 72칸(한글 약 36자)을 넘으면 잘린다.
    const w = [...t].reduce((n, c) => n + (/[\u0000-\u024f]/.test(c) ? 1 : 2), 0);
    if (w > 72) add('WARN', e, `seoTitle 폭 ${w}칸 - 72칸 안쪽으로(한글 2칸·영문 1칸, 검색 결과에서 잘림)`);
    const m = BANNED.exec(t + ' ' + (e.seoDescription ?? ''));
    if (m) add('WARN', e, `seoTitle/seoDescription에 쓰지 않는 말: "${m[0]}"`);
    const names = [e.titleName, e.artist, ...(e.aliases ?? [])].filter(Boolean).flatMap((n) => n.split(/[()\/]/)).map((n) => n.trim()).filter((n) => n.length >= 2);
    if (!names.some((n) => t.toLowerCase().includes(n.toLowerCase()))) add('WARN', e, 'seoTitle에 아티스트 이름이 없음');
    if (!e.seoWrittenAt) add('WARN', e, 'seoWrittenAt(쓴 날) 없음');
    if (e.seoWrittenAt && e.ticketOpenAt && e.seoWrittenAt < e.ticketOpenAt.slice(0, 10) && Date.parse(e.ticketOpenAt) < Date.now()) add('WARN', e, `seoTitle을 티켓 오픈 전(${e.seoWrittenAt})에 썼음 - 오픈이 지났으니 지금 단계에 맞게 다시 쓰기`);
  }
  // 겹침: 첫 두 어절, 마지막 어절, 구분 기호 패턴이 여러 제목에서 반복되면 틀로 보인다.
  const count = (key) => { const m = new Map(); for (const e of live) { const k = key(e.seoTitle); if (!k) continue; m.set(k, [...(m.get(k) ?? []), e]); } return m; };
  const words = (t) => t.replace(/[,|·:]/g, ' ').split(/\s+/).filter(Boolean);
  for (const [k, list] of count((t) => words(t).slice(-1)[0])) if (list.length >= 3) add('WARN', list[0], `seoTitle ${list.length}개가 같은 말로 끝남("${k}"): ${list.map((e) => e.id).join(', ')}`);
  for (const [k, list] of count((t) => (t.match(/[,|·:]/g) ?? []).join(''))) if (k && list.length >= 4 && list.length / live.length > 0.4) add('WARN', list[0], `seoTitle ${list.length}개가 같은 기호 패턴("${k}") - 문장 모양을 섞기`);
}

// '노을이 추천'(promo) 점검(2026-12-04). 매주 월요일 인기 공연 작업이 다시 쓴다.
{
  const BANNED = /총정리|완벽|한눈에|꿀팁|역대급|드디어|서두르|매진 임박|!|[\u{1F300}-\u{1FAFF}]/u;
  const width = (t) => [...t].reduce((n, c) => n + (/[\u0000-\u024f]/.test(c) ? 1 : 2), 0);
  const live = events.filter((e) => e.promo && e.endDate >= today);
  for (const e of live) {
    const p = e.promo;
    if (!p.text || typeof p.rank !== 'number') add('ERROR', e, 'promo에 text·rank가 없음');
    if (p.text && width(p.text) > 30) add('WARN', e, `promo.text 폭 ${width(p.text)}칸 - 30칸 안쪽으로(휴대폰 한 줄)`);
    if (p.why && width(p.why) > 30) add('WARN', e, `promo.why 폭 ${width(p.why)}칸 - 30칸 안쪽으로`);
    const m = BANNED.exec(`${p.text ?? ''} ${p.why ?? ''}`);
    if (m) add('WARN', e, `promo에 쓰지 않는 말: "${m[0]}"`);
    if (/내일|오늘|모레|이번 주/.test(`${p.text} ${p.why ?? ''}`)) add('WARN', e, 'promo에 날짜가 지나면 틀리는 말(내일·오늘 등) - 날짜로 쓰기');
    if (!p.writtenAt) add('WARN', e, 'promo.writtenAt(쓴 날) 없음');
    else if ((Date.parse(today) - Date.parse(p.writtenAt)) / 86400000 > 10) add('WARN', e, `promo를 ${p.writtenAt}에 쓰고 10일 넘게 안 바꿈 - 월요일 작업에서 다시 고르기`);
  }
  const ranks = live.map((e) => e.promo.rank);
  if (live.length && live.length < 6) add('WARN', live[0], `노을이 추천이 ${live.length}개뿐 - 6개(큰 카드 2 + 맨 위 4)를 채우기`);
  if (new Set(ranks).size !== ranks.length) add('WARN', live[0], `promo.rank가 겹침: ${ranks.join(',')}`);
}

if (process.argv.includes('--links')) {
  const targets = [];
  for (const e of events) {
    if (e.endDate < today || e.status === 'cancelled') continue;
    for (const u of [e.ticketUrl, ...(e.ticketLinks ?? []).map((t) => t.url), e.officialUrl]) if (u) targets.push([e, u]);
  }
  const seen = new Set();
  for (const [e, u] of targets) {
    if (seen.has(u)) continue; seen.add(u);
    try {
      const res = await fetch(u, { method: 'GET', redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 krconcerts-audit' }, signal: AbortSignal.timeout(12000) });
      // 403/429는 봇 차단일 수 있어 경고로만, 404/410은 확실한 깨짐.
      if (res.status === 404 || res.status === 410) add('ERROR', e, `링크 ${res.status}: ${u}`);
      else if (res.status >= 400) add('INFO', e, `링크 ${res.status}(봇 차단 가능성): ${u}`);
    } catch (err) {
      add('WARN', e, `링크 접속 실패(${err.name}): ${u}`);
    }
  }
}

if (missingVenues.size > 0) {
  const top = [...missingVenues.entries()].sort((a, b) => b[1] - a[1]);
  out.INFO.push(`공연장 정보(venues.json) 없는 공연장 ${top.length}곳 - 공연 많은 순: ` + top.slice(0, 8).map(([v, n]) => `${v}(${n})`).join(', '));
}

for (const level of ['ERROR', 'WARN', 'INFO']) {
  if (out[level].length === 0) continue;
  console.log(`\n[${level}] ${out[level].length}건`);
  out[level].forEach((m) => console.log(' - ' + m));
}
console.log(`\n총 ${events.length}건 검사 · ERROR ${out.ERROR.length} · WARN ${out.WARN.length} · INFO ${out.INFO.length}`);
process.exit(out.ERROR.length > 0 ? 1 : 0);
