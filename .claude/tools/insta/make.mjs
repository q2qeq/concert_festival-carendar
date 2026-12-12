// 인스타 첫 게시물 슬라이드(1080x1350)를 만든다. 사이트 화면 캡처(capture.mjs 결과)를 넣는다.
//   node capture.mjs <shots폴더>   → 먼저 화면 캡처
//   node make.mjs <shots폴더> <출력폴더>
// 색은 사이트 BaseLayout :root 값을 그대로 쓴다. 그라데이션·이모지 없음. 고양이는 시즌 차림 없이.
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { mascotSvg } from '../../../src/lib/mascot.mjs';

const shots = process.argv[2];
const out = process.argv[3];
mkdirSync(out, { recursive: true });
const img = (name) => `data:image/png;base64,${readFileSync(path.join(shots, `${name}.png`)).toString('base64')}`;
const cat = (pose, who, size) => mascotSvg(pose, who, size, false);

const CSS = `
  @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  :root { --bg:#11100e; --card:#1a1816; --line:#2e2a26; --line-2:#403b35; --fg:#f3eee4; --fg-2:#cfc8bb; --fg-3:#aaa397; --muted:#8c867c; --cheese:#ef8a3a; --eye:#d3d65c; --pink:#ff5fa2; --ink:#11100e; }
  body { width:1080px; height:1350px; background:var(--bg); color:var(--fg); font-family:Pretendard, 'Apple SD Gothic Neo', sans-serif; overflow:hidden; }
  .s { position:relative; width:1080px; height:1350px; padding:96px 88px 0; display:flex; flex-direction:column; }
  .k { font-size:34px; font-weight:700; color:var(--muted); letter-spacing:-0.01em; }
  h1 { font-size:112px; line-height:1.08; font-weight:900; letter-spacing:-0.055em; margin-top:22px; }
  h2 { font-size:84px; line-height:1.12; font-weight:900; letter-spacing:-0.05em; }
  .sub { font-size:38px; line-height:1.5; color:var(--fg-3); margin-top:28px; letter-spacing:-0.02em; }
  em { font-style:normal; color:var(--cheese); }
  .eye { color:var(--eye); }
  .shot { margin-top:56px; align-self:center; border:2px solid var(--line-2); border-radius:28px; overflow:hidden; background:var(--bg); }
  .shot img { display:block; }
  .foot { position:absolute; left:88px; right:88px; bottom:64px; display:flex; align-items:center; justify-content:space-between; }
  .brand { display:flex; align-items:center; gap:16px; font-size:34px; font-weight:900; letter-spacing:-0.04em; }
  .brand svg { width:64px; height:auto; }
  .pg { font-size:28px; color:var(--muted); font-variant-numeric:tabular-nums; }
  .cover-cat { position:absolute; right:60px; bottom:150px; }
  .chips { display:flex; flex-wrap:wrap; gap:16px; margin-top:44px; }
  .chip { font-size:34px; font-weight:700; color:var(--fg-2); border:2px solid var(--line-2); border-radius:8px; padding:12px 22px; }
  table { width:100%; border-collapse:collapse; margin-top:56px; font-size:34px; }
  th, td { text-align:left; padding:26px 8px; border-bottom:2px solid var(--line); vertical-align:top; letter-spacing:-0.02em; }
  th { color:var(--fg); font-weight:800; width:230px; }
  td { color:var(--fg-2); line-height:1.4; }
  .note { font-size:28px; color:var(--muted); margin-top:28px; }
  .cta { margin-top:64px; display:inline-flex; align-self:flex-start; font-size:44px; font-weight:800; color:var(--ink); background:var(--fg); border-radius:8px; padding:26px 40px; letter-spacing:-0.03em; }

  .phones { display:flex; gap:48px; justify-content:center; margin-top:52px; }
  .phone { position:relative; border:12px solid #2a2622; border-radius:64px; overflow:hidden; background:#0a0908; flex:none; }
  .phone .island { position:absolute; top:14px; left:50%; transform:translateX(-50%); width:31%; height:30px; border-radius:20px; background:#000; z-index:3; }
  .phone .bar { position:absolute; top:0; left:0; right:0; height:62px; display:flex; align-items:center; justify-content:space-between; padding:0 30px; font-size:22px; font-weight:700; color:var(--fg); z-index:2; background:var(--bg); }
  .phone .bar.clear { background:transparent; }
  .phone .bar i { font-style:normal; letter-spacing:2px; font-size:18px; }
  .phone .scr { position:absolute; top:62px; left:0; right:0; bottom:0; overflow:hidden; }
  .phone .scr img { width:100%; display:block; }
  .addr { position:absolute; left:0; right:0; bottom:0; background:#1d1a17; display:flex; justify-content:center; align-items:flex-start; padding-top:14px; }
  .addr span { width:82%; text-align:center; font-size:17px; color:var(--fg-2); background:#2e2a26; border-radius:12px; padding:9px 0; }
  .lock { position:absolute; inset:0; background:#1d1a17; display:flex; flex-direction:column; align-items:center; }
  .lock .d { margin-top:96px; font-size:22px; font-weight:600; color:var(--fg-2); }
  .lock .t { font-size:112px; font-weight:800; letter-spacing:-0.03em; color:var(--fg); line-height:1; margin-top:6px; font-variant-numeric:tabular-nums; }
  .noti { margin-top:auto; margin-bottom:120px; width:88%; background:#34302b; border-radius:26px; padding:18px 20px; display:flex; gap:14px; align-items:flex-start; }
  .noti .ic { width:46px; height:46px; border-radius:11px; background:var(--fg); color:var(--ink); display:flex; flex-direction:column; align-items:center; justify-content:center; flex:none; line-height:1; }
  .noti .ic small { font-size:10px; font-weight:700; color:var(--cheese); }
  .noti .ic b { font-size:22px; font-weight:800; }
  .noti .bd { flex:1; min-width:0; }
  .noti .hd { display:flex; justify-content:space-between; font-size:16px; color:var(--fg-3); }
  .noti .ti, .cal .ev b { word-break:keep-all; }
  .noti .ti { font-size:19px; font-weight:700; color:var(--fg); margin-top:4px; line-height:1.3; }
  .noti .tm { font-size:17px; color:var(--fg-2); margin-top:3px; }
  .cal { position:absolute; inset:62px 0 0; background:#151311; padding:18px 22px; }
  .cal .mh { font-size:34px; font-weight:800; letter-spacing:-0.03em; color:var(--fg); margin:6px 0 16px; }
  .cal .day { font-size:16px; font-weight:700; color:var(--muted); margin:18px 0 8px; }
  .cal .ev { display:flex; gap:12px; padding:12px 12px; background:#211e1b; border-radius:12px; }
  .cal .ev i { width:5px; border-radius:3px; background:var(--cheese); flex:none; }
  .cal .ev b { display:block; font-size:16px; color:var(--fg); line-height:1.3; font-weight:700; }
  .cal .ev span { display:block; font-size:14px; color:var(--fg-3); margin-top:2px; }
  .cap { display:flex; gap:48px; justify-content:center; margin-top:18px; font-size:26px; color:var(--muted); }
  .cap span { text-align:center; }

  .stack { width:90%; margin-top:44px; display:flex; flex-direction:column; gap:12px; }
  .pn { background:#2b2724; border-radius:24px; padding:16px 18px; display:flex; gap:14px; align-items:flex-start; }
  .pn img { width:44px; height:44px; border-radius:10px; flex:none; }
  .pn .bd { flex:1; min-width:0; }
  .pn .hd { display:flex; justify-content:space-between; font-size:16px; color:var(--muted); }
  .pn .hd b { color:var(--fg-2); font-weight:700; }
  .pn .ti { font-size:19px; font-weight:800; color:var(--fg); margin-top:3px; word-break:keep-all; }
  .pn .tm { font-size:16.5px; color:var(--fg-3); margin-top:3px; line-height:1.4; word-break:keep-all; }
  .url { font-size:40px; color:var(--fg-2); margin-top:28px; font-weight:700; }
  .path { font-size:36px; color:var(--fg-3); margin-top:18px; }
`;

