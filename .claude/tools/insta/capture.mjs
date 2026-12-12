// 인스타 슬라이드에 넣을 사이트 화면을 폰 크기(iPhone 14, 3배)로 찍는다. 로컬 미리보기 기준.
//   node capture.mjs <출력폴더> [기준주소=http://localhost:4321]
// 기능 부분만 잘라 찍는다(clip). 연말 띠·눈은 숨긴다.
import { chromium, devices } from '../shots/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'out';
const base = process.argv[3] ?? 'http://localhost:4321';
mkdirSync(out, { recursive: true });
const HIDE = '.new-banner, .xmas-snow { display: none !important; }';

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 3 });
const page = await ctx.newPage();

async function open(url) {
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: HIDE });
  await page.waitForTimeout(800);
}
// 두 요소(위·아래)를 감싸는 영역을 찍는다. 화면 높이를 넘으면 fullPage로 찍어 자른다.
async function shot(name, topSel, bottomSel = topSel, pad = 14) {
  const a = await page.locator(topSel).first().boundingBox();
  const b = await page.locator(bottomSel).first().boundingBox();
  const sy = await page.evaluate(() => window.scrollY);
  const y = Math.max(0, a.y + sy - pad);
  const clip = { x: 0, y, width: 390, height: b.y + sy + b.height + pad - y };
  await page.screenshot({ path: path.join(out, `${name}.png`), clip, fullPage: true });
  console.log('saved', name, Math.round(clip.height));
}

// 1) 티켓오픈 일정: 첫 공연 줄(시계·구글·.ics)부터 '전체를 캘린더에 저장'까지는 길어서 첫 두 줄만
await open('/ticket-open/');
await shot('ticket-open-rows', 'li[data-open-at]', 'li[data-open-at] >> nth=1', 2);
await shot('ticket-open-bulk', '.bulk');

// 2) 취켓팅 시간: 공연 정보~캘린더 버튼
await open('/cancel-ticket/#shuttle-maroon5-seoul-2027-01');
await page.waitForTimeout(500);
await shot('cancel-ticket', '#ct-ev', '.acts');

// 3) 티켓팅 연습: 시작 화면, 빈 좌석 잡기 진행 화면
await open('/practice/');
await shot('practice-start', '#start-screen');
await open('/practice/#stage=seat');
await page.addStyleTag({ content: 'header, .xmas-lights { display: none !important; }' });
await page.waitForFunction(() => document.querySelectorAll('#stage-seats .seat').length > 0 && !document.getElementById('stage-seats').hidden, null, { timeout: 15000 });
await page.waitForFunction(() => document.querySelectorAll('#stage-seats .seat.open').length >= 2, null, { timeout: 15000, polling: 30 });
await shot('practice-seats', '#game-area', '#stage-seats');

// 폰 화면 통째(폰 테두리 안에 넣을 것): 빈 좌석 잡기, 취켓팅 시간
await open('/practice/#stage=seat');
await page.waitForFunction(() => document.querySelectorAll('#stage-seats .seat').length > 0 && !document.getElementById('stage-seats').hidden, null, { timeout: 15000 });
await page.locator('#game-area').evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'instant' }));
// 첫 라운드에 초록 좌석이 2개 이상 떠 있는 순간을 찍는다(놓친 기록이 생기기 전)
await page.waitForFunction(() => document.querySelectorAll('#stage-seats .seat.open').length >= 2, null, { timeout: 15000, polling: 30 });
await page.screenshot({ path: path.join(out, 'phone-practice.png') });
console.log('saved phone-practice');
await open('/cancel-ticket/#shuttle-maroon5-seoul-2027-01');
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, 'phone-cancel.png') });
console.log('saved phone-cancel');

// 4) 티켓팅 시계
await page.goto('https://jikgwannyang.com/ticketing-clock/', { waitUntil: 'networkidle' });
await page.addStyleTag({ content: HIDE });
await page.waitForFunction(() => !/동기화하는 중|실패/.test(document.getElementById('sync-status')?.textContent ?? ''), null, { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(1500);
await page.addStyleTag({ content: '#sync-status { display: none !important; }' });
await shot('ticketing-clock', '#clock-stage');

await browser.close();
