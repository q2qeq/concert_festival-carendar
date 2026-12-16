// 공연장 좌석 모형의 공통 타입·치수(three.js 없이). 3D 시야(seatView3d)와 누르는 좌석표(seatMap2d)가 같이 쓴다.
export interface SeatSection { no: number; floor: number; block: string; seats: number; a0: number; a1: number; box?: boolean }
export interface SeatMap {
  radius: { floor: number; tier2: [number, number]; tier3: [number, number] };
  height: { tier2: [number, number]; tier3: [number, number] };
  metersPerUnit: number;
  sections: SeatSection[];
}
// 구역은 1부터 세는 열 번호, 플로어는 앞·가운데·뒤 또는 좌석표에서 누른 지점(월드 좌표 m)
export type FloorPoint = { x: number; z: number };
export type Row = number | 'front' | 'mid' | 'back' | FloorPoint;
export type StageDir = 'A' | 'B' | 'C' | 'D' | 'center'; // center = 플로어 한가운데 360도 무대
export type Spot = number | 'floor' | 'floor-seat' | null;
export const ROW_DEPTH = 0.85;
export const rowsOf = (map: SeatMap, s: SeatSection) => {
  const r = s.floor === 2 ? map.radius.tier2 : map.radius.tier3;
  return Math.max(1, Math.round(((r[1] - r[0]) * map.metersPerUnit) / ROW_DEPTH));
};

const STAGE_ANGLE: Record<Exclude<StageDir, 'center'>, number> = { C: 0, D: 90, A: 180, B: 270 };
export const angleOf = (d: StageDir) => (d === 'center' ? 0 : STAGE_ANGLE[d]);
export const CENTER_R = 6.5; // 가운데 원형 무대 반지름(m)
// 무대 크기(m): 공연마다 다르다. 플로어 안에 들어가는 보통 크기로 둔다.
export const STAGE_W = 22, STAGE_D = 8, STAGE_H = 1.6, RUNWAY_L = 7, TIP_R = 2.8;
// 본무대 가운데가 공연장 중심에서 떨어진 거리(m): 무대 뒤 모서리가 플로어 원 안에 들어오게
export const stageCenterRadius = (map: SeatMap) => {
  const floorR = map.radius.floor * map.metersPerUnit;
  return Math.sqrt(floorR * floorR - (STAGE_W / 2) ** 2) - STAGE_D / 2 - 0.5;
};


// 블록·층별 본무대까지 거리(m, 추정). 3D 모형과 같은 식으로 계산해 페이지에 글자 표로 남긴다(검색엔진은 3D를 못 읽는다).
// 앉은 눈높이 1.15m, 본무대 앞쪽 가운데 1.6m 위(사람 얼굴 높이)까지. 무대 정면에서 100도 넘게 돌아간 구역은 무대 뒤.
export interface BlockDistance { tier: number; block: string; nos: number[]; front: number; back: number; behind: number[] }
export function blockDistances(map: SeatMap, stage: StageDir): BlockDistance[] {
  const M = map.metersPerUnit;
  const STAGE_H = 1.6;
  const at = (a: number, r: number, y: number) => [Math.sin((a * Math.PI) / 180) * r, y, -Math.cos((a * Math.PI) / 180) * r] as const;
  let focus: readonly [number, number, number], center: readonly [number, number, number], fwd: readonly [number, number] | null;
  if (stage === 'center') {
    focus = [0, STAGE_H + 1.5, 0]; center = [0, 0, 0]; fwd = null;
  } else {
    const a = angleOf(stage), c = stageCenterRadius(map);
    focus = at(a, c - STAGE_D / 2 + 1.5, STAGE_H + 1.5);
    center = at(a, c, 0);
    fwd = [-Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
  }
  const isBehind = (p: readonly [number, number, number]) => {
    if (!fwd) return false;
    const vx = p[0] - center[0], vz = p[2] - center[2];
    const cos = (vx * fwd[0] + vz * fwd[1]) / Math.hypot(vx, vz);
    return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI > 100;
  };
  const eye = (s: SeatSection, k: number) => {
    const r = s.floor === 2 ? map.radius.tier2 : map.radius.tier3, h = s.floor === 2 ? map.height.tier2 : map.height.tier3;
    const n = rowsOf(map, s);
    const a1 = s.a1 < s.a0 ? s.a1 + 360 : s.a1;
    return at((s.a0 + a1) / 2, (r[0] + ((r[1] - r[0]) * (k - 0.55)) / n) * M, h[0] + ((h[1] - h[0]) * (k - 1)) / n + 1.15);
  };
  const dist = (p: readonly [number, number, number]) => Math.hypot(p[0] - focus[0], p[1] - focus[1], p[2] - focus[2]);
  const groups = new Map<string, BlockDistance>();
  for (const s of map.sections) {
    const key = `${s.floor}${s.block}`;
    const g = groups.get(key) ?? { tier: s.floor, block: s.block, nos: [], front: Infinity, back: 0, behind: [] };
    g.nos.push(s.no);
    const first = eye(s, 1), last = eye(s, rowsOf(map, s));
    if (isBehind(first)) g.behind.push(s.no);
    else { g.front = Math.min(g.front, dist(first)); g.back = Math.max(g.back, dist(last)); }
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
export interface Grade { name: string; price: string; floor?: boolean; bands: GradeBand[] }
// 구역 깊이 비율 t(0 = 앞, 1 = 뒤)에서의 등급 이름. 없으면 null(미판매)
export function gradeAt(grades: Grade[], spot: number | 'floor' | 'floor-seat', t = 0.5): string | null {
  if (spot === 'floor' || spot === 'floor-seat') return grades.find((g) => g.floor)?.name ?? null;
  for (const g of grades) {
    for (const b of g.bands) {
      if (b.sections.includes(spot) && t >= (b.from ?? 0) && t < (b.to ?? 1) + 1e-9) return g.name;
    }
  }
  return null;
}
// 한 구역 안의 등급 띠들(앞에서 뒤로). 빈 배열이면 미판매
export function bandsOf(grades: Grade[], no: number): { name: string; from: number; to: number }[] {
  const out: { name: string; from: number; to: number }[] = [];
  for (const g of grades) for (const b of g.bands) if (b.sections.includes(no)) out.push({ name: g.name, from: b.from ?? 0, to: b.to ?? 1 });
  return out.sort((a, b) => a.from - b.from);
}
