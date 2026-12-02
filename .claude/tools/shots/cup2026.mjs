// /2026/ 공연 월드컵: 시작 → 128강 첫 판 → 64강 진출 → 16강부터 끝까지 → 결과 장면·카드. 휴대폰 크기
import { chromium, devices } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
const c = await b.newContext({ ...devices['iPhone 14'] }); const p = await c.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto('http://localhost:4321/2026/', { waitUntil: 'networkidle' });
const click = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
const shot = async (name) => { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}.png` }); };
await shot('k0-intro');
await click('.in-rounds button[data-n="128"]'); await click('#start'); await p.waitForTimeout(300);
await click('.pc:nth-child(1) [data-m="went"]');
await shot('k1-128');
for (let i = 0; i < 64; i++) { await click(`.pc:nth-child(${i % 2 ? 3 : 1}) .pc-pick`); await p.waitForTimeout(420); }
await shot('k2-stage64');
// 처음으로 → 16강 새로
await click('#st-go'); await p.waitForTimeout(200); await click('#quit'); await p.waitForTimeout(200);
await shot('k0b-resume');
await click('.in-rounds button[data-n="16"]'); await click('#start'); await p.waitForTimeout(300);
let n = 0;
while (await p.evaluate(() => document.getElementById('cup').dataset.step) !== 'reveal' && n < 40) {
  const step = await p.evaluate(() => document.getElementById('cup').dataset.step);
  if (step === 'stage') { if (n === 9) await shot('k3-stage4'); await click('#st-go'); await p.waitForTimeout(200); continue; }
  if (n % 3 === 0) await click('.pc:nth-child(1) [data-m="went"]');
  if (n % 4 === 1) await click('.pc:nth-child(3) [data-m="lost"]');
  if (n === 14) await shot('k3b-final');
  await click(`.pc:nth-child(${n % 2 ? 3 : 1}) .pc-pick`); await p.waitForTimeout(450); n++;
}
for (let i = 0; i < 5; i++) { await p.waitForTimeout(i === 4 ? 1500 : 500); await shot(`k4-rv${i}`); await click('#rv-next'); }
await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/k5-bottom.png` });
const card = await p.evaluate(() => document.getElementById('rv-card').toDataURL('image/png'));
const fs = await import('node:fs'); fs.writeFileSync(`${out}/k6-card.png`, Buffer.from(card.split(',')[1], 'base64'));
console.log('errors:', errs.join(' | ') || 'none');
await b.close();