const foot = (n, total) => `<div class="foot"><div class="brand">${cat('face', 'cheese', 64)}직관냥</div><div class="pg">${n} / ${total}</div></div>`;
// 캡처를 폭에 맞추고 너무 길면 위쪽만 보이게 자른다
const shot = (name, width, maxH) => `<div class="shot" style="width:${width}px;${maxH ? `max-height:${maxH}px;` : ''}"><img src="${img(name)}" style="width:${width}px"></div>`;


// 폰 테두리. inner는 화면 안쪽 HTML, w는 테두리 포함 폭(높이는 390:844 비율)
const phone = (w, inner, clearBar = false) => {
  const h = Math.round((w - 24) * 844 / 390) + 24;
  return `<div class="phone" style="width:${w}px;height:${h}px"><div class="island"></div><div class="bar${clearBar ? ' clear' : ''}"><span>${clearBar ? '' : '9:41'}</span><i></i></div>${inner}</div>`;
};
// 사이트 캡처(390x664, 브라우저 바 제외) + 아래 브라우저 주소창
const phoneShot = (name, w) => {
  const contentH = Math.round((w - 24) * 664 / 390);
  return phone(w, `<div class="scr" style="bottom:auto;height:${contentH}px"><img src="${img(name)}"></div><div class="addr" style="top:${62 + contentH}px"><span>jikgwannyang.com</span></div>`);
};
// 직관냥 푸시 알림 잠금화면: indigo la End 2/14 추가 공연 오픈(12/14 월 20:00)의 10분 전.
// 제목·본문은 api/push-send.js message() 그대로(하루 전·30분 전·10분 전 세 번), 아이콘은 public/icons/icon-192.png
const ICON = `data:image/png;base64,${readFileSync(new URL('../../../public/icons/icon-192.png', import.meta.url)).toString('base64')}`;
const pushNoti = (when, body) => `<div class="pn"><img src="${ICON}"><div class="bd"><div class="hd"><b>직관냥</b><span>${when}</span></div>
  <div class="ti">indigo la End 2/14 추가 공연</div><div class="tm">${body}</div></div></div>`;
