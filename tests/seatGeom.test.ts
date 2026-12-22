// 3D 시야 계산(seatGeom)이 몰래 바뀌지 않게 잡아 두는 테스트.
// 실제 공연장 모형(src/data/seatmaps/*.json)을 normalizeSeatMap으로 읽어 지금 값을 고정한다.
// 모형 JSON을 고치면 스냅숏이 바뀌는 게 정상이다: 값이 맞는지 보고 `npx vitest run -u`로 갱신한다.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  bandsOf,
  blockDistances,
  floorContains,
  floorSpot,
  gradeAt,
  isBehindAt,
  isSideAt,
  normalizeSeatMap,
  pointInPoly,
  rowsOf,
  sectionPoint,
  sectionPolygon,
  seatEye,
  SEATED_EYE,
  stageAngleAt,
  useStageSize,
  BEHIND_DEG,
  SIDE_DEG,
  type BlockDistance,
  type Grade,
  type SeatMap,
  type SeatSection,
} from '../src/lib/seatGeom';

const load = (name: string) =>
  normalizeSeatMap(JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/seatmaps/${name}.json`, import.meta.url)), 'utf8')));

const VENUES = ['kspo-dome', 'kbs-hall', 'gocheok-sky-dome'] as const;

// 무대 크기는 모듈 안 변수(useStageSize)라 테스트끼리 섞이지 않게 매번 기본값으로 되돌린다.
beforeEach(() => useStageSize({}));

const r2 = (v: number) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
const compact = (rows: BlockDistance[]) =>
  rows.map((g) => ({ tier: g.tier, block: g.block, nos: g.nos, front: r2(g.front), back: r2(g.back), behind: g.behind }));

describe('normalizeSeatMap', () => {
  it.each(VENUES)('%s: 기본 모양이 채워진다', (name) => {
    const m = load(name);
    expect(m.sections.length).toBeGreaterThan(0);
    expect(m.stageOrder.length).toBeGreaterThan(0);
    for (const k of m.stageOrder) expect(m.stages[k]).toBeDefined();
    expect(m.outer).toBeGreaterThan(0);
    for (const s of m.sections) {
      expect(s.front.length).toBeGreaterThan(0);
      expect(s.back.length).toBeGreaterThan(0);
      expect(s.mid).toHaveLength(2);
      expect(Number.isFinite(s.mid[0]) && Number.isFinite(s.mid[1])).toBe(true);
    }
    // 구역 번호는 겹치지 않는다(주소 #seat=<번호>가 이 번호를 쓴다)
    const nos = m.sections.map((s) => s.no);
    expect(new Set(nos).size).toBe(nos.length);
  });

  it('KSPO DOME 예전 원형 형식은 A·C·B·D·center 무대로 바뀐다', () => {
    const m = load('kspo-dome');
    expect(m.stageOrder).toEqual(['A', 'C', 'B', 'D', 'center']);
    expect(m.floor.shape).toBe('circle');
    expect(m.roof).toBe('dome');
    expect(m.stages.center).toEqual({ x: 0, z: 0, face: 0 });
  });
});

describe('구역 안 계산', () => {
  it.each(VENUES)('%s: 열 수는 1 이상, 구역 가운데는 구역 모양 안', (name) => {
    const m = load(name);
    for (const s of m.sections) {
      expect(rowsOf(m, s)).toBeGreaterThanOrEqual(1);
      expect(Number.isInteger(rowsOf(m, s))).toBe(true);
      expect(pointInPoly(sectionPoint(s, 0.5, 0.5), sectionPolygon(s))).toBe(true);
    }
  });

  it.each(VENUES)('%s: 앞 열 눈높이가 뒤 열보다 높지 않다', (name) => {
    const m = load(name);
    for (const s of m.sections) {
      const n = rowsOf(m, s);
      expect(seatEye(s, 1, n)[1]).toBeLessThanOrEqual(seatEye(s, n, n)[1] + 1e-9);
      expect(seatEye(s, 1, n)[1]).toBeCloseTo(s.h[0] + SEATED_EYE, 9);
    }
  });

  it('sectionPoint: 앞 가장자리(t=0)·뒤 가장자리(t=1) 끝점', () => {
    const s = { front: [[0, 0], [10, 0]], back: [[0, 5], [10, 5]] } as unknown as SeatSection;
    expect(sectionPoint(s, 0, 0)).toEqual([0, 0]);
    expect(sectionPoint(s, 1, 1)).toEqual([10, 5]);
    expect(sectionPoint(s, 0.5, 0.5)).toEqual([5, 2.5]);
  });

  it('pointInPoly: 네모 안팎', () => {
    const sq: [number, number][] = [[0, 0], [4, 0], [4, 4], [0, 4]];
    expect(pointInPoly([2, 2], sq)).toBe(true);
    expect(pointInPoly([5, 2], sq)).toBe(false);
    expect(pointInPoly([-0.1, 3], sq)).toBe(false);
  });
});

describe('무대 각도(정면·옆·뒤)', () => {
  it('정면은 0도, 무대 바로 뒤는 180도', () => {
    const m = load('kspo-dome');
    const st = m.stages.A; // face 0 → 배치도 위쪽(−z)을 바라본다
    expect(st.face).toBe(0);
    expect(stageAngleAt(m, 'A', [st.x, st.z - 30])).toBeCloseTo(0, 6);
    expect(stageAngleAt(m, 'A', [st.x, st.z + 30])).toBeCloseTo(180, 6);
    expect(isBehindAt(m, 'A', [st.x, st.z + 30])).toBe(true);
    expect(isSideAt(m, 'A', [st.x, st.z + 30])).toBe(false);
  });

  it('옆·뒤 판정은 서로 겹치지 않고 각도 기준을 따른다', () => {
    const m = load('kspo-dome');
    for (const s of m.sections) {
      const a = stageAngleAt(m, 'A', s.mid);
      expect(isBehindAt(m, 'A', s.mid)).toBe(a > BEHIND_DEG);
      expect(isSideAt(m, 'A', s.mid)).toBe(a > SIDE_DEG && a <= BEHIND_DEG);
    }
  });

  it('가운데 원형 무대는 어디서 봐도 정면(0도)', () => {
    const m = load('kspo-dome');
    for (const s of m.sections) expect(stageAngleAt(m, 'center', s.mid)).toBe(0);
  });
});

describe('플로어 지점(floorSpot)', () => {
  it.each(['kspo-dome', 'gocheok-sky-dome'] as const)('%s: 앞·가운데·뒤가 플로어 안, 앞일수록 무대에 가깝다', (name) => {
    const m = load(name);
    const dir = m.stageOrder[0];
    const st = m.stages[dir];
    const pts = [0, 0.5, 1].map((t) => floorSpot(m, dir, t));
    for (const p of pts) expect(floorContains(m, p)).toBe(true);
    const d = pts.map((p) => Math.hypot(p[0] - st.x, p[1] - st.z));
    expect(d[0]).toBeLessThan(d[1]);
    expect(d[1]).toBeLessThan(d[2]);
  });
});

describe('블록별 본무대 거리(blockDistances)', () => {
  const blocks = (name: string) => {
    const m = load(name);
    return { m, rows: blockDistances(m, m.stageOrder[0]) };
  };

  it.each(VENUES)('%s: 모든 구역이 한 번씩 들어가고 앞 거리 <= 뒤 거리', (name) => {
    const { m, rows } = blocks(name);
    const all = rows.flatMap((g) => g.nos).sort((a, b) => a - b);
    expect(all).toEqual(m.sections.map((s) => s.no).sort((a, b) => a - b));
    for (const g of rows) {
      if (g.front === Infinity) {
        // 블록 전체가 무대 뒤
        expect(g.behind.length).toBe(g.nos.length);
        continue;
      }
      expect(g.front).toBeGreaterThan(0);
      expect(g.front).toBeLessThanOrEqual(g.back);
    }
  });

  it.each(VENUES)('%s: 무대 뒤 구역은 첫 열 자리의 isBehindAt과 같다', (name) => {
    const { m, rows } = blocks(name);
    const dir = m.stageOrder[0];
    const behind = new Set(rows.flatMap((g) => g.behind));
    for (const s of m.sections) {
      const e = seatEye(s, 1, rowsOf(m, s));
      expect(behind.has(s.no)).toBe(isBehindAt(m, dir, [e[0], e[2]]));
    }
  });

  it.each(VENUES)('%s: 층 순서대로 정렬된다', (name) => {
    const { rows } = blocks(name);
    for (let i = 1; i < rows.length; i++) expect(rows[i].tier).toBeGreaterThanOrEqual(rows[i - 1].tier);
  });

  it('KSPO DOME A무대: 무대 뒤 구역이 있고, 가운데 무대에는 없다', () => {
    const m = load('kspo-dome');
    expect(blockDistances(m, 'A').some((g) => g.behind.length > 0)).toBe(true);
    expect(blockDistances(m, 'center').every((g) => g.behind.length === 0)).toBe(true);
  });

  it('부를 때마다 같은 값(무대 크기 상태가 남지 않는다)', () => {
    const a = load('kbs-hall'), b = load('kspo-dome');
    const first = blockDistances(a, a.stageOrder[0]);
    blockDistances(b, b.stageOrder[0]); // 다른 무대 크기 모형을 한 번 거친다
    expect(blockDistances(a, a.stageOrder[0])).toEqual(first);
  });

  // 지금 값 고정. 모형 JSON이나 거리 식을 일부러 바꿨으면 값을 확인하고 `npx vitest run -u`.
  it.each(VENUES)('%s: 스냅숏', (name) => {
    expect(compact(blocks(name).rows)).toMatchSnapshot();
  });
});

describe('가격 등급(gradeAt·bandsOf)', () => {
  const grades: Grade[] = [
    { name: 'VIP', price: 'VIP석', floor: true, floorRange: [0, 0.4], bands: [] },
    { name: 'R', price: 'R석', floor: true, floorRange: [0.4, 1], bands: [{ sections: [1, 2], from: 0, to: 0.5 }] },
    { name: 'S', price: 'S석', bands: [{ sections: [1, 2], from: 0.5, to: 1 }, { sections: [3] }] },
  ];

  it('배치도에 없는 구역은 미판매(null)', () => {
    expect(gradeAt(grades, 99)).toBeNull();
    expect(gradeAt(grades, 4, 0.1)).toBeNull();
    expect(gradeAt([], 1)).toBeNull();
    expect(gradeAt([], 'floor')).toBeNull();
  });

  it('한 구역 안에서 앞·뒤로 등급이 갈린다', () => {
    expect(gradeAt(grades, 1, 0.1)).toBe('R');
    expect(gradeAt(grades, 1, 0.49)).toBe('R');
    // 경계(to)는 포함이라 딱 경계면 먼저 적힌 등급
    expect(gradeAt(grades, 1, 0.5)).toBe('R');
    expect(gradeAt(grades, 1, 0.51)).toBe('S');
    expect(gradeAt(grades, 2, 1)).toBe('S');
    expect(gradeAt(grades, 3, 0)).toBe('S');
  });

  it('플로어는 floorRange 깊이로 나뉜다', () => {
    expect(gradeAt(grades, 'floor', 0.1)).toBe('VIP');
    expect(gradeAt(grades, 'floor', 0.4)).toBe('VIP'); // 경계는 앞 등급
    expect(gradeAt(grades, 'floor', 0.41)).toBe('R');
    expect(gradeAt(grades, 'floor-seat', 1)).toBe('R');
  });

  it('floorRects가 맞는 지점이 floorRange보다 먼저다', () => {
    const g: Grade[] = [
      { name: '일반', price: '일반', floor: true, bands: [] },
      { name: '블록A', price: 'A', floor: true, floorRects: [[0, 0, 10, 10]], bands: [] },
    ];
    expect(gradeAt(g, 'floor', 0.5, [5, 5])).toBe('블록A');
    expect(gradeAt(g, 'floor', 0.5, [20, 20])).toBe('일반');
    expect(gradeAt(g, 'floor', 0.5)).toBe('일반');
  });

  it('bandsOf: 구역의 등급 띠를 앞에서부터', () => {
    expect(bandsOf(grades, 1)).toEqual([
      { name: 'R', from: 0, to: 0.5 },
      { name: 'S', from: 0.5, to: 1 },
    ]);
    expect(bandsOf(grades, 3)).toEqual([{ name: 'S', from: 0, to: 1 }]);
    expect(bandsOf(grades, 99)).toEqual([]);
  });
});

describe('간단 표기(px·rect)', () => {
  it('네모 구역을 이름 수만큼 나누고 번호·좌석 수를 채운다', () => {
    const m: SeatMap & Record<string, unknown> = normalizeSeatMap({
      venue: '테스트홀',
      px: { scale: 0.1, origin: [0, 0] },
      floor: { rect: [0, 0, 200, 200] },
      stages: { main: { x: 100, z: -50, face: 180 } },
      sections: [{ names: ['A', 'B', '7'], rect: [0, 250, 310, 350], floor: 2, h: [1, 4] }],
    });
    expect(m.seatsEstimated).toBe(true);
    expect(m.sections.map((s) => [s.no, s.name])).toEqual([
      [1, 'A'],
      [2, 'B'],
      [7, undefined],
    ]);
    for (const s of m.sections) {
      expect(s.seats).toBeGreaterThanOrEqual(10);
      // 플로어 쪽(위)이 앞 가장자리
      expect(s.front[0][1]).toBeLessThan(s.back[0][1]);
    }
  });
});
