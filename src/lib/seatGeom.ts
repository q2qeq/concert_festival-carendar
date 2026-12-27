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
  mapShift?: Vec; // 좌석표(2D)에서만 비켜 그리는 거리(m). 1층 위로 걸친 발코니용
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
  stageSize?: { w?: number; d?: number; h?: number; fence?: number; r?: number };
  noFloor?: boolean; // 플로어가 없는 극장형(1층도 구역으로 적음): 좌석표에서 플로어를 누를 수 없다
  center: Vec; // 모형 가운데
}
// 구역은 1부터 세는 열 번호, 플로어는 앞·가운데·뒤 또는 좌석표에서 누른 지점(월드 좌표 m)
export type FloorPoint = { x: number; z: number };
export type Row = number | 'front' | 'mid' | 'back' | FloorPoint;
export type StageDir = string; // stages의 키. 'center' = 플로어 한가운데 360도 무대
export type Spot = number | 'floor' | 'floor-seat' | null;

export const ROW_DEPTH = 0.85;
export const SEAT_W = 0.5;
export let CENTER_R = 6.5; // 가운데 원형 무대 반지름(m). stageSize.r로 바꾼다
// 무대 크기(m): 공연장 데이터 stageSize({w, d, h}), 없으면 아레나 보통 크기. 소극장·클럽은 작게 적는다.
// 한 화면엔 모형이 하나라 모형을 쓰는 함수(stageFrame·mount)가 부를 때마다 그 모형 크기로 맞춘다.
// FENCE: 무대 앞 가장자리에서 플로어 첫 줄까지(m). 아레나는 펜스·통로로 넓고 클럽은 무대 바로 앞이다.
export let STAGE_W = 22, STAGE_D = 8, STAGE_H = 1.6, RUNWAY_L = 7, TIP_R = 2.8, FENCE = 3.5;
export function useStageSize(map: { stageSize?: { w?: number; d?: number; h?: number; fence?: number; r?: number } }) {
  const z = map.stageSize ?? {};
  CENTER_R = z.r ?? 6.5;
  STAGE_W = z.w ?? 22; STAGE_D = z.d ?? 8; STAGE_H = z.h ?? 1.6;
  FENCE = z.fence ?? (STAGE_W < 16 ? 1.2 : 3.5);
  RUNWAY_L = Math.min(7, STAGE_D); TIP_R = Math.min(2.8, STAGE_W / 8);
}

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
// 앉은 눈높이. 앞줄 머리끝(약 1.25m)보다 조금 위: 경사가 얕은 구역·플로어 좌석에서 앞사람 머리가 무대를 가리지 않게(2026-12-22, 1.15 → 1.35)
export const SEATED_EYE = 1.35;
// k열(1부터) 가운데 자리의 눈 위치(x, y, z)
export function seatEye(s: SeatSection, k: number, n: number): [number, number, number] {
  const p = sectionPoint(s, 0.5, (k - 0.55) / n);
  return [p[0], s.h[0] + ((s.h[1] - s.h[0]) * (k - 1)) / n + SEATED_EYE, p[1]];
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
  useStageSize(map as { stageSize?: { w?: number } });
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
// 무대 정면에서 돌아간 각도(도). 100도를 넘으면 무대 옆(시야제한석으로 파는 자리), 135도를 넘으면 무대 뒤
export const SIDE_DEG = 100, BEHIND_DEG = 135;
export function stageAngleAt(map: SeatMap, dir: StageDir, p: Vec) {
  const f = stageFrame(map, dir);
  if (f.center) return 0;
  const vx = p[0] - f.pos[0], vz = p[1] - f.pos[1];
  const cos = (vx * f.fwd[0] + vz * f.fwd[1]) / (Math.hypot(vx, vz) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}
export const isBehindAt = (map: SeatMap, dir: StageDir, p: Vec) => stageAngleAt(map, dir, p) > BEHIND_DEG;
export const isSideAt = (map: SeatMap, dir: StageDir, p: Vec) => { const a = stageAngleAt(map, dir, p); return a > SIDE_DEG && a <= BEHIND_DEG; };
// 플로어에서 무대 앞 펜스 뒤 ~ 플로어 끝까지를 앞·가운데·뒤로 나눈 지점
// 본무대 앞 플로어: 무대 가운데에서 앞 방향으로 s0(펜스 뒤) ~ s1(플로어 끝)
export function floorRun(map: SeatMap, dir: StageDir): { s0: number; s1: number } {
  const f = stageFrame(map, dir);
  const at = (s: number) => floorContains(map, [f.pos[0] + f.fwd[0] * (s + 0.5), f.pos[1] + f.fwd[1] * (s + 0.5)], 1.5);
  let s0 = STAGE_D / 2 + FENCE;
  // 플로어가 펜스 바로 뒤가 아니라 조금 떨어져 시작하는 모형(예매처 그림으로 만든 간단 모형)은 플로어가 시작하는 곳부터 잰다.
  // 그전엔 첫 지점이 플로어 밖이면 구간 길이가 0이 되어 앞·가운데·뒤가 모두 펜스 앞 한 점이었다(2026-12-27).
  if (!at(s0)) { let s = s0; while (!at(s) && s < s0 + 40) s += 0.5; if (at(s)) s0 = s; }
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
// 간단 표기: 예매처 배치도를 보고 빨리 만드는 모형(2026-12-17). 좌석 수·열 수는 넓이에서 어림한다(seatsEstimated).
//   px: { scale, scaleZ?, origin: [x, y] } → 아래 좌표를 배치도 그림 픽셀로 적는다(m = (픽셀 − origin) × scale).
//     floor.rect·stages.x/z·sections 좌표 모두. 배치도 캡처에서 바로 읽어 적으면 된다.
//   floor: { rect: [x0, z0, x1, z1] }  → 네모 플로어
//   sections[]: { names: ['A', 'B'], rect: [x0, z0, x1, z1], floor: 1, h: [0.3, 3], gap?: 1 }
//     네모를 배치도 순서(왼→오, 위→아래)로 names 수만큼 나눈다. 플로어 가운데(플로어가 없으면 무대)를 향한 변이
//     앞 가장자리. 다르면 face: 'top'|'bottom'|'left'|'right'로 앞 변을 정한다.
//   sections[]: { names: [...], arc: [cx, cz, r0, r1, a0, a1], floor, h }  → 부채꼴(각도 0 = 배치도 위, 시계 방향), r0이 앞.
//   sections[]: { name, front: [[x, z], …], back: [[x, z], …], floor, h }  → 사다리꼴 등(no·seats 없이 적으면 채운다).
//   mapShift: [dx, dz] → 좌석표(2D)에서만 비켜 그린다. 1층 위로 걸친 발코니는 3D엔 실제 자리, 좌석표엔 따로.
//   이름이 숫자면 그 숫자가 구역 번호가 된다.
type Shorthand = { mapShift?: Vec; face?: 'top' | 'bottom' | 'left' | 'right'; names?: (string | number)[]; name?: string | number; rect?: [number, number, number, number]; arc?: [number, number, number, number, number, number]; front?: Vec[]; back?: Vec[]; no?: number; floor: number; h: [number, number]; gap?: number; block?: string; seats?: number; box?: boolean };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function expandShorthand(raw: any) {
  // scaleZ: 그림이 앞뒤로 눌려 그려진 경우(극장 배치도에 흔하다) 세로 축척을 따로
  const px = raw.px as { scale: number; scaleZ?: number; origin: [number, number] } | undefined;
  const SZ = px ? px.scaleZ ?? px.scale : 1;
  const P = (p: Vec): Vec => (px ? [+((p[0] - px.origin[0]) * px.scale).toFixed(2), +((p[1] - px.origin[1]) * SZ).toFixed(2)] : p);
  const L = (v: number) => (px ? v * px.scale : v);
  const L2 = (v: Vec): Vec => (px ? [v[0] * px.scale, v[1] * SZ] : v);
  const R4 = (r: number[]) => { const a = P([r[0], r[1]]), b = P([r[2], r[3]]); return [a[0], a[1], b[0], b[1]] as [number, number, number, number]; };
  let floor = raw.floor;
  if (floor?.rect) { const [x0, z0, x1, z1] = R4(floor.rect); floor = { shape: 'poly', pts: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] }; }
  else if (px && floor?.pts) floor = { ...floor, pts: floor.pts.map(P) };
  const stages = px
    ? Object.fromEntries(Object.entries(raw.stages as Record<string, StageAnchor>).map(([k, a]) => { const q = P([a.x, a.z]); return [k, { ...a, x: q[0], z: q[1] }]; }))
    : raw.stages;
  const list = (raw.sections ?? []) as Shorthand[];
  if (!px && !list.some((s) => s.rect || s.arc || (s.front && s.no == null))) return { ...raw, floor, sections: list };
  const st = stages[raw.stageOrder?.[0] ?? Object.keys(stages)[0]];
  const sp: Vec = raw.noFloor || !floor?.pts ? [st.x, st.z] : [floor.pts.reduce((a: number, q: Vec) => a + q[0], 0) / floor.pts.length, floor.pts.reduce((a: number, q: Vec) => a + q[1], 0) / floor.pts.length];
  const used = new Set<number>(list.filter((s) => s.front && s.no != null).map((s) => s.no as number));
  let next = 1;
  const takeNo = (name: string) => {
    const n = Number(name);
    if (/^\d+$/.test(name) && !used.has(n)) { used.add(n); return { no: n }; }
    while (used.has(next)) next++;
    used.add(next);
    return { no: next, name };
  };
  const out: unknown[] = [];
  for (const s of list) {
    if (s.front && s.no != null) { out.push(px ? { ...s, front: s.front.map(P), back: s.back!.map(P) } : s); continue; }
    const names = (s.names ?? [s.name ?? '']).map(String);
    const k = names.length, gap = s.gap ?? 1;
    const pieces: { front: Vec[]; back: Vec[] }[] = [];
    if (s.front) pieces.push({ front: s.front.map(P), back: s.back!.map(P) });
    else if (s.rect) {
      const q = R4(s.rect);
      const [x0, z0, x1, z1] = [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3])];
      const all = {
        top: { horiz: true, frontZ: z0, backZ: z1, rev: false },
        bottom: { horiz: true, frontZ: z1, backZ: z0, rev: true },
        left: { horiz: false, frontZ: x0, backZ: x1, rev: true },
        right: { horiz: false, frontZ: x1, backZ: x0, rev: false },
      };
      const dx = sp[0] - (x0 + x1) / 2, dz = sp[1] - (z0 + z1) / 2;
      const sides = all[s.face ?? (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'bottom' : 'top')];
      const [a0, a1] = sides.horiz ? [x0, x1] : [z0, z1];
      const w = (a1 - a0 - gap * (k - 1)) / k;
      for (let i = 0; i < k; i++) {
        const lo = a0 + i * (w + gap), hi = lo + w;
        const mk = (c: number): Vec[] => { const e: Vec[] = sides.horiz ? [[lo, c], [hi, c]] : [[c, lo], [c, hi]]; return sides.rev ? e.reverse() : e; };
        pieces.push({ front: mk(sides.frontZ), back: mk(sides.backZ) });
      }
    } else if (s.arc) {
      const c = P([s.arc[0], s.arc[1]]);
      const [r0, r1, A0, A1] = [L(s.arc[2]), L(s.arc[3]), s.arc[4], s.arc[5]];
      const gapDeg = (gap / Math.max(1, r0)) * (180 / Math.PI);
      const w = (A1 - A0 - gapDeg * (k - 1)) / k;
      const at = (a: number, r: number): Vec => [+(c[0] + Math.sin(rad(a)) * r).toFixed(2), +(c[1] - Math.cos(rad(a)) * r).toFixed(2)];
      for (let i = 0; i < k; i++) {
        const lo = A0 + i * (w + gapDeg), hi = lo + w;
        const segs = Math.max(1, Math.ceil(Math.abs(hi - lo) / 6));
        const f: Vec[] = [], b: Vec[] = [];
        for (let j = 0; j <= segs; j++) { const a = lo + ((hi - lo) * j) / segs; f.push(at(a, r0)); b.push(at(a, r1)); }
        pieces.push({ front: f, back: b });
      }
    }
    pieces.forEach((p, i) => {
      const sec = { ...takeNo(names[i]), floor: s.floor, block: s.block ?? names[i], h: s.h, box: s.box, front: p.front, back: p.back, seats: 0, ...(s.mapShift ? { mapShift: L2(s.mapShift) } : {}) } as SeatSection;
      const rows = Math.max(1, Math.round(sectionDepth(sec) / ROW_DEPTH));
      sec.seats = s.seats ?? Math.max(10, Math.round((sectionWidth(sec) / SEAT_W) * rows * 0.9 / 10) * 10);
      out.push(sec);
    });
  }
  return { ...raw, floor, stages, sections: out, seatsEstimated: raw.seatsEstimated ?? true };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSeatMap(raw: any): SeatMap & Record<string, unknown> {
  if (!raw.metersPerUnit) {
    const r = expandShorthand(raw) as PolyRaw;
    const sections = r.sections.map((s) => ({ ...s, mid: s.mid ?? sectionPoint(s as SeatSection, 0.5, 0.5) })) as SeatSection[];
    const fl = r.floor.shape === 'circle' ? [[-(r.floor.r), -(r.floor.r)], [r.floor.r, r.floor.r]] as Vec[] : r.floor.pts;
    const all = [...sections.flatMap((s) => [...s.front, ...s.back]), ...fl, ...Object.values(r.stages).map((a) => [a.x, a.z] as Vec)];
    const xs = all.map((p) => p[0]), zs = all.map((p) => p[1]);
    const center: Vec = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    const outer = Math.max(...all.map((p) => dist(p, center))) + 2;
    return { ...r, floor: r.floor, stages: r.stages, stageOrder: r.stageOrder ?? Object.keys(r.stages), roof: r.roof ?? 'flat', sections, outer, center };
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
