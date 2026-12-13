// 인스타 계정 출시 키트 이미지: 프로필 사진, 하이라이트 표지, 고정 소개 게시물, 홀로라이브 '내일 열려요' 안쪽 장,
// 스토리, 릴스 표지·배경. 영상은 make-reels.mjs.
//   node make-launch.mjs <출력폴더>
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { mascotSvg } from '../../../src/lib/mascot.mjs';
import { formSvg } from './poses.mjs';

const ROOT = new URL('../../../', import.meta.url);
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const events = JSON.parse(readFileSync(new URL('src/data/events.json', ROOT)));
const ev = (id) => events.find((e) => e.id === id);
const b64 = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const poster = (e) => {
  for (const [ext, type] of [['jpg', 'image/jpeg'], ['png', 'image/png']]) {
    const f = new URL(`marketing/instagram/assets/posters/${e.id}.${ext}`, ROOT);
    if (existsSync(f)) return b64(f, type);
  }
  return b64(new URL(`public${e.posterUrl}`, ROOT), 'image/webp');
};
const cat = (pose, who, size) => mascotSvg(pose, who, size, false);
const W = ['일', '월', '화', '수', '목', '금', '토'];
const kst = (iso) => new Date(Date.parse(iso) + 9 * 3600_000);
const md = (iso) => { const d = kst(iso); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${W[d.getUTCDay()]})`; };
const hm = (iso) => { const d = kst(iso); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const dmd = (ymd) => md(`${ymd}T00:00:00+09:00`);
const won = (n) => `${n.toLocaleString('ko-KR')}원`;

const CSS = `
  @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
  * { box-sizing:border-box; margin:0; padding:0; }
  :root { --bg:#11100e; --card:#1a1816; --card-2:#221f1c; --line:#2e2a26; --line-2:#403b35; --fg:#f3eee4; --fg-2:#cfc8bb; --fg-3:#aaa397; --muted:#8c867c; --faint:#6e685f; --cheese:#ef8a3a; --eye:#d3d65c; --pink:#ff5fa2; --ink:#11100e; }
  body { background:var(--bg); color:var(--fg); font-family:Pretendard,'Apple SD Gothic Neo',sans-serif; overflow:hidden; }
  .s { position:relative; width:1080px; height:1350px; padding:84px 80px 0; display:flex; flex-direction:column; }
  .v { position:relative; width:1080px; height:1920px; padding:200px 90px 0; display:flex; flex-direction:column; }
  .chip { align-self:flex-start; display:inline-flex; gap:14px; align-items:center; font-size:30px; font-weight:800; color:var(--fg-2); border:2px solid var(--line-2); border-radius:8px; padding:10px 20px; letter-spacing:-0.02em; }
  .chip b { color:var(--cheese); }
  h1 { font-size:104px; line-height:1.1; font-weight:900; letter-spacing:-0.055em; margin-top:34px; word-break:keep-all; }
  h2 { font-size:76px; line-height:1.14; font-weight:900; letter-spacing:-0.05em; margin-top:34px; word-break:keep-all; }
  em { font-style:normal; color:var(--cheese); }
  .eye { color:var(--eye); }
  .sub { font-size:36px; color:var(--fg-3); margin-top:22px; letter-spacing:-0.02em; line-height:1.45; word-break:keep-all; }
  .foot { position:absolute; left:80px; right:80px; bottom:58px; display:flex; align-items:center; justify-content:space-between; font-size:26px; color:var(--muted); }
  .brand { display:flex; align-items:center; gap:14px; font-size:32px; font-weight:900; color:var(--fg); letter-spacing:-0.04em; }
  .brand svg { width:58px; height:auto; }
  .talks { display:flex; flex-direction:column; gap:36px; margin-top:56px; }
  .talk { display:flex; gap:20px; align-items:flex-start; } .talk.r { flex-direction:row-reverse; }
  .who { flex:none; width:150px; text-align:center; font-size:26px; font-weight:700; color:var(--muted); }
  .who svg { width:140px; height:auto; display:block; margin:0 auto 6px; }
  .bubble { max-width:760px; background:var(--card-2); border:2px solid var(--line); border-radius:32px; padding:32px 40px; font-size:44px; line-height:1.45; letter-spacing:-0.02em; word-break:keep-all; }
  .talk.r .bubble { background:#2a2420; }
  table { width:100%; border-collapse:collapse; margin-top:40px; font-size:36px; }
  th, td { text-align:left; padding:22px 6px; border-bottom:2px solid var(--line); vertical-align:top; letter-spacing:-0.02em; word-break:keep-all; }
  th { color:var(--muted); font-weight:600; width:230px; font-size:32px; padding-top:26px; }
  td { font-weight:700; }
  .src { position:absolute; left:80px; right:80px; bottom:128px; font-size:26px; color:var(--muted); line-height:1.4; }
  .card { background:var(--card); border:2px solid var(--line); border-radius:28px; }
  .cta { margin-top:48px; align-self:flex-start; font-size:40px; font-weight:800; color:var(--ink); background:var(--fg); border-radius:8px; padding:24px 36px; letter-spacing:-0.03em; }
`;
const foot = (n, total, check) => `<div class="foot"><div class="brand">${cat('face', 'cheese', 58)}직관냥</div><div>${check ? `${check} · ` : ''}${n} / ${total}</div></div>`;
const talk = (who, text, right = false) => `<div class="talk${right ? ' r' : ''}"><div class="who">${cat('face', who === '노을이' ? 'cheese' : 'godeung', 140)}${who}</div><div class="bubble">${text}</div></div>`;

const holo = ev('hololive-our-new-symphony-seoul-2027-01');
const kenshi = ev('kenshi-yonezu-ghost-incheon-2027-01');
const minami = ev('minami-seoul-2027-03');

// ── 이미지 목록: [파일, 폭, 높이, html]
const items = [];
const add = (file, w, h, html) => items.push({ file, w, h, html });

// 프로필 사진: 원으로 잘려도 두 얼굴이 다 보이게 가운데 모은다
add('profile.png', 1080, 1080, `<div style="width:1080px;height:1080px;background:#11100e;position:relative">
  <div style="position:absolute;left:70px;top:330px">${mascotSvg('face', 'godeung', 500)}</div>
  <div style="position:absolute;left:500px;top:250px">${mascotSvg('face', 'cheese', 500)}</div></div>`);

// 하이라이트 표지(9:16, 가운데 원 안에 그림)
const HL = [['hl-1-howto', 'phone', 'cheese'], ['hl-2-week', 'calendar', 'godeung'], ['hl-3-tomorrow', 'clock', 'cheese'], ['hl-4-setlist', 'setlist', 'godeung'], ['hl-5-song', 'headphones', 'cheese']];
for (const [f, form, who] of HL) {
  add(`${f}.png`, 1080, 1920, `<div style="width:1080px;height:1920px;background:#11100e;display:flex;align-items:center;justify-content:center">
    <div style="width:760px;height:760px;border-radius:50%;background:#221f1c;display:flex;align-items:center;justify-content:center;overflow:hidden">${formSvg(form, who, 600)}</div></div>`);
}

// 고정 게시물: 직관냥 소개(5장)
add('intro-01.png', 1080, 1350, `<div class="s"><div class="chip">처음 오셨다면</div>
  <h1>새벽이랑<br><em>노을이</em>예요</h1>
  <p class="sub">내한 공연 티켓팅, 같이 시계 봐 줄게요</p>
  <div style="position:absolute;left:0;right:0;bottom:120px;display:flex;justify-content:center;gap:10px">${formSvg('phone', 'godeung', 420)}${formSvg('lightstick', 'cheese', 420)}</div>${foot(1, 5)}</div>`);
add('intro-02.png', 1080, 1350, `<div class="s"><div class="chip">노을이 <b>치즈</b></div>
  <h2>티켓 열린다는 소식에<br><em>제일 먼저</em> 뛰어가요</h2>
  <div style="display:flex;gap:40px;align-items:flex-end;margin-top:40px">
    <div style="flex:none">${formSvg('lightstick', 'cheese', 440)}</div>
    <div style="font-size:38px;line-height:1.6;color:var(--fg-2);padding-bottom:60px">
      <div>좋아하는 것 <b style="color:var(--fg)">J-POP 내한</b></div><div>잘하는 것 <b style="color:var(--fg)">알림 켜기</b></div><div>입버릇 <b style="color:var(--cheese)">"열린대!"</b></div></div>
  </div>${foot(2, 5)}</div>`);
add('intro-03.png', 1080, 1350, `<div class="s"><div class="chip">새벽이 <b>고등어</b></div>
  <h2>오픈 시각, 가격,<br><em>매수 제한</em>부터 봐요</h2>
  <div style="display:flex;gap:40px;align-items:flex-end;margin-top:40px">
    <div style="flex:none">${formSvg('clock', 'godeung', 440)}</div>
    <div style="font-size:38px;line-height:1.6;color:var(--fg-2);padding-bottom:60px">
      <div>좋아하는 것 <b style="color:var(--fg)">공식 공지</b></div><div>잘하는 것 <b style="color:var(--fg)">확인 날짜 적기</b></div><div>입버릇 <b style="color:var(--cheese)">"그건 아직 몰라."</b></div></div>
  </div>${foot(3, 5)}</div>`);
const series = [['calendar', 'godeung', '이번 주 열리는 티켓', '월요일'], ['clock', 'cheese', '내일 열려요', '오픈 전날'], ['setlist', 'godeung', '어젯밤 셋리스트', '공연 다음 날'], ['headphones', 'cheese', '처음이면 이 한 곡', '주 1회']];
add('intro-04.png', 1080, 1350, `<div class="s"><div class="chip">여기서 올리는 것</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:44px">${series.map(([f, w, name, when]) => `<div class="card" style="padding:26px 24px 30px;text-align:center">
    <div style="display:flex;justify-content:center">${formSvg(f, w, 250)}</div><div style="font-size:38px;font-weight:900;letter-spacing:-0.04em;margin-top:6px">${name}</div><div style="font-size:30px;color:var(--cheese);margin-top:6px;font-weight:700">${when}</div></div>`).join('')}</div>${foot(4, 5)}</div>`);
add('intro-05.png', 1080, 1350, `<div class="s"><div class="chip">사이트에는</div>
  <h2>알림, 연습, 셔틀은<br>프로필 링크에서</h2>
  <div class="talks">
    ${talk('노을이', '공연마다 알림 켜 두면 하루 전·30분 전·10분 전에 와.')}
    ${talk('새벽이', '셔틀이랑 막차 시간도 공연 페이지에 있어.', true)}
  </div>
  <div class="cta">jikgwannyang.com</div>${foot(5, 5)}</div>`);

// 홀로라이브 '내일 열려요' 안쪽 장(표지는 concept-2026-12/extra-01)
add('holo-02.png', 1080, 1350, `<div class="s"><div class="chip">내일 열려요 <b>홀로라이브</b></div>
  <h2>열기 전에<br>이것만 보고 가요</h2>
  <table>
    <tr><th>오픈</th><td><span class="eye">${md(holo.ticketOpenAt)} ${hm(holo.ticketOpenAt)}</span> · 멜론티켓 단독</td></tr>
    <tr><th>공연</th><td>${holo.facts.items[0].rows.map((r) => `${r.label} ${r.value}`).join('<br>')} · ${holo.venue}</td></tr>
    <tr><th>가격</th><td>${holo.prices.map((p) => `${p.label} ${won(p.price)}`).join('<br>')}</td></tr>
    <tr><th>관람</th><td>${holo.facts.runningTime} · ${holo.facts.age}</td></tr>
  </table>
  <p class="src">출처: ${holo.facts.source.label} · ${holo.facts.checkedAt.slice(5).replace('-', '/')} 확인</p>${foot(2, 4, '12/12 확인')}</div>`);
add('holo-03.png', 1080, 1350, `<div class="s"><div class="chip">내일 열려요 <b>홀로라이브</b></div>
  <h2>홀로라이브 노래를<br><em>오케스트라</em>로</h2>
  <div class="talks">
    ${talk('노을이', '진솔이 지휘하는 FLASIC Symphony Orchestra & Band가 연주한대!')}
    ${talk('새벽이', '토요일은 오후 5시, 일요일은 오후 2시. 시작 시각이 달라.', true)}
  </div>${foot(3, 4, '12/12 확인')}</div>`);
add('holo-04.png', 1080, 1350, `<div class="s"><div class="chip">내일 열려요 <b>홀로라이브</b></div>
  <h2>멜론티켓은<br><em>단독</em>이에요</h2>
  <p class="sub">다른 예매처에서는 안 열려요. 18시 전에 멜론티켓 로그인부터.</p>
  <div style="position:absolute;right:70px;bottom:120px">${formSvg('clock', 'cheese', 460)}</div>
  <div class="cta">프로필 링크 → 홀로라이브</div>${foot(4, 4, '12/12 확인')}</div>`);

// 스토리(9:16). 위아래 250px은 인스타 글자·버튼이 덮으니 비운다
add('story-1-launch.png', 1080, 1920, `<div class="v" style="padding-top:300px"><div class="chip" style="font-size:36px">직관냥 인스타 시작</div>
  <h1 style="font-size:120px">같이 시계<br>봐 줄게요</h1>
  <p class="sub" style="font-size:42px">월요일엔 이번 주 열리는 티켓<br>오픈 전날엔 내일 열려요</p>
  <div style="position:absolute;left:0;right:0;bottom:330px;display:flex;justify-content:center">${formSvg('phone', 'godeung', 440)}${formSvg('lightstick', 'cheese', 440)}</div></div>`);
add('story-2-week.png', 1080, 1920, `<div class="v" style="padding-top:290px"><div class="chip" style="font-size:36px">이번 주 열리는 티켓 <b>12.14 – 12.18</b></div>
  <h1 style="font-size:110px">티켓이<br><em>8번</em> 열려요</h1>
  <div style="margin-top:50px;font-size:44px;line-height:1.75;font-weight:700">
    <div><span class="eye">월 12:00</span> Bleech 9:3 · BABO</div><div><span class="eye">월 20:00</span> 인디고 라 엔드</div>
    <div><span class="eye">화·수·목 20:00</span> EVAN 팬라이브</div><div><span class="eye">수 18:00</span> 미나미</div>
    <div><span class="eye">목 14:00</span> 이반 피셔 & BFO</div><div><span class="eye">금 18:00</span> 홀로라이브</div></div>
  <div style="position:absolute;left:90px;right:90px;bottom:300px;border:3px dashed #403b35;border-radius:20px;padding:30px;text-align:center;font-size:32px;color:#8c867c">링크 스티커 자리 → jikgwannyang.com/ticket-open/</div></div>`);
add('story-3-minami.png', 1080, 1920, `<div class="v" style="padding-top:290px"><div class="chip" style="font-size:36px">내일 열려요</div>
  <h1 style="font-size:120px">내일 <span class="eye">18:00</span><br>미나미</h1>
  <div style="margin-top:50px;display:flex;gap:40px;align-items:flex-start">
    <div style="width:430px;height:602px;border-radius:14px;overflow:hidden;border:2px solid #403b35;flex:none"><img src="${poster(minami)}" style="width:100%;height:100%;object-fit:contain"></div>
    <div style="font-size:40px;line-height:1.6;font-weight:700">예스24 티켓<br>110,000원<br>회차별 1인 2매</div></div>
  <div style="position:absolute;left:90px;right:90px;bottom:300px;border:3px dashed #403b35;border-radius:20px;padding:30px;text-align:center;font-size:32px;color:#8c867c">카운트다운 스티커 자리 → 12/16 18:00</div></div>`);

// 릴스 표지(9:16, 격자에서는 가운데 3:4만 보이니 글자는 가운데에)
add('reel-1-cover.png', 1080, 1920, `<div style="width:1080px;height:1920px;background:#11100e;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
  <div class="chip" style="align-self:center;font-size:36px">릴스</div>
  <h1 style="font-size:128px;margin-top:40px">30초<br><em>티켓팅 연습</em><br>한 판</h1>
  <div style="margin-top:50px">${formSvg('phone', 'cheese', 480)}</div></div>`);
add('reel-2-cover.png', 1080, 1920, `<div style="width:1080px;height:1920px;background:#11100e;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
  <div class="chip" style="align-self:center;font-size:36px">이번 주 열리는 티켓</div>
  <h1 style="font-size:128px;margin-top:40px">이번 주,<br>티켓이 <em>8번</em></h1>
  <div style="margin-top:50px">${formSvg('calendar', 'godeung', 480)}</div></div>`);
// 릴스 영상 배경(가운데에 영상을 얹는다)
add('reel-1-frame.png', 1080, 1920, `<div style="width:1080px;height:1920px;background:#11100e;position:relative">
  <div style="position:absolute;top:210px;left:0;right:0;text-align:center"><h1 style="font-size:84px;margin:0">초록 좌석이 뜨면<br><em>바로 누르기</em></h1></div>
  <div style="position:absolute;bottom:150px;left:0;right:0;text-align:center;font-size:40px;color:#cfc8bb;font-weight:700">프로필 링크 → 도구 → 티켓팅 연습</div>
  <div style="position:absolute;right:70px;top:190px">${cat('face', 'cheese', 130)}</div></div>`);
add('reel-2-frame.png', 1080, 1920, `<div style="width:1080px;height:1920px;background:#11100e;position:relative">
  <div style="position:absolute;bottom:230px;left:0;right:0;text-align:center;font-size:40px;color:#cfc8bb;font-weight:700">알림은 프로필 링크 → 티켓오픈 일정</div></div>`);

const browser = await chromium.launch();
for (const it of items) {
  const page = await browser.newPage({ viewport: { width: it.w, height: it.h }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head><body style="width:${it.w}px;height:${it.h}px">${it.html}</body></html>`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, it.file) });
  await page.close();
  console.log('saved', it.file);
}
await browser.close();
