// 2026 공연 월드컵 후보마다 들어볼 영상 하나를 고른다 → src/data/wrap2026-videos.json
//   node scripts/wrap2026-videos.mjs          (이미 있는 것은 건너뜀)
//   node scripts/wrap2026-videos.mjs --redo <후보 id...>
// 유튜브 검색 결과에서 위에서부터, 공식 채널(공식 아티스트 배지·'- Topic'·소속사·방송사 공식 채널) 영상만 고른다.
// 팬 업로드는 쓰지 않는다(CLAUDE.md 대표곡 규칙). 제목·채널은 oEmbed로 다시 확인한 값을 적는다.
// 결과는 사람이 한 번 훑어보고, 이상하면 PIN에 영상 id를 직접 적는다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const pool = JSON.parse(readFileSync('src/data/wrap2026-cup.json', 'utf8'));
const OUT = 'src/data/wrap2026-videos.json';
const have = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const redo = process.argv[2] === '--redo' ? new Set(process.argv.slice(3)) : null;

// 검색어가 공연 이름과 달라야 하는 것
const QUERY = {
  '싸이흠뻑쇼': '싸이 PSY', '조용필 & 위대한탄생': '조용필 Bounce', 'S.COUPS X MINGYU': '에스쿱스 민규 5, 4, 3', 'DK X SEUNGKWAN': '도겸 승관 소야곡',
  'YUURI': '優里 ドライフラワー', '쎄시봉': '세시봉 콘서트 송창식 윤형주', 'VERNON X THE 8': '버논 디에잇', '디노X피철인': '디노 피철인', 'Christopher': 'Christopher Bad',
  '엠씨더맥스 이수': '엠씨더맥스', 'SUPER JUNIOR-83z': 'SUPER JUNIOR-D&E', '쎄시봉': '쎄시봉 조영남 윤형주 송창식', 'god': 'god 지오디 MV', '도경수': '도경수 괜찮아도 괜찮아 MV', '플라이 투더 스카이': 'Fly to the Sky MV', 'B.I': '비아이 BTBT MV',
};
// 검색으로 못 고르거나 잘못 고른 것은 여기서 정한다(영상 id)
// 영상을 넣지 않는 것: 쎄시봉·B.I는 공식 채널 영상을 못 찾았고, JEONGHAN X JOSHUA는 둘이 낸 곡이 없어 다른 유닛 영상이 잡힌다(2026-12-03)
const SKIP = new Set(['JEONGHAN X JOSHUA']);
const PIN = {};
// 공식 채널로 보는 이름(소속사·방송사·레이블)
const OFFICIAL = /^(HYBE LABELS|SMTOWN|JYP Entertainment|YG ENTERTAINMENT|BIGHIT MUSIC|1theK \(원더케이\)|Stone Music Entertainment|STARSHIP|IST ENTERTAINMENT|WAKEONE|Big Hit Labels|SM TOWN|RBW|WM ENTERTAINMENT|DSP Media|Woollim|P NATION|Mnet TV|M2|THE K-POP|Studio Choom|KQ ENTERTAINMENT|CUBE Entertainment|FNC Entertainment|ADOR|BELIFT LAB|PLEDIS ENTERTAINMENT|SOURCE MUSIC|KOZ ENTERTAINMENT|THEBLACKLABEL|Mystic Story|ANTENNA|MAKEUS ENTERTAINMENT|CJ ENM Music|Kakao Entertainment|genie music|Mnet K-POP|KBS Kpop|MBCkpop|SBS KPOP|EBS 스페이스 공감|STUDIO CHOOM)$/i;

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const sec = (t) => (t ?? '').split(':').reduce((a, b) => a * 60 + Number(b), 0);
function videos(html) {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) return [];
  const out = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (o.videoRenderer) {
      const v = o.videoRenderer;
      out.push({
        id: v.videoId,
        title: v.title?.runs?.map((r) => r.text).join('') ?? '',
        channel: v.ownerText?.runs?.[0]?.text ?? '',
        artist: JSON.stringify(v.ownerBadges ?? []).includes('VERIFIED_ARTIST'),
        len: sec(v.lengthText?.simpleText),
        views: Number((v.viewCountText?.simpleText ?? '').replace(/[^0-9]/g, '')) || 0,
      });
      return;
    }
    for (const k in o) walk(o[k]);
  };
  walk(JSON.parse(m[1]));
  return out;
}
const norm = (s) => s.toLowerCase().replace(/[^0-9a-z가-힣ぁ-んァ-ン一-龥]/g, '');
// 그 아티스트 영상인지: 제목이나 채널에 이름(또는 ALSO에 적은 다른 표기)이 들어 있어야 한다
const ALSO = { 'i-dle': ['아이들', 'idle'], 'TOMORROW X TOGETHER': ['투모로우바이투게더', 'txt'], '찰리 푸스': ['charlie puth'], 'The Weeknd': ['weeknd'],
  '혼네': ['honne'], '다니엘 시저': ['daniel caesar'], '원 오크 록': ['one ok rock'], 'Official髭男dism': ['ヒゲダン', 'official髭男dism'],
  '김성규': ['kim sung kyu', 'sungkyu'], '박지훈': ['park jihoon', 'park ji hoon'], '도경수': ['d.o.', 'doh kyung soo', '디오'], '정은지': ['jeong eunji', 'eunji'],
  '권진아': ['kwon jin ah'], 'BIG Naughty': ['서동현', '빅나티'], '신승훈': ['shin seung hun'], '박진영': ['j.y. park', 'jyp'], '10CM': ['십센치', '10cm'],
  '싸이흠뻑쇼': ['psy', '싸이'], '조용필 & 위대한탄생': ['조용필'], '엠씨더맥스 이수': ['엠씨더맥스', 'm.c the max'], 'SUPER JUNIOR-83z': ['super junior', '슈퍼주니어'],
  'S.COUPS X MINGYU': ['cxm', 's.coups'], 'DK X SEUNGKWAN': ['dxs', '도겸', 'dk'], 'JEONGHAN X JOSHUA': ['jeonghan', '정한', 'joshua'], 'VERNON X THE 8': ['vernon', '버논'],
  '디노X피철인': ['dino', '디노'], 'YUURI': ['優里', 'yuuri'], 'B.I': ['비아이', 'b.i'], 'god': ['god', '지오디'], 'NELL': ['nell', '넬'], '쎄시봉': ['쎄시봉', '송창식', '윤형주'] };
