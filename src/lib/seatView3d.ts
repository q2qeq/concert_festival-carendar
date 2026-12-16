// 공연장 3D 시야 모형 (three.js). 공연장 페이지의 SeatView3D 컴포넌트가 화면에 들어올 때 불러온다.
//
// 좌석 구역은 src/data/seatmaps/<공연장>.json 의 각도·반지름·높이로 그린다.
// - 구역 위치·좌석 수: 공식 좌석배치도.
// - 크기(metersPerUnit)·높이: 좌석 수에서 추정(좌석 폭 0.5m·열 간격 0.85m 가정, JSON의 scaleNote). 화면에도 추정이라고 적는다.
// 각도는 12시 방향(배치도 위쪽)을 0도로 시계 방향. 월드 좌표(m)는 위쪽이 -z, 오른쪽이 +x, 높이가 +y.
// - 전체 보기: 위에서 내려다보고 끌어서 돌린다. 구역·플로어를 누르면 그 자리로 간다.
// - 자리 보기: 고른 구역·열(또는 플로어)의 눈높이에서 무대를 본다. 끌면 고개를 돌린다.
// 객석·플로어에 관객, 무대에 키 1.7m 사람을 세워 얼굴 크기를 가늠하게 한다.
// 무대 정면에서 100도 넘게 돌아간 자리는 '무대 뒤'로 알린다(공연마다 미판매·시야제한).
// 색은 BaseLayout의 CSS 변수에서 읽는다.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SeatSection, SeatMap, Row, StageDir, Spot } from './seatGeom';
import { rowsOf, angleOf, CENTER_R, STAGE_W, STAGE_D, STAGE_H, RUNWAY_L, TIP_R, stageCenterRadius } from './seatGeom';
export type { SeatSection, SeatMap, Row, StageDir, Spot, FloorPoint } from './seatGeom';
export { rowsOf, angleOf, stageCenterRadius } from './seatGeom';

export interface ViewInfo { main: number; thrust: number | null; behind: boolean }
export interface SeatViewHandle {
  select(spot: Spot, row: Row): void;
  setStage(dir: StageDir, thrust: boolean): void;
  setPoster(url: string | null): void;
  setZoom(on: boolean): void;
  // 두 자리 비교: A 자리를 고정하고 화면을 나눠 A와 지금 자리(B)를 같이 그린다. null이면 비교를 끝낸다. A의 거리 정보를 돌려준다.
  compare(spot: Spot, row: Row): ViewInfo | null;
  isBehind(no: number): boolean;
  // 좌석표에서 마우스를 올린 구역을 전체 보기에서 밝게(null이면 끔)
  highlight(no: number | null): void;
  resize(): void;
  dispose(): void;
}

const STAGE_ANGLE: Record<Exclude<StageDir, 'center'>, number> = { C: 0, D: 90, A: 180, B: 270 };
const FLOOR_T = { front: 0, mid: 0.5, back: 1 } as const;
const SEATED_EYE = 1.15;
const STANDING_EYE = 1.6;
const FOV = 55;
const ZOOM = 3;
const BEHIND_DEG = 100;
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
// 인덱스로 정해지는 난수: 같은 자리에는 늘 같은 키의 관객
const hash01 = (i: number, salt: number) => {
  let x = (i * 374761393 + salt * 668265263) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

const cssColor = (name: string, fallback: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  try { return new THREE.Color(v || fallback); } catch { return new THREE.Color(fallback); }
};

// 사람 모양: 몸통 + 머리. 발이 y=0, 키 = h
function personGeometry(h: number, bodyR: number, headR: number, seg = 6, hairShade = 0.42) {
  const bodyH = h - headR * 2 - 0.05;
  const body = new THREE.CapsuleGeometry(bodyR, Math.max(0.1, bodyH - bodyR * 2), 2, seg);
  body.translate(0, bodyH / 2, 0);
  const head = new THREE.IcosahedronGeometry(headR, 1);
  head.translate(0, h - headR, 0);
  const b = body.toNonIndexed(), hd = head.toNonIndexed();
  // 정점 색(재질 색에 곱해진다): 옷은 그대로, 머리는 어둡게(머리카락) → 멀리서도 사람으로 읽힌다
  const shade = (geo: THREE.BufferGeometry, v: number) =>
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(geo.attributes.position.count * 3).fill(v), 3));
  shade(b, 1);
  shade(hd, hairShade);
  const g = mergeGeometries([b, hd])!;
  [body, head, b, hd].forEach((x) => x.dispose());
  return g;
}

