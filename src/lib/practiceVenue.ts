// 티켓팅 연습 게임의 공연장 배치도. 3D 시야 모형(src/data/seatmaps/*.json)을 연습용 구역 목록과 그림으로 줄인다.
// 구역 위치·모양은 모형 그대로, 좌석 수는 연습하기 좋게 줄인다(구역마다 50~130석). 실제 좌석 수와 다르다.
// 플로어는 모형에 구역이 없어서 무대 앞을 가로 2칸으로 나눠 A, B, C… 구역을 만든다.
import type { SeatMap, SeatSection, Vec, Grade } from './seatGeom';
import {
  normalizeSeatMap, rowsOf, sectionDepth, sectionPolygon, sectionWidth, stageFrame, floorRun, floorContains, bandsOf,
  STAGE_W, STAGE_D, CENTER_R,
} from './seatGeom';

type Raw = { venue: string; aliases?: string[] };
const files = import.meta.glob<Raw>('../data/seatmaps/*.json', { eager: true, import: 'default' });

// fr·bk: 구역의 앞(무대 쪽)·뒤 가장자리 꺾은선. 좌석은 이 둘 사이에 놓는다. gn·gp·gi: 그 공연의 등급 이름·가격·가격 순위(0 = 가장 비쌈)
// rr: 실제 열 수(3D 모형). 연습 좌석 열을 3D 시야 주소 #row=로 옮길 때 쓴다
export interface PracticeZone { rr?: number; id: string; name: string; tier: string; grade: 'VIP' | 'R' | 'S'; rows: number; cols: number; fr: Vec[]; bk: Vec[]; x: number; y: number; gn?: string; gp?: number; gi?: number }
export interface PracticeVenue { slug: string; name: string; box: [number, number, number, number]; fs: number; floor: string; stage: string; dead: string[]; zones: PracticeZone[] }

const f = (n: number) => String(Math.round(n * 10) / 10);
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
// 연습용 좌석 수: 구역 넓이에 맞춰 50~130석, 좌석 칸이 정사각형에 가깝게 열·번을 나눈다(길쭉한 구역도 좌석이 누를 만한 크기가 되게)
function grid(w: number, d: number) {
  const n = clamp((w * d) / 0.9, 50, 130);
  return { rows: clamp(Math.round(Math.sqrt((n * d) / w)), 4, 14), cols: clamp(Math.round(Math.sqrt((n * w) / d)), 5, 14) };
}

