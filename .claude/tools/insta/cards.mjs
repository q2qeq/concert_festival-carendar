// 인스타 카드 공통 부품: 데이터 읽기, 날짜 표기, CSS, 표지·말풍선·바닥줄, 렌더링.
// make-series.mjs가 쓴다(make-concept.mjs는 12/12 시안 그대로 둔다).
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { mascotSvg } from '../../../src/lib/mascot.mjs';
import { formSvg } from './poses.mjs';

export const ROOT = new URL('../../../', import.meta.url);
export const events = JSON.parse(readFileSync(new URL('src/data/events.json', ROOT)));
export const ev = (id) => {
  const e = events.find((x) => x.id === id);
  if (!e) throw new Error(`공연 id를 찾을 수 없어요: ${id}`);
  return e;
};
const b64 = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
export const imgData = (file) => b64(file, file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
// 큰 원본(marketing/instagram/assets/posters/<id>.jpg|png)이 있으면 먼저 쓴다
export const poster = (e) => {
  for (const ext of ['jpg', 'png']) {
    const f = new URL(`marketing/instagram/assets/posters/${e.id}.${ext}`, ROOT);
    if (existsSync(f)) return imgData(f.pathname);
  }
  return e.posterUrl ? imgData(new URL(`public${e.posterUrl}`, ROOT).pathname) : '';
};
export const cat = (pose, who, size) => mascotSvg(pose, who, size, false);
export { formSvg };

export const WD = ['일', '월', '화', '수', '목', '금', '토'];
const kst = (iso) => new Date(Date.parse(iso) + 9 * 3600_000);
export const md = (iso) => { const d = kst(iso); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]})`; };
export const hm = (iso) => { const d = kst(iso); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
export const wd = (iso) => WD[kst(iso).getUTCDay()];
export const dmd = (ymd) => md(`${ymd}T00:00:00+09:00`);
export const won = (n) => `${n.toLocaleString('ko-KR')}원`;
export const todayKst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
export const mmdd = (ymd) => `${ymd.slice(5, 7)}/${ymd.slice(8, 10)}`;
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// 아티스트 이름: 한글 표기가 있으면 한글로(예: 'Minami (미나미)' → '미나미')
export const short = (artist) => {
  const m = artist.match(/^([^(\[「"]+?)\s*\(([^)]*)\)/);
  const head = (m ? m[1] : artist.split(/[\[「"]/)[0]).trim();
  if (/[가-힣]/.test(head) || !m) return head;
  const inner = m[2].split('/')[0].trim();
  return /[가-힣]/.test(inner) ? inner : head;
};
// 조사: 마지막 글자 받침으로 고른다. 한글이 아니면 받침 없는 쪽(영문 이름은 대개 모음으로 읽힌다)
export const josa = (word, withF, without) => {
  const c = word.trim().slice(-1).charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return word + (((c - 0xac00) % 28) ? withF : without);
  if (/[0-9]$/.test(word)) return word + ('013678'.includes(word.slice(-1)) ? withF : without);
  return word + without;
};
// 스토리·글처럼 좁은 곳에 쓰는 더 짧은 이름: ' & '·따옴표 앞까지, 그래도 길면 앞 단어 몇 개
export const tiny = (artist) => {
  let t = short(artist).split(/\s+&\s+|\s+'|\s+"|\s+[-–]\s+/)[0].trim();
  if (t.length > 16) t = t.split(/\s+/).slice(0, 3).join(' ');
  return t;
};
export const venueShort = (v) => v.replace(/\s*\(.*\)$/, '');

// 예매처 이름: 링크 표기가 제각각이라 묶는다. 링크가 없으면 소개문에서 찾는다
const VENDOR = [[/NOL|인터파크|야놀자/i, 'NOL 티켓'], [/예스24|YES24/i, '예스24'], [/멜론/, '멜론티켓'], [/티켓링크/, '티켓링크']];
export const vendorOf = (e) => {
  const names = new Set();
  const pick = (s) => { for (const [re, name] of VENDOR) if (re.test(s)) names.add(name); };
  (e.ticketLinks || []).forEach((l) => pick(`${l.vendor} ${l.url}`));
  if (e.ticketUrl) pick(e.ticketUrl);
  if (!names.size && e.description) pick(e.description);
  return [...names].join(' · ');
};
export const stagesOf = (e) => (e.ticketOpens?.length ? e.ticketOpens : e.ticketOpenAt ? [{ label: '티켓 오픈', at: e.ticketOpenAt }] : [])
  .slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
export const priceText = (e) => {
  if (!e.prices?.length) return '';
  const ps = e.prices.map((p) => p.price);
  const lo = Math.min(...ps), hi = Math.max(...ps);
  return lo === hi ? won(lo) : `${won(lo)} – ${won(hi)}`;
};
export const GENRE_TAG = { 'J-POP': ['#제이팝', '#jpop'], '가요': ['#콘서트'], '팝': ['#팝'], '팝/락': ['#밴드'], '클래식': ['#클래식'], '재즈/내한': ['#재즈'], '페스티벌': ['#페스티벌'] };
// 해시태그는 글자·숫자·밑줄만 이어진다(&, ~, - 에서 끊긴다). 긴 공연명은 태그로 쓰지 않는다.
const tagOf = (x) => x.replace(/[^\p{L}\p{N}_]/gu, '');
export const nameTags = (e) => {
  const tags = new Set();
  const add = (x) => { const t = tagOf(x); if (t && t.length <= 20) tags.add(`#${t}`); };
  add(short(e.artist));
  const m = e.artist.match(/\(([^)]*)\)/);
  if (m) m[1].split('/').forEach(add);
  add(e.artist.split('(')[0]);
  return [...tags].slice(0, 3);
};

