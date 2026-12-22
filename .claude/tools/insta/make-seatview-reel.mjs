// 3D 시야 릴스(1080x1920, 30fps, 소리 없음 — 음악은 올릴 때 인스타에서 붙인다).
// 공연 페이지의 3D 시야를 세로 화면 가득 띄우고, 등급별 자리를 차례로 날아다니며 등급·가격·무대 거리를 얹는다.
//   node make-seatview-reel.mjs <공연 id> <출력.mp4> --seats floor-seat:mid,108:5,311:5,101:5 [--dates "1월 14·16·17일"] [--base http://localhost:4321]
// 미리보기 서버(4321)와 ffmpeg가 필요하다. 가격·거리 글자는 공연 페이지에 나온 값을 그대로 읽는다.
// 시계를 멈추고 1/30초씩 넘기며 한 장씩 찍어서, 그리는 속도와 상관없이 끊기지 않는다.
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const [id, outFile] = argv;
const base = opt('base', 'http://localhost:4321');
const seats = opt('seats', 'floor-seat:mid').split(',').map((s) => s.split(':'));
const still = argv.includes('--stills'); // 장면마다 한 장만 찍어 본다
const FPS = 30;
const HOOK = 2.4, SEAT = 2.9, END = 2.4; // 초

const HIDE = `.xmas-deco,.xmas-snow,.xmas-lights,.new-banner,.sv3-hint,.sv3-tag,.sv3-still,.sv3-fallback,header{display:none!important}
.sv3-stage{position:fixed!important;inset:0!important;width:540px!important;height:960px!important;z-index:99990!important;aspect-ratio:auto!important;max-height:none!important;border:0!important;border-radius:0!important}
#reel{position:fixed;inset:0;z-index:99999;pointer-events:none;color:var(--fg);font-family:Pretendard,-apple-system,sans-serif;letter-spacing:-0.01em}
#reel *{margin:0;box-sizing:border-box}
#reel .shade{position:absolute;inset:0;background:var(--bg-deep)}
#reel .top{position:absolute;left:22px;right:58px;top:140px;padding:14px 16px 16px;background:rgb(10 9 8 / .74);border-radius:8px}
#reel .kicker{font-size:17px;font-weight:600;color:var(--fg-2)}
#reel .hook h1{font-size:37px;line-height:1.28;font-weight:800;margin-top:10px}
#reel .ladder{display:flex;gap:6px;list-style:none;padding:0}
#reel .ladder li{font-size:14px;font-weight:600;color:var(--muted);border:1px solid var(--line-2);border-radius:6px;padding:3px 9px;display:flex;align-items:center;gap:6px}
#reel .ladder li i{width:8px;height:8px;border-radius:2px;background:var(--c)}
#reel .ladder li.on{color:var(--ink);background:var(--fg);border-color:var(--fg)}
#reel .seat h2{font-size:44px;line-height:1.2;font-weight:800;margin-top:14px}
#reel .seat h2 span{font-weight:600;color:var(--fg-2);font-size:27px;margin-right:10px}
#reel .seat p{font-size:20px;font-weight:600;color:var(--fg-2);margin-top:8px}
#reel .seat p b{color:var(--fg);font-weight:700}
#reel .basis{position:absolute;left:38px;bottom:228px;font-size:12px;color:var(--fg-3)}
#reel .end{position:absolute;left:36px;right:72px;top:330px}
#reel .end img{width:150px;display:block;margin-bottom:22px}
#reel .end h1{font-size:35px;line-height:1.28;font-weight:800}
#reel .end .date{font-size:19px;font-weight:700;color:var(--cheese);margin-top:14px}
#reel .end .site{font-size:21px;font-weight:700;margin-top:34px}
#reel .end .site small{display:block;font-size:14px;font-weight:500;color:var(--fg-3);margin-top:4px}`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const open = async () => {
  await page.goto(`${base}/events/${id}/`, { waitUntil: 'load' });
  await page.addStyleTag({ content: HIDE });
  await page.waitForSelector('.sv3-stage.is-live, .sv3-stage.is-fail', { timeout: 120000 });
  if (await page.locator('.sv3-stage.is-fail').count()) throw new Error('WebGL 실패');
  await page.waitForTimeout(2500); // 전광판 포스터
};
const go = (n, r) => page.evaluate(([n, r]) => { location.hash = `seat=${n}&row=${r}`; }, [n, r]);

// 1) 자리마다 화면에 나오는 글자를 먼저 읽는다
await open();
const info = await page.evaluate(() => {
  const d = JSON.parse(document.querySelector('[data-sv3-data]').textContent);
  return { grades: d.gradeInfo.list.map((g) => ({ name: g.name, ...d.gradeInfo.labels[g.name], shade: d.gradeInfo.shade[g.name] })), venue: d.map.venue, title: document.querySelector('h1')?.textContent.trim() };
});
const caps = [];
for (const [n, r] of seats) {
  await go(n, r);
  await page.waitForTimeout(600);
  const c = await page.evaluate(() => ({ where: document.querySelector('[data-sv3-cap-where]').textContent.trim(), dist: document.querySelector('[data-sv3-cap-dist]').textContent.replace(/\s+/g, ' ').trim() }));
  const grade = info.grades.find((g) => c.dist.includes(`${g.label} `));
  const m = c.dist.match(/(본무대|돌출무대|무대)\s*([\d.~]+m)/);
  if (!grade || !m) throw new Error(`글자를 못 읽음: ${n} ${JSON.stringify(c)}`);
  caps.push({ where: c.where, grade, dist: m[2], est: /추정/.test(c.dist) });
}
const prices = info.grades.map((g) => g.price);
const won = (n) => `${n.toLocaleString('ko-KR')}원`;
const name = opt('name', info.title);
const hook = opt('hook', `${won(Math.max(...prices))} 자리와\n${won(Math.min(...prices))} 자리,\n무대는 얼마나 다를까`);
const dates = opt('dates', '');
console.log(caps.map((c) => `${c.where} · ${c.grade.label} ${won(c.grade.price)} · ${c.dist}`).join('\n'));

