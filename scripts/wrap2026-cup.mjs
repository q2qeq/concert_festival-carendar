// 2026 공연 월드컵(/2026/) 후보 128개를 만든다. 한 번 돌리고 결과(src/data/wrap2026-cup.json, public/wrap2026/)를 커밋한다.
//   node scripts/wrap2026-cup.mjs
// 인기 기준: KOPIS 박스오피스(대중음악, 예매 기준 순위)를 2025-11-01부터 7일 단위로 받아,
//   주마다 (51 - 순위)점을 더한다. 2026년에 열린(열릴) 공연만 세고, 도시별 회차는 아티스트 하나로 묶는다.
//   시상식은 뺀다. 공연 이름에서 아티스트를 자르는 규칙이 어색한 것은 ALIAS로 고친다.
// 포스터: KOPIS에 등록된 포스터를 360px webp로 public/wrap2026/<id>.webp 에 저장한다.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import sharp from 'sharp';

const key = process.env.KOPIS_SERVICE_KEY ?? readFileSync('.env', 'utf8').match(/KOPIS_SERVICE_KEY\s*=\s*"?([^"\n]+)/)[1];
const tag = (x, t) => [...x.matchAll(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`, 'g'))].map((m) => m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim());
const ymd = (d) => d.toISOString().slice(0, 10).replaceAll('-', '');
const UNTIL = process.argv[2] ?? new Date().toISOString().slice(0, 10);
const rows = [];
for (let d = new Date('2025-11-01'); d <= new Date(UNTIL); d = new Date(+d + 7 * 864e5)) {
  const p = new URLSearchParams({ service: key, stdate: ymd(d), eddate: ymd(new Date(+d + 6 * 864e5)), catecode: 'CCCD' });
  const x = await (await fetch(`https://www.kopis.or.kr/openApi/restful/boxoffice?${p}`)).text();
  const r = tag(x, 'rnum'), n = tag(x, 'prfnm'), pd = tag(x, 'prfpd'), pl = tag(x, 'prfplcnm'), po = tag(x, 'poster'), id = tag(x, 'mt20id');
  id.forEach((v, i) => rows.push({ rank: Number(r[i]), id: v, name: n[i], pd: pd[i], venue: pl[i], poster: po[i] }));
}
console.log('박스오피스 줄', rows.length);
// KOPIS가 가끔 빈 응답을 준다. 그대로 쓰면 후보 파일이 비어 버리니 멈춘다
if (rows.length < 1000) { console.error('박스오피스 응답이 너무 적어요. 잠시 뒤 다시 돌리세요.'); process.exit(1); }

const un = (s) => s.replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const clean = (n) => un(n).replace(/\s*\[[^\]]*\]\s*/g, ' ').replace(/\s*\((앵콜|추가공연|앙코르)\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
const CUT = /[:,]|\s(?:콘서트|단독|LIVE|Live|WORLD|World|TOUR|Tour|CONCERT|Concert|전국|\d+주년|\d+(?:ST|ND|RD|TH|st|nd|rd|th)\b|FAN|Fan|정규|라이브|연말|크리스마스|겨울|내한|ASIA|Asia|SOLO|Solo|SPECIAL|Special|투어|앙코르|아시아|with|의 축가)/;
const OVERRIDE = { '현대카드 슈퍼콘서트 28': 'The Weeknd', '오피셜히게단디즘': 'Official髭男dism', '성시경의': '성시경' };
// 화면에 보일 이름. 공연 제목에서 자른 앞부분이 어색하거나 같은 팀이 둘로 갈린 것
const ALIAS = { 'YB REMASTERED 3.0': 'YB', '제18회 서울재즈페스티벌': '서울재즈페스티벌', 'EXO PLANET #6': 'EXO', 'Awesome Stage': 'WINNER',
  '더 글로우 (THE GLOW)': '더 글로우', 'XMF (Xnterstellar Music Festival)': 'XMF', "SOUNDBERRY FESTA' 26": 'SOUNDBERRY FESTA', 'SJF at the Theater': 'Christopher',
  'ZUTOMAYO INTENSE Ⅱ': 'ZUTOMAYO', 'SERIES.L': '한로로', 'IVE THE': 'IVE', 'TXT MOA CON': 'TOMORROW X TOGETHER', '쎄시봉 The Last': '쎄시봉',
  '원 유니버스 페스티벌 (ONE UNIVERSE FESTIVAL)': '원 유니버스 페스티벌', '권진아 꽃말': '권진아', '카스쿨 페스티벌 (CassCool Festival)': '카스쿨 페스티벌',
  '세종 보헤미안 뮤직 페스티벌 (SBMF)': '세종 보헤미안 뮤직 페스티벌', 'Dragon Pony (드래곤포니)': '드래곤포니', 'PARK JINYOUNG': '박진영', 'King Gnu CEN+RAL': 'King Gnu',
  'THE 이재훈': '이재훈', 'Asia Top Artist Festival': 'ATA 페스티벌', 'WORLD DJ FESTIVAL': '월드 디제이 페스티벌', '인천펜타포트 락 페스티벌': '인천 펜타포트 락 페스티벌', 'WONDERLIVET (원더리벳)': 'WONDERLIVET' };
const SKIP = /어워즈|AWARD|어워드|시상식|옥토버페스트/i; // 시상식과 맥주 축제는 뺀다
const artistOf = (n) => { let k = clean(n).split(CUT)[0].replace(/[.\s]+$/, '').trim(); for (const [a, b] of Object.entries(OVERRIDE)) if (k.startsWith(a)) k = b; return ALIAS[k] ?? k; };
const shows = new Map();
for (const r of rows) {
  const [from, to] = r.pd.split('~').map((s) => s.replaceAll('.', '-'));
  if (!from.startsWith('2026') || to > '2026-12-31' || SKIP.test(r.name)) continue;
  const o = shows.get(r.id) ?? { kopis: r.id, name: clean(r.name), from, to, venue: un(r.venue).split('\t')[0], poster: r.poster, score: 0 };
  o.score += 51 - r.rank; shows.set(r.id, o);
}
const groups = new Map();
for (const o of shows.values()) {
  const k = artistOf(o.name); const nk = k.replace(/\s/g, '').toLowerCase();
  const g = groups.get(nk) ?? { a: k, score: 0, items: [] }; g.score += o.score; g.items.push(o); groups.set(nk, g);
}
const list = [...groups.values()].sort((x, y) => y.score - x.score).slice(0, 128).map((g, i) => {
  const items = g.items.sort((x, y) => y.score - x.score); const top = items[0];
  const venues = new Set(items.map((x) => x.venue.split(' ')[0]));
  const slug = top.kopis.toLowerCase();
  return { id: `k26-${slug}`, rank: i + 1, a: g.a, t: top.name, d: top.from, e: top.to, v: top.venue.replace(/^(.+?) \1$/, '$1'), more: venues.size - 1, kopis: top.kopis, posterSrc: top.poster };
});


mkdirSync('public/wrap2026', { recursive: true });
for (const x of list) {
  const file = `public/wrap2026/${x.id}.webp`;
  if (!existsSync(file)) {
    const res = await fetch(x.posterSrc.replace(/^http:/, 'https:'));
    if (!res.ok) { console.warn('포스터 실패', x.a, res.status); continue; }
    await sharp(Buffer.from(await res.arrayBuffer()), { animated: false }).resize({ width: 360, withoutEnlargement: true }).webp({ quality: 70 }).toFile(file);
  }
  x.p = `/wrap2026/${x.id}.webp`;
}
writeFileSync('src/data/wrap2026-cup.json', JSON.stringify(list, null, 1) + '\n');
console.log('후보', list.length, '포스터', list.filter((x) => x.p).length);