export const CSS = `
  @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
  * { box-sizing:border-box; margin:0; padding:0; }
  :root { --bg:#11100e; --card:#1a1816; --card-2:#221f1c; --line:#2e2a26; --line-2:#403b35; --fg:#f3eee4; --fg-2:#cfc8bb; --fg-3:#aaa397; --muted:#8c867c; --faint:#6e685f; --cheese:#ef8a3a; --eye:#d3d65c; --pink:#ff5fa2; --ink:#11100e; }
  body { background:var(--bg); color:var(--fg); font-family:Pretendard,'Apple SD Gothic Neo',sans-serif; overflow:hidden; }
  .s { position:relative; width:1080px; height:1350px; padding:84px 80px 0; display:flex; flex-direction:column; }
  .v { position:relative; width:1080px; height:1920px; padding:290px 90px 0; display:flex; flex-direction:column; }
  .chip { align-self:flex-start; display:inline-flex; gap:14px; align-items:center; font-size:30px; font-weight:800; color:var(--fg-2); border:2px solid var(--line-2); border-radius:8px; padding:10px 20px; letter-spacing:-0.02em; white-space:nowrap; }
  .chip b { color:var(--cheese); white-space:normal; }
  h1 { font-size:104px; line-height:1.1; font-weight:900; letter-spacing:-0.055em; margin-top:34px; word-break:keep-all; }
  h2 { font-size:72px; line-height:1.16; font-weight:900; letter-spacing:-0.05em; margin-top:34px; word-break:keep-all; }
  em { font-style:normal; color:var(--cheese); }
  .eye { color:var(--eye); }
  .sub { font-size:36px; color:var(--fg-3); margin-top:22px; letter-spacing:-0.02em; line-height:1.45; word-break:keep-all; }
  .foot { position:absolute; left:80px; right:80px; bottom:58px; display:flex; align-items:center; justify-content:space-between; font-size:26px; color:var(--muted); }
  .brand { display:flex; align-items:center; gap:14px; font-size:32px; font-weight:900; color:var(--fg); letter-spacing:-0.04em; }
  .brand svg { width:58px; height:auto; }
  .credit { position:absolute; left:0; right:0; bottom:66px; text-align:center; font-size:22px; color:var(--faint); }
  .poster { border-radius:12px; overflow:hidden; border:2px solid var(--line-2); background:var(--card); }
  .poster img { display:block; width:100%; height:100%; object-fit:contain; }
  .talks { display:flex; flex-direction:column; gap:36px; margin-top:56px; }
  .talk { display:flex; gap:20px; align-items:flex-start; } .talk.r { flex-direction:row-reverse; }
  .who { flex:none; width:150px; text-align:center; font-size:26px; font-weight:700; color:var(--muted); }
  .who svg { width:140px; height:auto; display:block; margin:0 auto 6px; }
  .bubble { max-width:760px; background:var(--card-2); border:2px solid var(--line); border-radius:32px; padding:32px 40px; font-size:44px; line-height:1.45; letter-spacing:-0.02em; word-break:keep-all; }
  .talk.r .bubble { background:#2a2420; }
  .rows { margin-top:40px; border-top:2px solid var(--line); }
  .row { display:grid; grid-template-columns:148px 1fr; gap:34px; align-items:center; padding:22px 0; border-bottom:2px solid var(--line); }
  .row .poster { width:148px; height:196px; border-radius:8px; }
  .row .t { font-size:36px; color:var(--eye); font-weight:800; font-variant-numeric:tabular-nums; }
  .row .a { font-size:48px; font-weight:800; letter-spacing:-0.03em; margin-top:2px; line-height:1.2; word-break:keep-all; }
  .row .m { font-size:30px; color:var(--muted); margin-top:6px; }
  table { width:100%; border-collapse:collapse; margin-top:40px; font-size:36px; }
  th, td { text-align:left; padding:22px 6px; border-bottom:2px solid var(--line); vertical-align:top; letter-spacing:-0.02em; word-break:keep-all; }
  th { color:var(--muted); font-weight:600; width:230px; font-size:32px; padding-top:26px; }
  td { font-weight:700; }
  .set { columns:2; column-gap:56px; margin-top:40px; font-size:29px; line-height:1.36; }
  .set li { break-inside:avoid; list-style:none; padding:9px 0; border-bottom:2px solid var(--line); display:flex; gap:16px; }
  .set li span { color:var(--muted); width:40px; flex:none; text-align:right; font-variant-numeric:tabular-nums; }
  .set li.enc { color:var(--cheese); }
  .src { position:absolute; left:80px; right:80px; bottom:128px; font-size:26px; color:var(--muted); line-height:1.4; }
  .shotbox { margin-top:40px; align-self:center; border:2px solid var(--line-2); border-radius:24px; overflow:hidden; }
  .shotbox img { display:block; }
  .cta { margin-top:48px; align-self:flex-start; font-size:40px; font-weight:800; color:var(--ink); background:var(--fg); border-radius:8px; padding:24px 36px; letter-spacing:-0.03em; }
  .hero { display:flex; gap:40px; align-items:flex-start; }
  .hero .poster { flex:none; height:800px; border-radius:14px; }
  .side { flex:1; display:flex; flex-direction:column; gap:22px; min-width:0; height:800px; }
  .side .chip { font-size:26px; padding:8px 16px; }
  .side .big { font-size:60px; font-weight:900; letter-spacing:-0.04em; line-height:1.08; word-break:keep-all; }
  .side .lab { font-size:24px; color:var(--muted); margin-bottom:-14px; }
  .side .stk { margin-top:auto; align-self:flex-end; }
  .side .stk svg { width:150px; height:auto; display:block; }
  .ht { font-size:80px; line-height:1.12; font-weight:900; letter-spacing:-0.05em; margin-top:40px; word-break:keep-all; }
  .hs { font-size:32px; color:var(--fg-3); margin-top:14px; letter-spacing:-0.02em; word-break:keep-all; }
  .mosaic { display:grid; gap:14px; }
  .mosaic .poster { aspect-ratio:3 / 4; border-radius:10px; }
`;
export const foot = (n, total, check) => `<div class="foot"><div class="brand">${cat('face', 'cheese', 58)}직관냥</div><div>${check ? `${check} · ` : ''}${n} / ${total}</div></div>`;
export const talk = (who, text, right = false) => `<div class="talk${right ? ' r' : ''}"><div class="who">${cat('face', who === '노을이' ? 'cheese' : 'godeung', 140)}${who}</div><div class="bubble">${text}</div></div>`;
export const chip = (name, b = '') => `<div class="chip">${name}${b ? `<b>${b}</b>` : ''}</div>`;
export const credit = `<div class="credit">포스터: 주최사 제공</div>`;
// 포스터 중심 표지: 왼쪽 포스터(자르지 않음) + 오른쪽 핵심 숫자 + 아래 제목
export const hero = (e, { series, facts, title, sub, n, total, check, who = 'cheese' }) => `<div class="s"><div class="hero">
  <div class="poster" style="width:576px"><img src="${poster(e)}"></div>
  <div class="side">${chip(series)}${facts.map(([lab, big, cls]) => `<div class="lab">${lab}</div><div class="big${cls ? ' ' + cls : ''}">${big}</div>`).join('')}<div class="stk">${cat('face', who, 150)}</div></div></div>
  <div class="ht">${title}</div><div class="hs">${sub}</div>${credit}${foot(n, total, check)}</div>`;

export async function render(items, out) {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const it of items) {
    const page = await browser.newPage({ viewport: { width: it.w ?? 1080, height: it.h ?? 1350 }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head><body style="width:${it.w ?? 1080}px;height:${it.h ?? 1350}px">${it.html}</body></html>`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, it.file) });
    await page.close();
    console.log('saved', path.join(out, it.file));
  }
  await browser.close();
}
