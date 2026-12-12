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
  .url { font-size:40px; color:var(--fg-2); margin-top:28px; font-weight:700; }
  .path { font-size:36px; color:var(--fg-3); margin-top:18px; }
`;

const foot = (n, total) => `<div class="foot"><div class="brand">${cat('face', 'cheese', 64)}직관냥</div><div class="pg">${n} / ${total}</div></div>`;
// 캡처를 폭에 맞추고 너무 길면 위쪽만 보이게 자른다
const shot = (name, width, maxH) => `<div class="shot" style="width:${width}px;${maxH ? `max-height:${maxH}px;` : ''}"><img src="${img(name)}" style="width:${width}px"></div>`;

const posts = {
  post1: [
    () => `<div class="s"><p class="k">직관냥 · 티켓팅 도구</p>
      <h1>앱 설치 없이<br><em>티켓팅 알림</em></h1>
      <p class="sub">폰에 원래 있는 캘린더로 받아요</p>
      <div class="cover-cat">${cat('ticket', 'duo', 640)}</div></div>`,
    () => `<div class="s"><h2>티켓오픈 시각을<br>캘린더에 <em>그대로</em></h2>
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
      ${shot('practice-seats', 860)}</div>`,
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
