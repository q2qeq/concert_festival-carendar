// 공연장 좌석 모형의 공통 타입·계산(three.js 없이). 3D 시야(seatView3d)·누르는 좌석표(seatMap2d)·거리표가 같이 쓴다.
//
// 좌표는 m. 월드 x는 오른쪽, z는 아래(배치도 위쪽 = −z). 높이는 3D에서만 쓴다(y).
// 구역 하나 = 앞 가장자리(front)와 뒤 가장자리(back) 꺾은선. 두 선 사이를 열로 나눈다.
//   원형 아레나(KSPO DOME)든 경기장 직선 스탠드든 부채꼴 극장이든 이 모양으로 적는다.
//   예전 KSPO DOME 데이터(각도·반지름)는 normalizeSeatMap이 불러올 때 이 모양으로 바꾼다.
// 무대 자리(stages)는 공연장마다 고정: 무대 가운데 위치와 무대가 바라보는 방향(face, 0 = 배치도 위쪽, 시계 방향).

export type Vec = [number, number];
export interface SeatSection {
  no: number;
  name?: string; // 번호 대신 이름으로 부르는 구역(A1·F2 등). 화면에는 이 이름, 주소·계산에는 no
  floor: number; // 공식 배치도 층 번호(2층·3층 …). 공연마다 부르는 이름은 tierNames로 바꾼다.
  block: string;
  seats: number;
  box?: boolean;
  front: Vec[];
  back: Vec[];
  h: [number, number]; // 첫 줄·마지막 줄 바닥 높이(m)
  mid: Vec; // 구역 가운데(좌석표 번호·각도 계산용)
}
export interface StageAnchor { x: number; z: number; face: number; label?: string }
export type FloorShape = { shape: 'circle'; r: number; cx?: number; cz?: number } | { shape: 'poly'; pts: Vec[] };
export interface SeatMap {
  venue: string;
  floor: FloorShape;
  stages: Record<string, StageAnchor>; // 'center'는 가운데 원형 무대
  stageOrder: string[]; // 무대 방향 고르기 순서(첫 번째가 기본)
  sections: SeatSection[];
  roof: 'dome' | 'flat' | 'open';
  outer: number; // 모형 바깥 반지름(m, 전체 보기 거리 계산용)
  center: Vec; // 모형 가운데
}
// 구역은 1부터 세는 열 번호, 플로어는 앞·가운데·뒤 또는 좌석표에서 누른 지점(월드 좌표 m)
export type FloorPoint = { x: number; z: number };
export type Row = number | 'front' | 'mid' | 'back' | FloorPoint;
export type StageDir = string; // stages의 키. 'center' = 플로어 한가운데 360도 무대
export type Spot = number | 'floor' | 'floor-seat' | null;

export const ROW_DEPTH = 0.85;
export const SEAT_W = 0.5;
export const CENTER_R = 6.5; // 가운데 원형 무대 반지름(m)
// 무대 크기(m): 공연마다 다르다. 보통 크기로 둔다.
export const STAGE_W = 22, STAGE_D = 8, STAGE_H = 1.6, RUNWAY_L = 7, TIP_R = 2.8;

const rad = (d: number) => (d * Math.PI) / 180;
const lerp = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// 꺾은선 위 길이 비율 u(0~1) 지점
export function polyAt(pts: Vec[], u: number): Vec {
  if (pts.length === 1) return pts[0];
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); seg.push(d); total += d; }
  let want = Math.min(1, Math.max(0, u)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) return lerp(pts[i], pts[i + 1], seg[i] ? Math.min(1, want / seg[i]) : 0);
    want -= seg[i];
  }
  return pts[pts.length - 1];
}
// 구역 안 지점: u = 가로(왼쪽 0 ~ 오른쪽 1, 앞 가장자리 꺾은선 방향), t = 깊이(앞 0 ~ 뒤 1)
export const sectionPoint = (s: SeatSection, u: number, t: number): Vec => lerp(polyAt(s.front, u), polyAt(s.back, u), t);
export const sectionHeight = (s: SeatSection, t: number) => s.h[0] + (s.h[1] - s.h[0]) * t;
export const sectionDepth = (s: SeatSection) => dist(polyAt(s.front, 0.5), polyAt(s.back, 0.5));
export const sectionWidth = (s: SeatSection, t = 0.5) => {
  const f = s.front.map((_, i) => lerp(s.front[i] ?? s.front[s.front.length - 1], s.back[i] ?? s.back[s.back.length - 1], t));
  let w = 0;
  for (let i = 1; i < f.length; i++) w += dist(f[i - 1], f[i]);
  return w;
};
export const rowsOf = (_map: SeatMap, s: SeatSection) => Math.max(1, Math.round(sectionDepth(s) / ROW_DEPTH));
// k열(1부터) 가운데 자리의 눈 위치(x, y, z). 앉은 눈높이 1.15m
export function seatEye(s: SeatSection, k: number, n: number): [number, number, number] {
  const p = sectionPoint(s, 0.5, (k - 0.55) / n);
  return [p[0], s.h[0] + ((s.h[1] - s.h[0]) * (k - 1)) / n + 1.15, p[1]];
}
// 구역 모양(앞 가장자리 → 뒤 가장자리 거꾸로)
export const sectionPolygon = (s: SeatSection): Vec[] => [...s.front, ...[...s.back].reverse()];

