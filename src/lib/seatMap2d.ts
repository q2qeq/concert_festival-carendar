// 3D 시야 옆에 두는 누르는 좌석표(SVG). 3D 모형과 같은 좌석 데이터(src/data/seatmaps/)로 그린다.
// - 예매처 좌석표처럼 본무대가 위로 오게 돌려 그린다(가운데 무대면 배치도와 같은 방향, C블록이 위).
// - 구역을 누르면 누른 깊이로 열을 정한다(구역 앞쪽 가장자리 = 1열, 뒤쪽 = 마지막 열).
// - 플로어를 누르면 그 지점에 선다(무대·펜스 위는 무시).
// 단위는 m. 월드 좌표는 seatView3d와 같다: 각도 0 = 배치도 위쪽(C), 시계 방향, x = sin·r, z = −cos·r.
import type { SeatMap, SeatSection, Spot, Row, StageDir, Grade } from './seatGeom';
import { rowsOf, angleOf, stageCenterRadius, bandsOf, STAGE_W, STAGE_D, RUNWAY_L, TIP_R, CENTER_R } from './seatGeom';

const NS = 'http://www.w3.org/2000/svg';
const rad = (d: number) => (d * Math.PI) / 180;

export interface SeatMapState {
  stage: StageDir;
  thrust: boolean;
  spot: Spot;
  row: Row;
  cmp: { spot: Exclude<Spot, null>; row: Row } | null;
  behind: Set<number>;
}
export interface SeatMapHandle { update(s: SeatMapState): void }

