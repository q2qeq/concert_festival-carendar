// 릴스 영상 2편(1080x1920, 30fps, 소리 없음 — 음악은 올릴 때 인스타 음악 라이브러리에서 붙인다).
//   node make-reels.mjs <launch폴더> <concept폴더> [기준주소=http://localhost:4321]
// 1) 티켓팅 연습 한 판: /practice/#stage=seat를 녹화하고, 초록 좌석이 뜨면 사람처럼 조금 늦게 누른다.
// 2) 이번 주 열리는 티켓: 카드 4장을 차례로 보여 준다.
// make-launch.mjs가 만든 reel-*-frame.png(배경)·reel-*-cover.png(첫 장면)를 쓴다. ffmpeg 필요.
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, renameSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [launch, concept, base = 'http://localhost:4321'] = process.argv.slice(2);
const tmp = mkdtempSync(path.join(os.tmpdir(), 'reels-'));
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });

// ── 1) 연습 화면 녹화
const browser = await chromium.launch();
// deviceScaleFactor를 2로 두면 녹화가 1/4만 찍힌다. 화면을 2배로 열고 페이지를 2배 확대해 선명하게 찍는다
const ctx = await browser.newContext({ viewport: { width: 780, height: 1440 }, deviceScaleFactor: 1, recordVideo: { dir: tmp, size: { width: 780, height: 1440 } } });
const page = await ctx.newPage();
await page.goto(`${base}/practice/#stage=seat`, { waitUntil: 'domcontentloaded' });
await page.addStyleTag({ content: 'html { zoom: 2; } header, .xmas-lights, .xmas-snow, .new-banner { display:none !important; }' });
await page.waitForFunction(() => !document.getElementById('stage-seats')?.hidden, null, { timeout: 15000 });
await page.locator('#game-area').evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 16, behavior: 'instant' }));
const t0 = Date.now();
// 결과가 나올 때까지(최대 40초) 초록 좌석이 뜨면 0.25~0.4초 뒤에 그 자리를 마우스로 누른다(좌석은 pointerdown으로 받는다)
let clicks = 0;
while (Date.now() - t0 < 40000) {
  const done = await page.evaluate(() => { const r = document.getElementById('g-result'); return !!r && !r.hidden; });
  if (done) break;
  const pt = await page.evaluate(() => { const el = document.querySelector('#stage-seats .seat.open'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  if (pt) {
    await page.waitForTimeout(250 + Math.random() * 150);
    await page.mouse.click(pt.x, pt.y);
    clicks++;
  } else await page.waitForTimeout(40);
}
console.log('clicks', clicks);
await page.waitForTimeout(1500);
await page.evaluate(() => document.getElementById('g-result')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(2500);
const raw = await page.video().path();
await ctx.close();
await browser.close();
const webm = path.join(tmp, 'practice.webm');
renameSync(raw, webm);

// 표지 1초 → 배경 위에 녹화 영상(폭 860, 가운데)
const r1 = path.join(launch, 'reel-1-practice.mp4');
ff(['-loop', '1', '-t', '1.2', '-i', path.join(launch, 'reel-1-cover.png'),
  '-loop', '1', '-i', path.join(launch, 'reel-1-frame.png'), '-i', webm,
  '-filter_complex',
  '[2:v]crop=780:1100:0:0,scale=860:-2,setsar=1[v];[1:v][v]overlay=(W-w)/2:430:shortest=1,format=yuv420p,fps=30[body];[0:v]scale=1080:1920,format=yuv420p,fps=30[c];[c][body]concat=n=2:v=1[out]',
  '-map', '[out]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-movflags', '+faststart', r1]);
console.log('saved', r1);

// ── 2) 이번 주 카드 넘기기: 표지 1.2초 + 카드 4장 × 2.6초
const cards = ['week-01.png', 'week-02.png', 'week-03.png', 'week-04.png'].map((f) => path.join(concept, f));
const inputs = ['-loop', '1', '-t', '1.2', '-i', path.join(launch, 'reel-2-cover.png')];
for (const c of cards) inputs.push('-loop', '1', '-t', '2.6', '-i', path.join(launch, 'reel-2-frame.png'), '-loop', '1', '-t', '2.6', '-i', c);
let fc = '[0:v]scale=1080:1920,format=yuv420p,fps=30[s0];';
cards.forEach((_, i) => { const bg = 1 + i * 2, cd = 2 + i * 2; fc += `[${bg}:v][${cd}:v]overlay=0:285,format=yuv420p,fps=30[s${i + 1}];`; });
fc += `${Array.from({ length: cards.length + 1 }, (_, i) => `[s${i}]`).join('')}concat=n=${cards.length + 1}:v=1[out]`;
const r2 = path.join(launch, 'reel-2-week.mp4');
ff([...inputs, '-filter_complex', fc, '-map', '[out]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-movflags', '+faststart', r2]);
console.log('saved', r2);
console.log(readdirSync(tmp));
