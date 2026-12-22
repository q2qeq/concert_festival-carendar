// 티켓팅 연습 릴스(1080x1920, 30fps, 소리 없음): 연습 게임의 좌석 잡기를 실제로 한 판 하고 그 화면을 그대로 담는다.
//   node make-practice-reel.mjs <공연 id> <출력.mp4> [--zone 108] [--base https://jikgwannyang.com]
// 구역을 누르고 → 빈 좌석을 누르고(먼저 팔리면 알림을 닫고 다시) → 선택 완료 → 결과. 누르는 자리에 점이 찍힌다.
// 좁은 화면 배치를 그대로 쓰려고 432x768 화면을 2.5배로 찍는다(CDP 화면 전송을 모아 ffmpeg로 묶는다).
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ev, short, venueShort } from './cards.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const [id, outFile] = argv;
const e = ev(id);
const base = opt('base', 'https://jikgwannyang.com');
const zone = opt('zone', '108');
const tmp = mkdtempSync(path.join(os.tmpdir(), 'practice-reel-'));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
const page = await ctx.newPage();
await page.goto(`${base}/practice/#stage=seat&event=${id}`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: `header,.new-banner,.xmas-snow,.xmas-lights,.xmas-deco,footer{display:none!important}
  body{padding-top:96px!important}
  #reel-title{position:fixed;left:0;right:0;top:0;height:150px;z-index:9999;padding:74px 22px 0;background:var(--bg-deep, #0c0b0a);font-family:Pretendard,-apple-system,sans-serif;letter-spacing:-0.02em}
  #reel-title b{display:block;font-size:26px;font-weight:800;color:var(--fg,#f3eee4)}
  #reel-title span{display:block;font-size:15px;color:var(--muted,#8c867c);margin-top:4px}
  .reel-tap{position:fixed;z-index:10000;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgb(255 255 255 / .55);border:2px solid rgb(0 0 0 / .35);pointer-events:none;animation:reel-tap .45s ease-out forwards}
  @keyframes reel-tap{from{transform:scale(.5);opacity:1}to{transform:scale(1.25);opacity:0}}` });
await page.evaluate(([t, s]) => { const d = document.createElement('div'); d.id = 'reel-title'; d.innerHTML = `<b>${t}</b><span>${s}</span>`; document.body.append(d); }, ['티켓팅 연습', `${short(e.artist)} · ${venueShort(e.venue)} 배치도`]);
await page.waitForSelector('#seat-map .blk', { timeout: 20000 });
const toTop = (behavior) => page.locator('#g-feedback').evaluate((el, behavior) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 160, behavior }), behavior);
await toTop('instant');

// 화면 전송 모으기
const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });

const tap = async (loc) => {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.evaluate(([x, y]) => { const d = document.createElement('i'); d.className = 'reel-tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); setTimeout(() => d.remove(), 500); }, [x, y]);
  await page.waitForTimeout(160);
  await page.mouse.click(x, y);
};
await page.waitForTimeout(1500);
await tap(page.locator(`#seat-map .blk[aria-label*="${zone}"]`).first());
await page.waitForSelector('#seat-map circle.dot', { timeout: 8000 });
await page.waitForTimeout(1100);
for (let i = 0; i < 6; i++) {
  const free = page.locator('#seat-map circle.dot:not(.sold):not(.pick)');
  const n = await free.count();
  if (!n) break;
  await tap(free.nth(Math.min(n - 1, 3 + i * 5)));
  await page.waitForTimeout(700);
  if (await page.locator('#sim-alert').isVisible()) { await page.waitForTimeout(500); await tap(page.locator('#sim-alert-ok')); await page.waitForTimeout(500); continue; }
  if (await page.locator('#seat-map circle.dot.pick').count()) break;
}
await page.waitForTimeout(500);
await tap(page.locator('#seat-done'));
await page.waitForTimeout(1200);
if (await page.locator('#sim-alert').isVisible()) { await tap(page.locator('#sim-alert-ok')); await page.waitForTimeout(600); }
// 결과는 맨 위 띠에 나온다("좌석 확보 · 등급 · 걸린 시간"). 위로 올려 보여 주고 주소를 적는다.
await toTop('smooth');
await page.evaluate(() => { document.querySelector('#reel-title span').textContent = 'jikgwannyang.com · 프로필 링크'; });
await page.waitForTimeout(3200);
await cdp.send('Page.stopScreencast');
await page.screenshot({ path: path.join(tmp, 'last.png') });
await browser.close();

// 받은 장면마다 다음 장면까지의 시간을 적어 30fps로 묶는다
let list = '';
frames.forEach((f, i) => {
  const file = path.join(tmp, `f${String(i).padStart(5, '0')}.jpg`);
  writeFileSync(file, Buffer.from(f.data, 'base64'));
  const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.5;
  list += `file '${file}'\nduration ${dur.toFixed(4)}\n`;
});
writeFileSync(path.join(tmp, 'list.txt'), list);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'),
  '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x0c0b0a,fps=30,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-movflags', '+faststart', outFile], { stdio: 'inherit' });
console.log('frames', frames.length, 'saved', outFile, 'last', path.join(tmp, 'last.png'));