// K: 그림 배율. 크롬 한국어 설정은 10px보다 작은 글자를 키워 버려서, 어느 공연장이든 그림 폭이 430쯤 되게 키워 글자를 12로 쓴다
type Price = { label: string; price: number | string };
type Opts = { dir?: string; floorSeats?: boolean; grades?: Grade[]; prices?: Price[] };
function build(slug: string, raw: Raw, o: Opts = {}, K = 1): PracticeVenue | null {
  const map = normalizeSeatMap(raw) as SeatMap;
  if (!map.sections.length) return null; // 전석 스탠딩
  const dir = o.dir && map.stages[o.dir] ? o.dir : map.stageOrder[0];
  const fr = stageFrame(map, dir);
  if (o.floorSeats === undefined && !map.noFloor && STAGE_W < 16) return null; // 플로어가 스탠딩인 라이브홀: 좌석 고르기 연습과 맞지 않는다
  const [cx, cz] = map.center;
  const rot = fr.center ? 0 : Math.atan2(fr.fwd[0], fr.fwd[1]); // 무대 앞이 화면 아래를 보게
  const W2S = (p: Vec): Vec => {
    const x = p[0] - cx, z = p[1] - cz, c = Math.cos(rot), s = Math.sin(rot);
    return [(x * c - z * s) * K, (x * s + z * c) * K];
  };
  const pathOf = (pts: Vec[]) => pts.map((p, i) => { const q = W2S(p); return `${i ? 'L' : 'M'}${f(q[0])} ${f(q[1])}`; }).join('') + 'Z';
  const shifted = (s: SeatSection): SeatSection => {
    const d = (s as SeatSection & { mapShift?: Vec }).mapShift;
    if (!d) return s;
    const mv = (p: Vec): Vec => [p[0] + d[0], p[1] + d[1]];
    return { ...s, front: s.front.map(mv), back: s.back.map(mv), mid: mv(s.mid) };
  };

  const zones: PracticeZone[] = [];
  const dead: string[] = [];
  const all: Vec[] = [];
  const sp2 = (pts: Vec[]): Vec[] => pts.map((p) => { const q = W2S(p); return [+f(q[0]), +f(q[1])]; });
  // 그 공연의 등급: 구역을 이름으로 적은 등급은 번호로 바꾼다
  const nameToNo: Record<string, number> = Object.fromEntries(map.sections.filter((x) => x.name).map((x) => [x.name!, x.no]));
  const gl = o.grades?.length ? o.grades.map((g) => ({ ...g, bands: (g.bands ?? []).map((b) => ({ ...b, sections: (b.sections as (number | string)[]).map((x) => (typeof x === 'string' ? nameToNo[x] : x)).filter((x): x is number => x != null) })) })) : null;
  const floorGrades = gl?.filter((g) => g.floor) ?? [];
  const zoneGrade = new Map<PracticeZone, Grade>();
  // 플로어: 무대 앞에서 플로어 끝까지를 가로 2칸으로
  let hasFloor = false;
  if (!map.noFloor && !fr.center && o.floorSeats !== false && (!gl || floorGrades.length)) {
    const { s0, s1 } = floorRun(map, dir);
    const side: Vec = [-fr.fwd[1], fr.fwd[0]];
    const at = (d: number, w: number): Vec => [fr.pos[0] + fr.fwd[0] * d + side[0] * w, fr.pos[1] + fr.fwd[1] * d + side[1] * w];
    let hw = 2;
    while (hw < 60 && floorContains(map, at((s0 + s1) / 2, hw + 0.5), 1) && floorContains(map, at((s0 + s1) / 2, -hw - 0.5), 1)) hw += 0.5;
    hw = Math.min(hw, STAGE_W / 2 + 6);
    const depth = s1 - s0;
    if (depth >= 6 && hw >= 4) {
      hasFloor = true;
      const nr = depth > 26 ? 3 : depth > 12 ? 2 : 1;
      let k = 0;
      for (let r = 0; r < nr; r++) for (let c = 0; c < 2; c++) {
        const d0 = s0 + (depth / nr) * r + 0.6, d1 = s0 + (depth / nr) * (r + 1) - 0.6;
        const w0 = c === 0 ? -hw : 0.6, w1 = c === 0 ? -0.6 : hw;
        const poly = [at(d0, w0), at(d0, w1), at(d1, w1), at(d1, w0)];
        const mid = W2S(at((d0 + d1) / 2, (w0 + w1) / 2));
        const letter = String.fromCharCode(65 + k++);
        const z: PracticeZone = { id: `F${letter}`, name: `${letter}구역`, tier: '플로어', grade: 'VIP', rows: 10, cols: 12, fr: sp2([poly[0], poly[1]]), bk: sp2([poly[3], poly[2]]), x: +f(mid[0]), y: +f(mid[1]) };
        zones.push(z);
        if (gl) {
          const t = (r + 0.5) / nr;
          zoneGrade.set(z, floorGrades.find((g) => g.floorRange && t >= g.floorRange[0] && t < g.floorRange[1]) ?? floorGrades.find((g) => !g.floorRange && !g.floorRects) ?? floorGrades[0]);
        }
        all.push(...poly);
      }
    }
  }
  const tiers = [...new Set(map.sections.map((s) => s.floor))].sort((a, b) => a - b);
  for (const s0 of map.sections) {
    const s = shifted(s0);
    const poly = sectionPolygon(s);
    const mid = W2S(s.mid);
    const ti = tiers.indexOf(s.floor);
    const label = s.name ?? String(s.no);
    const bands = gl ? bandsOf(gl, s.no) : [];
    if (gl && !bands.length) { dead.push(pathOf(poly)); all.push(...poly); continue; } // 이 공연에서 팔지 않는 구역
    const z: PracticeZone = {
      id: `S${s.no}`, name: /(석|구역)$/.test(label) ? label : `${label}구역`, tier: `${s.floor}층`,
      grade: ti === 0 ? (hasFloor ? 'R' : 'VIP') : ti === 1 && !hasFloor ? 'R' : 'S',
      ...grid(sectionWidth(s), sectionDepth(s)), rr: rowsOf(map, s0),
      fr: sp2(s.front), bk: sp2(s.back), x: +f(mid[0]), y: +f(mid[1]),
    };
    zones.push(z);
    if (gl) { const b = [...bands].sort((a, c) => (c.to - c.from) - (a.to - a.from))[0]; zoneGrade.set(z, gl.find((g) => g.name === b.name)!); }
    all.push(...poly);
  }
  if (gl) {
    // 가격 순위로 등급 단계를 매긴다(가격을 모르는 등급은 맨 뒤)
    const priceOf = (g: Grade) => { const v = Number(o.prices?.find((p) => p.label === g.price)?.price); return Number.isFinite(v) && v > 0 ? v : 0; };
    const used = [...new Set(zoneGrade.values())].sort((a, b) => priceOf(b) - priceOf(a));
    for (const [z, g] of zoneGrade) {
      const gi = used.indexOf(g);
      z.gn = g.price.replace(/\s*\(.*?\)\s*/g, ''); z.gi = gi; z.grade = (['VIP', 'R', 'S'] as const)[Math.min(gi, 2)];
      if (priceOf(g)) z.gp = priceOf(g);
    }
  }
  if (zones.length < 4) return null; // 고를 구역이 거의 없는 배치(스탠딩 위주 공연)는 연습 아레나로
  // 무대
  let stage: string;
  if (fr.center) {
    const c = W2S(fr.pos);
    stage = `<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(CENTER_R * K)}"/>`;
    all.push([fr.pos[0] - CENTER_R, fr.pos[1] - CENTER_R], [fr.pos[0] + CENTER_R, fr.pos[1] + CENTER_R]);
  } else {
    const c = Math.cos(fr.rotY), sn = Math.sin(fr.rotY);
    const loc = (x: number, z: number): Vec => [fr.pos[0] + x * c + z * sn, fr.pos[1] - x * sn + z * c];
    const pts = [loc(-STAGE_W / 2, -STAGE_D / 2), loc(STAGE_W / 2, -STAGE_D / 2), loc(STAGE_W / 2, STAGE_D / 2), loc(-STAGE_W / 2, STAGE_D / 2)];
    stage = `<path d="${pathOf(pts)}"/>`;
    all.push(...pts);
  }
  const floor = map.noFloor ? '' : map.floor.shape === 'circle'
    ? (() => { const c = W2S([map.floor.cx ?? 0, map.floor.cz ?? 0]); return `<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f((map.floor as { r: number }).r * K)}"/>`; })()
    : `<path d="${pathOf((map.floor as { pts: Vec[] }).pts)}"/>`;
  if (!map.noFloor && map.floor.shape === 'poly') all.push(...map.floor.pts);
  const sp = all.map(W2S);
  const x0 = Math.min(...sp.map((p) => p[0])), x1 = Math.max(...sp.map((p) => p[0]));
  const y0 = Math.min(...sp.map((p) => p[1])), y1 = Math.max(...sp.map((p) => p[1]));
  if (K === 1) return build(slug, raw, o, (zones.length > 60 ? 640 : 430) / Math.max(x1 - x0, y1 - y0)); // 구역이 많은 곳은 그림을 키워 번호가 겹치지 않게
  const padV = 14;
  const stageMid = W2S(fr.pos);
  return {
    slug, name: raw.venue,
    box: [+f(x0 - padV), +f(y0 - padV), +f(x1 - x0 + padV * 2), +f(y1 - y0 + padV * 2)],
    fs: 12,
    floor, dead, stage: `${stage}<text class="a-k" x="${f(stageMid[0])}" y="${f(stageMid[1])}">무대</text>`,
    zones,
  };
}

