// 생성한 고양이 그림을 사이트용 webp로 바꿔 public/mascot/<이름>.webp에 넣는다. docs/mascot-art.md 참고.
//   npm run mascot:import -- <그림 파일> <이름>
//   npm run mascot:import -- <그림 파일> --png <출력.png>   (자르지 않고 배경만 지운 PNG. 2×2 그림을 칸으로 나누기 전에 쓴다)
// 배경이 투명하지 않으면 배경색(가장자리에서 이어진 곳 + 갇힌 큰 조각)을 투명하게 지우고 경계의 흰 테를 푼다.
// 그다음 빈 여백을 잘라 내고, 가로 480px(세로는 360px 이하)로 줄여 webp로 저장한다.
import sharp from 'sharp';
import { join } from 'node:path';

const [input, name, pngOut] = process.argv.slice(2);
const onlyPng = name === '--png' && pngOut;
if (!input || !name || (!onlyPng && !/^[a-z0-9-]+$/.test(name))) {
  console.error('사용법: npm run mascot:import -- <그림 파일> <이름(소문자·숫자·하이픈)>');
  process.exit(1);
}

const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const at = (x, y) => (y * W + x) * 4;
const corners = [at(0, 0), at(W - 1, 0), at(0, H - 1), at(W - 1, H - 1)];

if (corners.some((i) => data[i + 3] > 10)) {
  // 배경색 = 네 귀퉁이 평균. 채널마다 10 이내로 같은 픽셀만 배경으로 본다(크림색 흰 털은 여기 안 걸린다).
  const bg = [0, 1, 2].map((c) => corners.reduce((s, i) => s + data[i + c], 0) / 4);
  const near = (i) => Math.abs(data[i] - bg[0]) <= 10 && Math.abs(data[i + 1] - bg[1]) <= 10 && Math.abs(data[i + 2] - bg[2]) <= 10;
  const N = W * H;
  const mark = new Uint8Array(N); // 1 = 지울 배경
  const seen = new Uint8Array(N);
  const fill = (seeds) => { // seeds에서 이어진 배경색 픽셀 목록
    const got = [];
    const stack = seeds;
    while (stack.length) {
      const p = stack.pop();
      if (seen[p]) continue;
      seen[p] = 1;
      if (!near(p * 4)) continue;
      got.push(p);
      const x = p % W, y = (p / W) | 0;
      if (x > 0) stack.push(p - 1);
      if (x < W - 1) stack.push(p + 1);
      if (y > 0) stack.push(p - W);
      if (y < H - 1) stack.push(p + W);
    }
    return got;
  };
  // 1) 가장자리에서 이어진 배경
  const edge = [];
  for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
  for (const p of fill(edge)) mark[p] = 1;
  // 2) 꼬리 고리·팔 사이처럼 갇힌 배경. 눈 반짝임 같은 작은 흰 점은 남긴다.
  const minPocket = N * 0.0004;
  for (let p = 0; p < N; p++) {
    if (seen[p] || !near(p * 4)) continue;
    const got = fill([p]);
    if (got.length > minPocket) for (const q of got) mark[q] = 1;
  }
  for (let p = 0; p < N; p++) if (mark[p]) data[p * 4 + 3] = 0;
  // 3) 경계 2픽셀: 배경색이 섞인 만큼 투명하게 풀어, 어두운 바탕에서 흰 테가 남지 않게 한다.
  let ring = mark;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Uint8Array(ring);
    for (let p = 0; p < N; p++) {
      if (ring[p]) continue;
      const x = p % W, y = (p / W) | 0;
      if ((x > 0 && ring[p - 1]) || (x < W - 1 && ring[p + 1]) || (y > 0 && ring[p - W]) || (y < H - 1 && ring[p + W])) {
        next[p] = 1;
        const i = p * 4;
        const d = Math.max(Math.abs(data[i] - bg[0]), Math.abs(data[i + 1] - bg[1]), Math.abs(data[i + 2] - bg[2]));
        const al = Math.min(1, d / 110);
        if (al < 1) {
          for (let c = 0; c < 3; c++) data[i + c] = al > 0.02 ? Math.max(0, Math.min(255, Math.round((data[i + c] - bg[c] * (1 - al)) / al))) : 0;
          data[i + 3] = Math.round(al * 255);
        }
      }
    }
    ring = next;
  }
  console.log('배경을 투명하게 지웠어요. 결과 그림을 열어 털이 지워지지 않았는지 보세요.');
}

if (onlyPng) {
  await sharp(data, { raw: info }).png().toFile(pngOut);
  console.log(pngOut);
  process.exit(0);
}

const out = join('public', 'mascot', `${name}.webp`);
const trimmed = await sharp(data, { raw: info }).trim({ threshold: 1 }).png().toBuffer();
await sharp(trimmed)
  .resize({ width: 480, height: 360, fit: 'inside', withoutEnlargement: true })
  .webp({ quality: 86, alphaQuality: 90 })
  .toFile(out);
const meta = await sharp(out).metadata();
console.log(`${out} (${meta.width}x${meta.height})`);
