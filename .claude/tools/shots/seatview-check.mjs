// 3D 시야 회귀 검사: 공연장 모형·공연 모형마다 정해진 화면 2~3장(자리 1~2곳 + 전체 보기)을 작게 그려 기준 그림과 픽셀로 견준다.
// 3D의 색·조명·도형(src/lib/seatView3d.ts, SeatView3D.astro)이나 모형 JSON(src/data/seatmaps/)을 고친 뒤 깨진 공연장을 찾는다.
//   npm run build && npx astro preview --port 4321 (다른 터미널) 뒤에
//   npm run seatview:check                기준 그림과 비교(넘친 곳이 있으면 종료 코드 1)
//   npm run seatview:check -- --update    기준 그림을 지금 그림으로 바꾼다(일부러 바꾼 뒤에만)
//   npm run seatview:check -- kspo-dome events/<공연 id>   그것만
// 기준 그림은 .claude/tools/shots/baselines/seatview/, 다른 그림·차이 그림은 .claude/tools/shots/out/seatview/(git 밖).
// 그리기를 고정하려고 소프트웨어 WebGL(SwiftShader), 화면 배율 1, 움직임 줄이기(카메라 이동 없이 바로 그림)를 쓴다.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const base = process.env.SEATVIEW_BASE ?? 'http://localhost:4321';
const args = process.argv.slice(2);
const update = args.includes('--update');
const only = args.filter((a) => !a.startsWith('--'));
const baseDir = join(here, 'baselines/seatview');
const outDir = join(here, 'out/seatview');
const THRESHOLD = Number(process.env.SEATVIEW_THRESHOLD ?? 0.005); // 다른 픽셀 비율이 이보다 크면 실패
const PIXEL_T = 0.1; // 픽셀 하나를 '다르다'고 볼 색 차이(pixelmatch 기준과 같은 YIQ 거리)

const t0 = Date.now();
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
mkdirSync(baseDir, { recursive: true });

