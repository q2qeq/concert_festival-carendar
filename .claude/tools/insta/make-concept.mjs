// 인스타 계정 컨셉 시안: 연재 4종 게시물 + 격자용 표지 + 프로필 첫 화면.
//   node make-concept.mjs <shots폴더> <출력폴더>
// 화자는 새벽이(고등어, 현실파)와 노을이(치즈, 들뜨는 쪽). 내용은 src/data/events.json에서 가져온다.
// 색은 사이트 :root 값. 티켓오픈 시각은 --eye, 날짜·강조는 --cheese(사이트 색 역할과 같다).
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { mascotSvg } from '../../../src/lib/mascot.mjs';

const ROOT = new URL('../../../', import.meta.url);
const shots = process.argv[2];
const out = process.argv[3];
mkdirSync(out, { recursive: true });
const events = JSON.parse(readFileSync(new URL('src/data/events.json', ROOT)));
const ev = (id) => events.find((e) => e.id === id);
const b64 = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
// marketing/instagram/assets/posters/<id>.(jpg|png)에 큰 원본이 있으면 그걸 쓴다(SOURCES.md에 출처)
const poster = (e) => {
  for (const [ext, type] of [['jpg', 'image/jpeg'], ['png', 'image/png']]) {
    const f = new URL(`marketing/instagram/assets/posters/${e.id}.${ext}`, ROOT);
    if (existsSync(f)) return b64(f, type);
  }
  return b64(new URL(`public${e.posterUrl}`, ROOT), 'image/webp');
};
const shot = (name) => b64(path.join(shots, `${name}.png`), 'image/png');
const cat = (pose, who, size) => mascotSvg(pose, who, size, false);
const W = ['일', '월', '화', '수', '목', '금', '토'];
const kst = (iso) => new Date(Date.parse(iso) + 9 * 3600_000);
const md = (iso) => { const d = kst(iso); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${W[d.getUTCDay()]})`; };
const hm = (iso) => { const d = kst(iso); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const dmd = (ymd) => md(`${ymd}T00:00:00+09:00`);
const won = (n) => `${n.toLocaleString('ko-KR')}원`;
const short = (artist) => {
  const m = artist.match(/^([^(\[「"]+?)\s*\(([^)]*)\)/);
  const head = (m ? m[1] : artist).trim();
  if (/[가-힣]/.test(head) || !m) return head;
  const inner = m[2].split('/')[0].trim();
  return /[가-힣]/.test(inner) ? inner : head;
};

const CSS = `
  @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
  * { box-sizing:border-box; margin:0; padding:0; }
  :root { --bg:#11100e; --card:#1a1816; --card-2:#221f1c; --line:#2e2a26; --line-2:#403b35; --fg:#f3eee4; --fg-2:#cfc8bb; --fg-3:#aaa397; --muted:#8c867c; --cheese:#ef8a3a; --eye:#d3d65c; --pink:#ff5fa2; --ink:#11100e; }
  body { width:1080px; height:1350px; background:var(--bg); color:var(--fg); font-family:Pretendard,'Apple SD Gothic Neo',sans-serif; overflow:hidden; }
  .s { position:relative; width:1080px; height:1350px; padding:84px 80px 0; display:flex; flex-direction:column; }
  .chip { align-self:flex-start; display:inline-flex; gap:14px; align-items:center; font-size:30px; font-weight:800; color:var(--fg-2); border:2px solid var(--line-2); border-radius:8px; padding:10px 20px; letter-spacing:-0.02em; }
  .chip b { color:var(--cheese); font-weight:800; }
  h1 { font-size:104px; line-height:1.1; font-weight:900; letter-spacing:-0.055em; margin-top:34px; }
  h2 { font-size:76px; line-height:1.14; font-weight:900; letter-spacing:-0.05em; margin-top:34px; }
  em { font-style:normal; color:var(--cheese); }
  .eye { color:var(--eye); }
  .sub { font-size:36px; color:var(--fg-3); margin-top:22px; letter-spacing:-0.02em; line-height:1.45; }
  .foot { position:absolute; left:80px; right:80px; bottom:58px; display:flex; align-items:center; justify-content:space-between; font-size:26px; color:var(--muted); }
  .brand { display:flex; align-items:center; gap:14px; font-size:32px; font-weight:900; color:var(--fg); letter-spacing:-0.04em; }
  .brand svg { width:58px; height:auto; }
  .chk { font-variant-numeric:tabular-nums; }
  .pcat { position:absolute; right:56px; bottom:130px; }
  .poster { border-radius:12px; overflow:hidden; border:2px solid var(--line-2); background:var(--card); }
  .poster img { display:block; width:100%; height:100%; object-fit:cover; }
  /* 말풍선: 고양이 얼굴 + 이름 + 한마디 */
  .talks { display:flex; flex-direction:column; gap:36px; margin-top:56px; }
  .talk { display:flex; gap:20px; align-items:flex-start; }
  .talk.r { flex-direction:row-reverse; }
  .who { flex:none; width:150px; text-align:center; font-size:26px; font-weight:700; color:var(--muted); }
  .who svg { width:140px; height:auto; display:block; margin:0 auto 6px; }
  .bubble { max-width:760px; background:var(--card-2); border:2px solid var(--line); border-radius:32px; padding:32px 40px; font-size:44px; line-height:1.45; letter-spacing:-0.02em; color:var(--fg); word-break:keep-all; }
  .talk.r .bubble { background:#2a2420; }
  /* 오픈 목록 */
  .rows { margin-top:40px; border-top:2px solid var(--line); }
  .row { display:grid; grid-template-columns:148px 1fr; gap:34px; align-items:center; padding:22px 0; border-bottom:2px solid var(--line); }
  .row .poster { width:148px; height:196px; border-radius:8px; }
  .row .t { font-size:36px; color:var(--eye); font-weight:800; font-variant-numeric:tabular-nums; }
  .row .a { font-size:48px; font-weight:800; letter-spacing:-0.03em; margin-top:2px; line-height:1.2; }
  .row .m { font-size:30px; color:var(--muted); margin-top:6px; }
  /* 정보 표 */
  table { width:100%; border-collapse:collapse; margin-top:40px; font-size:36px; }
  th, td { text-align:left; padding:24px 6px; border-bottom:2px solid var(--line); vertical-align:top; letter-spacing:-0.02em; }
  th { color:var(--muted); font-weight:600; width:230px; font-size:32px; padding-top:28px; }
  td { color:var(--fg); font-weight:700; }
  /* 셋리스트 */
  .set { columns:2; column-gap:56px; margin-top:40px; font-size:29px; line-height:1.36; }
  .set li { break-inside:avoid; list-style:none; padding:9px 0; border-bottom:2px solid var(--line); display:flex; gap:16px; }
  .set li span { color:var(--muted); width:40px; flex:none; text-align:right; font-variant-numeric:tabular-nums; }
  .set li.enc { color:var(--cheese); }
  .src { position:absolute; left:80px; right:80px; bottom:128px; font-size:26px; color:var(--muted); line-height:1.4; }

  /* 포스터 중심 표지 */
  .hero { display:flex; gap:40px; align-items:flex-start; }
  .hero .poster { flex:none; height:800px; border-radius:14px; }
  .hero .poster img { object-fit:contain; background:var(--card); }
  .side { flex:1; display:flex; flex-direction:column; gap:22px; min-width:0; height:800px; }
  .side .chip { font-size:26px; padding:8px 16px; }
  .side .big { font-size:64px; font-weight:900; letter-spacing:-0.04em; line-height:1.05; }
  .side .lab { font-size:24px; color:var(--muted); margin-bottom:-14px; }
  .side .stk { margin-top:auto; align-self:flex-end; }
  .side .stk svg { width:150px; height:auto; display:block; }
  .ht { word-break:keep-all; font-size:84px; line-height:1.12; font-weight:900; letter-spacing:-0.05em; margin-top:40px; }
  .hs { font-size:32px; color:var(--fg-3); margin-top:14px; letter-spacing:-0.02em; }
  .credit { position:absolute; left:0; right:0; bottom:66px; text-align:center; font-size:22px; color:var(--faint,#6e685f); }
  .mosaic { display:grid; grid-template-columns:repeat(3, 1fr); gap:14px; }
  .mosaic .poster { aspect-ratio:3 / 4; border-radius:10px; }
  .mosaic .poster img { object-fit:contain; background:var(--card); }
  .shotbox { margin-top:40px; align-self:center; border:2px solid var(--line-2); border-radius:24px; overflow:hidden; }
  .shotbox img { display:block; }
  .cta { margin-top:48px; align-self:flex-start; font-size:40px; font-weight:800; color:var(--ink); background:var(--fg); border-radius:8px; padding:24px 36px; letter-spacing:-0.03em; }
`;
const foot = (n, total, check) => `<div class="foot"><div class="brand">${cat('face', 'cheese', 58)}직관냥</div><div class="chk">${check ? `${check} · ` : ''}${n} / ${total}</div></div>`;
const talk = (who, text, right = false) => `<div class="talk${right ? ' r' : ''}"><div class="who">${cat('face', who === '노을이' ? 'cheese' : 'godeung', 104)}${who}</div><div class="bubble">${text}</div></div>`;
const chip = (name, no) => `<div class="chip">${name}<b>${no}</b></div>`;

// ── 데이터
const week = [];
const t0 = Date.parse('2026-12-13T00:00:00+09:00'), t1 = Date.parse('2026-12-21T00:00:00+09:00');
for (const e of events) {
  const stages = e.ticketOpens?.length ? e.ticketOpens : e.ticketOpenAt ? [{ label: '티켓 오픈', at: e.ticketOpenAt }] : [];
  for (const s of stages) { const t = Date.parse(s.at); if (t >= t0 && t < t1) week.push({ e, s }); }
}
week.sort((a, b) => Date.parse(a.s.at) - Date.parse(b.s.at));
const row = ({ e, s }) => `<div class="row"><div class="poster"><img src="${poster(e)}"></div><div>
  <div class="t">${md(s.at)} ${hm(s.at)}</div><div class="a">${short(e.artist)}</div><div class="m">${s.label} · ${e.venue.replace(/\s*\(.*\)$/, '')}</div></div></div>`;

const minami = ev('minami-seoul-2027-03');
const zazen = ev('zazen-boys-seoul-2026-12');
const zset = zazen.setlists[0];
const kenshi = ev('kenshi-yonezu-ghost-incheon-2027-01');
const holo = ev('hololive-our-new-symphony-seoul-2027-01');
const myth = ev('myth-and-roid-seoul-2026-12');
const slow = ev('slowdive-seoul-2026-12');


// 포스터 중심 표지: 왼쪽 포스터(자르지 않음), 오른쪽 핵심 숫자, 아래 제목. 고양이는 구석 스티커.
const hero = (e, { series, facts, title, sub, n, total, check, who = 'cheese' }) => {
  const w = Math.round(800 * 0.72);
  return `<div class="s"><div class="hero"><div class="poster" style="width:${w}px"><img src="${poster(e)}"></div>
    <div class="side"><div class="chip">${series}</div>${facts.map(([lab, big, cls]) => `<div class="lab">${lab}</div><div class="big${cls ? ' ' + cls : ''}">${big}</div>`).join('')}
    <div class="stk">${cat('face', who, 150)}</div></div></div>
    <div class="ht">${title}</div><div class="hs">${sub}</div><div class="credit">포스터: 주최사 제공</div>${foot(n, total, check)}</div>`;
};

// ── 게시물
const posts = {
  // 연재 1: 이번 주 열리는 티켓 (월요일)
  week: [
    () => {
      const uniq = [...new Map(week.map((w) => [w.e.id, w.e])).values()];
      return `<div class="s"><div class="mosaic">${uniq.slice(0, 6).map((e) => `<div class="poster"><img src="${poster(e)}"></div>`).join('')}</div>
      <div class="ht" style="font-size:80px;margin-top:36px">이번 주, 티켓이 <em>${week.length}번</em> 열려요</div>
      <div class="hs">12/14(월) – 12/18(금) · J-POP 셋 · 클래식 · 팬라이브 · 팝/락</div><div class="credit">포스터: 주최사 제공</div>${foot(1, 4, '12/12 확인')}</div>`;
    },
    () => `<div class="s">${chip('이번 주 열리는 티켓', `${md(week[0].s.at).split('(')[0]} – ${md(week[3].s.at).split('(')[0]}`)}<div class="rows">${week.slice(0, 4).map(row).join('')}</div>${foot(2, 4, '12/12 확인')}</div>`,
    () => `<div class="s">${chip('이번 주 열리는 티켓', `${md(week[4].s.at).split('(')[0]} – ${md(week[week.length - 1].s.at).split('(')[0]}`)}<div class="rows">${week.slice(4).map(row).join('')}</div>${foot(3, 4, '12/12 확인')}</div>`,
    () => `<div class="s">${chip('이번 주 열리는 티켓', '')}
      <h2>월·화 밤 8시,<br>이틀 연속이에요</h2>
      <div class="talks">
        ${talk('노을이', '인디고 라 엔드 끝나면 바로 다음 날 EVAN 선예매야!')}
        ${talk('새벽이', '알림은 공연마다 켜야 와. 프로필 링크 → 티켓오픈 일정.', true)}
      </div>${foot(4, 4, '12/12 확인')}</div>`,
  ],
  // 연재 2: 내일 열려요 (오픈 전날)
  tomorrow: [
    () => hero(minami, { series: '내일 열려요', facts: [['오픈', md(minami.ticketOpenAt), ''], ['', hm(minami.ticketOpenAt), 'eye'], ['가격', '110,000원', '']],
      title: '내일 18시, 미나미', sub: `${dmd(minami.startDate)}·${dmd(minami.endDate)} ${minami.venue} · 예스24`, n: 1, total: 4, check: '12/05 확인' }),
    () => `<div class="s">${chip('내일 열려요', '미나미')}
      <h2>열기 전에<br>이것만 보고 가요</h2>
      <table>
        <tr><th>오픈</th><td><span class="eye">${md(minami.ticketOpenAt)} ${hm(minami.ticketOpenAt)}</span> · 예스24 티켓</td></tr>
        <tr><th>공연</th><td>${dmd(minami.startDate)}·${dmd(minami.endDate)} ${minami.facts.startTime}</td></tr>
        <tr><th>가격</th><td>${minami.prices.map((p) => p.label).join(' · ')}<br>모두 ${won(minami.prices[0].price)}</td></tr>
        <tr><th>매수</th><td>${minami.facts.items[0].value}</td></tr>
        <tr><th>관람</th><td>${minami.facts.age}</td></tr>
      </table>
      <p class="src">출처: ${minami.facts.source.label} · ${minami.facts.checkedAt.slice(5).replace('-', '/')} 확인</p>${foot(2, 4, '12/05 확인')}</div>`,
    () => `<div class="s">${chip('내일 열려요', '미나미')}
      <h2>'도메스틱한 그녀'<br>오프닝 부른 그 미나미</h2>
      <div class="talks">
        ${talk('노을이', '「カワキヲアメク」! 그 노래를 서울에서 듣는다고?')}
        ${talk('새벽이', '스탠딩도 지정석도 110,000원. 고민은 자리 말고 날짜로.', true)}
        ${talk('노을이', '회차별 1인 2매래. 같이 갈 사람 먼저 정하자.')}
      </div>${foot(3, 4, '12/05 확인')}</div>`,
    () => `<div class="s">${chip('내일 열려요', '미나미')}
      <h2>오늘 밤에<br><em>한 판</em>만</h2>
      <p class="sub">빈 좌석 잡기 30초 · 프로필 링크 → 도구</p>
      <div class="shotbox" style="width:860px"><img src="${shot('practice-seats')}" style="width:860px"></div>${foot(4, 4, '')}</div>`,
  ],
  // 연재 3: 지난 공연 셋리스트 (공연 다음 날)
  setlist: [
    () => hero(zazen, { series: '어젯밤 셋리스트', facts: [['공연', dmd(zset.date), ''], ['곡 수', `${zset.songs.length}곡`, ''], ['앵콜', '2곡', '']],
      title: '자젠보이즈 서울, <em>21곡</em>', sub: `${dmd(zset.date)} ${zset.venue}`, n: 1, total: 3, check: 'setlist.fm', who: 'godeung' }),
    () => `<div class="s">${chip('어젯밤 셋리스트', '자젠보이즈')}
      <ol class="set">${zset.songs.map((s, i) => `<li class="${s.startsWith('(앵콜)') ? 'enc' : ''}"><span>${i + 1}</span>${s.replace('(앵콜) ', '앵콜 · ')}</li>`).join('')}</ol>${foot(2, 3, 'setlist.fm')}</div>`,
    () => `<div class="s">${chip('어젯밤 셋리스트', '자젠보이즈')}
      <h2>앵콜은<br><em>두 곡</em>이었어요</h2>
      <div class="talks">
        ${talk('노을이', '마지막이 「Asobi」였대. 다녀온 사람 손!')}
        ${talk('새벽이', '못 간 사람은 셋리스트대로 플레이리스트 만들면 돼.', true)}
      </div>
      <p class="src">출처: setlist.fm 자젠보이즈 2026-12-06 무신사 개러지</p>${foot(3, 3, 'setlist.fm')}</div>`,
  ],
  // 연재 4: 처음 듣는 사람에게 한 곡
  song: [
    () => hero(kenshi, { series: '처음이면 이 한 곡', facts: [['한 곡', 'Lemon', ''], ['공연', '1/14–1/17', ''], ['', '인스파이어<br>아레나', '']],
      title: "처음이면 <em>'Lemon'</em>부터", sub: '요네즈 켄시 · 드라마 \'언내추럴\' 주제가', n: 1, total: 3, check: '12/01 확인' }),
    () => `<div class="s">${chip('처음이면 이 한 곡', 'Lemon')}
      <h2>드라마 '언내추럴'의<br>주제가예요</h2>
      <div class="talks">
        ${talk('노을이', '멜로디부터 들어 봐. 가사는 그다음에.')}
        ${talk('새벽이', '공식 채널 영상이 공연 페이지에 바로 붙어 있어.', true)}
      </div>
      <p class="src">출처: 영문 위키백과 Lemon (Kenshi Yonezu song) · 영상: Kenshi Yonezu 米津玄師 공식 채널</p>${foot(2, 3, '12/01 확인')}</div>`,
    () => `<div class="s">${chip('처음이면 이 한 곡', 'Lemon')}
      <h2>한 곡 듣고 나면<br>공연이 궁금해져요</h2>
      <p class="sub">${dmd(kenshi.startDate)}–${dmd(kenshi.endDate)} ${kenshi.venue} · 셔틀·막차까지 공연 페이지에</p>
      <div class="cta">프로필 링크 → 요네즈 켄시</div>
      <div class="pcat">${cat('cheer', 'duo', 560)}</div>${foot(3, 3, '')}</div>`,
  ],
  // 격자를 채울 표지만(같은 연재의 다른 회차)
  extra: [
    () => hero(holo, { series: '내일 열려요', facts: [['오픈', md(holo.ticketOpenAt), ''], ['', hm(holo.ticketOpenAt), 'eye'], ['예매', '멜론티켓<br>단독', '']],
      title: '내일 18시, 홀로라이브 오케스트라', sub: `${dmd(holo.startDate)}·${dmd(holo.endDate)} ${holo.venue}`, n: 1, total: 4, check: '12/12 확인' }),
    () => hero(myth, { series: '처음이면 이 한 곡', facts: [['한 곡', 'STYX<br>HELIX', ''], ['공연', dmd(myth.startDate), '']],
      title: "처음이면 <em>'STYX HELIX'</em>", sub: "MYTH & ROID · 'Re:제로' 첫 엔딩 · 상상마당 라이브홀", n: 1, total: 3, check: '12/01 확인', who: 'godeung' }),
    () => hero(slow, { series: '어젯밤 셋리스트', facts: [['공연', dmd(slow.setlists[0].date), ''], ['곡 수', `${slow.setlists[0].songs.length}곡`, '']],
      title: `슬로우다이브 서울, <em>${slow.setlists[0].songs.length}곡</em>`, sub: `${dmd(slow.setlists[0].date)} ${slow.setlists[0].venue}`, n: 1, total: 3, check: 'setlist.fm' }),
  ],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
for (const [post, slides] of Object.entries(posts)) {
  for (let i = 0; i < slides.length; i++) {
    await page.setContent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${slides[i]()}</body></html>`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(out, `${post}-${String(i + 1).padStart(2, '0')}.png`);
    await page.screenshot({ path: file });
    console.log('saved', path.basename(file));
  }
}

// ── 프로필 첫 화면(폰 390x844, 3배). 격자는 최신 순: 고정 2개 → 연재 표지
const pin = (f) => path.join(out, '..', '2026-12-first-posts', f);
const grid = [
  { f: pin('post1-01.png'), pin: true }, { f: pin('post2-01.png'), pin: true }, { f: path.join(out, 'song-01.png') },
  { f: path.join(out, 'tomorrow-01.png') }, { f: path.join(out, 'week-01.png') }, { f: path.join(out, 'setlist-01.png') },
  { f: path.join(out, 'extra-02.png') }, { f: path.join(out, 'extra-01.png') }, { f: path.join(out, 'extra-03.png') },
].filter((g) => existsSync(g.f));
const PCSS = `
  @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
  * { box-sizing:border-box; margin:0; padding:0; }
  body { width:390px; height:844px; background:#0c0b0a; color:#f3eee4; font-family:Pretendard,'Apple SD Gothic Neo',sans-serif; overflow:hidden; font-size:14px; }
  .bar { height:46px; display:flex; align-items:center; justify-content:space-between; padding:0 26px; font-weight:700; font-size:15px; }
  .top { height:44px; display:flex; align-items:center; padding:0 16px; gap:6px; font-size:20px; font-weight:800; letter-spacing:-0.02em; }
  .top small { font-size:12px; color:#8c867c; font-weight:600; }
  .hd { display:flex; align-items:center; gap:22px; padding:6px 16px 0; }
  .av { width:86px; height:86px; border-radius:50%; background:#1a1816; border:1px solid #403b35; display:flex; align-items:center; justify-content:center; overflow:hidden; flex:none; }
  .av svg { width:84px; height:auto; margin-top:10px; }
  .st { display:flex; gap:22px; text-align:center; }
  .st b { display:block; font-size:16px; } .st span { font-size:12.5px; color:#cfc8bb; }
  .bio { padding:12px 16px 0; font-size:13.5px; line-height:1.45; }
  .bio b { font-size:14px; } .bio .c { color:#aaa397; } .bio a { color:#e0b88a; text-decoration:none; font-weight:600; }
  .btns { display:flex; gap:6px; padding:12px 16px 0; }
  .btns div { flex:1; text-align:center; background:#221f1c; border-radius:8px; padding:7px 0; font-size:13px; font-weight:700; }
  .hl { display:flex; gap:14px; padding:14px 16px 0; }
  .hl div { width:62px; text-align:center; font-size:11.5px; color:#cfc8bb; }
  .hl i { display:flex; width:62px; height:62px; border-radius:50%; border:1px solid #403b35; background:#1a1816; align-items:center; justify-content:center; margin-bottom:5px; overflow:hidden; }
  .hl i svg { width:58px; height:auto; margin-top:8px; }
  .tabs { display:flex; margin-top:14px; border-bottom:1px solid #2e2a26; }
  .tabs div { flex:1; text-align:center; padding:9px 0; font-size:12px; color:#8c867c; }
  .tabs div.on { color:#f3eee4; border-bottom:1.5px solid #f3eee4; font-weight:700; }
  .grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:1.5px; }
  .grid div { position:relative; aspect-ratio:3 / 4; overflow:hidden; background:#1a1816; }
  .grid img { width:100%; height:100%; object-fit:cover; object-position:top; display:block; }
  .grid .p { position:absolute; top:6px; right:6px; width:18px; height:18px; border-radius:50%; background:rgba(0,0,0,.55); font-size:10px; display:flex; align-items:center; justify-content:center; }
`;
const hlIcon = (pose, who) => `<i>${mascotSvg(pose, who, 58, false)}</i>`;
const profile = `<div class="bar"><span>9:41</span><span></span></div>
  <div class="top">jikgwannyang <small>▾</small></div>
  <div class="hd"><div class="av">${mascotSvg('face', 'duo', 84, false)}</div>
    <div class="st"><div><b>${grid.length}</b><span>게시물</span></div><div><b>0</b><span>팔로워</span></div><div><b>0</b><span>팔로잉</span></div></div></div>
  <div class="bio"><b>직관냥 · 내한 티켓팅</b><br>새벽이랑 노을이가 같이 시계 봐 줘요<br><span class="c">월 이번 주 티켓 · 오픈 전날 · 셋리스트 · 한 곡</span><br><a>jikgwannyang.com</a></div>
  <div class="btns"><div>팔로우</div><div>메시지</div></div>
  <div class="hl"><div>${hlIcon('face', 'cheese')}사용법</div><div>${hlIcon('watch', 'godeung')}이번 주</div><div>${hlIcon('ticket', 'cheese')}내일 열려요</div><div>${hlIcon('cheer', 'godeung')}셋리스트</div><div>${hlIcon('heart', 'cheese')}한 곡</div></div>
  <div class="tabs"><div class="on">게시물</div><div>릴스</div><div>태그됨</div></div>
  <div class="grid">${grid.map((g) => `<div><img src="${b64(g.f, 'image/png')}">${g.pin ? '<span class="p"><svg viewBox="0 0 10 12" width="9"><path d="M3 0h4v1L6 2v3l2 2v1H2V7l2-2V2L3 1z" fill="#fff"/><path d="M5 8v4" stroke="#fff" stroke-width="1.2"/></svg></span>' : ''}</div>`).join('')}</div>`;
const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
await p2.setContent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${PCSS}</style></head><body>${profile}</body></html>`, { waitUntil: 'networkidle' });
await p2.evaluate(() => document.fonts.ready);
await p2.screenshot({ path: path.join(out, '00-profile.png') });
console.log('saved 00-profile.png');
await browser.close();
