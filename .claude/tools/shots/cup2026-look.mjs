// /2026/ 시작·경기(재생 버튼·영상)·고른 직후 장면과 첫 화면 월드컵 띠를 휴대폰·데스크톱으로 찍는다
import { chromium, devices } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
const m = await (await b.newContext({ ...devices['iPhone 14'] })).newPage();
await m.goto('http://localhost:4321/2026/', { waitUntil: 'networkidle' });
await m.screenshot({ path: `${out}/m-intro.png` });
await m.evaluate(() => document.querySelector('.in-rounds button[data-n="32"]').click()); await m.waitForTimeout(400);
await m.screenshot({ path: `${out}/m-draw.png` });
await m.waitForTimeout(500);
await m.screenshot({ path: `${out}/m-locked.png` });
await m.waitForTimeout(1200);
// 몇 판 골라서 아래 줄에 포스터가 쌓이게
for (let i = 0; i < 5; i++) { await m.evaluate((i) => document.querySelector(`.pc:nth-child(${i % 2 + 1}) .pc-pick`).click(), i); await m.waitForTimeout(450); }
await m.screenshot({ path: `${out}/m-match.png` });
const hasPlay = await m.evaluate(() => { const p = document.querySelector('.pc-play'); if (p) p.click(); return !!p; });
await m.waitForTimeout(1500);
await m.screenshot({ path: `${out}/m-play.png`, fullPage: true });
await m.evaluate(() => document.querySelector('.pc:nth-child(2) .pc-pick').click()); await m.waitForTimeout(200);
await m.screenshot({ path: `${out}/m-picked.png` });
const d = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await d.goto('http://localhost:4321/', { waitUntil: 'networkidle' });
const y = await d.evaluate(() => document.querySelector('.sg .yw')?.getBoundingClientRect().top + scrollY);
await d.evaluate((y) => scrollTo(0, y - 120), y); await d.waitForTimeout(600);
await d.screenshot({ path: `${out}/d-landing.png` });
await m.goto('http://localhost:4321/', { waitUntil: 'networkidle' });
const y2 = await m.evaluate(() => document.querySelector('.sg .yw')?.getBoundingClientRect().top + scrollY);
await m.evaluate((y) => scrollTo(0, y - 80), y2); await m.waitForTimeout(600);
await m.screenshot({ path: `${out}/m-landing.png` });
console.log('play button:', hasPlay);
await b.close();