const pushLock = (w) => phone(w, `<div class="lock"><div class="d">12월 14일 월요일</div><div class="t">19:50</div><div class="stack">
  ${pushNoti('지금', '오늘 20:00 오픈, 약 10분 남았어요. 예매 창을 띄워 두세요.')}
  ${pushNoti('20분 전', '오늘 20:00 오픈, 약 30분 남았어요. 예매 창을 띄워 두세요.')}
  ${pushNoti('어제', '내일 20:00에 열려요. 로그인과 결제수단을 미리 확인해 두세요.')}
  </div></div>`, true);

const posts = {
  post1: [
    () => `<div class="s"><p class="k">직관냥 · 티켓팅 도구</p>
      <h1>앱 설치 없이<br><em>티켓팅 알림</em></h1>
      <p class="sub">사이트에서 알림 받기만 누르면 돼요</p>
      <div class="cover-cat">${cat('ticket', 'duo', 640)}</div></div>`,
    () => `<div class="s"><h2>오픈 직전,<br><em>폰이 먼저</em> 알려줘요</h2>
      <p class="sub">하루 전 · 30분 전 · 10분 전</p>
      <div class="phones" style="margin-top:44px">${pushLock(372)}</div></div>`,
    () => `<div class="s"><h2>캘린더로도<br><em>받을 수 있어요</em></h2>
      <p class="sub">.ics로 저장하면 <span class="eye">하루 전 · 10분 전</span> 알림이 와요</p>
      ${shot('ticket-open-rows', 820, 760)}</div>`,
    () => `<div class="s"><h2>매진이어도<br><em>취소표 시간</em>은 있어요</h2>
      <p class="sub">무통장 자동 취소 · 수수료 오르기 전<br>취소 마감 직전</p>
      ${shot('cancel-ticket', 840, 700)}</div>`,
    () => `<div class="s"><h2>예매처 규칙으로<br>계산해요</h2>
      <table>
        <tr><th>NOL 티켓</th><td>관람 전날 17:00<br>전날이 토요일이면 11:00</td></tr>
        <tr><th>예스24</th><td>관람 전날 17:00 · 토요일 11:00<br>일요일·공휴일이면 앞 영업일</td></tr>
        <tr><th>멜론티켓</th><td>관람 전날 17:00 · 토요일 11:00<br>일요일·공휴일이면 앞 영업일</td></tr>
        <tr><th>티켓링크</th><td>관람 전날 17:00</td></tr>
      </table>
      <p class="note">2026년 12월 12일 각 예매처 안내 기준<br>공연별 공지가 있으면 그쪽이 우선이에요</p></div>`,
    () => `<div class="s"><h2>프로필 링크에서<br>바로 써 보세요</h2>
      <div class="cta">직관냥 → 도구</div>
      <p class="url">jikgwannyang.com</p>
      <p class="path">티켓오픈 일정 · 취켓팅 시간</p>
      <div class="cover-cat">${cat('wave', 'duo', 600)}</div></div>`,
  ],
  post2: [
    () => `<div class="s"><p class="k">직관냥 · 티켓팅 도구</p>
      <h1>30초<br><em>티켓팅 연습</em></h1>
      <p class="sub">서버 시간 보고 예매 → 대기열<br>→ 구역 고르기 → 빈 좌석 잡기</p>
      <div class="cover-cat">${cat('shock', 'duo', 640)}</div></div>`,
    () => `<div class="s"><h2>초록 좌석이 뜨면<br><em>바로 누르기</em></h2>
      <p class="sub">포도알 잡는 손을 미리 풀어요</p>
      <div class="phones" style="margin-top:44px">${phoneShot('phone-practice', 380)}</div></div>`,
    () => `<div class="s"><h2>예매처마다<br>따로 연습해요</h2>
      <div class="chips"><span class="chip">NOL 티켓</span><span class="chip">예스24</span><span class="chip">멜론티켓</span><span class="chip">티켓링크</span></div>
      ${shot('practice-start', 780, 760)}</div>`,
    () => `<div class="s"><h2>오픈 전엔<br><em>티켓팅 시계</em></h2>
      <p class="sub">표준시 서버에 맞춘 밀리초 시계</p>
      ${shot('ticketing-clock', 860)}
      <p class="sub" style="margin-top:44px">오픈 시각을 넣으면 카운트다운도 돼요</p></div>`,
    () => `<div class="s"><h2>프로필 링크에서<br>바로 해 보세요</h2>
      <div class="cta">직관냥 → 도구</div>
      <p class="url">jikgwannyang.com</p>
      <p class="path">티켓팅 연습 · 티켓팅 시계 · 취켓팅 단계</p>
      <div class="cover-cat">${cat('cheer', 'duo', 600)}</div></div>`,
  ],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
for (const [post, slides] of Object.entries(posts)) {
  for (let i = 0; i < slides.length; i++) {
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${slides[i]()}</body></html>`
      .replace(/<\/div><\/body>/, `${foot(i + 1, slides.length)}</div></body>`);
    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(out, `${post}-${String(i + 1).padStart(2, '0')}.png`);
    await page.screenshot({ path: file });
    console.log('saved', path.basename(file));
  }
}
await browser.close();