// 2) 시계를 잡고 다시 열어 한 장씩 찍는다
await page.clock.install();
await open();
await page.evaluate(({ info, name, hook, dates }) => {
  const el = document.createElement('div');
  el.id = 'reel';
  el.innerHTML = `<div class="shade" style="opacity:0"></div>
  <div class="top hook"><p class="kicker"></p><h1></h1></div>
  <div class="top seat" style="opacity:0"><ul class="ladder"></ul><h2><span></span><b></b></h2><p></p></div>
  <p class="basis">3D 추정 모형 · 직관냥</p>
  <div class="end" style="opacity:0"><img src="/mascot/lightstick.webp" alt=""><h1>예매 전에<br>내 자리에서 본 무대</h1><p class="date"></p><p class="site">직관냥<small>jikgwannyang.com</small></p></div>`;
  document.body.append(el);
  el.querySelector('.kicker').textContent = `${name} · ${info.venue}`;
  el.querySelector('.hook h1').innerText = hook;
  el.querySelector('.date').textContent = [name, dates].filter(Boolean).join(' · ');
  for (const g of info.grades) {
    const li = document.createElement('li');
    li.dataset.g = g.name;
    li.style.setProperty('--c', `var(--seat-${g.shade + 1})`);
    li.innerHTML = '<i></i>';
    li.append(g.label.replace(/^지정석\s*/, ''));
    el.querySelector('.ladder').append(li);
  }
  window.__reel = (s) => {
    const q = (x) => el.querySelector(x);
    q('.hook').style.opacity = s.hook;
    q('.hook').style.transform = `translateY(${(1 - s.hook) * -8}px)`;
    q('.seat').style.opacity = s.seat;
    q('.seat h2').style.transform = `translateY(${(1 - s.seat) * 8}px)`;
    q('.shade').style.opacity = s.end * 0.86;
    q('.end').style.opacity = s.end;
    q('.basis').style.opacity = 1 - s.end;
    if (s.cap) {
      for (const li of el.querySelectorAll('.ladder li')) li.classList.toggle('on', li.dataset.g === s.cap.grade.name);
      q('.seat h2 span').textContent = s.cap.grade.label;
      q('.seat h2 b').textContent = `${s.cap.grade.price.toLocaleString('ko-KR')}원`;
      q('.seat p').innerHTML = '';
      q('.seat p').append(`${s.cap.where} · 무대까지 `, Object.assign(document.createElement('b'), { textContent: s.cap.dist }), s.cap.est ? ' (추정)' : '');
    }
  };
}, { info, name, hook, dates });
await page.waitForFunction(() => { const i = document.querySelector('#reel img'); return i.complete; });

const tmp = mkdtempSync(path.join(os.tmpdir(), 'seatreel-'));
const total = HOOK + SEAT * seats.length + END;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a)); // a에서 0, b에서 1
await page.clock.pauseAt(new Date(Date.now() + 500));
let scene = -1, shown = -1, n = 0;
for (let f = 0; f < Math.round(total * FPS); f++) {
  const t = f / FPS;
  const k = t < HOOK ? -1 : Math.min(seats.length - 1, Math.floor((t - HOOK) / SEAT));
  if (k !== scene && k >= 0) { scene = k; await go(...seats[k]); }
  const local = k < 0 ? t : t - HOOK - k * SEAT; // 이 장면 안에서 흐른 시간
  const endAt = HOOK + SEAT * seats.length;
  // 자리 글자: 날아가는 동안 사라졌다가 0.45초 뒤 새 글자로 뜬다
  let seatA = 0, cap = null;
  if (k >= 0) {
    if (local < 0.18 && shown >= 0 && shown !== k) seatA = 1 - ramp(local, 0, 0.18);
    else { if (shown !== k && local >= 0.18) { shown = k; cap = caps[k]; } seatA = shown === k ? ramp(local, 0.4, 0.65) : 0; }
  }
  const end = ramp(t, endAt, endAt + 0.4);
  await page.evaluate((s) => window.__reel(s), { hook: k < 0 ? ramp(t, 0, 0.25) : 1 - ramp(t, HOOK, HOOK + 0.2), seat: seatA * (1 - end), end, cap });
  await page.clock.runFor(1000 / FPS);
  if (still && Math.abs(local - (k < 0 ? HOOK : SEAT) + 0.5) > 0.5 / FPS && t < total - 0.5 / FPS - 0.2) continue;
  await page.screenshot({ path: path.join(tmp, `f${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 94 });
  if (f % 60 === 0) console.log(`${t.toFixed(1)}s / ${total.toFixed(1)}s`);
}
await browser.close();

if (still) { console.log('stills', tmp); process.exit(0); }
mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f%04d.jpg'),
  '-vf', 'scale=1080:1920:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-movflags', '+faststart', outFile], { stdio: 'inherit' });
// 표지(첫 장면 글자가 다 뜬 프레임)
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(tmp, `f${String(Math.round((HOOK - 0.5) * FPS)).padStart(4, '0')}.jpg`), outFile.replace(/\.mp4$/, '-cover.jpg')]);
rmSync(tmp, { recursive: true, force: true });
console.log('saved', outFile);
