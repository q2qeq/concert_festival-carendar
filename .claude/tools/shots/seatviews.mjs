// 공연장 3D 시야 그림 만들기: 블록마다 대표 자리(가운데 구역·가운데 열) 한 장씩 → public/seatviews/<공연장>/, 목록은 src/data/seatviews.json
// 구역으로 찾는 이미지 검색에 걸리고, 3D가 안 뜨는 기기에서도 보인다. 공유 카드처럼 로컬에서 만들어 커밋한다.
//   npm run build && npx astro preview --port 4321 (다른 터미널) 뒤에
//   npm run seatviews                 모든 공연장
//   npm run seatviews -- kspo-dome    그 공연장만
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const base = process.env.SEATVIEW_BASE ?? 'http://localhost:4321';
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const MAX = 6;
const manifestPath = join(root, 'src/data/seatviews.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
const p = await ctx.newPage();
await p.goto(`${base}/venues/`, { waitUntil: 'load' });
const slugs = await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="/venues/"]')].map((a) => a.getAttribute('href').split('/')[2]).filter(Boolean))]);
for (const slug of slugs) {
  if (only.length && !only.includes(slug)) continue;
  if (!only.length && process.argv.includes('--missing') && manifest[slug]) continue;
  try {
  await p.goto(`${base}/venues/${slug}/`, { waitUntil: 'load' });
  const data = await p.evaluate(() => { const e = document.querySelector('[data-sv3-data]'); return e ? JSON.parse(e.textContent) : null; });
  if (!data?.map?.sections?.length) continue;
  await p.addStyleTag({ content: '.xmas-deco, .sv3-hint, .sv3-tag { display: none !important; }' });
  // 블록(층 + 블록)마다 가운데 구역. 많으면 고르게 MAX개만
  const groups = new Map();
  for (const s of data.map.sections) { const k = `${s.floor}|${s.block}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(s); }
  let picks = [...groups.values()].map((g) => g[Math.floor(g.length / 2)]).sort((x, y) => x.floor - y.floor || x.no - y.no);
  if (picks.length > MAX) picks = Array.from({ length: MAX }, (_, i) => picks[Math.round((i * (picks.length - 1)) / (MAX - 1))]);
  const dir = join(root, 'public/seatviews', slug);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await p.locator('.sv3-stage').scrollIntoViewIfNeeded();
  await p.waitForSelector('.sv3-stage.is-live, .sv3-stage.is-fail', { timeout: 120000 });
  if (await p.locator('.sv3-stage.is-fail').count()) { console.log(slug, 'WebGL 실패'); continue; }
  const big = data.map.sections.length > 40;
  const out = [];
  for (const s of picks) {
    const row = Math.max(1, Math.ceil((data.rowsBySection[s.no] ?? 1) / 2));
    await p.evaluate(([n, r]) => { location.hash = `seat=${n}&row=${r}`; }, [s.no, row]);
    await p.waitForTimeout(big ? 2500 : 900);
    const cap = await p.evaluate(() => ({ where: document.querySelector('[data-sv3-cap-where]').textContent.trim(), dist: [...document.querySelector('[data-sv3-cap-dist]').childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() }));
    if (/무대 뒤/.test(cap.dist)) continue; // 무대 뒤 자리는 대표 그림으로 쓰지 않는다
    const file = `${s.no}-${row}.jpg`;
    await p.locator('.sv3-stage canvas').screenshot({ path: join(dir, file), type: 'jpeg', quality: 74 });
    out.push({ no: s.no, row, file, where: cap.where, dist: cap.dist.replace(/\s*\(추정\)/, '') });
  }
  const box = await p.locator('.sv3-stage canvas').boundingBox();
  manifest[slug] = { venue: data.map.venue, w: Math.round(box.width * 2), h: Math.round(box.height * 2), madeAt: new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10), shots: out };
  console.log(slug, out.length, out.map((o) => o.where).join(' / '));
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + '\n');
  } catch (e) { console.log(slug, '실패:', String(e).split('\n')[0]); }
}
await b.close();
writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + '\n');