// 공동 채널은 'STARSHIP 및 IVE', 'STARSHIP 외 2명'처럼 나온다. 소속사 이름이나 아티스트 이름 그대로인 채널이면 공식으로 본다
// 아티스트 배지·'- Topic' 채널은 채널 이름이 그 아티스트일 때만 받는다(피처링한 다른 가수 채널이 잡히는 일이 있다)
const chanIs = (e, c) => [e.a, ...(ALSO[e.a] ?? [])].some((n) => norm(c).includes(norm(n)));
const official = (e, v) => ((v.artist || / - Topic$/.test(v.channel)) && chanIs(e, v.channel)) || v.channel.split(/\s(?:및|외)\s/).some((c) => OFFICIAL.test(c.trim()) || [e.a, ...(ALSO[e.a] ?? [])].some((n) => norm(c) === norm(n)));
const mine = (e, v) => [e.a, ...(ALSO[e.a] ?? [])].some((n) => norm(v.title + v.channel).includes(norm(n)));

for (const e of pool) {
  if (have[e.id] && !(redo && redo.has(e.id))) continue;
  if (SKIP.has(e.a)) continue;
  let pick = null;
  if (PIN[e.a]) pick = { id: PIN[e.a] };
  else {
    const q = QUERY[e.a] ?? `${e.a} MV`;
    let html = '';
    for (let t = 0; t < 3 && !html; t++) try {
      if (t) await new Promise((ok) => setTimeout(ok, 30000 * t)); // 막히면 잠깐 쉬었다 다시
      html = await (await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=ko&gl=KR`, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR', Cookie: 'CONSENT=YES+1; SOCS=CAI' } })).text();
    } catch (err) { console.warn('검색 재시도', e.a, err.cause?.message ?? err.message); }
    if (!html) { console.warn('검색 실패', e.a); continue; }
    // 공식 채널의 그 아티스트 영상 중, 검색 위쪽 8개 안에서 조회수가 가장 많은 것(가장 알려진 곡).
    // 너무 긴 영상(콘서트 전체·모음)과 쇼츠·티저는 뺀다
    const ok = videos(html).slice(0, 20).filter((v) => official(e, v) && mine(e, v) && v.len >= 90 && v.len <= 600 && !/shorts|teaser|티저|playlist|모음|full album|1시간|1 hour|reaction|behind|비하인드|making|메이킹|film|선공개|lyric|가사|ai |cover/i.test(v.title)).slice(0, 8);
    pick = ok.sort((a, b) => b.views - a.views)[0];
  }
  if (!pick) { console.warn('못 고름', e.a); continue; }
  const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${pick.id}`)}`);
  if (!o.ok) { console.warn('oEmbed 실패(삭제·임베드 막힘)', e.a, pick.id); continue; }
  const j = await o.json();
  have[e.id] = { v: pick.id, title: j.title, channel: j.author_name };
  console.log(e.a.padEnd(24), '|', j.author_name, '|', j.title);
  writeFileSync(OUT, JSON.stringify(have, null, 1) + '\n');
  await new Promise((ok) => setTimeout(ok, 3500)); // 빨리 연달아 검색하면 유튜브가 막는다
}
writeFileSync(OUT, JSON.stringify(have, null, 1) + '\n');
console.log('영상', Object.keys(have).length, '/', pool.length);
