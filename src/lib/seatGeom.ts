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

