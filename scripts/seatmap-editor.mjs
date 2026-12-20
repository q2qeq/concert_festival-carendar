// 3D 시야 간단 모형 편집기(로컬 전용, 배포 안 함): 배치도 캡처 위에서 눌러 구역·플로어·무대를 잡는다.
//   npm run seatmap:edit -- [모형 JSON] [--image 배치도 캡처.png] [--port 4330]
//   모형 JSON이 없는 경로면 새 모형으로 시작하고, 저장하면 그 경로에 쓴다(src/data/seatmaps 아래만).
// 화면은 scripts/seatmap-editor.html. 겹쳐 그리는 모형은 사이트와 같은 normalizeSeatMap(src/lib/seatGeom.ts)으로 계산한다.
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, relative, dirname, extname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAPS = join(ROOT, 'src/data/seatmaps');
const GEOM = join(ROOT, 'src/lib/seatGeom.ts');

const args = process.argv.slice(2);
let file = null, image = null, port = 4330;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--image') image = resolve(args[++i]);
  else if (args[i] === '--port') port = Number(args[++i]);
  else file = resolve(args[i]);
}
if (image && !existsSync(image)) { console.error(`그림이 없다: ${image}`); process.exit(1); }

const inMaps = (p) => p.startsWith(MAPS + sep) && p.endsWith('.json');
const rel = (p) => relative(ROOT, p).split(sep).join('/');
if (file && !inMaps(file)) { console.error(`모형은 src/data/seatmaps 아래 .json만: ${file}`); process.exit(1); }

const geomJs = () => stripTypeScriptTypes(readFileSync(GEOM, 'utf8'));
const { normalizeSeatMap } = await import(pathToFileURL(GEOM).href);

function listMaps(dir = MAPS) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? listMaps(p) : n.endsWith('.json') ? [rel(p)] : [];
  }).sort();
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const readBody = (req) => new Promise((ok, no) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => ok(b)); req.on('error', no); });

// 사이트가 읽을 수 있는지: normalizeSeatMap이 던지지 않고 좌표가 모두 숫자
function check(text) {
  const m = normalizeSeatMap(JSON.parse(text));
  const nums = m.sections.flatMap((s) => [...s.front, ...s.back].flat());
  if (!m.sections.every((s) => s.front.length >= 2 && s.back.length >= 2) || !nums.every(Number.isFinite)) throw new Error('구역 좌표가 비었거나 숫자가 아님');
  return { sections: m.sections.length, seats: m.sections.reduce((a, s) => a + s.seats, 0) };
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/') return send(res, 200, readFileSync(join(ROOT, 'scripts/seatmap-editor.html')), 'text/html; charset=utf-8');
    if (u.pathname === '/geom.js') return send(res, 200, geomJs(), 'text/javascript; charset=utf-8');
    if (u.pathname === '/api/init') {
      return send(res, 200, {
        file: file ? rel(file) : null,
        text: file && existsSync(file) ? readFileSync(file, 'utf8') : null,
        image: image ? '/image' : null,
        imageName: image ? image.split(sep).pop() : null,
      });
    }
    if (u.pathname === '/image' && image) return send(res, 200, readFileSync(image), MIME[extname(image).toLowerCase()] ?? 'application/octet-stream');
    if (u.pathname === '/api/list') return send(res, 200, listMaps());
    if (u.pathname === '/api/load') {
      const p = resolve(ROOT, u.searchParams.get('file') ?? '');
      if (!inMaps(p) || !existsSync(p)) return send(res, 404, { error: '없는 모형' });
      return send(res, 200, { file: rel(p), text: readFileSync(p, 'utf8') });
    }
    if (u.pathname === '/api/check' && req.method === 'POST') return send(res, 200, check(await readBody(req)));
    if (u.pathname === '/api/save' && req.method === 'POST') {
      const { file: f, text } = JSON.parse(await readBody(req));
      const p = resolve(ROOT, f ?? '');
      if (!inMaps(p)) return send(res, 400, { error: 'src/data/seatmaps 아래 .json만 저장' });
      const info = check(text);
      writeFileSync(p, text);
      file = p;
      console.log(`저장 ${rel(p)} (${info.sections}구역)`);
      return send(res, 200, { ok: true, file: rel(p), ...info });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 400, { error: String(e?.message ?? e) });
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`모형 편집기 http://localhost:${port}/  ${file ? rel(file) : '(새 모형)'}${image ? `  그림 ${image}` : ''}`);
});
