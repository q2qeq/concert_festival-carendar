// 고정 게시물 '직관냥 소개'(5장): 공연 정보 · 3D 시야 · 티켓팅 연습을 실제 화면으로 보여 준다.
//   node make-intro.mjs [공연id=kenshi-yonezu-ghost-incheon-2027-01] [기준주소=https://jikgwannyang.com]
// 그 공연에 가격(prices)과 시야 그림(public/seatviews/events/<id>/)이 있어야 한다. 결과는 marketing/instagram/launch-2026-12/intro-01~05.png
import { chromium, devices } from '../shots/node_modules/playwright/index.mjs';
import { readdirSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, ev, poster, imgData, short, venueShort, chip, foot, credit, render } from './cards.mjs';

const id = process.argv[2] ?? 'kenshi-yonezu-ghost-incheon-2027-01';
const base = process.argv[3] ?? 'https://jikgwannyang.com';
const e = ev(id);
const root = ROOT.pathname;
const tmp = mkdtempSync(path.join(os.tmpdir(), 'insta-intro-'));
const HIDE = '.new-banner, .xmas-snow, .xmas-lights, #m-cta, #seat-toast { display:none !important; }';

// 화면 캡처(폰 390, 3배): 티켓 가격 표, 연습 좌석 선택
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 3 })).newPage();
const clipOf = async (file, topSel, bottomSel = topSel, pad = 10) => {
  const box = async (s) => { const b = await page.locator(s).first().boundingBox(); const sy = await page.evaluate(() => scrollY); return { y: b.y + sy, h: b.height }; };
  const a = await box(topSel), b = await box(bottomSel);
  const y = Math.max(0, a.y - pad);
  await page.screenshot({ path: path.join(tmp, file), fullPage: true, clip: { x: 0, y, width: 390, height: b.y + b.h + pad - y } });
  return path.join(tmp, file);
};
await page.goto(`${base}/events/${id}/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: HIDE });
const priceShot = await clipOf('price.png', '#price');
await page.goto(`${base}/practice/#stage=seat&event=${id}`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: HIDE });
await page.waitForSelector('#seat-map', { state: 'visible', timeout: 20000 });
await page.waitForTimeout(1500);
const practiceShot = await clipOf('practice.png', '#stage-site', '#seat-map', 0);
await browser.close();

const viewDir = path.join(root, 'public/seatviews/events', id);
const views = readdirSync(viewDir).filter((f) => f.endsWith('.jpg')).sort((a, b) => (a.startsWith('floor') ? -1 : b.startsWith('floor') ? 1 : a.localeCompare(b)));
const viewName = (f) => { const m = f.match(/^(\d)(\d{2})-(\d+)\.jpg$/); return m ? `${m[1]}층 ${m[1]}${m[2]}구역 ${m[3]}열` : '플로어 가운데'; };
const showcase = ['kenshi-yonezu-ghost-incheon-2027-01', 'monster-hunter-orchestra-seoul-2027-02', 'seoul-jazz-festival-2027-05', 'alien-stage-3d-live-seoul-2027-01'].map(ev);
const where = `${short(e.artist)} · ${venueShort(e.venue)}`;
const shotbox = (file, w) => `<div class="shotbox"><img src="${imgData(file)}" style="width:${w}px"></div>`;
const series = [['월요일', '이번 주 열리는 티켓'], ['오픈 전날', '내일 열려요'], ['공연 다음 날', '어젯밤 셋리스트'], ['주 1회', '처음이면 이 한 곡']];

await render([
  { file: 'intro-01.png', html: `<div class="s">${chip('직관냥')}
    <h1>공연 정보<br>3D 시야<br><em>티켓팅 연습</em></h1>
    <p class="sub">내한 · 콘서트 · 페스티벌</p>
    <div class="mosaic" style="grid-template-columns:repeat(4,1fr);margin-top:auto;margin-bottom:150px">${showcase.map((x) => `<div class="poster"><img src="${poster(x)}"></div>`).join('')}</div>
    ${credit}${foot(1, 5)}</div>` },
  { file: 'intro-02.png', html: `<div class="s">${chip('공연 정보')}
    <h2>오픈 일정 · 가격<br>예매 링크</h2><p class="sub">${where} 페이지</p>
    ${shotbox(priceShot, 880)}${foot(2, 5)}</div>` },
  { file: 'intro-03.png', html: `<div class="s">${chip('3D 시야')}
    <h2>예매 전에 내 자리에서</h2><p class="sub">${where} · ${viewName(views[0])}</p>
    <div class="shotbox" style="margin-top:32px"><img src="${imgData(path.join(viewDir, views[0]))}" style="width:920px;height:540px;object-fit:cover"></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:16px">${views.slice(1, 4).map((f) => `<div><div class="shotbox" style="margin-top:0;border-radius:12px"><img src="${imgData(path.join(viewDir, f))}" style="width:100%"></div><div style="font-size:26px;color:var(--fg-3);margin-top:10px">${viewName(f)}</div></div>`).join('')}</div>
    ${foot(3, 5)}</div>` },
  { file: 'intro-04.png', html: `<div class="s">${chip('티켓팅 연습')}
    <h2>대기열 · 보안문자<br>좌석 선택까지</h2><p class="sub">NOL · 예스24 · 멜론티켓 · 티켓링크</p>
    ${shotbox(practiceShot, 560)}${foot(4, 5)}</div>` },
  { file: 'intro-05.png', html: `<div class="s">${chip('여기서 올리는 것')}
    <table style="font-size:54px;margin-top:60px">${series.map(([when, name]) => `<tr><th style="font-size:40px;width:290px;padding:50px 6px 44px">${when}</th><td style="padding:44px 6px">${name}</td></tr>`).join('')}</table>
    <div class="cta" style="margin-top:70px">jikgwannyang.com</div>${foot(5, 5)}</div>` },
], path.join(root, 'marketing/instagram/launch-2026-12'));

// ── 같은 5장으로 고정 릴스(1080x1920, 30fps, 소리 없음). 4:5 장을 같은 바탕색 세로 화면 가운데에 두고 넘긴다.
import { execFileSync } from 'node:child_process';
const L = path.join(root, 'marketing/instagram/launch-2026-12');
const SEC = 2.8, FADE = 0.3, N = 5;
const inputs = [], fc = [];
for (let i = 1; i <= N; i++) {
  inputs.push('-loop', '1', '-t', String(SEC), '-i', path.join(L, `intro-0${i}.png`));
  fc.push(`[${i - 1}:v]pad=1080:1920:0:285:color=0x11100e,fps=30,format=yuv420p[v${i}]`);
}
let prev = 'v1';
for (let i = 2; i <= N; i++) { fc.push(`[${prev}][v${i}]xfade=transition=slideleft:duration=${FADE}:offset=${((SEC - FADE) * (i - 1)).toFixed(2)}[x${i}]`); prev = `x${i}`; }
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
ff([...inputs, '-filter_complex', fc.join(';'), '-map', `[${prev}]`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-movflags', '+faststart', path.join(L, 'intro-reel.mp4')]);
ff(['-i', path.join(L, 'intro-01.png'), '-vf', 'pad=1080:1920:0:285:color=0x11100e', '-frames:v', '1', path.join(L, 'intro-reel-cover.png')]);
console.log('saved', path.join(L, 'intro-reel.mp4'));