export const PRACTICE_VENUES: PracticeVenue[] = Object.entries(files)
  .map(([path, raw]) => build(path.split('/').pop()!.replace(/\.json$/, ''), raw))
  .filter((v): v is PracticeVenue => !!v)
  .sort((a, b) => a.name.localeCompare(b.name, 'ko'));

// 공연장 이름(별칭 포함) → 연습 배치도 주소 이름
export const practiceSlugOf: Record<string, string> = {};
for (const [path, raw] of Object.entries(files)) {
  const slug = path.split('/').pop()!.replace(/\.json$/, '');
  if (!PRACTICE_VENUES.some((v) => v.slug === slug)) continue;
  for (const n of [raw.venue, ...(raw.aliases ?? [])]) practiceSlugOf[n] = slug;
}

// 공연마다 배치가 바뀌는 공연장(인스파이어 아레나·킨텍스 등)의 그 공연 모형. 주소 이름은 ev-<공연 id>
// stage: 그 공연의 무대 위치(stageLayout.stage), floorSeats: 플로어가 좌석인지(스탠딩이면 지정석 구역만 연습한다)
const eventFiles = import.meta.glob<Raw & { event?: string }>('../data/seatmaps/events/*.json', { eager: true, import: 'default' });
const eventRaw: Record<string, Raw> = {};
for (const [path, raw] of Object.entries(eventFiles)) eventRaw[raw.event ?? path.split('/').pop()!.replace(/\.json$/, '')] = raw;
const venueRaw: Record<string, Raw> = {};
for (const raw of Object.values(files)) for (const n of [raw.venue, ...(raw.aliases ?? [])]) venueRaw[n] = raw;
type Ev = { id: string; venue: string; prices?: Price[]; stageLayout?: { stage?: string; floor?: string; grades?: Grade[] } };
const evCache = new Map<string, PracticeVenue | null>();
// 그 공연의 배치도: 공연 모형이 있으면 그것, 없어도 공연장 모형에 그 공연의 등급 구역이 적혀 있으면 등급·가격을 입힌다. 둘 다 아니면 null(공연장 모형 그대로 쓴다)
export function practiceEventVenue(e: Ev): PracticeVenue | null {
  if (evCache.has(e.id)) return evCache.get(e.id)!;
  const L = e.stageLayout;
  const raw = eventRaw[e.id] ?? (L?.grades?.length ? venueRaw[e.venue] : undefined);
  const v = raw
    ? build(`ev-${e.id}`, raw, { dir: L?.stage, floorSeats: L?.floor === 'seated' ? true : L?.floor === 'standing' || eventRaw[e.id] ? false : undefined, grades: L?.grades, prices: e.prices })
    : null;
  evCache.set(e.id, v);
  return v;
}
