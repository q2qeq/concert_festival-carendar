// 프로필 사진(1080x1080). 사이트 일러스트(public/mascot/*.webp)를 원 안에 꽉 차게 넣는다.
//   node make-avatar.mjs [그림=ticket-get] [배경=cream|dark] [출력=marketing/instagram/launch-2026-12/profile.png]
// 인스타는 원으로 자르므로 그림을 원 안쪽(지름의 약 78%)에 둔다.
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../../../', import.meta.url).pathname;
const pos = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter((x) => x.startsWith('--')).map((x) => x.slice(2).split('=')));
const [name = 'ticket-get', bg = 'cream', out = path.join(ROOT, 'marketing/instagram/launch-2026-12/profile.png')] = pos;
// --top=0.6  그림 위쪽 60%만 쓴다(전신 그림에서 얼굴을 크게). 잘린 아래쪽은 원 아래 가장자리에 붙인다.
// --width=0.9 그림 폭을 원 지름의 몇 배로 둘지(--top과 같이 쓴다). --dy=40 아래로 옮길 픽셀.
// --split=600  나란히 있는 두 마리 그림(peek)을 가운데 빈칸에서 둘로 잘라, 각각 이 높이로 키워 위아래로 엇갈려 놓는다(--ax --ay 왼쪽 그림 중심, --bx --by 오른쪽 그림 중심).
const SPLIT = Number(opt.split ?? 0);
const TOP = Number(opt.top ?? 1), WIDTH = Number(opt.width ?? 0.9), DY = Number(opt.dy ?? 0);
const BG = { dark: '#11100e', cream: '#f3eee4' }[bg];
// 그림 자리에 .png 경로를 주면 그 파일을 쓴다(새로 만든 프로필 그림: marketing/instagram/assets/profile-art/duo-투명.png).
const src = name.endsWith('.png') ? `data:image/png;base64,${readFileSync(path.resolve(name)).toString('base64')}` : `data:image/webp;base64,${readFileSync(path.join(ROOT, 'public/mascot', `${name}.webp`)).toString('base64')}`;
// 그림의 투명 여백을 잘라 낸 뒤, 원 안에 들어가는 가장 큰 크기로 놓는다(대각선이 원 지름의 97%).
const html = `<body style="margin:0;width:1080px;height:1080px;background:${BG};overflow:hidden"><canvas id="c" width="1080" height="1080"></canvas>
<script>
  const img = new Image();
  img.onload = () => {
    const t = document.createElement('canvas'); t.width = img.width; t.height = img.height;
    const tx = t.getContext('2d'); tx.drawImage(img, 0, 0);
    const d = tx.getImageData(0, 0, t.width, t.height).data;
    let x0 = t.width, y0 = t.height, x1 = 0, y1 = 0;
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) if (d[(y * t.width + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (${SPLIT}) {
      const colEmpty = (x) => { for (let y = 0; y < t.height; y++) if (d[(y * t.width + x) * 4 + 3] > 20) return false; return true; };
      const mid = Math.round((x0 + x1) / 2); let gap = mid;
      for (let o = 0; o < t.width; o++) { if (colEmpty(mid + o)) { gap = mid + o; break; } if (colEmpty(mid - o)) { gap = mid - o; break; } }
      const box = (xa, xb) => { let a = xb, b = xa, c = t.height, e = 0; for (let y = 0; y < t.height; y++) for (let x = xa; x <= xb; x++) if (d[(y * t.width + x) * 4 + 3] > 20) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); } return [a, c, b - a + 1, e - c + 1]; };
      const cx = document.getElementById('c').getContext('2d'); cx.imageSmoothingQuality = 'high';
      const put = ([bx, by, bw, bh], mx, my) => { const k = ${SPLIT} / bh; cx.drawImage(t, bx, by, bw, bh, mx - (bw * k) / 2, my - (bh * k) / 2, bw * k, bh * k); };
      put(box(x0, gap), ${opt.ax ?? 400}, ${opt.ay ?? 390});
      put(box(gap, x1), ${opt.bx ?? 680}, ${opt.by ?? 700});
      document.title = 'done'; return;
    }
    const w = x1 - x0 + 1, h = Math.round((y1 - y0 + 1) * ${TOP});
    const cut = ${TOP} < 1, k = cut ? (1080 * ${WIDTH}) / w : (1080 * 0.97) / Math.hypot(w, h);
    const cx = document.getElementById('c').getContext('2d');
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(t, x0, y0, w, h, 540 - (w * k) / 2, (cut ? 1080 - h * k : 540 - (h * k) / 2) + ${DY}, w * k, h * k);
    document.title = 'done';
  };
  img.src = '${src}';
</script></body>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1080 } });
await p.setContent(html, { waitUntil: 'load' });
await p.waitForFunction(() => document.title === 'done');
await p.screenshot({ path: out });
await b.close();
console.log('saved', out);
