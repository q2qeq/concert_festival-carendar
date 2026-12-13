// 고양이 새 폼 한눈에 보기 시트. node forms-sheet.mjs <출력.png>
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { formSvg, FORMS } from './poses.mjs';
const NAME = { calendar: '달력 · 이번 주 열리는 티켓', clock: '자명종 · 내일 열려요', setlist: '셋리스트 종이 · 어젯밤 셋리스트', headphones: '헤드폰 · 처음이면 이 한 곡', phone: '폰 · 알림', lightstick: '응원봉 · 공연 날' };
const cells = FORMS.map((f) => `<div style="background:#1a1816;border-radius:20px;padding:20px 10px 26px;text-align:center"><div style="display:flex;justify-content:center">${formSvg(f, 'cheese', 230)}${formSvg(f, 'godeung', 230)}</div><div style="color:#f3eee4;font:800 26px Pretendard,sans-serif;margin-top:8px">${NAME[f]}</div></div>`).join('');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
await p.setContent(`<head><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css"></head><body style="background:#11100e;margin:0;padding:40px"><div style="color:#f3eee4;font:900 48px Pretendard,sans-serif;margin-bottom:24px">노을이 · 새벽이 새 폼</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px">${cells}</div></body>`, { waitUntil: 'networkidle' });
await p.screenshot({ path: process.argv[2], fullPage: true }); await b.close();