export function pointInPoly(p: Vec, poly: Vec[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// 구역 안 지점의 깊이 비율(가운데 선에 투영)
export function depthOf(s: SeatSection, p: Vec) {
  const a = polyAt(s.front, 0.5), b = polyAt(s.back, 0.5);
  const dx = b[0] - a[0], dz = b[1] - a[1];
  return Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
}

export function floorContains(map: SeatMap, p: Vec, margin = 0) {
  const f = map.floor;
  if (f.shape === 'circle') return Math.hypot(p[0] - (f.cx ?? 0), p[1] - (f.cz ?? 0)) < f.r - margin;
  if (!pointInPoly(p, f.pts)) return false;
  if (margin <= 0) return true;
  // 가장자리에서 margin 안쪽인지: 네 방향으로 margin만큼 옮겨도 안에 있으면 안쪽
  return [[margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([dx, dz]) => pointInPoly([p[0] + dx, p[1] + dz], f.pts));
}
export function floorBounds(map: SeatMap): [number, number, number, number] {
  const f = map.floor;
  if (f.shape === 'circle') { const cx = f.cx ?? 0, cz = f.cz ?? 0; return [cx - f.r, cz - f.r, cx + f.r, cz + f.r]; }
  const xs = f.pts.map((p) => p[0]), zs = f.pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

// 무대 틀: 가운데·앞 방향(무대가 바라보는 쪽, 단위 벡터)·three.js y축 회전값
export function stageFrame(map: SeatMap, dir: StageDir) {
  const a = map.stages[dir] ?? map.stages[map.stageOrder[0]];
  const fwd: Vec = [Math.sin(rad(a.face)), -Math.cos(rad(a.face))];
  return { pos: [a.x, a.z] as Vec, fwd, rotY: -rad(a.face), center: dir === 'center' };
}
// 본무대 앞쪽 가운데(사람이 서는 곳)
export function stageFocus(map: SeatMap, dir: StageDir): Vec {
  const f = stageFrame(map, dir);
  if (f.center) return f.pos;
  return [f.pos[0] + f.fwd[0] * (STAGE_D / 2 - 1.5), f.pos[1] + f.fwd[1] * (STAGE_D / 2 - 1.5)];
}
// 무대 정면에서 100도 넘게 돌아간 곳 = 무대 뒤
export function isBehindAt(map: SeatMap, dir: StageDir, p: Vec) {
  const f = stageFrame(map, dir);
  if (f.center) return false;
  const vx = p[0] - f.pos[0], vz = p[1] - f.pos[1];
  const cos = (vx * f.fwd[0] + vz * f.fwd[1]) / (Math.hypot(vx, vz) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI > 100;
}
// 플로어에서 무대 앞 펜스 뒤 ~ 플로어 끝까지를 앞·가운데·뒤로 나눈 지점
// 본무대 앞 플로어: 무대 가운데에서 앞 방향으로 s0(펜스 뒤) ~ s1(플로어 끝)
export function floorRun(map: SeatMap, dir: StageDir): { s0: number; s1: number } {
  const f = stageFrame(map, dir);
  const s0 = STAGE_D / 2 + 3.5;
  let s1 = s0;
  while (floorContains(map, [f.pos[0] + f.fwd[0] * (s1 + 0.5), f.pos[1] + f.fwd[1] * (s1 + 0.5)], 1.5) && s1 < 300) s1 += 0.5;
  return { s0, s1 };
}
// 플로어 지점의 깊이 비율(0 = 무대 앞 펜스, 1 = 플로어 끝). floorSpot의 반대
export function floorDepthT(map: SeatMap, dir: StageDir, p: Vec): number {
  const f = stageFrame(map, dir);
  if (f.center) return 0.5;
  const { s0, s1 } = floorRun(map, dir);
  const d = (p[0] - f.pos[0]) * f.fwd[0] + (p[1] - f.pos[1]) * f.fwd[1];
  return Math.min(1, Math.max(0, (d - s0) / Math.max(1e-6, s1 - s0)));
}
export function floorSpot(map: SeatMap, dir: StageDir, t: number, sideOffset = 0): Vec {
  const f = stageFrame(map, dir);
  if (f.center) {
    // 가운데 무대: 무대 펜스 뒤에서 배치도 아래쪽 방향으로
    const start = CENTER_R + 3.5;
    let end = start;
    while (floorContains(map, [f.pos[0], f.pos[1] + end + 0.5], 1.5)) end += 0.5;
    return [f.pos[0], f.pos[1] + start + (end - start) * t];
  }
  const { s0, s1 } = floorRun(map, dir);
  const d = s0 + (s1 - s0) * t;
  const side: Vec = [-f.fwd[1], f.fwd[0]];
  return [f.pos[0] + f.fwd[0] * d + side[0] * sideOffset, f.pos[1] + f.fwd[1] * d + side[1] * sideOffset];
}

// 블록·층별 본무대까지 거리(m, 추정). 3D와 같은 식. 페이지에 글자 표로 남긴다(검색엔진은 3D를 못 읽는다).
export interface BlockDistance { tier: number; block: string; nos: number[]; front: number; back: number; behind: number[]; names?: string[]; behindNames?: string[]; named?: boolean }
// 화면에 쓰는 구역 이름: 이름이 있으면 그 이름, 없으면 번호
export const secLabel = (s: { no: number; name?: string }) => s.name ?? String(s.no);
export function blockDistances(map: SeatMap, stage: StageDir): BlockDistance[] {
  const fc = stageFocus(map, stage);
  const focus: [number, number, number] = [fc[0], STAGE_H + 1.5, fc[1]];
  const d3 = (p: [number, number, number]) => Math.hypot(p[0] - focus[0], p[1] - focus[1], p[2] - focus[2]);
  const groups = new Map<string, BlockDistance>();
  for (const s of map.sections) {
    const key = `${s.floor}${s.block}`;
    const g = groups.get(key) ?? { tier: s.floor, block: s.block, nos: [], front: Infinity, back: 0, behind: [] };
    g.nos.push(s.no);
    (g.names ??= []).push(s.name ?? String(s.no));
    if (s.name) g.named = true;
    const n = rowsOf(map, s);
    const first = seatEye(s, 1, n), last = seatEye(s, n, n);
    if (isBehindAt(map, stage, [first[0], first[2]])) { g.behind.push(s.no); (g.behindNames ??= []).push(s.name ?? String(s.no)); }
    else { g.front = Math.min(g.front, d3(first)); g.back = Math.max(g.back, d3(last)); }
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.tier - b.tier || (a.front === Infinity ? 1 : 0) - (b.front === Infinity ? 1 : 0) || a.front - b.front);
}

// [23, 45, 46, 47] → '23·45~47'
export const sectionRuns = (nos: number[]) => {
  const v = [...nos].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < v.length; ) {
    let j = i;
    while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++;
    out.push(j > i ? `${v[i]}~${v[j]}` : String(v[i]));
    i = j + 1;
  }
  return out.join('·');
};

// 공연별 가격 등급(events.json stageLayout.grades). 배치도에 없는 구역은 미판매.
export interface GradeBand { sections: number[]; from?: number; to?: number }
// floorRange: 플로어를 앞뒤로 나눠 파는 공연에서 이 등급이 차지하는 깊이 비율(0 = 무대 앞)
// floorRects: 플로어 안 블록별로 등급이 다를 때 그 등급 자리(월드 좌표 m, [x0, z0, x1, z1]). 공연장 데이터 기준 좌표.
export interface Grade { name: string; price: string; floor?: boolean; floorRange?: [number, number]; floorRects?: [number, number, number, number][]; bands: GradeBand[] }
const inRect = (r: [number, number, number, number], p: Vec) => p[0] >= Math.min(r[0], r[2]) && p[0] <= Math.max(r[0], r[2]) && p[1] >= Math.min(r[1], r[3]) && p[1] <= Math.max(r[1], r[3]);
export function gradeAt(grades: Grade[], spot: number | 'floor' | 'floor-seat', t = 0.5, p?: Vec): string | null {
  if (spot === 'floor' || spot === 'floor-seat') {
    const fl = grades.filter((g) => g.floor);
    if (p) { const r = fl.find((g) => g.floorRects?.some((q) => inRect(q, p))); if (r) return r.name; }
    const plain = fl.filter((g) => !g.floorRects);
    if (plain.length) return (plain.find((g) => t >= (g.floorRange?.[0] ?? 0) && t < (g.floorRange?.[1] ?? 1) + 1e-9) ?? plain[0]).name;
    return (fl.find((g) => t >= (g.floorRange?.[0] ?? 0) && t < (g.floorRange?.[1] ?? 1) + 1e-9) ?? fl[0])?.name ?? null;
  }
  for (const g of grades) for (const b of g.bands) if (b.sections.includes(spot) && t >= (b.from ?? 0) && t < (b.to ?? 1) + 1e-9) return g.name;
  return null;
}
export function bandsOf(grades: Grade[], no: number): { name: string; from: number; to: number }[] {
  const out: { name: string; from: number; to: number }[] = [];
  for (const g of grades) for (const b of g.bands) if (b.sections.includes(no)) out.push({ name: g.name, from: b.from ?? 0, to: b.to ?? 1 });
  return out.sort((a, b) => a.from - b.from);
}

// ---- 데이터 읽기 ----
// 새 형식(JSON에 sections[].front가 있음) 또는 예전 원형 아레나 형식(radius·height·metersPerUnit·a0·a1)을 받아 SeatMap으로.
interface PolarRaw {
  venue: string;
  radius: { floor: number; tier2: [number, number]; tier3: [number, number] };
  height: { tier2: [number, number]; tier3: [number, number] };
  metersPerUnit: number;
  sections: { no: number; floor: number; block: string; seats: number; a0: number; a1: number; box?: boolean }[];
}
interface PolyRaw {
  venue: string;
  floor: FloorShape;
  stages: Record<string, StageAnchor>;
  stageOrder?: string[];
  roof?: 'dome' | 'flat' | 'open';
  sections: (Omit<SeatSection, 'mid'> & { mid?: Vec })[];
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSeatMap(raw: any): SeatMap & Record<string, unknown> {
  if (raw.sections?.[0]?.front) {
    const r = raw as PolyRaw;
    const sections = r.sections.map((s) => ({ ...s, mid: s.mid ?? sectionPoint(s as SeatSection, 0.5, 0.5) })) as SeatSection[];
    const all = sections.flatMap((s) => [...s.front, ...s.back]);
    const xs = all.map((p) => p[0]), zs = all.map((p) => p[1]);
    const center: Vec = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    const outer = Math.max(...all.map((p) => dist(p, center))) + 2;
    return { ...raw, floor: r.floor, stages: r.stages, stageOrder: r.stageOrder ?? Object.keys(r.stages), roof: r.roof ?? 'flat', sections, outer, center };
  }
  const r = raw as PolarRaw;
  const M = r.metersPerUnit;
  const at = (a: number, ru: number): Vec => [Math.sin(rad(a)) * ru * M, -Math.cos(rad(a)) * ru * M];
  const sections: SeatSection[] = r.sections.map((s) => {
    const a1 = s.a1 < s.a0 ? s.a1 + 360 : s.a1;
    const A0 = s.a0 + 0.35, A1 = a1 - 0.35; // 구역 사이 통로
    const segs = Math.max(2, Math.ceil((A1 - A0) / 2.5));
    const tier = s.floor === 2 ? r.radius.tier2 : r.radius.tier3;
    const h = s.floor === 2 ? r.height.tier2 : r.height.tier3;
    const front: Vec[] = [], back: Vec[] = [];
    for (let i = 0; i <= segs; i++) { const a = A0 + ((A1 - A0) * i) / segs; front.push(at(a, tier[0])); back.push(at(a, tier[1])); }
    const sec = { no: s.no, floor: s.floor, block: s.block, seats: s.seats, box: s.box, front, back, h: [h[0], h[1]] as [number, number], mid: [0, 0] as Vec };
    sec.mid = sectionPoint(sec, 0.5, 0.5);
    return sec;
  });
  const floorR = r.radius.floor * M;
  const c = Math.sqrt(floorR * floorR - (STAGE_W / 2) ** 2) - STAGE_D / 2 - 0.5;
  const anchor = (a: number): StageAnchor => { const p = at(a, c / M); return { x: p[0], z: p[1], face: (a + 180) % 360 }; };
  return {
    ...raw,
    venue: r.venue,
    floor: { shape: 'circle', r: floorR },
    stages: { A: anchor(180), C: anchor(0), B: anchor(270), D: anchor(90), center: { x: 0, z: 0, face: 0 } },
    stageOrder: ['A', 'C', 'B', 'D', 'center'],
    roof: 'dome',
    sections,
    outer: r.radius.tier3[1] * M + 1.5,
    center: [0, 0],
  };
}
