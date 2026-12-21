// 생성한 고양이 그림을 사이트용 webp로 바꿔 public/mascot/<이름>.webp에 넣는다. docs/mascot-art.md 참고.
//   npm run mascot:import -- <그림 파일> <이름>
// 배경이 투명하지 않으면 가장자리에서 이어진 배경색(흰색 등)을 투명하게 지운다.
// 그다음 빈 여백을 잘라 내고, 가로 480px(세로는 360px 이하)로 줄여 webp로 저장한다.
import sharp from 'sharp';
import { join } from 'node:path';

const [input, name] = process.argv.slice(2);
if (!input || !name || !/^[a-z0-9-]+$/.test(name)) {
  console.error('사용법: npm run mascot:import -- <그림 파일> <이름(소문자·숫자·하이픈)>');
  process.exit(1);
}

const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const at = (x, y) => (y * W + x) * 4;
const corners = [at(0, 0), at(W - 1, 0), at(0, H - 1), at(W - 1, H - 1)];

if (corners.some((i) => data[i + 3] > 10)) {
  // 배경색 = 네 귀퉁이 평균. 가장자리에서 이어지고 그 색과 가까운 픽셀만 지운다(고양이 흰 털은 외곽선에 막혀 남는다).
  const bg = [0, 1, 2].map((c) => corners.reduce((s, i) => s + data[i + c], 0) / 4);
  const near = (i) => Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) < 60;
  const seen = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    if (!near(p * 4)) continue;
    data[p * 4 + 3] = 0;
    const x = p % W, y = (p / W) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < W - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - W);
    if (y < H - 1) stack.push(p + W);
  }
  console.log('배경을 투명하게 지웠어요. 결과 그림을 열어 털이 지워지지 않았는지 보세요.');
}

const out = join('public', 'mascot', `${name}.webp`);
const trimmed = await sharp(data, { raw: info }).trim({ threshold: 1 }).png().toBuffer();
await sharp(trimmed)
  .resize({ width: 480, height: 360, fit: 'inside', withoutEnlargement: true })
  .webp({ quality: 86, alphaQuality: 90 })
  .toFile(out);
const meta = await sharp(out).metadata();
console.log(`${out} (${meta.width}x${meta.height})`);
