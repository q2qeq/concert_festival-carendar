// 프로필 첫 화면 시안(폰 390x844, 3배). 이름·소개는 upload/0_계정설정/메모.txt, 격자는 첫날 올리는 묶음에서 읽는다.
//   node make-profile.mjs [출력파일=marketing/instagram/concept-2026-12/00-profile.png]
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../../../', import.meta.url).pathname;
const UP = path.join(ROOT, 'marketing/instagram/upload');
const out = process.argv[2] ?? path.join(ROOT, 'marketing/instagram/concept-2026-12/00-profile.png');
const b64 = (f) => `data:image/${f.endsWith('.jpg') ? 'jpeg' : 'png'};base64,${readFileSync(f).toString('base64')}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const memo = readFileSync(path.join(UP, '0_계정설정/메모.txt'), 'utf8');
const user = memo.match(/^사용자 이름:\s*(\S+)/m)[1];
const name = memo.match(/^이름:\s*(.+)$/m)[1].trim();
const bio = memo.split(/^소개:\s*$/m)[1].split(/\n\s*\n/)[0].trim().split('\n');

// 첫날 폴더: 번호가 큰 것(나중에 올린 것)이 앞, 고정은 맨 앞
const day1 = readdirSync(UP).find((d) => d.startsWith('1_'));
const posts = readdirSync(path.join(UP, day1)).filter((d) => /^\d+_(게시물|릴스)/.test(d)).sort().reverse()
  .map((d) => ({ d, pin: d.includes('고정'), reel: d.includes('릴스'), f: ['1.png', '표지.png', '표지.jpg'].map((x) => path.join(UP, day1, d, x)).find(existsSync) }))
  .filter((p) => p.f);
const grid = [...posts.filter((p) => p.pin), ...posts.filter((p) => !p.pin)];
const HL = [['하이라이트-1-howto.png', '사용법'], ['하이라이트-2-week.png', '이번 주'], ['하이라이트-3-tomorrow.png', '내일 열려요']];

const CSS = `
  @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
  * { box-sizing:border-box; margin:0; padding:0; }
  body { width:390px; height:844px; background:#0c0b0a; color:#f3eee4; font-family:Pretendard,'Apple SD Gothic Neo',sans-serif; overflow:hidden; font-size:14px; }
  .bar { height:46px; display:flex; align-items:center; padding:0 26px; font-weight:700; font-size:15px; }
  .top { height:44px; display:flex; align-items:center; padding:0 16px; gap:6px; font-size:20px; font-weight:800; letter-spacing:-0.02em; }
  .top small { font-size:12px; color:#8c867c; font-weight:600; }
  .hd { display:flex; align-items:center; gap:22px; padding:6px 16px 0; }
  .av { width:86px; height:86px; border-radius:50%; border:1px solid #403b35; overflow:hidden; flex:none; }
  .av img, .hl i img { width:100%; height:100%; object-fit:cover; display:block; }
  .st { display:flex; gap:22px; text-align:center; }
  .st b { display:block; font-size:16px; } .st span { font-size:12.5px; color:#cfc8bb; }
  .bio { padding:12px 16px 0; font-size:13.5px; line-height:1.45; }
  .bio b { font-size:14px; } .bio .k { color:#8c867c; font-size:12.5px; } .bio a { color:#e0b88a; font-weight:600; }
  .btns { display:flex; gap:6px; padding:12px 16px 0; }
  .btns div { flex:1; text-align:center; background:#221f1c; border-radius:8px; padding:7px 0; font-size:13px; font-weight:700; }
  .hl { display:flex; gap:14px; padding:14px 16px 0; }
  .hl div { width:62px; text-align:center; font-size:11.5px; color:#cfc8bb; }
  .hl i { display:block; width:62px; height:62px; border-radius:50%; border:1px solid #403b35; margin-bottom:5px; overflow:hidden; }
  .tabs { display:flex; margin-top:14px; border-bottom:1px solid #2e2a26; }
  .tabs div { flex:1; text-align:center; padding:9px 0; font-size:12px; color:#8c867c; }
  .tabs div.on { color:#f3eee4; border-bottom:1.5px solid #f3eee4; font-weight:700; }
  .grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:1.5px; }
  .grid div { position:relative; aspect-ratio:3 / 4; overflow:hidden; background:#1a1816; }
  .grid img { width:100%; height:100%; object-fit:cover; object-position:center; display:block; }
  .grid .p { position:absolute; top:6px; right:6px; width:18px; height:18px; border-radius:50%; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; }
`;
const pinIcon = '<span class="p"><svg viewBox="0 0 10 12" width="9"><path d="M3 0h4v1L6 2v3l2 2v1H2V7l2-2V2L3 1z" fill="#fff"/><path d="M5 8v4" stroke="#fff" stroke-width="1.2"/></svg></span>';
const reelIcon = '<span class="p"><svg viewBox="0 0 10 10" width="8"><path d="M2 1l7 4-7 4z" fill="#fff"/></svg></span>';
const html = `<div class="bar">9:41</div>
  <div class="top">${user} <small>▾</small></div>
  <div class="hd"><div class="av"><img src="${b64(path.join(UP, '0_계정설정/프로필사진.png'))}"></div>
    <div class="st"><div><b>${grid.length}</b><span>게시물</span></div><div><b>0</b><span>팔로워</span></div><div><b>0</b><span>팔로잉</span></div></div></div>
  <div class="bio"><b>${esc(name)}</b><br><span class="k">디지털 크리에이터</span><br>${bio.map(esc).join('<br>')}<br><a>jikgwannyang.com</a></div>
  <div class="btns"><div>팔로우</div><div>메시지</div></div>
  <div class="hl">${HL.map(([f, t]) => `<div><i><img src="${b64(path.join(UP, '0_계정설정', f))}"></i>${t}</div>`).join('')}</div>
  <div class="tabs"><div class="on">게시물</div><div>릴스</div><div>태그됨</div></div>
  <div class="grid">${grid.map((g) => `<div><img src="${b64(g.f)}">${g.pin ? pinIcon : g.reel ? reelIcon : ''}</div>`).join('')}</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
await page.setContent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html}</body></html>`, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out });
console.log('saved', out);
await browser.close();
