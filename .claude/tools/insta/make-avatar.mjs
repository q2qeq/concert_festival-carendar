// 프로필 사진(1080x1080). 사이트 일러스트(public/mascot/*.webp)를 원 안에 꽉 차게 넣는다.
//   node make-avatar.mjs [그림=ticket-get] [배경=cream|dark] [출력=marketing/instagram/launch-2026-12/profile.png]
// 인스타는 원으로 자르므로 그림을 원 안쪽(지름의 약 78%)에 둔다.
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../../../', import.meta.url).pathname;
const [name = 'ticket-get', bg = 'cream', out = path.join(ROOT, 'marketing/instagram/launch-2026-12/profile.png')] = process.argv.slice(2);
const BG = { dark: '#11100e', cream: '#f3eee4' }[bg];
const src = `data:image/webp;base64,${readFileSync(path.join(ROOT, 'public/mascot', `${name}.webp`)).toString('base64')}`;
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
    const w = x1 - x0 + 1, h = y1 - y0 + 1, k = (1080 * 0.97) / Math.hypot(w, h);
    const cx = document.getElementById('c').getContext('2d');
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(t, x0, y0, w, h, 540 - (w * k) / 2, 540 - (h * k) / 2, w * k, h * k);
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
