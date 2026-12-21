// 티켓팅 연습의 연습용 공연장·등급·좌석과 배치도 계산(DOM 없음)

// ── 연습용 공연장: 플로어 VIP · 1층 R · 2층 S ──
export type Grade = { id: 'VIP' | 'R' | 'S'; name: string; price: number; mean: number; keep: number; cls: string; pts: number };
export const GRADES: Grade[] = [
  // mean: 오픈 뒤 평균 몇 ms 만에 팔리는지(앞줄·가운데일수록 빠르다), keep: 연습 내내 안 팔리는 자리 비율
  { id: 'VIP', name: 'VIP석', price: 165000, mean: 6500, keep: 0.02, cls: 'g1', pts: 6000 },
  { id: 'R', name: 'R석', price: 143000, mean: 12000, keep: 0.05, cls: 'g2', pts: 4800 },
  { id: 'S', name: 'S석', price: 121000, mean: 22000, keep: 0.12, cls: 'g3', pts: 3600 },
];
export const G = (id: string) => GRADES.find((g) => g.id === id)!;
export type Pt = number[];
// fr·bk: 구역의 앞(무대 쪽)·뒤 가장자리. 좌석은 이 둘 사이에 놓인다
export type Zone = { rr?: number; id: string; name: string; grade: Grade; rows: number; cols: number; tier: string; fr: Pt[]; bk: Pt[]; x: number; y: number };
export type VenueMap = { slug: string; name: string; box: number[]; floor: string; stage: string; dead: string[]; zones: (Omit<Zone, 'grade'> & { grade: string; gn?: string; gp?: number; gi?: number })[] };
// 연습 아레나: 무대를 위에 두고 플로어 4구역, 그 둘레로 1층·2층이 말굽 모양으로 감싼다
export const BASE_MAP: VenueMap = (() => {
  const cx = 200, cy = 112;
  const pt = (r: number, a: number): Pt => [+(cx + r * Math.cos(a * Math.PI / 180)).toFixed(1), +(cy + r * Math.sin(a * Math.PI / 180)).toFixed(1)];
  const zones: VenueMap['zones'] = [];
  ['A', 'B', 'C', 'D'].forEach((n, i) => {
    const x = 131 + (i % 2) * 70, y = 78 + Math.floor(i / 2) * 46;
    zones.push({ id: `F${n}`, name: `${n}구역`, grade: 'VIP', rows: 10, cols: 12, tier: '플로어', fr: [[x, y], [x + 68, y]], bk: [[x, y + 44], [x + 68, y + 44]], x: x + 34, y: y + 22 });
  });
  const ring = (tier: string, grade: string, base: number, r1: number, r2: number, a0: number, a1: number) => {
    const step = (a1 - a0) / 6;
    for (let i = 0; i < 6; i++) {
      const s0 = a1 - (i + 1) * step + 0.8, s1 = a1 - i * step - 0.8;
      const arc = (r: number) => Array.from({ length: 7 }, (_, k) => pt(r, s1 - ((s1 - s0) * k) / 6)); // 왼쪽에서 오른쪽으로
      const m = pt((r1 + r2) / 2, (s0 + s1) / 2);
      zones.push({ id: String(base + i + 1), name: `${base + i + 1}구역`, grade, rows: 8, cols: 12, tier, fr: arc(r1), bk: arc(r2), x: m[0], y: m[1] });
    }
  };
  ring('1층', 'R', 100, 122, 160, 12, 168);
  ring('2층', 'S', 200, 168, 206, 4, 176);
  return { slug: '', name: '연습 아레나', box: [-14, 22, 428, 302], floor: '', dead: [], stage: '<rect x="140" y="34" width="120" height="30" rx="3"/><text class="a-k" x="200" y="49">무대</text>', zones };
})();
// 고른 공연장의 배치도(없으면 연습 아레나). 구역 모양은 3D 시야 모형, 좌석 수는 연습용으로 줄인 값.
// 그 공연의 등급 구역이 데이터에 있으면 등급 이름·가격도 그 공연 것으로 바뀐다(점수 단계는 가격 순위로 VIP·R·S에 맞춘다)
export const GRADE_CLS = ['g1', 'g2', 'g3', 'g4', 'g5'];
export function zonesOf(v: VenueMap): Zone[] {
  const made = new Map<string, Grade>();
  return v.zones.map((z) => {
    let g = G(z.grade);
    if (z.gn !== undefined) {
      const key = `${z.gi}`;
      if (!made.has(key)) made.set(key, { ...g, name: z.gn, price: z.gp ?? 0, cls: GRADE_CLS[Math.min(z.gi ?? 0, 4)] });
      g = made.get(key)!;
    }
    return { ...z, grade: g };
  });
}
export type Seat = { zone: Zone; r: number; c: number; freeFrom: number; takeAt: number };

// 좌석 목록. open: 오픈 뒤 앞줄·가운데부터 팔려 나가는 시각(takeAt), cancel: 처음엔 모두 팔린 상태
export function makeSeats(zones: Zone[], kind: 'open' | 'cancel'): Seat[] {
  const seats: Seat[] = [];
  for (const z of zones) {
    for (let r = 0; r < z.rows; r++) {
      for (let c = 0; c < z.cols; c++) {
        let takeAt = 0;
        if (kind === 'open') {
          const rowF = 0.55 + 0.9 * (r / (z.rows - 1));
          const mid = (z.cols - 1) / 2;
          const colF = 0.85 + 0.35 * Math.abs(c - mid) / mid;
          takeAt = Math.random() < z.grade.keep ? Infinity : -Math.log(1 - Math.random()) * z.grade.mean * rowF * colF;
        }
        seats.push({ zone: z, r, c, freeFrom: kind === 'open' ? -Infinity : Infinity, takeAt });
      }
    }
  }
  return seats;
}

// ── 배치도 계산 ──
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const dist2 = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// 꺾은선 위 u(0~1) 지점
export function polyAt(pts: Pt[], u: number): Pt {
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = dist2(pts[i - 1], pts[i]); seg.push(d); total += d; }
  let want = clamp01(u) * total;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) return mix(pts[i], pts[i + 1], seg[i] ? Math.min(1, want / seg[i]) : 0);
    want -= seg[i];
  }
  return pts[pts.length - 1];
}
export const lenOf = (pts: Pt[]) => pts.slice(1).reduce((a, p, i) => a + dist2(pts[i], p), 0);
export const zonePath = (z: Zone) => 'M' + [...z.fr, ...[...z.bk].reverse()].map((p) => `${p[0]} ${p[1]}`).join('L') + 'Z';
export const zoneLabel = (z: Zone) => z.name.replace(/구역$/, '');
export const seatXY = (z: Zone, r: number, c: number) => mix(polyAt(z.fr, (c + 0.5) / z.cols), polyAt(z.bk, (c + 0.5) / z.cols), (r + 0.5) / z.rows);
export const seatR = (z: Zone) => 0.4 * Math.min((lenOf(z.fr) + lenOf(z.bk)) / 2 / z.cols, dist2(polyAt(z.fr, 0.5), polyAt(z.bk, 0.5)) / z.rows);