export function mountSeatMap(
  host: HTMLElement,
  map: SeatMap,
  tierName: (f: number) => string,
  floorSpot: 'floor' | 'floor-seat',
  onPick: (spot: Exclude<Spot, null>, row: Row) => void,
  onHover: (no: number | null) => void = () => {},
  // 공연별 가격 등급과 등급마다의 밝기 단계(0 = 가장 비싼 등급, 밝다). 없으면 등급 없이 그린다.
  grades: { list: Grade[]; shade: Record<string, number> } | null = null,
): SeatMapHandle {
  const M = map.metersPerUnit;
  const floorR = map.radius.floor * M;
  const outerR = map.radius.tier3[1] * M;
  const R = outerR + 2;
  const tier = (s: SeatSection) => {
    const r = s.floor === 2 ? map.radius.tier2 : map.radius.tier3;
    return [r[0] * M, r[1] * M] as const;
  };
  const span = (s: SeatSection) => {
    const a1 = s.a1 < s.a0 ? s.a1 + 360 : s.a1;
    return { a0: s.a0, a1, mid: (s.a0 + a1) / 2 };
  };

  let rot = 180; // 화면 위쪽에 올 월드 각도(본무대 방향)
  let st: SeatMapState | null = null;
  // 화면 좌표(위 = −y): 월드 각도 a·반지름 r → (X, Y)
  const P = (a: number, r: number) => {
    const d = rad(a - rot);
    return [Math.sin(d) * r, -Math.cos(d) * r] as const;
  };
  const worldToScreen = (x: number, z: number) => P((Math.atan2(x, -z) * 180) / Math.PI, Math.hypot(x, z));
  const f = (n: number) => n.toFixed(2);

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${-R} ${-R} ${2 * R} ${2 * R}`);
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', '좌석표');
  host.append(svg);
  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    parent.append(e);
    return e;
  };

  const gFloor = el('g', {});
  const gBands = el('g', { 'pointer-events': 'none' });
  const gStage = el('g', { class: 'sm-stage' });
  const gSecs = el('g', { class: grades ? 'has-grades' : '' });
  const gMarks = el('g', { 'pointer-events': 'none' });

  const floor = el('circle', { r: floorR, class: 'sm-floor', tabindex: 0, role: 'button', 'aria-label': '플로어' }, gFloor);
  floor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(floorSpot, 'mid'); }
  });

  const secEls = new Map<number, { path: SVGPathElement; text: SVGTextElement }>();
  for (const s of map.sections) {
    const path = el('path', { class: 'sm-sec', tabindex: 0, role: 'button', 'aria-label': `${tierName(s.floor)} ${s.no}구역` }, gSecs);
    const text = el('text', { class: 'sm-no', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, gSecs);
    text.textContent = String(s.no);
    path.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(s.no, Math.ceil(rowsOf(map, s) / 2)); }
    });
    path.addEventListener('pointerenter', () => onHover(s.no));
    path.addEventListener('pointerleave', () => onHover(null));
    path.addEventListener('focus', () => onHover(s.no));
    path.addEventListener('blur', () => onHover(null));
    secEls.set(s.no, { path, text });
  }

  function sectorPath(a0: number, a1: number, r0: number, r1: number) {
    const [x0, y0] = P(a0, r0), [x1, y1] = P(a0, r1), [x2, y2] = P(a1, r1), [x3, y3] = P(a1, r0);
    const large = a1 - a0 > 180 ? 1 : 0;
    return `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}A${f(r1)} ${f(r1)} 0 ${large} 1 ${f(x2)} ${f(y2)}L${f(x3)} ${f(y3)}A${f(r0)} ${f(r0)} 0 ${large} 0 ${f(x0)} ${f(y0)}Z`;
  }

  // 본무대는 늘 위쪽(화면 각도 0)에 그린다. 무대 앞면이 아래(가운데)를 본다.
  function drawStage() {
    gStage.replaceChildren();
    if (!st) return;
    if (st.stage === 'center') {
      el('circle', { r: CENTER_R }, gStage);
      return;
    }
    const c = stageCenterRadius(map);
    el('rect', { x: -STAGE_W / 2, y: -c - STAGE_D / 2, width: STAGE_W, height: STAGE_D, rx: 0.6 }, gStage);
    if (st.thrust) {
      el('rect', { x: -1.25, y: -c + STAGE_D / 2, width: 2.5, height: RUNWAY_L }, gStage);
      el('circle', { cx: 0, cy: -c + STAGE_D / 2 + RUNWAY_L + TIP_R - 0.5, r: TIP_R }, gStage);
    }
    const t = el('text', { x: 0, y: -c, class: 'sm-stage-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, gStage);
    t.textContent = '무대';
  }

  // 무대·돌출무대와 둘레 펜스 위인지(화면 좌표). 여기는 누를 수 없다.
  function onStage(X: number, Y: number) {
    if (!st) return false;
    if (st.stage === 'center') return Math.hypot(X, Y) < CENTER_R + 2;
    const c = stageCenterRadius(map);
    if (Math.abs(X) < STAGE_W / 2 + 1.5 && Y < -c + STAGE_D / 2 + 1.5) return true;
    if (st.thrust) {
      if (Math.abs(X) < 1.25 + 1.2 && Y > -c + STAGE_D / 2 && Y < -c + STAGE_D / 2 + RUNWAY_L) return true;
      if (Math.hypot(X, Y - (-c + STAGE_D / 2 + RUNWAY_L + TIP_R - 0.5)) < TIP_R + 1.2) return true;
    }
    return false;
  }

  // 지금 자리의 화면 위치
  function spotXY(sp: Exclude<Spot, null>, r: Row): readonly [number, number] | null {
    if (sp === 'floor' || sp === 'floor-seat') {
      if (typeof r === 'object') return worldToScreen(r.x, r.z);
      // 앞·가운데·뒤: seatView3d의 spotPose와 같은 자리(무대가 위)
      const t = r === 'front' ? 0 : r === 'back' ? 1 : 0.5;
      if (st?.stage === 'center') { const d = CENTER_R + 3.5 + (floorR - 2 - CENTER_R - 3.5) * t; return [0, d]; }
      const front = stageCenterRadius(map) - STAGE_D / 2 - 3.5, back = -(floorR - 2);
      const y = -(front + (back - front) * t);
      return [st?.thrust ? TIP_R + 2.2 : 0, y];
    }
    const s = map.sections.find((x) => x.no === sp);
    if (!s) return null;
    const [r0, r1] = tier(s), n = rowsOf(map, s);
    const k = typeof r === 'number' ? Math.min(Math.max(r, 1), n) : Math.ceil(n / 2);
    return P(span(s).mid, r0 + ((r1 - r0) * (k - 0.55)) / n);
  }

  function mark(xy: readonly [number, number] | null, label: string, cls: string) {
    if (!xy) return;
    el('circle', { cx: f(xy[0]), cy: f(xy[1]), r: 1.6, class: `sm-mark ${cls}` }, gMarks);
    if (label) {
      const t = el('text', { x: f(xy[0]), y: f(xy[1]), class: `sm-mark-label ${cls}`, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, gMarks);
      t.textContent = label;
    }
  }

  function draw() {
    if (!st) return;
    rot = st.stage === 'center' ? 0 : angleOf(st.stage);
    for (const s of map.sections) {
      const { path, text } = secEls.get(s.no)!;
      const { a0, a1, mid } = span(s);
      const [r0, r1] = tier(s);
      path.setAttribute('d', sectorPath(a0 + 0.35, a1 - 0.35, r0, r1));
      const picked = st.spot === s.no;
      const isA = st.cmp?.spot === s.no;
      const unsold = !!grades && bandsOf(grades.list, s.no).length === 0;
      path.setAttribute('class', `sm-sec${grades ? '' : ` t${s.floor}`}${s.box ? ' is-box' : ''}${st.behind.has(s.no) && !grades ? ' is-behind' : ''}${unsold ? ' is-unsold' : ''}${picked ? ' is-picked' : ''}${isA ? ' is-a' : ''}`);
      path.setAttribute('aria-pressed', String(picked));
      const [tx, ty] = P(mid, (r0 + r1) / 2);
      text.setAttribute('x', f(tx));
      text.setAttribute('y', f(ty));
      const firstShade = grades ? grades.shade[bandsOf(grades.list, s.no)[0]?.name ?? ''] : undefined;
      text.setAttribute('class', `sm-no${picked && !grades ? ' is-picked' : ''}${!unsold ? ' on-color' : ''}${unsold ? ' is-unsold' : ''}`);
    }
    // 등급 띠: 구역을 깊이 비율대로 나눠 등급 밝기로 칠한다(누르기·올리기는 위의 구역 모양이 받는다)
    gBands.replaceChildren();
    if (grades) {
      for (const s of map.sections) {
        const { a0, a1 } = span(s);
        const [r0, r1] = tier(s);
        for (const b of bandsOf(grades.list, s.no)) {
          el('path', { d: sectorPath(a0 + 0.35, a1 - 0.35, r0 + (r1 - r0) * b.from, r0 + (r1 - r0) * b.to), class: `sm-band g${grades.shade[b.name] ?? 4}` }, gBands);
        }
      }
    }
    const onFloor = st.spot === 'floor' || st.spot === 'floor-seat';
    const floorGrade = grades?.list.find((g) => g.floor);
    floor.setAttribute('class', `sm-floor${onFloor ? ' is-picked' : ''}${floorGrade ? ` g${grades!.shade[floorGrade.name] ?? 4}` : ''}`);
    drawStage();
    gMarks.replaceChildren();
    if (st.cmp) mark(spotXY(st.cmp.spot, st.cmp.row), 'A', 'is-a');
    if (st.spot != null) mark(spotXY(st.spot, st.row), st.cmp ? 'B' : '', 'is-b');
  }

  // 누른 곳 → 자리
  svg.addEventListener('click', (e) => {
    const ctm = svg.getScreenCTM();
    if (!ctm || !st) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const X = pt.x, Y = pt.y;
    const r = Math.hypot(X, Y);
    const a = ((Math.atan2(X, -Y) * 180) / Math.PI + rot + 360) % 360; // 월드 각도
    if (r < floorR - 0.5) {
      if (onStage(X, Y)) return;
      onPick(floorSpot, { x: +(Math.sin(rad(a)) * r).toFixed(1), z: +(-Math.cos(rad(a)) * r).toFixed(1) });
      return;
    }
    for (const s of map.sections) {
      const [r0, r1] = tier(s);
      if (r < r0 - 0.6 || r > r1 + 0.6) continue;
      const { a0, a1 } = span(s);
      const aa = a < a0 ? a + 360 : a;
      if (aa < a0 || aa > a1) continue;
      const n = rowsOf(map, s);
      const k = Math.min(n, Math.max(1, Math.ceil(((r - r0) / (r1 - r0)) * n)));
      onPick(s.no, k);
      return;
    }
  });

  return {
    update(s) {
      st = s;
      draw();
    },
  };
}
