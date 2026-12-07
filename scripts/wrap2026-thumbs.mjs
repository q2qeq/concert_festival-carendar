// 첫 화면 월드컵 박스(CupPick) 대진표용 작은 썸네일. public/wrap2026/<id>.webp(360px)를
// public/wrap2026/t/<id>.webp(120px)로 줄인다. 이미 있으면 건너뛴다.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const dir = path.resolve(new URL('.', import.meta.url).pathname, '..', 'public', 'wrap2026');
fs.mkdirSync(path.join(dir, 't'), { recursive: true });
let made = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.webp'))) {
  const out = path.join(dir, 't', f);
  if (fs.existsSync(out)) continue;
  await sharp(path.join(dir, f)).resize({ width: 120 }).webp({ quality: 70 }).toFile(out);
  made++;
}
console.log(`thumbs made ${made}`);
