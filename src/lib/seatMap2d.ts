// 3D 시야 옆에 두는 누르는 좌석표(SVG). 3D 모형과 같은 좌석 데이터(src/data/seatmaps/, seatGeom 공통 형식)로 그린다.
// - 예매처 좌석표처럼 본무대가 위로 오게 돌려 그린다(가운데 무대면 배치도 그대로).
// - 구역을 누르면 누른 깊이로 열을 정한다(구역 앞 가장자리 = 1열, 뒤 = 마지막 열).
// - 플로어를 누르면 그 지점에 선다(무대·펜스 위는 무시). 어디든 설 수 있다는 것을 글 대신 화면으로 알린다(2026-12-24):
//   점 무늬(구역처럼 열이 없는 바닥), 마우스를 따라다니는 빈 원, 끌어서 옮기는 자리 표시.
// - 지금 자리에서 무대 쪽으로 옅은 부채꼴(보는 방향)을 그린다.
// - 1층 위로 걸친 발코니(2·3층)는 3D에선 실제 자리(겹침)에 두고, 좌석표에선 구역의 mapShift(m)만큼 비켜 그린다
//   (예매처 배치도처럼 층을 따로 보이게). 누르기·표시도 비켜 그린 모양 기준.
// 단위는 m. 월드 좌표: x 오른쪽, z 아래(배치도 위쪽 = −z).
import type { SeatMap, SeatSection, Spot, Row, StageDir, Grade, Vec } from './seatGeom';
import {
  rowsOf, bandsOf, stageFrame, stageFocus, floorRun, sectionPoint, sectionPolygon, pointInPoly, depthOf, floorContains, floorSpot, useStageSize,
  STAGE_W, STAGE_D, RUNWAY_L, TIP_R, CENTER_R,
} from './seatGeom';