// 대상: 3D가 붙는 공연장 페이지 전부 + 공연 모형마다 그 공연 페이지. 3D 데이터는 빌드된 HTML에서 읽는다.
const sv3Data = (file) => {
  if (!existsSync(file)) return null;
  const m = readFileSync(file, 'utf8').match(/<script type="application\/json" data-sv3-data>([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : null;
};
const venueSlugs = readdirSync(join(root, 'dist/venues'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const eventIds = readdirSync(join(root, 'src/data/seatmaps/events')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const targets = [];
for (const s of venueSlugs) { const data = sv3Data(join(root, 'dist/venues', s, 'index.html')); if (data) targets.push({ key: s, url: `/venues/${s}/`, data }); }
for (const id of eventIds) targets.push({ key: `events/${id}`, url: `/events/${id}/`, data: sv3Data(join(root, 'dist/events', id, 'index.html')) });

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--force-color-profile=srgb', '--font-render-hinting=none'] });
// 너비 960(휴대폰용 가벼운 그리기는 720 미만에서 켜지므로 그 위), 배율 1 → 캔버스 그림이 약 500×330px
const ctx = await b.newContext({ viewport: { width: 960, height: 1000 }, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: 'dark', timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
const cmpPage = await ctx.newPage();
await cmpPage.setContent('<canvas></canvas>');

// 두 PNG를 브라우저 캔버스로 풀어 견준다(추가 패키지 없이). 차이 그림은 흐린 원본 위에 다른 픽셀을 빨갛게.
async function compare(aPng, bPng) {
  return cmpPage.evaluate(async ([a, bb, t]) => {
    const load = (b64) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `data:image/png;base64,${b64}`; });
    const [ia, ib] = await Promise.all([load(a), load(bb)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { ratio: 1, sizeMismatch: `${ia.width}x${ia.height} → ${ib.width}x${ib.height}` };
    const w = ia.width, h = ia.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, w, h).data;
    g.clearRect(0, 0, w, h); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, w, h);
    const out = g.createImageData(w, h);
    const max = 35215 * t * t;
    let diff = 0;
    for (let i = 0; i < da.length; i += 4) {
      const r1 = da[i], g1 = da[i + 1], b1 = da[i + 2], r2 = db.data[i], g2 = db.data[i + 1], b2 = db.data[i + 2];
      const y = (r1 - r2) * 0.29889531 + (g1 - g2) * 0.58662247 + (b1 - b2) * 0.11448223;
      const ii = (r1 - r2) * 0.59597799 - (g1 - g2) * 0.2741761 - (b1 - b2) * 0.32180189;
      const q = (r1 - r2) * 0.21147017 - (g1 - g2) * 0.52261711 + (b1 - b2) * 0.31114694;
      const d = 0.5053 * y * y + 0.299 * ii * ii + 0.1957 * q * q;
      if (d > max) { diff++; out.data[i] = 255; out.data[i + 1] = 0; out.data[i + 2] = 0; }
      else { const l = 255 - (255 - (r2 * 0.3 + g2 * 0.59 + b2 * 0.11)) * 0.25; out.data[i] = out.data[i + 1] = out.data[i + 2] = l; }
      out.data[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    return { ratio: diff / (w * h), diffPng: c.toDataURL('image/png').split(',')[1] };
  }, [aPng.toString('base64'), bPng.toString('base64'), PIXEL_T]);
}

// 빈 화면: 거의 한 색(밝기 편차가 아주 작거나 한 색이 98% 넘게 차지)
async function blankness(png) {
  return cmpPage.evaluate(async (b64) => {
    const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = `data:image/png;base64,${b64}`; });
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, i.width, i.height).data;
    const n = d.length / 4; let s = 0, s2 = 0; const hist = new Map();
    for (let k = 0; k < d.length; k += 4) {
      const l = d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11; s += l; s2 += l * l;
      const key = ((d[k] >> 3) << 10) | ((d[k + 1] >> 3) << 5) | (d[k + 2] >> 3); hist.set(key, (hist.get(key) ?? 0) + 1);
    }
    const sd = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2));
    const top = Math.max(...hist.values()) / n;
    return { blank: sd < 2 || top > 0.98, sd: +sd.toFixed(2), top: +top.toFixed(3) };
  }, png.toString('base64'));
}

const twoFrames = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
// 3D 칸 높이는 고정한다: 옆 좌석표 칸 높이를 따라가면 소수점 반올림으로 캔버스가 331↔332로 흔들려 윤곽선이 1px 어긋났다(2026-12-27).
// 캔버스 위에 겹치는 것(따라붙는 사이트 머리글·안내)은 숨긴다. 그림에는 3D만 남긴다.
const HIDE_CSS = 'header { visibility: hidden !important; } .xmas-deco, .sv3-hint, .sv3-tag, .sv3-fullbtn { display: none !important; } .sv3-main { align-items: start !important; } .sv3-stage { height: 333px !important; } *, *::before, *::after { transition: none !important; animation: none !important; }';
const results = [];
const seenFiles = new Set();

// 정해진 화면: 가장 낮은 층·가장 높은 층에서 각각 번호 가운데 구역의 가운데 열, 그리고 전체 보기. 공연 페이지는 그 공연이 파는 구역만.
function viewsOf(data) {
  const sold = data.gradeInfo ? new Set(data.gradeInfo.list.flatMap((g) => g.bands.flatMap((x) => x.sections))) : null;
  const secs = (data.map.sections ?? []).filter((s) => !sold || sold.has(s.no)).sort((x, y) => x.floor - y.floor || x.no - y.no);
  const seat = (s) => ({ name: `seat-${s.no}`, hash: `seat=${s.no}&row=${Math.max(1, Math.ceil((data.rowsBySection[s.no] ?? 1) / 2))}` });
  const views = [];
  if (secs.length) {
    const lo = secs.filter((s) => s.floor === secs[0].floor), hi = secs.filter((s) => s.floor === secs.at(-1).floor);
    views.push(seat(lo[Math.floor(lo.length / 2)]));
    if (hi[0].floor !== lo[0].floor) views.push(seat(hi[Math.floor(hi.length / 2)]));
  } else if (!data.map.noFloor) views.push({ name: 'floor', hash: 'seat=floor&row=mid' });
  views.push({ name: 'overview', hash: '' });
  return views;
}

async function check(p, { key, url, data }) {
  const fail = (why) => { results.push({ key, view: '-', fail: why }); console.log(`FAIL ${key}: ${why}`); };
  if (!data?.map) return fail('3D 데이터 없음(빌드된 페이지에 3D가 안 붙음)');
  try {
    const views = viewsOf(data);
    // 첫 화면은 주소에 자리를 넣고 열어 바로 그리게 한다(스크롤로 늦게 켜지지 않게)
    const res = await p.goto(`${base}${url}#${views[0].hash}`, { waitUntil: 'load', timeout: 120000 });
    if (!res || res.status() >= 400) return fail(`페이지 ${res?.status()}`);
    await p.addStyleTag({ content: HIDE_CSS });
    if (!views[0].hash) await p.evaluate(() => document.querySelector('.sv3-stage')?.scrollIntoView());
    await p.waitForSelector('.sv3-stage.is-live, .sv3-stage.is-fail', { timeout: 120000 });
    if (await p.locator('.sv3-stage.is-fail').count()) return fail('WebGL 실패(is-fail)');
    await p.waitForLoadState('networkidle').catch(() => {}); // 포스터(전광판 그림·무대 색)
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    for (const [i, v] of views.entries()) {
      if (i > 0) await p.evaluate((h) => { if (h) location.hash = h; else { history.replaceState(null, '', location.pathname); window.dispatchEvent(new HashChangeEvent('hashchange')); } }, v.hash);
      await twoFrames(p);
      await p.waitForTimeout(150);
      await twoFrames(p);
      const png = await p.locator('.sv3-stage canvas').screenshot({ type: 'png', animations: 'disabled', caret: 'hide', timeout: 180000 });
      const file = `${key.replace('/', '__')}__${v.name}.png`;
      seenFiles.add(file);
      const r = { key, view: v.name };
      const bl = await blankness(png);
      if (bl.blank) r.fail = `빈 화면(밝기 편차 ${bl.sd}, 한 색 ${Math.round(bl.top * 100)}%)`;
      const bp = join(baseDir, file);
      if (update) {
        writeFileSync(r.fail ? join(outDir, file) : bp, png);
      } else if (!existsSync(bp)) {
        r.fail ??= '기준 그림 없음(--update로 만든다)';
        writeFileSync(join(outDir, file), png);
      } else {
        const c = await compare(readFileSync(bp), png);
        r.ratio = c.ratio;
        if (c.sizeMismatch) r.fail ??= `크기 다름 ${c.sizeMismatch}`;
        else if (c.ratio > THRESHOLD) r.fail ??= `다른 픽셀 ${(c.ratio * 100).toFixed(2)}%`;
        if (r.fail) {
          writeFileSync(join(outDir, file), png);
          if (c.diffPng) writeFileSync(join(outDir, file.replace(/\.png$/, '.diff.png')), Buffer.from(c.diffPng, 'base64'));
        }
      }
      results.push(r);
      console.log(`${r.fail ? 'FAIL' : 'ok  '} ${key} ${v.name}${r.ratio != null ? ` ${(r.ratio * 100).toFixed(3)}%` : ''}${r.fail ? ` — ${r.fail}` : ''}`);
    }
  } catch (e) { fail(String(e).split('\n')[0]); }
}

// 탭 하나로 차례대로 그린다. 소프트웨어 WebGL은 GPU 프로세스 하나를 같이 써서 탭을 늘려도(SEATVIEW_JOBS) 빨라지지 않고 시간 초과가 난다.
const queue = targets.filter((t) => !only.length || only.includes(t.key));
const jobs = Math.max(1, Number(process.env.SEATVIEW_JOBS ?? 1));
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
  const p = await ctx.newPage();
  for (let t = queue.shift(); t; t = queue.shift()) await check(p, t);
  await p.close();
}));
await b.close();

// 모형이 없어진 기준 그림: --update면 지우고, 아니면 알리기만
if (!only.length) {
  for (const f of readdirSync(baseDir).filter((x) => x.endsWith('.png') && !seenFiles.has(x))) {
    if (update) { rmSync(join(baseDir, f)); console.log('지움(모형 없음)', f); } else console.log('남은 기준 그림(모형이 없어짐, --update로 정리):', f);
  }
}

const bad = results.filter((r) => r.fail);
const secs = ((Date.now() - t0) / 1000).toFixed(0);
console.log(`\n${results.length}장, ${secs}초${update ? ', 기준 그림 갱신' : ''}`);
if (bad.length) {
  console.log(`\n실패 ${bad.length}건 (기준 ${(THRESHOLD * 100).toFixed(1)}%):`);
  for (const r of bad) console.log(`  ${r.key} ${r.view}: ${r.fail}`);
  console.log(`\n지금 그림·차이 그림: ${outDir}`);
  process.exit(1);
}