export function mountSeatView(
  host: HTMLElement,
  map: SeatMap,
  onPick: (spot: Spot) => void,
  onView: (info: ViewInfo | null) => void,
  onLost: () => void,
  // 좌석 등급 색: 구역·깊이 비율(0 앞, 1 뒤)마다 등급 단계(0~4, --seat-1~5), null이면 미판매. floor는 플로어 등급 단계.
  // 없으면 층마다 한 색(2층 --seat-2, 3층 --seat-4).
  paint: { section: (no: number, t: number) => number | null; floor: number | null } | null = null,
): SeatViewHandle | null {
  const probe = document.createElement('canvas');
  const probeCtx = (probe.getContext('webgl2') || probe.getContext('webgl')) as WebGLRenderingContext | null;
  if (!probeCtx) return null;
  probeCtx.getExtension('WEBGL_lose_context')?.loseContext();

  const M = map.metersPerUnit;
  const pos = (angleDeg: number, rMeters: number, y: number) => {
    const a = THREE.MathUtils.degToRad(angleDeg);
    return new THREE.Vector3(Math.sin(a) * rMeters, y, -Math.cos(a) * rMeters);
  };
  const tierOf = (s: SeatSection) => {
    const r = s.floor === 2 ? map.radius.tier2 : map.radius.tier3;
    return { r: [r[0] * M, r[1] * M] as [number, number], h: s.floor === 2 ? map.height.tier2 : map.height.tier3 };
  };
  const span = (s: SeatSection) => {
    const a1 = s.a1 < s.a0 ? s.a1 + 360 : s.a1;
    return { a0: s.a0, a1, mid: (s.a0 + a1) / 2 };
  };
  const bySection = new Map(map.sections.map((s) => [s.no, s]));

  const SEAT_FALLBACK = ['#b794f6', '#7c8cf8', '#4fb3d9', '#45c4a0', '#8fa3a0'];
  const seatColors = SEAT_FALLBACK.map((f, i) => cssColor(`--seat-${i + 1}`, f));
  const shadeAt = (no: number, t: number): number | null => {
    if (paint) return paint.section(no, t);
    return bySection.get(no)!.floor === 2 ? 1 : 3;
  };
  const C = {
    bg: cssColor('--bg', '#11100e'),
    deep: cssColor('--bg-deep', '#0a0908'),
    floor: cssColor('--card-2', '#221f1c'),
    seat: cssColor('--line-2', '#403b35'),
    box: cssColor('--line', '#2e2a26'),
    crowd: cssColor('--faint', '#6e685f'),
    stage: cssColor('--fg-3', '#aaa397'),
    stageTop: cssColor('--fg-2', '#cfc8bb'),
    screen: cssColor('--fg-2', '#cfc8bb'),
    light: cssColor('--fg', '#f3eee4'),
    stripeHi: cssColor('--fg', '#f3eee4'),
    stripeLo: cssColor('--fg-3', '#aaa397'),
    pick: cssColor('--btn', '#f3eee4'),
    label: getComputedStyle(document.documentElement).getPropertyValue('--fg').trim() || '#f3eee4',
  };

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(C.bg);
  const el = renderer.domElement;
  host.appendChild(el);
  el.style.display = 'block';
  // 세로로 끌면 페이지가 내려가게 둔다(휴대폰에서 공연장 위에 손가락이 갇히지 않게). 돌리기·고개 돌리기는 가로로.
  el.style.touchAction = 'pan-y';
  el.setAttribute('role', 'img');
  el.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost(); });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(C.bg, 90, 220);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.2, 500);

  scene.add(new THREE.HemisphereLight(C.light, C.deep, 1.25));
  const sun = new THREE.DirectionalLight(C.light, 0.8);
  sun.position.set(20, 60, 30);
  scene.add(sun);

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  // 바닥·바깥 벽
  const floorR = map.radius.floor * M;
  const outerR = map.radius.tier3[1] * M + 1.5;
  const roofH = map.height.tier3[1] + 6;
  const ground = new THREE.Mesh(keep(new THREE.CircleGeometry(outerR, 96)), keep(new THREE.MeshLambertMaterial({ color: C.deep })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);
  const arena = new THREE.Mesh(keep(new THREE.CircleGeometry(floorR, 96)), keep(new THREE.MeshLambertMaterial({ color: C.floor })));
  arena.rotation.x = -Math.PI / 2;
  scene.add(arena);
  const wall = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(outerR, outerR, roofH, 96, 1, true)),
    keep(new THREE.MeshLambertMaterial({ color: C.deep, side: THREE.BackSide })),
  );
  wall.position.y = roofH / 2;
  scene.add(wall);
  // 천장은 자리 보기에서만 보인다(전체 보기에선 위에서 내려다보는 데 방해가 된다)
  const ceiling = new THREE.Group();
  scene.add(ceiling);
  {
    const rise = 13;
    const R = (outerR * outerR + rise * rise) / (2 * rise);
    const theta = Math.asin(outerR / R);
    const cy = roofH + rise - R;
    const dome = new THREE.Mesh(
      keep(new THREE.SphereGeometry(R, 96, 24, 0, Math.PI * 2, 0, theta)),
      keep(new THREE.MeshLambertMaterial({ color: C.box, side: THREE.BackSide })),
    );
    dome.position.y = cy;
    ceiling.add(dome);
    const L: number[] = [];
    const onDome = (th: number, ph: number) => [R * Math.sin(th) * Math.cos(ph), cy + R * Math.cos(th) - 0.15, R * Math.sin(th) * Math.sin(ph)];
    for (let m = 0; m < 32; m++) {
      const ph = (m / 32) * Math.PI * 2;
      for (let j = 0; j < 12; j++) L.push(...onDome((theta * j) / 12 + theta * 0.12, ph), ...onDome((theta * (j + 1)) / 12 + (j === 11 ? 0 : theta * 0.12), ph));
    }
    for (const f of [0.35, 0.62, 0.85]) {
      for (let m = 0; m < 96; m++) L.push(...onDome(theta * f, (m / 96) * Math.PI * 2), ...onDome(theta * f, ((m + 1) / 96) * Math.PI * 2));
    }
    const cableGeo = keep(new THREE.BufferGeometry());
    cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
    ceiling.add(new THREE.LineSegments(cableGeo, keep(new THREE.LineBasicMaterial({ color: C.seat }))));
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(theta * R * 0.12, 0.35, 8, 64)), keep(new THREE.MeshBasicMaterial({ color: C.stripeLo })));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = cy + R * Math.cos(theta * 0.12) - 0.3;
    ceiling.add(ring);
  }

  // 구역 하나 = 열마다 디딤판과 챌판이 있는 계단 + 앞 벽. 정점 색으로 디딤판은 밝게, 챌판·앞 벽은 어둡게.
  const railPts: number[] = [];
  function sectionGeometry(s: SeatSection) {
    const { r, h } = tierOf(s);
    const { a0, a1 } = span(s);
    const gap = 0.35;
    const A0 = a0 + gap, A1 = a1 - gap;
    const segs = Math.max(2, Math.ceil((A1 - A0) / 2.5));
    const rowsN = rowsOf(map, s);
    const P: number[] = [], Col: number[] = [], I: number[] = [];
    const quad = (q: THREE.Vector3[], c: THREE.Color) => {
      const base = P.length / 3;
      for (const v of q) { P.push(v.x, v.y, v.z); Col.push(c.r, c.g, c.b); }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    // 줄 색: 등급 색을 객석 조명 아래처럼 낮춰 깐다. 미판매는 구조물 색
    const rowColor = (t: number) => {
      const sh = shadeAt(s.no, t);
      return sh == null ? C.box.clone().multiplyScalar(1.4) : seatColors[sh].clone().multiplyScalar(0.62);
    };
    const angle = (i: number) => A0 + ((A1 - A0) * i) / segs;
    for (let i = 0; i < rowsN; i++) {
      const r0 = r[0] + ((r[1] - r[0]) * i) / rowsN, r1 = r[0] + ((r[1] - r[0]) * (i + 1)) / rowsN;
      const y0 = h[0] + ((h[1] - h[0]) * i) / rowsN, y1 = h[0] + ((h[1] - h[0]) * (i + 1)) / rowsN;
      const rc = rowColor((i + 0.5) / rowsN);
      const tread = rc.clone().multiplyScalar(i % 2 ? 0.92 : 1); // 줄마다 아주 조금 달리해 열이 읽히게
      const riser = rc.clone().multiplyScalar(0.5);
      for (let k = 0; k < segs; k++) {
        const a = angle(k), b = angle(k + 1);
        quad([pos(a, r0, y0), pos(b, r0, y0), pos(b, r1, y0), pos(a, r1, y0)], tread);
        quad([pos(a, r1, y0), pos(b, r1, y0), pos(b, r1, y1), pos(a, r1, y1)], riser);
      }
    }
    // 앞 벽: 첫 줄 아래로 1.2m, 위로 0.9m(난간 높이)
    for (let k = 0; k < segs; k++) {
      const a = angle(k), b = angle(k + 1);
      quad([pos(a, r[0], h[0] - 1.2), pos(b, r[0], h[0] - 1.2), pos(b, r[0], h[0] + 0.9), pos(a, r[0], h[0] + 0.9)], C.box);
      const p = pos(a, r[0], h[0] + 0.92), q = pos(b, r[0], h[0] + 0.92);
      railPts.push(p.x, p.y, p.z, q.x, q.y, q.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(Col, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return keep(g);
  }

  function labelSprite(text: string) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = C.label;
    g.font = '600 34px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 32, 34);
    const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(new THREE.CanvasTexture(c)), depthTest: false, transparent: true })));
    sp.scale.set(3.6, 3.6, 1);
    return sp;
  }

  const meshes = new Map<number, THREE.Mesh>();
  const labels = new THREE.Group();
  for (const s of map.sections) {
    const mat = keep(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(sectionGeometry(s), mat);
    mesh.userData.no = s.no;
    scene.add(mesh);
    meshes.set(s.no, mesh);
    const { r, h } = tierOf(s);
    const sp = labelSprite(String(s.no));
    sp.position.copy(pos(span(s).mid, (r[0] + r[1]) / 2, (h[0] + h[1]) / 2 + 2));
    labels.add(sp);
  }
  scene.add(labels);
  // 난간: 구역 앞 벽 위의 가는 선
  const railGeo = keep(new THREE.BufferGeometry());
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPts, 3));
  scene.add(new THREE.LineSegments(railGeo, keep(new THREE.LineBasicMaterial({ color: C.stripeLo }))));

  const crowdMat = keep(new THREE.MeshLambertMaterial({ color: C.crowd, vertexColors: true }));
  const toneOf = (i: number, salt: number) => {
    const k = 0.7 + hash01(i, salt) * 0.55; // 옷 밝기 0.7~1.25배
    return new THREE.Color(k, k, k);
  };
  const tmp = new THREE.Object3D();

  // 앉은 관객: 구역마다 좌석 수만큼 줄을 나눠 앉힌다(90%가 찬 것으로)
  const seatedSpots: THREE.Vector3[] = [];
  const seatedShade: (number | null)[] = [];
  let si = 0;
  for (const s of map.sections) {
    const { r, h } = tierOf(s);
    const { a0, a1 } = span(s);
    const rows = rowsOf(map, s);
    const perRow = Math.max(1, Math.round(s.seats / rows));
    for (let i = 0; i < rows; i++) {
      const rr = r[0] + ((r[1] - r[0]) * (i + 0.45)) / rows;
      const yy = h[0] + ((h[1] - h[0]) * i) / rows;
      for (let k = 0; k < perRow; k++) {
        if (hash01(si++, 1) > 0.9) continue;
        const a = a0 + 0.6 + ((a1 - a0 - 1.2) * (k + 0.5)) / perRow;
        seatedSpots.push(pos(a, rr, yy));
        seatedShade.push(shadeAt(s.no, (i + 0.5) / rows));
      }
    }
  }
  const seatedGeo = keep(personGeometry(1.2, 0.19, 0.1, 4, 0.55)); // 앉은 사람: 좌석면에서 머리끝까지 약 1.25m
  seatedGeo.translate(0, -0.42, 0); // 좌석면(경사면)보다 엉덩이가 0.42m 위… 발은 아래로 묻힌다
  const seated = new THREE.InstancedMesh(seatedGeo, crowdMat, seatedSpots.length);
  // 응원봉: 관객 열에 넷 꼴로 머리 위에 든 작은 막대. 그 자리 등급 색(빛 번짐 없이 색만)
  const stickGeo = keep(new THREE.BoxGeometry(0.05, 0.3, 0.05));
  const stickMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const seatStickOf: number[] = [];
  seatedSpots.forEach((_, i) => { if (seatedShade[i] != null && hash01(i, 8) < 0.42) seatStickOf.push(i); });
  const seatSticks = new THREE.InstancedMesh(stickGeo, stickMat, Math.max(1, seatStickOf.length));
  seatSticks.count = seatStickOf.length;
  seatStickOf.forEach((i, j) => seatSticks.setColorAt(j, seatColors[seatedShade[i]!]));
  function writeSeated(hideAt: THREE.Vector3[]) {
    const hiddenAt = (p: THREE.Vector3) => hideAt.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.5 && Math.abs(p.y - (q.y - SEATED_EYE)) < 0.3);
    seatedSpots.forEach((p, i) => {
      tmp.position.copy(p).setY(p.y + 0.42);
      tmp.rotation.set(0, 0, 0);
      // 내 자리 한 칸만 치운다. 앞줄 사람은 실제처럼 시야에 남긴다.
      const k = 0.94 + hash01(i, 2) * 0.12;
      tmp.scale.setScalar(hiddenAt(p) ? 0.0001 : k);
      tmp.updateMatrix();
      seated.setMatrixAt(i, tmp.matrix);
    });
    seated.instanceMatrix.needsUpdate = true;
    seatStickOf.forEach((i, j) => {
      const p = seatedSpots[i];
      const k = 0.94 + hash01(i, 2) * 0.12;
      tmp.position.set(p.x + (hash01(i, 9) - 0.5) * 0.3, p.y + 1.2 * k + 0.2, p.z);
      tmp.rotation.set((hash01(i, 10) - 0.5) * 0.6, 0, (hash01(i, 11) - 0.5) * 0.6);
      // 눈앞 4m 안 응원봉은 화면을 가로지르는 큰 막대가 되므로 뺀다
      const near = hideAt.some((q) => q.distanceTo(p) < 4);
      tmp.scale.setScalar(hiddenAt(p) || near ? 0.0001 : 1);
      tmp.updateMatrix();
      seatSticks.setMatrixAt(j, tmp.matrix);
    });
    seatSticks.instanceMatrix.needsUpdate = true;
  }
  seatedSpots.forEach((_, i) => seated.setColorAt(i, toneOf(i, 6)));
  writeSeated([]);
  scene.add(seated, seatSticks);

  // 무대
  const stage = new THREE.Group();
  const stageMat = keep(new THREE.MeshLambertMaterial({ color: C.stage }));
  const stageTopMat = keep(new THREE.MeshLambertMaterial({ color: C.stageTop }));
  const deckMats = [stageMat, stageMat, stageTopMat, stageMat, stageMat, stageMat];
  const deck = new THREE.Mesh(keep(new THREE.BoxGeometry(STAGE_W, STAGE_H, STAGE_D)), deckMats);
  deck.position.set(0, STAGE_H / 2, 0);
  stage.add(deck);
  // 전광판: 앞면(로컬 -z, 객석 쪽)만 밝다. 뒤에는 기둥 두 개와 가로 트러스를 둬서 무대 뒤 자리에서 '뒷면'으로 읽히게 한다.
  const backMat = keep(new THREE.MeshLambertMaterial({ color: C.box }));
  const face = keep(new THREE.MeshBasicMaterial({ color: C.screen }));
  const centerFace = keep(new THREE.MeshBasicMaterial({ color: C.screen }));
  // BoxGeometry 면 순서: +x, -x, +y, -y, +z, -z
  const screenY = STAGE_H + 6;
  const screen = new THREE.Mesh(keep(new THREE.BoxGeometry(16, 7, 0.6)), [backMat, backMat, backMat, backMat, backMat, face]);
  screen.position.set(0, screenY, STAGE_D / 2 - 0.4);
  stage.add(screen);
  const trussGeo = keep(new THREE.BoxGeometry(0.5, screenY + 3.5, 0.5));
  for (const x of [-8.6, 8.6]) {
    const leg = new THREE.Mesh(trussGeo, stageMat);
    leg.position.set(x, (screenY + 3.5) / 2, STAGE_D / 2 - 0.4);
    stage.add(leg);
  }
  const beam = new THREE.Mesh(keep(new THREE.BoxGeometry(17.7, 0.5, 0.5)), stageMat);
  beam.position.set(0, screenY + 3.75, STAGE_D / 2 - 0.4);
  stage.add(beam);
  for (const x of [-7, 0, 7]) {
    const spot = new THREE.SpotLight(C.light, 2.2, 40, THREE.MathUtils.degToRad(28), 0.6, 0);
    spot.position.set(x, screenY + 3.4, -1);
    spot.target.position.set(x * 0.6, STAGE_H, -STAGE_D / 2 + 1);
    stage.add(spot, spot.target);
  }
  const runway = new THREE.Group();
  const walk = new THREE.Mesh(keep(new THREE.BoxGeometry(2.5, 1.2, RUNWAY_L)), stageMat);
  walk.position.set(0, 0.6, -STAGE_D / 2 - RUNWAY_L / 2);
  const tip = new THREE.Mesh(keep(new THREE.CylinderGeometry(TIP_R, TIP_R, 1.2, 40)), [stageMat, stageTopMat, stageMat]);
  tip.position.set(0, 0.6, -STAGE_D / 2 - RUNWAY_L - TIP_R + 0.5);
  runway.add(walk, tip);
  stage.add(runway);
  // 무대 위 사람(키 1.7m): 본무대 앞쪽 가운데, 돌출무대 끝
  const performerGeo = keep(personGeometry(1.7, 0.2, 0.12, 8, 0.3));
  const performerMat = keep(new THREE.MeshBasicMaterial({ color: C.light, vertexColors: true }));
  const mainPerformer = new THREE.Mesh(performerGeo, performerMat);
  mainPerformer.position.set(0, STAGE_H, -STAGE_D / 2 + 1.5);
  stage.add(mainPerformer);
  const tipPerformer = new THREE.Mesh(performerGeo, performerMat);
  tipPerformer.position.set(0, 1.2, tip.position.z);
  runway.add(tipPerformer);
  scene.add(stage);

  // 가운데 무대: 원형 무대 + 위에 매단 네 면 전광판(큐브) + 위에서 비추는 조명
  const centerStage = new THREE.Group();
  const cDeck = new THREE.Mesh(keep(new THREE.CylinderGeometry(CENTER_R, CENTER_R, STAGE_H, 64)), [stageMat, stageTopMat, stageMat]);
  cDeck.position.y = STAGE_H / 2;
  centerStage.add(cDeck);
  const cube = new THREE.Mesh(keep(new THREE.BoxGeometry(8, 4.8, 8)), [centerFace, centerFace, backMat, backMat, centerFace, centerFace]);
  cube.position.y = 11.5;
  centerStage.add(cube);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const spot = new THREE.SpotLight(C.light, 2.2, 40, THREE.MathUtils.degToRad(26), 0.6, 0);
    spot.position.set(Math.cos(a) * 4.5, 13.5, Math.sin(a) * 4.5);
    spot.target.position.set(Math.cos(a) * 2.5, STAGE_H, Math.sin(a) * 2.5);
    centerStage.add(spot, spot.target);
  }
  const centerPerformer = new THREE.Mesh(performerGeo, performerMat);
  centerPerformer.position.set(0, STAGE_H, 0);
  centerStage.add(centerPerformer);
  centerStage.visible = false;
  scene.add(centerStage);

  const stageFocus = new THREE.Vector3();
  const stageCenter = new THREE.Vector3();
  const stageForward = new THREE.Vector3();

  // 플로어 관객: 무대·돌출무대와 둘레 펜스 자리를 빼고 0.55m 간격(스탠딩 3명/㎡ 남짓)
  const standingGeo = keep(personGeometry(1.72, 0.19, 0.105, 5, 0.55));
  let crowd: THREE.InstancedMesh | null = null;
  let crowdSticks: THREE.InstancedMesh | null = null;
  let crowdStickOf: number[] = [];
  let crowdSpots: THREE.Vector3[] = [];
  let floorSeated = false;
  function buildCrowd(withThrust: boolean) {
    if (crowd) {
      scene.remove(crowd);
      crowd.dispose();
    }
    if (crowdSticks) {
      scene.remove(crowdSticks);
      crowdSticks.dispose();
    }
    const inv = new THREE.Matrix4().copy(stage.matrixWorld).invert();
    const local = new THREE.Vector3();
    const pts: THREE.Vector3[] = [];
    const step = 0.55;
    const lim = floorR - 1.2;
    let n = 0;
    for (let x = -lim; x <= lim; x += step) {
      for (let z = -lim; z <= lim; z += step) {
        if (x * x + z * z > lim * lim) continue;
        if (currentStage === 'center') {
          if (Math.hypot(x, z) < CENTER_R + 2.5) continue; // 가운데 무대 + 둘레 펜스
          n++;
          pts.push(new THREE.Vector3(x + (hash01(n, 3) - 0.5) * 0.18, 0, z + (hash01(n, 4) - 0.5) * 0.18));
          continue;
        }
        local.set(x, 0, z).applyMatrix4(inv);
        if (Math.abs(local.x) < STAGE_W / 2 + 2 && local.z > -STAGE_D / 2 - 2.5) continue; // 본무대 + 앞 펜스
        if (withThrust) {
          if (Math.abs(local.x) < 1.25 + 1.5 && local.z < -STAGE_D / 2 && local.z > -STAGE_D / 2 - RUNWAY_L - 1) continue;
          if (Math.hypot(local.x, local.z - tip.position.z) < TIP_R + 1.5) continue;
        }
        n++;
        pts.push(new THREE.Vector3(x + (hash01(n, 3) - 0.5) * 0.18, 0, z + (hash01(n, 4) - 0.5) * 0.18));
      }
    }
    crowdSpots = pts;
    crowd = new THREE.InstancedMesh(standingGeo, crowdMat, pts.length);
    pts.forEach((_, i) => crowd!.setColorAt(i, toneOf(i, 7)));
    const fShade = paint ? paint.floor : 2;
    crowdStickOf = fShade == null ? [] : pts.map((_, i) => i).filter((i) => hash01(i, 12) < 0.42);
    crowdSticks = new THREE.InstancedMesh(stickGeo, stickMat, Math.max(1, crowdStickOf.length));
    crowdSticks.count = crowdStickOf.length;
    if (fShade != null) crowdStickOf.forEach((_, j) => crowdSticks!.setColorAt(j, seatColors[fShade]));
    writeCrowd([]);
    scene.add(crowd, crowdSticks);
  }
  function writeCrowd(hideAt: THREE.Vector3[]) {
    if (!crowd) return;
    crowdSpots.forEach((p, i) => {
      tmp.position.copy(p);
      // 내 둘레 0.95m는 비운다: 0.55m 간격으로 세운 관객이 눈앞을 통째로 막아 화면 절반이 머리로 덮이던 것(실제로도 공연 중엔 몸 사이 틈이 있다)
      const hidden = hideAt.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.95);
      const k = (1.55 + hash01(i, 5) * 0.27) / 1.72; // 키 1.55~1.82m
      // 플로어 좌석이면 앉은 키(머리끝 약 1.3m)로 줄인다
      tmp.rotation.set(0, 0, 0);
      tmp.scale.set(1, hidden ? 0.0001 : floorSeated ? k * 0.76 : k, 1);
      tmp.updateMatrix();
      crowd!.setMatrixAt(i, tmp.matrix);
    });
    crowd.instanceMatrix.needsUpdate = true;
    if (crowdSticks) {
      crowdStickOf.forEach((i, j) => {
        const p = crowdSpots[i];
        const k = (1.55 + hash01(i, 5) * 0.27) / 1.72;
        const hidden = hideAt.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 3);
        tmp.position.set(p.x + (hash01(i, 13) - 0.5) * 0.3, (floorSeated ? 1.3 : 1.72 * k) + 0.25, p.z);
        tmp.rotation.set((hash01(i, 14) - 0.5) * 0.6, 0, (hash01(i, 15) - 0.5) * 0.6);
        tmp.scale.setScalar(hidden ? 0.0001 : 1);
        tmp.updateMatrix();
        crowdSticks!.setMatrixAt(j, tmp.matrix);
      });
      crowdSticks.instanceMatrix.needsUpdate = true;
    }
  }

  let thrustOn = true;
  let stageCenterR = 0;
  let currentStage: StageDir = 'A';
  function placeStage(dir: StageDir) {
    stage.visible = dir !== 'center';
    centerStage.visible = dir === 'center';
    if (dir === 'center') {
      stageCenter.set(0, 0, 0);
      stageForward.set(0, 0, 0);
      stageFocus.set(0, STAGE_H + 1.5, 0);
      return;
    }
    const a = STAGE_ANGLE[dir];
    // 무대 뒤쪽 모서리가 플로어 원 안에 들어오게(2층 객석을 뚫지 않게)
    stageCenterR = stageCenterRadius(map);
    stage.position.copy(pos(a, stageCenterR, 0));
    // 무대 정면(로컬 -z)이 공연장 가운데를 보게: (0,0,-1)을 θ만큼 돌리면 (-sinθ,0,-cosθ) = 가운데 방향(-sin a,0,cos a)
    stage.rotation.y = Math.PI - THREE.MathUtils.degToRad(a);
    stage.updateMatrixWorld(true);
    stageCenter.copy(stage.position);
    stageForward.set(-Math.sin(THREE.MathUtils.degToRad(a)), 0, Math.cos(THREE.MathUtils.degToRad(a)));
    stageFocus.copy(mainPerformer.getWorldPosition(new THREE.Vector3())).setY(STAGE_H + 1.5);
  }
  const worldOf = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const behindAt = (p: THREE.Vector3) => {
    if (currentStage === 'center') return false;
    const v = p.clone().sub(stageCenter).setY(0);
    return THREE.MathUtils.radToDeg(v.angleTo(stageForward)) > BEHIND_DEG;
  };

  // 카메라
  const controls = new OrbitControls(camera, el);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 25;
  controls.maxDistance = 200;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(80);
  // OrbitControls가 touch-action을 none으로 바꾼다. 세로 끌기는 페이지 스크롤로 돌려준다.
  el.style.touchAction = 'pan-y';

  let mode: 'overview' | 'seat' = 'overview';
  let picked: Spot = null;
  let yaw = 0, pitch = 0;
  const lookBase = new THREE.Vector3();
  let anim: { from: THREE.Vector3; to: THREE.Vector3; lookFrom: THREE.Vector3; lookTo: THREE.Vector3; t0: number; dur: number } | null = null;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let currentRow: Row = 'mid';
  let zoom = false;

  // 전체 보기: 공연장 바깥 반지름이 세로·가로 시야각 중 좁은 쪽에 다 들어가는 거리에서 55도로 내려다본다
  function overviewPose() {
    const back = (angleOf(currentStage) + 180) % 360;
    const vFov = THREE.MathUtils.degToRad(FOV);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const R = outerR + 2;
    const d = R / Math.sin(Math.min(vFov, hFov) / 2);
    const el55 = THREE.MathUtils.degToRad(55);
    const eye = pos(back, d * Math.cos(el55), d * Math.sin(el55));
    return { eye, look: new THREE.Vector3(0, 0, 0) };
  }

  function spotPose(spot: number | 'floor' | 'floor-seat', row: Row) {
    if ((spot === 'floor' || spot === 'floor-seat') && typeof row === 'object') {
      return { eye: new THREE.Vector3(row.x, spot === 'floor' ? STANDING_EYE : SEATED_EYE, row.z), look: stageFocus.clone() };
    }
    if (spot === 'floor' || spot === 'floor-seat') {
      // 본무대 앞 펜스 뒤에서 반대편 끝까지를 앞·가운데·뒤로 나눈다
      if (currentStage === 'center') {
        // 가운데 무대: 무대 펜스 바로 뒤에서 플로어 끝(8구역 쪽)까지를 앞·가운데·뒤로
        const t = typeof row === 'string' ? FLOOR_T[row] : 0.5;
        const d = CENTER_R + 3.5 + (floorR - 2 - CENTER_R - 3.5) * t;
        return { eye: pos(0, d, spot === 'floor' ? STANDING_EYE : SEATED_EYE), look: stageFocus.clone() };
      }
      const a = angleOf(currentStage);
      const front = stageCenterR - STAGE_D / 2 - 3.5;
      const backEnd = -(floorR - 2);
      const t = typeof row === 'string' ? FLOOR_T[row] : 0.5;
      const p = pos(a, front + (backEnd - front) * t, spot === 'floor' ? STANDING_EYE : SEATED_EYE);
      // 돌출무대가 있으면 가운데 줄은 무대 위라서, 돌출무대 옆 5m에 선다
      if (thrustOn) {
        const side = new THREE.Vector3(Math.cos(THREE.MathUtils.degToRad(a)), 0, Math.sin(THREE.MathUtils.degToRad(a)));
        p.addScaledVector(side, TIP_R + 2.2);
      }
      return { eye: p, look: stageFocus.clone() };
    }
    const s = bySection.get(spot)!;
    const { r, h } = tierOf(s);
    const n = rowsOf(map, s);
    const k = typeof row === 'number' ? THREE.MathUtils.clamp(row, 1, n) : row === 'front' ? 1 : row === 'back' ? n : Math.ceil(n / 2);
    const eye = pos(span(s).mid, r[0] + ((r[1] - r[0]) * (k - 0.55)) / n, h[0] + ((h[1] - h[0]) * (k - 1)) / n + SEATED_EYE);
    return { eye, look: stageFocus.clone() };
  }

  function report(eye: THREE.Vector3 | null) {
    onView(eye ? infoAt(eye) : null);
  }
  function infoAt(eye: THREE.Vector3): ViewInfo {
    const behind = behindAt(eye);
    const main = eye.distanceTo(worldOf(currentStage === 'center' ? centerPerformer : mainPerformer).setY(STAGE_H + 1.5));
    const thrust = thrustOn && currentStage !== 'center' ? eye.distanceTo(worldOf(tipPerformer).setY(1.2 + 1.5)) : null;
    return { main, thrust, behind };
  }

  const currentLook = new THREE.Vector3();
  function settle() {
    if (mode === 'overview') {
      controls.target.copy(currentLook);
      controls.enabled = true;
      controls.update();
    } else {
      lookBase.copy(currentLook);
    }
  }
  function flyTo(eye: THREE.Vector3, look: THREE.Vector3) {
    if (reduce) {
      camera.position.copy(eye);
      currentLook.copy(look);
      camera.lookAt(look);
      settle();
      draw();
      return;
    }
    anim = { from: camera.position.clone(), to: eye, lookFrom: currentLook.clone(), lookTo: look, t0: performance.now(), dur: 900 };
    loop();
  }

  let hover: number | null = null;
  function paintPick() {
    for (const [no, m] of meshes) {
      const s = bySection.get(no)!;
      // 자리 보기에선 내 구역이 화면 아래를 크게 덮으므로 칠하지 않는다
      // 정점 색(등급 색)을 그대로 두고, 전체 보기에서 고른·올린 구역만 크림색 빛을 더한다
      const k = mode !== 'overview' ? 0 : no === picked ? 0.45 : no === hover ? 0.22 : 0;
      void s;
      (m.material as THREE.MeshLambertMaterial).emissive.copy(C.pick).multiplyScalar(k);
    }
  }

  // 두 자리 비교
  const camA = new THREE.PerspectiveCamera(FOV, 1, 0.2, 500);
  let cmp: { spot: Exclude<Spot, null>; row: Row; eye: THREE.Vector3; look: THREE.Vector3 } | null = null;
  let fullAspect = 1;
  const isFloorSpot = (sp: Spot) => sp === 'floor' || sp === 'floor-seat';
  // 지금 자리와 비교 자리에 앉은·선 관객을 치운다(카메라와 겹친다)
  function refreshHides() {
    const seats: THREE.Vector3[] = [], floor: THREE.Vector3[] = [];
    if (mode === 'seat' && picked != null) (isFloorSpot(picked) ? floor : seats).push(spotPose(picked, currentRow).eye);
    if (cmp) (isFloorSpot(cmp.spot) ? floor : seats).push(cmp.eye);
    writeSeated(seats);
    writeCrowd(floor);
  }
  const splitWide = () => fullAspect >= 1; // 가로 화면은 좌우, 세로 화면은 위아래로 나눈다

  let raf = 0;
  const size = new THREE.Vector2();
  function draw() {
    renderer.getSize(size);
    if (cmp && mode === 'seat') {
      const W = size.x, H = size.y, wide = splitWide();
      const rects = wide
        ? [[0, 0, W / 2, H], [W / 2, 0, W / 2, H]]
        : [[0, H / 2, W, H / 2], [0, 0, W, H / 2]]; // WebGL은 아래가 0: A가 위, B가 아래
      renderer.setScissorTest(true);
      [camA, camera].forEach((cam, i) => {
        const [x, y, w, h] = rects[i];
        cam.aspect = w / Math.max(1, h);
        cam.updateProjectionMatrix();
        renderer.setViewport(x, y, w, h);
        renderer.setScissor(x, y, w, h);
        renderer.render(scene, cam);
      });
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, W, H);
      return;
    }
    if (camera.aspect !== fullAspect) {
      camera.aspect = fullAspect;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
  }
  function loop() {
    cancelAnimationFrame(raf);
    const step = () => {
      let again = false;
      if (anim) {
        const p = Math.min(1, (performance.now() - anim.t0) / anim.dur);
        const e = easeInOut(p);
        camera.position.lerpVectors(anim.from, anim.to, e);
        currentLook.lerpVectors(anim.lookFrom, anim.lookTo, e);
        camera.lookAt(currentLook);
        if (p < 1) again = true;
        else {
          anim = null;
          settle();
        }
      } else if (mode === 'overview') {
        again = controls.update();
      }
      draw();
      if (again) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  controls.addEventListener('change', () => { if (!anim) draw(); });
  controls.addEventListener('start', loop);
  controls.addEventListener('end', loop);

  function applySeatLook() {
    const dir = lookBase.clone().sub(camera.position);
    const sph = new THREE.Spherical().setFromVector3(dir);
    sph.theta += yaw;
    sph.phi = THREE.MathUtils.clamp(sph.phi + pitch, 0.3, Math.PI - 0.3);
    camera.lookAt(camera.position.clone().add(new THREE.Vector3().setFromSpherical(sph)));
    draw();
  }

  function applyFov() {
    camera.fov = mode === 'seat' && zoom ? FOV / ZOOM : FOV;
    camera.updateProjectionMatrix();
    camA.fov = zoom ? FOV / ZOOM : FOV;
    camA.updateProjectionMatrix();
  }

  // 누르기(끌지 않고 뗀 것) = 자리 고르기, 자리 보기에서 끌기 = 고개 돌리기
  const ray = new THREE.Raycaster();
  let down: { id: number; x: number; y: number; yaw: number; pitch: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch };
    if (mode === 'seat') el.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!down || down.id !== e.pointerId || mode !== 'seat' || anim || cmp) return;
    const k = 0.005 / (zoom ? ZOOM : 1);
    yaw = down.yaw + (e.clientX - down.x) * k;
    if (e.pointerType === 'mouse') pitch = down.pitch + (e.clientY - down.y) * k;
    applySeatLook();
  };
  const onUp = (e: PointerEvent) => {
    const d = down;
    down = null;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || mode !== 'overview') return;
    const rect = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
    const hit = ray.intersectObjects([...meshes.values(), arena])[0];
    if (!hit) return;
    onPick(hit.object === arena ? 'floor' : (hit.object.userData.no as number));
  };
  const onCancel = () => { down = null; };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onCancel);

  const handle: SeatViewHandle = {
    select(spot, row) {
      picked = spot;
      currentRow = row;
      mode = spot == null ? 'overview' : 'seat';
      floorSeated = spot === 'floor-seat';
      paintPick();
      applyFov();
      yaw = pitch = 0;
      controls.enabled = false;
      labels.visible = mode === 'overview';
      ceiling.visible = mode === 'seat';
      if (spot == null) {
        cmp = null;
        writeSeated([]);
        writeCrowd([]);
        report(null);
        const o = overviewPose();
        flyTo(o.eye, o.look);
      } else {
        const p = spotPose(spot, row);
        report(p.eye);
        flyTo(p.eye, p.look);
        refreshHides();
      }
    },
    setStage(dir, thrust) {
      currentStage = dir;
      thrustOn = thrust && dir !== 'center';
      thrust = thrustOn;
      placeStage(dir);
      runway.visible = thrust;
      buildCrowd(thrust);
      if (mode === 'seat' && picked != null) {
        const p = spotPose(picked, currentRow);
        camera.position.copy(p.eye);
        if (cmp) {
          const a = spotPose(cmp.spot, cmp.row);
          cmp.eye = a.eye;
          cmp.look = a.look;
          camA.position.copy(a.eye);
          camA.lookAt(a.look);
        }
        refreshHides();
        report(p.eye);
        lookBase.copy(p.look);
        yaw = pitch = 0;
        applySeatLook();
      } else if (mode === 'overview' && !anim) {
        const o = overviewPose();
        camera.position.copy(o.eye);
        currentLook.copy(o.look);
        settle();
        draw();
      } else draw();
    },
    setPoster(url) {
      if (!url) return;
      const img = new Image();
      img.onload = () => {
        // 전광판 비율의 캔버스에 포스터를 자르지 않고 가운데 놓는다(남는 곳은 배경색)
        const paint = (mat: THREE.MeshBasicMaterial, w: number, h: number) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const g = c.getContext('2d')!;
          g.fillStyle = `#${C.bg.getHexString()}`;
          g.fillRect(0, 0, w, h);
          const k = Math.min(w / img.width, h / img.height);
          g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
          const tex = keep(new THREE.CanvasTexture(c));
          tex.colorSpace = THREE.SRGBColorSpace;
          mat.map = tex;
          mat.color.setRGB(1, 1, 1);
          mat.needsUpdate = true;
        };
        paint(face, 1024, 448);
        paint(centerFace, 1000, 600);
        draw();
      };
      img.src = url;
    },
    compare(spot, row) {
      if (spot == null) {
        cmp = null;
        refreshHides();
        draw();
        return null;
      }
      const a = spotPose(spot, row);
      cmp = { spot, row, eye: a.eye, look: a.look };
      camA.position.copy(a.eye);
      camA.lookAt(a.look);
      applyFov();
      refreshHides();
      draw();
      return infoAt(a.eye);
    },
    setZoom(on) {
      zoom = on;
      applyFov();
      draw();
    },
    highlight(no) {
      if (hover === no) return;
      hover = no;
      if (mode !== 'overview') return;
      paintPick();
      draw();
    },
    isBehind(no) {
      const s = bySection.get(no);
      if (!s) return false;
      const { r, h } = tierOf(s);
      return behindAt(pos(span(s).mid, (r[0] + r[1]) / 2, h[0]));
    },
    resize() {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h, false);
      el.style.width = '100%';
      el.style.height = '100%';
      fullAspect = w / Math.max(1, h);
      camera.aspect = fullAspect;
      camera.updateProjectionMatrix();
      if (mode === 'overview' && !anim && !controls.enabled) {
        const o = overviewPose();
        camera.position.copy(o.eye);
      }
      draw();
    },
    dispose() {
      cancelAnimationFrame(raf);
      controls.dispose();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      seated.dispose();
      seatSticks.dispose();
      crowdSticks?.dispose();
      crowd?.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      el.remove();
    },
  };

  ceiling.visible = false;
  placeStage('A');
  buildCrowd(true);
  handle.resize();
  const o = overviewPose();
  camera.position.copy(o.eye);
  currentLook.copy(o.look);
  settle();
  draw();
  return handle;
}