const NS = 'http://www.w3.org/2000/svg';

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
  floorSpotName: 'floor' | 'floor-seat',
  // live = 끄는 중(집계·주소는 손을 뗄 때 한 번만)
  onPick: (spot: Exclude<Spot, null>, row: Row, live?: boolean) => void,
  onHover: (no: number | null) => void = () => {},
  // 공연별 가격 등급과 등급마다의 색 단계(0 = 가장 비싼 등급). 없으면 층마다 한 색.
  grades: { list: Grade[]; shade: Record<string, number> } | null = null,
): SeatMapHandle {
  useStageSize(map);
  const tierIdx = new Map([...new Set(map.sections.map((x) => x.floor))].sort((a, b) => a - b).map((f, i) => [f, i]));
  // 좌석표에 그리는 구역 모양: mapShift가 있으면 비켜 놓은 사본
  const shown = new Map<number, SeatSection>();
  for (const s of map.sections) {
    const d = (s as SeatSection & { mapShift?: Vec }).mapShift;
    if (!d) { shown.set(s.no, s); continue; }
    const mv = (p: Vec): Vec => [p[0] + d[0], p[1] + d[1]];
    shown.set(s.no, { ...s, front: s.front.map(mv), back: s.back.map(mv), mid: mv(s.mid) });
  }
  const disp = (s: SeatSection) => shown.get(s.no)!;
  const [cx, cz] = map.center;
  // 비켜 그린 층의 이름이 왼쪽에 붙으므로 그만큼 여유
  const R = (Math.max(map.outer, ...[...shown.values()].flatMap((s) => [...s.front, ...s.back]).map((p) => Math.hypot(p[0] - cx, p[1] - cz) + 2)) + 1) * (shown.size && [...shown.values()].some((x, i) => x !== map.sections[i]) ? 1.08 : 1);
  const U = R / 55; // 글자·표시 크기 배율(KSPO DOME 크기 = 1). 작은 홀에서 글자가 구역을 덮지 않게
  let rot = 0; // 화면 회전(라디안): 본무대가 위로 오게
  let st: SeatMapState | null = null;
  const clipSeq = Math.random().toString(36).slice(2, 8);
  // 월드 → 화면(가운데 기준 회전)
  const W2S = (p: Vec): Vec => {
    const x = p[0] - cx, z = p[1] - cz, c = Math.cos(rot), s = Math.sin(rot);
    return [x * c - z * s, x * s + z * c];
  };
  const S2W = (p: Vec): Vec => {
    const c = Math.cos(-rot), s = Math.sin(-rot);
    return [p[0] * c - p[1] * s + cx, p[0] * s + p[1] * c + cz];
  };
  const f = (n: number) => n.toFixed(2);
  const pathOf = (pts: Vec[]) => pts.map((p, i) => { const q = W2S(p); return `${i ? 'L' : 'M'}${f(q[0])} ${f(q[1])}`; }).join('') + 'Z';

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${-R} ${-R} ${2 * R} ${2 * R}`);
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', '좌석표');
  svg.style.setProperty('--u', U.toFixed(3));
  host.append(svg);
  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    parent.append(e);
    return e;
  };

  const gFloor = el('g', {});
  const gBands = el('g', { 'pointer-events': 'none' });
  // 플로어 점 무늬: 열이 없는 바닥이라는 표시
  const dotsId = `smdots-${clipSeq}`;
  const pat = el('pattern', { id: dotsId, width: f(2.6 * U), height: f(2.6 * U), patternUnits: 'userSpaceOnUse' }, el('defs', {}));
  el('circle', { cx: f(1.3 * U), cy: f(1.3 * U), r: f(0.3 * U), class: 'sm-dot' }, pat);
  const gDots = el('g', { 'pointer-events': 'none' });
  const gSight = el('g', { 'pointer-events': 'none' }); // 무대·구역 아래에 깐다(무대 글자와 구역 번호를 덮지 않게)
  const gStage = el('g', { class: 'sm-stage' });
  const gSecs = el('g', { class: grades ? 'has-grades' : '' });
  const gMarks = el('g', { 'pointer-events': 'none' });
  // 플로어 자리 표시를 잡는 손잡이(터치로도 끌 수 있게 표시보다 넓다)와, 마우스를 따라다니는 빈 원
  const handle = el('circle', { class: 'sm-handle', r: f(6 * U), visibility: 'hidden' });
  const ghost = el('circle', { class: 'sm-ghost', r: f(2.1 * U), 'pointer-events': 'none', visibility: 'hidden' });
  const gTiers = el('g', { 'pointer-events': 'none' });
  // 비켜 그린 층에는 층 이름을 붙인다(어느 층인지 바로 보이게)
  const shiftedFloors = [...new Set(map.sections.filter((x) => (x as SeatSection & { mapShift?: Vec }).mapShift).map((x) => x.floor))];

  const floorAttrs = map.noFloor ? { class: 'sm-floor', 'pointer-events': 'none' } : { class: 'sm-floor', tabindex: 0, role: 'button', 'aria-label': '플로어' };
  const floor: SVGElement = map.floor.shape === 'circle'
    ? el('circle', { r: map.floor.r, ...floorAttrs }, gFloor)
    : el('path', floorAttrs, gFloor);
  floor.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    if (k === 'Enter' || k === ' ') { e.preventDefault(); onPick(floorSpotName, 'mid'); }
  });

  const secEls = new Map<number, { path: SVGPathElement; text: SVGTextElement }>();
  for (const s of map.sections) {
    const path = el('path', { class: 'sm-sec', tabindex: 0, role: 'button', 'aria-label': `${tierName(s.floor)} ${s.name ?? s.no}${s.name && /(석|구역)$/.test(s.name) ? '' : '구역'}` }, gSecs);
    const text = el('text', { class: 'sm-no', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, gSecs);
    text.textContent = s.name ?? String(s.no);
    path.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(s.no, Math.ceil(rowsOf(map, s) / 2)); }
    });
    path.addEventListener('pointerenter', () => onHover(s.no));
    path.addEventListener('pointerleave', () => onHover(null));
    path.addEventListener('focus', () => onHover(s.no));
    path.addEventListener('blur', () => onHover(null));
    secEls.set(s.no, { path, text });
  }

  // 구역 안 깊이 t0~t1 띠 모양
  function bandPoly(s: SeatSection, t0: number, t1: number): Vec[] {
    const n = Math.max(s.front.length, 2) - 1;
    const fr: Vec[] = [], bk: Vec[] = [];
    for (let i = 0; i <= n; i++) { const u = i / n; fr.push(sectionPoint(s, u, t0)); bk.push(sectionPoint(s, u, t1)); }
    return [...fr, ...bk.reverse()];
  }

  // 무대 로컬(x 오른쪽, z: 앞이 −) → 월드. seatView3d의 무대 그룹과 같은 회전
  function stageLocal(x: number, z: number): Vec {
    const fr = stageFrame(map, st!.stage);
    const c = Math.cos(fr.rotY), s = Math.sin(fr.rotY);
    return [fr.pos[0] + x * c + z * s, fr.pos[1] - x * s + z * c];
  }
  function drawStage() {
    gStage.replaceChildren();
    if (!st) return;
    const fr = stageFrame(map, st.stage);
    if (fr.center) {
      const c = W2S(fr.pos);
      el('circle', { cx: f(c[0]), cy: f(c[1]), r: CENTER_R }, gStage);
      return;
    }
    const rect = (x0: number, z0: number, x1: number, z1: number) =>
      el('path', { d: pathOf([stageLocal(x0, z0), stageLocal(x1, z0), stageLocal(x1, z1), stageLocal(x0, z1)]) }, gStage);
    rect(-STAGE_W / 2, -STAGE_D / 2, STAGE_W / 2, STAGE_D / 2);
    if (st.thrust) {
      rect(-1.25, -STAGE_D / 2 - RUNWAY_L, 1.25, -STAGE_D / 2);
      const t = W2S(stageLocal(0, -STAGE_D / 2 - RUNWAY_L - TIP_R + 0.5));
      el('circle', { cx: f(t[0]), cy: f(t[1]), r: TIP_R }, gStage);
    }
    const c = W2S(fr.pos);
    const label = el('text', { x: f(c[0]), y: f(c[1]), class: 'sm-stage-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, gStage);
    label.textContent = '무대';
  }

  // 무대·돌출무대와 둘레 펜스 위인지(월드 좌표)
  function onStage(p: Vec) {
    if (!st) return false;
    const fr = stageFrame(map, st.stage);
    const dx = p[0] - fr.pos[0], dz = p[1] - fr.pos[1];
    if (fr.center) return Math.hypot(dx, dz) < CENTER_R + 2;
    // 월드 → 무대 로컬(stageLocal의 역)
    const c = Math.cos(fr.rotY), s = Math.sin(fr.rotY);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < STAGE_W / 2 + 1.5 && lz > -STAGE_D / 2 - 1.5 && lz < STAGE_D / 2 + 1) return true;
    if (st.thrust) {
      if (Math.abs(lx) < 1.25 + 1.2 && lz < -STAGE_D / 2 && lz > -STAGE_D / 2 - RUNWAY_L) return true;
      if (Math.hypot(lx, lz - (-STAGE_D / 2 - RUNWAY_L - TIP_R + 0.5)) < TIP_R + 1.2) return true;
    }
    return false;
  }

  // 지금 자리의 월드 위치
  function spotXY(sp: Exclude<Spot, null>, r: Row): Vec | null {
    if (sp === 'floor' || sp === 'floor-seat') {
      if (typeof r === 'object') return [r.x, r.z];
      const t = r === 'front' ? 0 : r === 'back' ? 1 : 0.5;
      return floorSpot(map, st!.stage, t, st!.thrust ? TIP_R + 2.2 : 0);
    }
    const s0 = map.sections.find((x) => x.no === sp);
    if (!s0) return null;
    const s = disp(s0);
    const n = rowsOf(map, s);
    const k = typeof r === 'number' ? Math.min(Math.max(r, 1), n) : Math.ceil(n / 2);
    return sectionPoint(s, 0.5, (k - 0.55) / n);
  }

  function mark(p: Vec | null, label: string, cls: string) {
    if (!p) return;
    const q = W2S(p);
    el('circle', { cx: f(q[0]), cy: f(q[1]), r: f(2.1 * U), class: `sm-mark ${cls}` }, gMarks);
    if (label) {
      const t = el('text', { x: f(q[0]), y: f(q[1]), class: `sm-mark-label ${cls}`, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, gMarks);
      t.textContent = label;
    }
  }

  function draw() {
    if (!st) return;
    const fr = stageFrame(map, st.stage);
    // 무대 앞 방향이 화면 아래(+y)를 보게 돌린다. 가운데 무대면 배치도 그대로
    rot = fr.center ? 0 : Math.atan2(fr.fwd[0], fr.fwd[1]);
    if (map.floor.shape === 'circle') {
      const c = W2S([map.floor.cx ?? 0, map.floor.cz ?? 0]);
      floor.setAttribute('cx', f(c[0]));
      floor.setAttribute('cy', f(c[1]));
    } else floor.setAttribute('d', pathOf(map.floor.pts));
    for (const s of map.sections) {
      const { path, text } = secEls.get(s.no)!;
      path.setAttribute('d', pathOf(sectionPolygon(disp(s))));
      const picked = st.spot === s.no;
      const isA = st.cmp?.spot === s.no;
      const unsold = !!grades && bandsOf(grades.list, s.no).length === 0;
      path.setAttribute('class', `sm-sec${grades ? '' : ` t${tierIdx.get(s.floor)! % 2 === 0 ? 2 : 3}`}${s.box ? ' is-box' : ''}${st.behind.has(s.no) && !grades ? ' is-behind' : ''}${unsold ? ' is-unsold' : ''}${picked ? ' is-picked' : ''}${isA ? ' is-a' : ''}`);
      path.setAttribute('aria-pressed', String(picked));
      const [tx, ty] = W2S(disp(s).mid);
      text.setAttribute('x', f(tx));
      text.setAttribute('y', f(ty));
      text.setAttribute('class', `sm-no${picked && !grades ? ' is-picked' : ''}${!unsold ? ' on-color' : ''}${unsold ? ' is-unsold' : ''}`);
    }
    gBands.replaceChildren();
    if (grades) {
      for (const s of map.sections) {
        for (const b of bandsOf(grades.list, s.no)) {
          el('path', { d: pathOf(bandPoly(disp(s), b.from, b.to)), class: `sm-band g${grades.shade[b.name] ?? 4}` }, gBands);
        }
      }
    }
    const onFloor = st.spot === 'floor' || st.spot === 'floor-seat';
    const floorGrade = grades?.list.find((g) => g.floor && !g.floorRects && !g.floorRange) ?? grades?.list.find((g) => g.floor);
    floor.setAttribute('class', `sm-floor${onFloor ? ' is-picked' : ''}${floorGrade ? ` g${grades!.shade[floorGrade.name] ?? 4}` : ''}`);
    // 플로어를 앞뒤로 나눠 파는 공연: 등급마다 무대에서의 깊이 띠를 플로어 모양으로 잘라 칠한다
    const rectGrades = grades?.list.filter((g) => g.floor && g.floorRects) ?? [];
    const floorGrades = grades?.list.filter((g) => g.floor && g.floorRange) ?? [];
    if (rectGrades.length || floorGrades.length) {
      const clipId = `smclip-${clipSeq}`;
      const cp = el('clipPath', { id: clipId }, el('defs', {}, gBands));
      cp.append(floor.cloneNode());
      for (const g of rectGrades) for (const r of g.floorRects!) {
        el('path', { d: pathOf([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]), class: `sm-band sm-fband g${grades!.shade[g.name] ?? 4}`, 'clip-path': `url(#${clipId})` }, gBands);
      }
    }
    if (floorGrades.length && !stageFrame(map, st.stage).center) {
      const fr = stageFrame(map, st.stage), { s0, s1 } = floorRun(map, st.stage);
      const side: Vec = [-fr.fwd[1], fr.fwd[0]];
      const at = (d: number, w: number): Vec => [fr.pos[0] + fr.fwd[0] * d + side[0] * w, fr.pos[1] + fr.fwd[1] * d + side[1] * w];
      const clipId = `smclip-${clipSeq}`;
      for (const g of floorGrades) {
        const d0 = g.floorRange![0] <= 0 ? 0 : s0 + (s1 - s0) * g.floorRange![0];
        const d1 = g.floorRange![1] >= 1 ? s1 + 50 : s0 + (s1 - s0) * g.floorRange![1];
        el('path', { d: pathOf([at(d0, -200), at(d0, 200), at(d1, 200), at(d1, -200)]), class: `sm-band sm-fband g${grades!.shade[g.name] ?? 4}`, 'clip-path': `url(#${clipId})` }, gBands);
      }
    }
    gDots.replaceChildren();
    if (!map.noFloor) {
      const dots = floor.cloneNode() as SVGElement;
      for (const a of ['tabindex', 'role', 'aria-label']) dots.removeAttribute(a);
      dots.setAttribute('class', 'sm-dots');
      dots.setAttribute('fill', `url(#${dotsId})`);
      gDots.append(dots);
    }
    drawStage();
    gTiers.replaceChildren();
    for (const fl of shiftedFloors) {
      const pts = map.sections.filter((x) => x.floor === fl && (x as SeatSection & { mapShift?: Vec }).mapShift).flatMap((x) => sectionPolygon(disp(x))).map(W2S);
      const x0 = Math.min(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1]));
      const t = el('text', { x: f(x0 - 1 * U), y: f(y0 + 1.6 * U), class: 'sm-tier', 'text-anchor': 'end' }, gTiers);
      t.textContent = tierName(fl);
    }
    gMarks.replaceChildren();
    const here = st.spot != null ? spotXY(st.spot, st.row) : null;
    // 고른 구역은 색을 그대로 두고 테두리와 그 열의 띠로 표시한다(구역 색 = 층·등급이 고른 뒤에도 읽히게)
    const outline = (sp: Spot, r: Row, cls: string) => {
      const s0 = typeof sp === 'number' ? map.sections.find((x) => x.no === sp) : null;
      if (!s0) return;
      const s = disp(s0), n = rowsOf(map, s);
      if (typeof r === 'number') {
        const k = Math.min(Math.max(r, 1), n);
        el('path', { d: pathOf(bandPoly(s, (k - 1) / n, k / n)), class: `sm-row ${cls}` }, gMarks);
      }
      el('path', { d: pathOf(sectionPolygon(s)), class: `sm-pick ${cls}` }, gMarks);
    };
    if (st.cmp) outline(st.cmp.spot, st.cmp.row, 'is-a');
    outline(st.spot, st.row, 'is-b');
    gSight.replaceChildren();
    if (here) sight(here);
    if (st.cmp) mark(spotXY(st.cmp.spot, st.cmp.row), 'A', 'is-a');
    if (st.spot != null) mark(here, st.cmp ? 'B' : '', 'is-b');
    if (here && onFloor && !map.noFloor) {
      const q = W2S(here);
      handle.setAttribute('cx', f(q[0]));
      handle.setAttribute('cy', f(q[1]));
      handle.setAttribute('visibility', 'visible');
    } else handle.setAttribute('visibility', 'hidden');
  }

  // 지금 자리에서 무대를 보는 방향: 자리에서 무대 앞 양 끝까지 옅은 부채꼴
  function sight(p: Vec) {
    const fr = stageFrame(map, st!.stage);
    const c = stageFocus(map, st!.stage);
    const dx = c[0] - p[0], dz = c[1] - p[1], d = Math.hypot(dx, dz);
    if (d < 3) return;
    // 폭은 무대 폭까지, 가까운 자리는 일정한 각도(좌우 14도)로 좁힌다. 보는 방향에 수직으로 벌려 무대 옆 자리에서도 모양이 같다
    const half = Math.min(fr.center ? CENTER_R : STAGE_W / 2, d * Math.tan((14 * Math.PI) / 180));
    const n: Vec = [-dz / d, dx / d];
    el('path', { d: pathOf([p, [c[0] + n[0] * half, c[1] + n[1] * half], [c[0] - n[0] * half, c[1] - n[1] * half]]), class: 'sm-sight' }, gSight);
  }

  // 화면 좌표 → 월드
  function worldAt(e: { clientX: number; clientY: number }): Vec | null {
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return S2W([pt.x, pt.y]);
  }
  // 설 수 있는 플로어 지점인지(구역·무대·펜스 위가 아님)
  function standable(w: Vec) {
    if (map.noFloor || !floorContains(map, w, 0.5) || onStage(w)) return false;
    return !map.sections.some((s0) => pointInPoly(w, sectionPolygon(disp(s0))));
  }
  const asRow = (w: Vec) => ({ x: +w[0].toFixed(1), z: +w[1].toFixed(1) });

  // 플로어 위에서 끌면 자리가 따라온다. 마우스는 플로어 어디서든, 터치는 자리 표시(손잡이)를 잡았을 때만(화면 밀기와 겹치지 않게).
  let drag: { id: number; last: Vec | null; moved: boolean; x: number; y: number } | null = null;
  let skipClick = false;
  svg.addEventListener('pointerdown', (e) => {
    if (!st || e.button !== 0) return;
    const onHandle = e.target === handle;
    if (!onHandle && !(e.pointerType === 'mouse' && e.target === floor)) return;
    const w = worldAt(e);
    if (!w) return;
    drag = { id: e.pointerId, last: standable(w) ? w : null, moved: false, x: e.clientX, y: e.clientY };
    svg.setPointerCapture(e.pointerId);
    ghost.setAttribute('visibility', 'hidden');
    if (onHandle) e.preventDefault();
  });
  let raf = 0;
  svg.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) {
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
      drag.moved = true;
      const w = worldAt(e);
      if (!w || !standable(w)) return;
      drag.last = w;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (drag?.last) onPick(floorSpotName, asRow(drag.last), true); });
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const w = e.target === floor ? worldAt(e) : null;
    if (w && standable(w)) {
      const q = W2S(w);
      ghost.setAttribute('cx', f(q[0]));
      ghost.setAttribute('cy', f(q[1]));
      ghost.setAttribute('visibility', 'visible');
    } else ghost.setAttribute('visibility', 'hidden');
  });
  const endDrag = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moved) return; // 끌지 않았으면 아래 click이 고른다
    skipClick = true;
    setTimeout(() => { skipClick = false; }, 0);
    if (d.last) onPick(floorSpotName, asRow(d.last));
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('pointerleave', () => ghost.setAttribute('visibility', 'hidden'));

  // 누른 곳 → 자리
  svg.addEventListener('click', (e) => {
    if (skipClick) { skipClick = false; return; }
    const w = worldAt(e);
    if (!w || !st) return;
    // 위층(비켜 그린 구역)부터 본다
    for (const s0 of [...map.sections].sort((a, b) => b.floor - a.floor)) {
      const s = disp(s0);
      if (!pointInPoly(w, sectionPolygon(s))) continue;
      const n = rowsOf(map, s);
      onPick(s.no, Math.min(n, Math.max(1, Math.ceil(depthOf(s, w) * n))));
      return;
    }
    if (standable(w)) onPick(floorSpotName, asRow(w));
  });

  return {
    update(s) {
      st = s;
      draw();
    },
  };
}
