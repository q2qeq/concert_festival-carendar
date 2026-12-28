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
import type { SeatSection, SeatMap, Row, StageDir, Spot, Vec } from './seatGeom';
import {
  rowsOf, CENTER_R, FENCE, STAGE_W, STAGE_D, STAGE_H, RUNWAY_L, TIP_R, SEAT_W,
  sectionPoint, sectionHeight, seatEye, SEATED_EYE, stageFrame, useStageSize, floorSpot, floorContains, floorBounds, isBehindAt, sectionWidth,
} from './seatGeom';
export type { SeatSection, SeatMap, Row, StageDir, Spot, FloorPoint } from './seatGeom';
export { rowsOf } from './seatGeom';

export interface ViewInfo { main: number; thrust: number | null; behind: boolean; side: boolean }
export interface SeatViewHandle {
  select(spot: Spot, row: Row): void;
  setStage(dir: StageDir, thrust: boolean): void;
  setPoster(url: string | null): void;
  setZoom(on: boolean): void;
  // 공연 모드: 자리 보기에서 색 조명이 움직이고 응원봉이 물결친다. 객석은 더 어두워진다
  setShow(on: boolean): void;
  // 공연 모드의 박자: 지금까지 지난 박 수를 돌려주는 함수(곡 재생 시각 × 빠르기). null을 돌려주면 제 빠르기(분당 110박)로 움직인다
  setBeat(fn: (() => number | null) | null): void;
  // 두 자리 비교: A 자리를 고정하고 화면을 나눠 A와 지금 자리(B)를 같이 그린다. null이면 비교를 끝낸다. A의 거리 정보를 돌려준다.
  compare(spot: Spot, row: Row): ViewInfo | null;
  isBehind(no: number): boolean;
  // 좌석표에서 마우스를 올린 구역을 전체 보기에서 밝게(null이면 끔)
  highlight(no: number | null): void;
  // 지금 화면을 그림으로(저장·공유용). 가로 px
  snapshot(width?: number): HTMLCanvasElement;
  resize(): void;
  dispose(): void;
}

const FLOOR_T = { front: 0, mid: 0.5, back: 1 } as const;
// 스탠딩 눈높이: 둘레 관객 키(1.55~1.82m)보다 조금 위. 앞사람 머리 위로 무대가 보이게(2026-12-22, 1.6 → 1.85)
const STANDING_EYE = 1.85;
const FOV = 55;
const ZOOM = 3;
const BEHIND_DEG = 135; // seatGeom의 BEHIND_DEG와 같다
const SIDE_DEG = 100;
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
function personGeometry(h: number, bodyR: number, headR: number, seg = 6, hairShade = 0.42, lite = false) {
  // 몸통: 어깨가 넓고 앞뒤로 납작한 캡슐 + 목 + 머리. 덩어리가 아니라 어깨선이 읽히게
  const bodyH = h - headR * 2 - 0.09;
  // lite(휴대폰): 관객 수만 명이라 면 수를 3분의 1로 줄인다. 모양(어깨·목·머리)은 그대로
  const body = new THREE.CapsuleGeometry(bodyR, Math.max(0.1, bodyH - bodyR * 2), lite ? 1 : 3, lite ? 4 : Math.max(seg, 6));
  body.scale(1.28, 1, 0.78);
  body.translate(0, bodyH / 2, 0);
  const neck = new THREE.CylinderGeometry(headR * 0.5, headR * 0.6, 0.12, lite ? 3 : 6, 1, lite);
  neck.translate(0, bodyH + 0.03, 0);
  const head = new THREE.IcosahedronGeometry(headR, lite ? 0 : 1);
  head.scale(0.92, 1.08, 1);
  head.translate(0, h - headR * 1.08, 0);
  const parts = [body, neck, head].map((g) => g.toNonIndexed());
  // 정점 색(재질 색에 곱해진다): 위를 향한 면(어깨·정수리)은 밝게, 머리는 어둡게(머리카락)
  const shade = (geo: THREE.BufferGeometry, v: number) => {
    const n = geo.attributes.normal, col: number[] = [];
    for (let i = 0; i < n.count; i++) { const k = v * (0.82 + 0.55 * Math.max(0, n.getY(i))); col.push(k, k, k); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  };
  shade(parts[0], 1);
  shade(parts[1], 0.8);
  shade(parts[2], hairShade);
  const g = mergeGeometries(parts)!;
  [body, neck, head, ...parts].forEach((x) => x.dispose());
  return g;
}

export function mountSeatView(
  host: HTMLElement,
  map: SeatMap,
  onPick: (spot: Spot) => void,
  onView: (info: ViewInfo | null) => void,
  onLost: (why?: string) => void,
  // 좌석 등급 색: 구역·깊이 비율(0 앞, 1 뒤)마다 등급 단계(0~4 = --seat-1~5, 5~9 = 그 색의 밝은 단계), null이면 미판매. floor는 플로어 등급 단계.
  // 없으면 층마다 한 색(2층 --seat-2, 3층 --seat-4).
  paint: { section: (no: number, t: number) => number | null; floor: number | null } | null = null,
  // 응원봉: 클래식·재즈 공연과 클래식 전용 홀에서는 끈다(2026-12-17 사용자 결정)
  sticks = true,
): SeatViewHandle | null {
  useStageSize(map);
  // 층 색은 층 순서로 번갈아(첫 층 --seat-2, 다음 층 --seat-4): 1층부터 있는 극장도 KSPO(2·3층)와 같게
  const tierIdx = new Map([...new Set(map.sections.map((x) => x.floor))].sort((a, b) => a - b).map((f, i) => [f, i]));

  const v3 = (p: Vec, y: number) => new THREE.Vector3(p[0], y, p[1]);
  // 구역 안 (u 가로, t 깊이) 지점의 월드 좌표. 높이는 깊이 비율대로
  const sp3 = (s: SeatSection, u: number, t: number, y = sectionHeight(s, t)) => v3(sectionPoint(s, u, t), y);
  const bySection = new Map(map.sections.map((s) => [s.no, s]));

  const SEAT_FALLBACK = ['#cb8cff', '#7a8bff', '#34b6ec', '#2bcc9f', '#86c87a'];
  const seatBase = SEAT_FALLBACK.map((f, i) => cssColor(`--seat-${i + 1}`, f));
  // 5~9는 같은 색의 밝은 단계(등급이 다섯보다 많은 공연, 좌석표 CSS의 g5~g9와 같은 비율)
  const seatColors = [...seatBase, ...seatBase.map((c) => cssColor('--fg', '#f3eee4').lerp(c, 0.5))];
  const shadeAt = (no: number, t: number): number | null => {
    if (paint) return paint.section(no, t);
    return tierIdx.get(bySection.get(no)!.floor)! % 2 === 0 ? 1 : 3;
  };
  const C = {
    bg: cssColor('--bg', '#11100e'),
    deep: cssColor('--bg-deep', '#0a0908'),
    // 벽·바닥·먼 곳: 완전한 검정이면 빈 곳이 구멍처럼 보여 한 단계 밝힌다(2026-12-27). hall = 벽과 객석 밖 바닥, haze = 배경과 안개
    hall: cssColor('--bg-deep', '#0a0908').lerp(cssColor('--card-2', '#221f1c'), 1),
    haze: cssColor('--bg-deep', '#0a0908').lerp(cssColor('--card-2', '#221f1c'), 0.5),
    floor: cssColor('--card-2', '#221f1c'),
    seat: cssColor('--line-2', '#403b35'),
    box: cssColor('--line', '#2e2a26'),
    crowd: cssColor('--line-2', '#403b35'),
    stage: cssColor('--card-2', '#221f1c'),
    stageTop: cssColor('--fg-3', '#aaa397'),
    screen: cssColor('--fg-2', '#cfc8bb'),
    light: cssColor('--fg', '#f3eee4'),
    stripeHi: cssColor('--fg', '#f3eee4'),
    stripeLo: cssColor('--fg-3', '#aaa397'),
    pick: cssColor('--btn', '#f3eee4'),
    label: getComputedStyle(document.documentElement).getPropertyValue('--fg').trim() || '#f3eee4',
  };

  // 휴대폰·태블릿은 가볍게 그린다(2026-12-17, 휴대폰에서 3D가 안 나온다는 제보): 관객 면 수·조명 수·해상도를 줄인다.
  // 큰 공연장은 관객이 만 명을 넘어 휴대폰 그래픽 메모리를 넘기기 쉽다.
  const lite = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720;
  // WebGL을 못 쓰면 여기서 예외가 난다(부르는 쪽이 잡아 배치도 링크를 보인다).
  // 예전에는 시험용 문맥을 하나 만들어 보고 바로 버렸는데, 사파리에서 뒤따르는 문맥까지 끊길 수 있어 없앴다(2026-12-17).
  const renderer = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.5 : 2));
  renderer.setClearColor(C.haze);
  const el = renderer.domElement;
  host.appendChild(el);
  el.style.display = 'block';
  // 세로로 끌면 페이지가 내려가게 둔다(휴대폰에서 공연장 위에 손가락이 갇히지 않게). 돌리기·고개 돌리기는 가로로.
  el.style.touchAction = 'pan-y';
  el.setAttribute('role', 'img');
  el.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost('lost'); });

  const scene = new THREE.Scene();
  // 안개는 공연장 크기에 맞춘다(작은 홀이 뿌옇지 않게, 스타디움 끝은 어둠에 잠기게)
  scene.fog = new THREE.Fog(C.haze, Math.max(60, map.outer * 1.1), Math.max(220, map.outer * 3.6));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.2, 500);

  // 공연 중인 객석: 전체는 어둡게, 빛은 무대에서 나온다(무대 그룹에 단 조명). 앞사람은 등이 어두운 실루엣이 된다.
  const hemi = new THREE.HemisphereLight(C.light, C.hall, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(C.light, 0.28);
  sun.position.set(20, 60, 30);
  scene.add(sun);

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  // 바닥·바깥 벽
  const outerR = map.outer;
  const [mcx, mcz] = map.center;
  const roofH = Math.max(4, ...map.sections.map((x) => x.h[1])) + 6;
  const ground = new THREE.Mesh(keep(new THREE.CircleGeometry(outerR + 30, 96)), keep(new THREE.MeshLambertMaterial({ color: C.hall })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(mcx, -0.02, mcz);
  scene.add(ground);
  // 플로어: 원이면 원, 아니면 꼭짓점 모양(rotation.x = −π/2라 모양의 y는 −z)
  const floorGeo = map.floor.shape === 'circle'
    ? new THREE.CircleGeometry(map.floor.r, 96)
    : new THREE.ShapeGeometry(new THREE.Shape(map.floor.pts.map((q) => new THREE.Vector2(q[0], -q[1]))));
  const arena = new THREE.Mesh(keep(floorGeo), keep(new THREE.MeshLambertMaterial({ color: C.floor })));
  arena.rotation.x = -Math.PI / 2;
  if (map.floor.shape === 'circle') arena.position.set(map.floor.cx ?? 0, 0, map.floor.cz ?? 0);
  scene.add(arena);
  if (map.roof !== 'open') {
    const wall = new THREE.Mesh(
      keep(new THREE.CylinderGeometry(outerR, outerR, roofH, 96, 1, true)),
      keep(new THREE.MeshLambertMaterial({ color: C.hall, side: THREE.BackSide })),
    );
    wall.position.set(mcx, roofH / 2, mcz);
    scene.add(wall);
  }
  // 천장은 자리 보기에서만 보인다(전체 보기에선 위에서 내려다보는 데 방해가 된다)
  const ceiling = new THREE.Group();
  ceiling.position.set(mcx, 0, mcz);
  scene.add(ceiling);
  // 케이블 돔 천장은 KSPO DOME처럼 roof가 dome인 공연장만
  if (map.roof === 'dome') {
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
    const segs = Math.max(2, s.front.length - 1);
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
    for (let i = 0; i < rowsN; i++) {
      const t0 = i / rowsN, t1 = (i + 1) / rowsN;
      const y0 = sectionHeight(s, t0), y1 = sectionHeight(s, t1);
      const rc = rowColor((i + 0.5) / rowsN);
      const tread = rc.clone().multiplyScalar(i % 2 ? 0.92 : 1); // 줄마다 아주 조금 달리해 열이 읽히게
      const riser = rc.clone().multiplyScalar(0.5);
      for (let k = 0; k < segs; k++) {
        const a = k / segs, b = (k + 1) / segs;
        quad([sp3(s, a, t0, y0), sp3(s, b, t0, y0), sp3(s, b, t1, y0), sp3(s, a, t1, y0)], tread);
        quad([sp3(s, a, t1, y0), sp3(s, b, t1, y0), sp3(s, b, t1, y1), sp3(s, a, t1, y1)], riser);
      }
    }
    // 앞 벽: 첫 줄 아래로 1.2m, 위로 0.9m(난간 높이)
    for (let k = 0; k < segs; k++) {
      const a = k / segs, b = (k + 1) / segs;
      // 바닥 가까운 구역(1층·가변석)은 높은 난간이 없다: 낮은 턱만. 발코니·스탠드는 난간 높이 0.9m
      const rail = s.h[0] < 1.5 ? 0.15 : 0.9;
      quad([sp3(s, a, 0, Math.max(0, s.h[0] - 1.2)), sp3(s, b, 0, Math.max(0, s.h[0] - 1.2)), sp3(s, b, 0, s.h[0] + rail), sp3(s, a, 0, s.h[0] + rail)], C.box);
      const p = sp3(s, a, 0, s.h[0] + rail + 0.02), q = sp3(s, b, 0, s.h[0] + rail + 0.02);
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
    const k = Math.min(1, Math.max(0.35, map.outer / 55)); // 작은 홀에선 구역 이름을 작게
    sp.scale.set(3.6 * k, 3.6 * k, 1);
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
    const sp = labelSprite(s.name ?? String(s.no));
    sp.position.copy(v3(s.mid, (s.h[0] + s.h[1]) / 2 + 2 * Math.min(1, Math.max(0.35, map.outer / 55))));
    labels.add(sp);
  }
  scene.add(labels);
  // 난간: 구역 앞 벽 위의 가는 선
  const railGeo = keep(new THREE.BufferGeometry());
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPts, 3));
  scene.add(new THREE.LineSegments(railGeo, keep(new THREE.LineBasicMaterial({ color: C.stripeLo }))));

  // 공연 모드의 시간·박. 응원봉과 관객 셰이더가 같이 쓴다
  const showU = { uT: { value: 0 }, uShow: { value: 0 }, uBeat: { value: 0 }, uHop: { value: 0 } };
  // 관객: 공연 모드에서 박마다 어깨가 좌우로 넘어가고, 서 있는 관객은 살짝 뛴다(uJump m). 수만 명이라 셰이더에서 자리로 계산한다.
  // 눈앞 관객은 크게 보여 어지러우니 카메라에서 1.5~6m 사이로 서서히 키운다. 네 명에 한 명은 가만히 있다
  const crowdMaterial = (jump: { value: number }) => {
    const m = keep(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }));
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uShow = showU.uShow;
      sh.uniforms.uBeat = showU.uBeat;
      sh.uniforms.uHop = showU.uHop;
      sh.uniforms.uJump = jump;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uShow;\nuniform float uBeat;\nuniform float uHop;\nuniform float uJump;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 cp = instanceMatrix[3].xyz;
          float cOwn = fract(sin(dot(cp.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float cBt = uBeat + (cOwn - 0.5) * 0.2;
          float cAmp = uShow * step(0.25, fract(cOwn * 7.31)) * smoothstep(1.5, 6.0, distance(cp, cameraPosition));
          transformed.x += cAmp * sin(3.14159 * cBt) * 0.045 * clamp(position.y, 0.0, 1.6);
          transformed.y += cAmp * uHop * uJump * abs(sin(3.14159 * cBt));
        #endif`);
    };
    return m;
  };
  const standJump = { value: 0.06 };
  const crowdMat = crowdMaterial({ value: 0 });
  const standMat = crowdMaterial(standJump);
  // 관객 색: 어두운 옷 색에 그 자리 등급 색을 조금 섞는다(응원봉 빛을 받은 것처럼). 구역이 색 덩어리로 읽힌다
  const crowdTint = (i: number, salt: number, sh: number | null) => {
    const k = 0.7 + hash01(i, salt) * 0.7;
    const c = C.crowd.clone();
    if (sh != null) c.lerp(seatColors[sh], 0.22);
    return c.multiplyScalar(k);
  };
  // 응원봉은 등급 색을 밝게(빛나는 심지처럼)
  const stickColor = (sh: number) => seatColors[sh].clone().lerp(new THREE.Color(0xffffff), 0.3);
  const tmp = new THREE.Object3D();

  // 앉은 관객: 구역마다 좌석 수만큼 줄을 나눠 앉힌다(90%가 찬 것으로)
  const seatedSpots: THREE.Vector3[] = [];
  const seatedShade: (number | null)[] = [];
  let si = 0;
  for (const s of map.sections) {
    const rows = rowsOf(map, s);
    // 한 줄 좌석 수: 좌석 수 ÷ 열 수, 단 구역 폭에 좌석 폭 0.5m로 들어가는 만큼까지
    const perRow = Math.max(1, Math.min(Math.round(s.seats / rows), Math.floor(sectionWidth(s) / SEAT_W)));
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.45) / rows;
      const yy = sectionHeight(s, i / rows);
      for (let k = 0; k < perRow; k++) {
        if (hash01(si++, 1) > 0.9) continue;
        if (paint && shadeAt(s.no, (i + 0.5) / rows) == null) continue; // 안 파는 자리는 비운다
        seatedSpots.push(sp3(s, 0.03 + (0.94 * (k + 0.5)) / perRow, t, yy));
        seatedShade.push(shadeAt(s.no, (i + 0.5) / rows));
      }
    }
  }
  const seatedGeo = keep(personGeometry(1.2, 0.19, 0.1, 4, 0.55, lite)); // 앉은 사람: 좌석면에서 머리끝까지 약 1.25m
  seatedGeo.translate(0, -0.42, 0); // 좌석면(경사면)보다 엉덩이가 0.42m 위… 발은 아래로 묻힌다
  const seated = new THREE.InstancedMesh(seatedGeo, crowdMat, seatedSpots.length);
  // 응원봉: 관객 열에 넷 꼴로 머리 위에 든 작은 막대. 그 자리 등급 색(빛 번짐 없이 색만)
  const stickGeo = keep(new THREE.BoxGeometry(0.045, 0.22, 0.045));
  const stickMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  // 공연 모드: 응원봉이 좌우로 흔들리고 밝기가 객석을 따라 물결친다. 수만 개라 색을 매번 다시 쓰지 않고 셰이더에서 자리(인스턴스 위치)로 계산한다
  stickMat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = showU.uT;
    sh.uniforms.uShow = showU.uShow;
    sh.uniforms.uBeat = showU.uBeat;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform float uShow;\nuniform float uBeat;\nvarying float vWave;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
          float ph = ip.x * 0.11 + ip.z * 0.07;
          float own = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
          // 한 박에 한 번 좌우로 넘어가고, 박마다 위로 한 번 든다(사람마다 조금씩 늦거나 빠르다). 밝기는 객석을 따라 물결치다가 박에 맞춰 한 번 더 밝아진다
          float bt = uBeat + (own - 0.5) * 0.16;
          transformed.x += uShow * sin(3.14159 * bt) * 0.16;
          transformed.y += uShow * (0.03 + 0.1 * pow(abs(cos(3.14159 * bt)), 6.0));
          float wave = 0.22 + 0.85 * pow(0.5 + 0.5 * sin(uT * 1.5 - ph + own * 0.9), 2.0);
          vWave = mix(1.0, wave * (0.8 + 0.6 * pow(1.0 - fract(uBeat), 2.5)), uShow);
        #else
          vWave = 1.0;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWave;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vWave;');
  };
  const seatStickOf: number[] = [];
  if (sticks) seatedSpots.forEach((_, i) => { if (seatedShade[i] != null && hash01(i, 8) < 0.42) seatStickOf.push(i); });
  const seatSticks = new THREE.InstancedMesh(stickGeo, stickMat, Math.max(1, seatStickOf.length));
  seatSticks.count = seatStickOf.length;
  seatStickOf.forEach((i, j) => seatSticks.setColorAt(j, stickColor(seatedShade[i]!)));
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
  seatedSpots.forEach((_, i) => seated.setColorAt(i, crowdTint(i, 6, seatedShade[i])));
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
  // 포스터가 없을 때(공연장 페이지)는 꺼진 화면처럼 어둡게. 포스터가 오면 setPoster가 밝힌다
  const face = keep(new THREE.MeshBasicMaterial({ color: C.seat }));
  const centerFace = keep(new THREE.MeshBasicMaterial({ color: C.seat }));
  const sideFace = keep(new THREE.MeshBasicMaterial({ color: C.box }));
  // 무대 앞 가장자리 띠 조명: 포스터에서 뽑은 색으로 바뀐다(setPoster)
  const accentMat = keep(new THREE.MeshBasicMaterial({ color: C.stageTop }));
  const stageSpots: THREE.SpotLight[] = [];
  // BoxGeometry 면 순서: +x, -x, +y, -y, +z, -z
  // 전광판 크기는 무대 폭에 맞춘다. 극장형(noFloor)과 작은 무대(폭 18m 미만)는 전광판 없이 조명만
  const sw = Math.min(16, STAGE_W * 0.72), sk = sw / 16;
  const screenY = STAGE_H + Math.max(3.2, 6 * sk);
  const screen = new THREE.Mesh(keep(new THREE.BoxGeometry(sw, 7 * sk, 0.6)), [backMat, backMat, backMat, backMat, backMat, face]);
  screen.position.set(0, screenY, STAGE_D / 2 - 0.4);
  const trussGeo = keep(new THREE.BoxGeometry(0.5, screenY + 3.5 * sk, 0.5));
  const rig = new THREE.Group();
  for (const x of [-(sw / 2 + 0.6), sw / 2 + 0.6]) {
    const leg = new THREE.Mesh(trussGeo, stageMat);
    leg.position.set(x, (screenY + 3.5 * sk) / 2, STAGE_D / 2 - 0.4);
    rig.add(leg);
  }
  const beam = new THREE.Mesh(keep(new THREE.BoxGeometry(sw + 1.7, 0.5, 0.5)), stageMat);
  beam.position.set(0, screenY + 3.75 * sk, STAGE_D / 2 - 0.4);
  rig.add(beam);
  if (!map.noFloor && STAGE_W >= 18) {
    stage.add(screen, rig); // 클럽·소극장 무대엔 대형 전광판이 없다
    // 양옆 보조 화면(큰 공연장의 중계 화면). 같은 그림을 쓴다
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(keep(new THREE.BoxGeometry(sw * 0.36, 7 * sk * 0.78, 0.5)), [backMat, backMat, backMat, backMat, backMat, sideFace]);
      side.position.set(sx * (sw / 2 + 1.6 + sw * 0.18), screenY - 0.4, STAGE_D / 2 - 0.2);
      side.rotation.y = sx * -0.22;
      stage.add(side);
    }
  }
  else {
    // 전광판 대신 무대 뒷벽(무대가 허공에 뜬 것처럼 보이지 않게)
    const wallH = map.noFloor ? 9 : 5;
    const back = new THREE.Mesh(keep(new THREE.BoxGeometry(STAGE_W + 2, wallH, 0.4)), backMat);
    back.position.set(0, wallH / 2, STAGE_D / 2 + 0.2);
    stage.add(back);
  }
  for (const x of lite ? [0] : [-sw * 0.44, 0, sw * 0.44]) {
    const spot = new THREE.SpotLight(C.light, 2.2, 40, THREE.MathUtils.degToRad(28), 0.6, 0);
    spot.position.set(x, screenY + 3.4 * sk, -1);
    spot.target.position.set(x * 0.6, STAGE_H, -STAGE_D / 2 + 1);
    stage.add(spot, spot.target);
    stageSpots.push(spot);
  }
  const strip = new THREE.Mesh(keep(new THREE.BoxGeometry(STAGE_W, 0.14, 0.08)), accentMat);
  strip.position.set(0, STAGE_H - 0.12, -STAGE_D / 2 - 0.05);
  stage.add(strip);
  // 객석으로 번지는 무대 빛: 무대 앞 위쪽 한 점에서 홀 전체로(거리 감쇠 없이). 무대를 보는 얼굴 쪽이 밝고 등은 어둡다
  // 무대에 가까운 줄이 더 밝게(거리의 제곱근으로 약해진다: 8m 약 2.0, 35m 0.95, 100m 0.56). 넓은 플로어에 깊이가 생긴다(2026-12-27, 그전엔 거리와 상관없이 0.95)
  const wash = new THREE.PointLight(C.light, 5.6, 0, 0.5);
  wash.position.set(0, STAGE_H + 5, -STAGE_D / 2);
  stage.add(wash);
  // 조명기: 큰 무대는 트러스에, 작은 무대는 무대 위 천장에 줄지어 단 등(색 면만, 빛 번짐 없음)과 가는 빛줄기
  const lampMat = keep(new THREE.MeshBasicMaterial({ color: C.light }));
  const beamMat = keep(new THREE.MeshBasicMaterial({ color: C.light, transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide }));
  const lampGeo = keep(new THREE.SphereGeometry(Math.min(0.22, Math.max(0.09, STAGE_W / 100)), 8, 6));
  const lampY = STAGE_W >= 18 && !map.noFloor ? screenY + 3.75 * sk - 0.4 : (map.noFloor ? 9 : 5) + 0.6;
  const lampN = Math.max(3, Math.round(STAGE_W / 3));
  for (let i = 0; i < lampN; i++) {
    const x = (i / (lampN - 1) - 0.5) * (STAGE_W * 0.86);
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(x, lampY, STAGE_D / 2 - 1.2);
    stage.add(lamp);
    // 빛줄기: 등에서 무대 앞쪽 바닥으로 벌어지는 원뿔
    const to = new THREE.Vector3(x * 0.55, STAGE_H, -STAGE_D / 2 + 1.2);
    const len = lamp.position.distanceTo(to);
    const cone = new THREE.Mesh(keep(new THREE.ConeGeometry(len * 0.085, len, 14, 1, true)), beamMat);
    cone.position.copy(lamp.position).lerp(to, 0.5);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lamp.position.clone().sub(to).normalize());
    stage.add(cone);
  }
  // 객석 위 공중으로 뻗는 빛줄기(2026-12-27): 무대 위 등 줄에서 부채꼴로, 위쪽으로만 보내 무대와 전광판은 가리지 않는다.
  // 흰빛 한 가지(등급 색과 섞이지 않게), 멈춘 채로. 전체 보기에서는 끈다. 천장이 낮은 곳은 길이가 줄고, 8m가 안 나오면 넣지 않는다.
  const airBeams = new THREE.Group();
  // 끝으로 갈수록 사라지게: 더하기 섞기 + 꼭짓점 색(등 쪽 밝게, 끝은 검정). 끝이 원통 단면처럼 보이지 않는다
  // 줄기마다 재질·받침(등 위치에서 도는 축)을 따로 둔다: 공연 모드에서 줄기마다 색과 방향이 따로 움직인다
  const airItems: { pivot: THREE.Object3D; mat: THREE.MeshBasicMaterial; yaw: number; pitch: number; i: number }[] = [];
  const airDir = (yaw: number, pitch: number) => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const UP = new THREE.Vector3(0, 1, 0);
  const airN = lite ? 4 : 6;
  for (let i = 0; i < airN; i++) {
    const u = i / (airN - 1) - 0.5;
    const from = new THREE.Vector3(u * STAGE_W * 0.8, lampY, STAGE_D / 2 - 1.2);
    const yaw = u * THREE.MathUtils.degToRad(110), pitch = THREE.MathUtils.degToRad(i % 2 ? 30 : 19);
    const dir = airDir(yaw, pitch);
    const len = Math.min(Math.max(25, map.outer * 0.6), 75, (roofH - 1 - lampY) / dir.y);
    if (len < 8) continue;
    const geo = keep(new THREE.ConeGeometry(len * 0.07, len, 16, 6, true));
    const py = geo.getAttribute('position');
    const col = new Float32Array(py.count * 3);
    for (let k = 0; k < py.count; k++) { const v = Math.pow(Math.min(1, Math.max(0, py.getY(k) / len + 0.5)), 1.6); col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = v; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = keep(new THREE.MeshBasicMaterial({ color: C.light, vertexColors: true, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    const cone = new THREE.Mesh(geo, mat);
    cone.position.set(0, -len / 2, 0);
    const pivot = new THREE.Object3D();
    pivot.position.copy(from);
    pivot.quaternion.setFromUnitVectors(UP, dir.clone().negate());
    pivot.add(cone);
    airBeams.add(pivot);
    airItems.push({ pivot, mat, yaw, pitch, i });
  }
  stage.add(airBeams);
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
  for (let i = 0; i < (lite ? 1 : 4); i++) {
    const a = (i / 4) * Math.PI * 2;
    const spot = new THREE.SpotLight(C.light, 2.2, 40, THREE.MathUtils.degToRad(26), 0.6, 0);
    spot.position.set(Math.cos(a) * 4.5, 13.5, Math.sin(a) * 4.5);
    spot.target.position.set(Math.cos(a) * 2.5, STAGE_H, Math.sin(a) * 2.5);
    centerStage.add(spot, spot.target);
  }
  const cWash = new THREE.PointLight(C.light, 5.6, 0, 0.5);
  cWash.position.set(0, STAGE_H + 7, 0);
  centerStage.add(cWash);
  const centerPerformer = new THREE.Mesh(performerGeo, performerMat);
  centerPerformer.position.set(0, STAGE_H, 0);
  centerStage.add(centerPerformer);
  centerStage.visible = false;
  scene.add(centerStage);

  const stageFocus = new THREE.Vector3();
  const stageCenter = new THREE.Vector3();
  const stageForward = new THREE.Vector3();

  // 플로어 관객: 무대·돌출무대와 둘레 펜스 자리를 빼고 0.55m 간격(스탠딩 3명/㎡ 남짓)
  const standingGeo = keep(personGeometry(1.72, 0.19, 0.105, 5, 0.55, lite));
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
    const [bx0, bz0, bx1, bz1] = floorBounds(map);
    let n = 0;
    const cpos = stageFrame(map, currentStage).pos;
    for (let x = bx0 + 1.2; x <= bx1 - 1.2; x += step) {
      for (let z = bz0 + 1.2; z <= bz1 - 1.2; z += step) {
        if (!floorContains(map, [x, z], 1.2)) continue;
        if (currentStage === 'center') {
          if (Math.hypot(x - cpos[0], z - cpos[1]) < CENTER_R + 2.5) continue; // 가운데 무대 + 둘레 펜스
          n++;
          pts.push(new THREE.Vector3(x + (hash01(n, 3) - 0.5) * 0.18, 0, z + (hash01(n, 4) - 0.5) * 0.18));
          continue;
        }
        local.set(x, 0, z).applyMatrix4(inv);
        if (Math.abs(local.x) < STAGE_W / 2 + 2 && local.z > -STAGE_D / 2 - FENCE + 1) continue; // 본무대 + 앞 펜스
        if (withThrust) {
          if (Math.abs(local.x) < 1.25 + 1.5 && local.z < -STAGE_D / 2 && local.z > -STAGE_D / 2 - RUNWAY_L - 1) continue;
          if (Math.hypot(local.x, local.z - tip.position.z) < TIP_R + 1.5) continue;
        }
        n++;
        pts.push(new THREE.Vector3(x + (hash01(n, 3) - 0.5) * 0.18, 0, z + (hash01(n, 4) - 0.5) * 0.18));
      }
    }
    crowdSpots = pts;
    crowd = new THREE.InstancedMesh(standingGeo, standMat, pts.length);
    const fShade = paint ? paint.floor : 2;
    pts.forEach((_, i) => crowd!.setColorAt(i, crowdTint(i, 7, fShade)));
    crowdStickOf = fShade == null || !sticks ? [] : pts.map((_, i) => i).filter((i) => hash01(i, 12) < 0.42);
    crowdSticks = new THREE.InstancedMesh(stickGeo, stickMat, Math.max(1, crowdStickOf.length));
    crowdSticks.count = crowdStickOf.length;
    if (fShade != null) crowdStickOf.forEach((_, j) => crowdSticks!.setColorAt(j, stickColor(fShade)));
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
  let currentStage: StageDir = map.stageOrder[0];
  function placeStage(dir: StageDir) {
    const fr = stageFrame(map, dir);
    stage.visible = !fr.center;
    centerStage.visible = fr.center;
    if (fr.center) {
      centerStage.position.set(fr.pos[0], 0, fr.pos[1]);
      stageCenter.set(fr.pos[0], 0, fr.pos[1]);
      stageForward.set(0, 0, 0);
      stageFocus.set(fr.pos[0], STAGE_H + 1.5, fr.pos[1]);
      return;
    }
    // 공연장 데이터의 무대 자리(stages): 가운데 위치와 바라보는 방향. 무대 정면(로컬 −z)이 그 방향을 본다
    stage.position.set(fr.pos[0], 0, fr.pos[1]);
    stage.rotation.y = fr.rotY;
    stage.updateMatrixWorld(true);
    stageCenter.copy(stage.position);
    stageForward.set(fr.fwd[0], 0, fr.fwd[1]);
    stageFocus.copy(mainPerformer.getWorldPosition(new THREE.Vector3())).setY(STAGE_H + 1.5);
  }
  const worldOf = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const angleAt = (p: THREE.Vector3) => {
    if (currentStage === 'center') return 0;
    const v = p.clone().sub(stageCenter).setY(0);
    return THREE.MathUtils.radToDeg(v.angleTo(stageForward));
  };
  const behindAt = (p: THREE.Vector3) => angleAt(p) > BEHIND_DEG;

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
  let anim: { from: THREE.Vector3; to: THREE.Vector3; lookFrom: THREE.Vector3; lookTo: THREE.Vector3; t0: number; dur: number; lift: number; hemiFrom: number; hemiTo: number } | null = null;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let currentRow: Row = 'mid';
  let zoom = false;

  // 공연 모드(2026-12-27): 자리 보기에서만 켜진다. 색은 포스터에서 뽑은 색(setPoster가 채운다), 포스터가 없으면 흰빛만
  let show = false;
  const showPal: THREE.Color[] = [];
  const showing = () => show && mode === 'seat';
  const houseLight = () => (mode !== 'seat' ? 1.15 : show ? 0.42 : 0.8);
  const palAt = (x: number, out: THREE.Color) => {
    const n = showPal.length;
    if (!n) return out.copy(C.light);
    const k = ((x % n) + n) % n, a = Math.floor(k), f = k - a;
    return out.copy(showPal[a]).lerp(showPal[(a + 1) % n], f * f * (3 - 2 * f));
  };
  const showCol = new THREE.Color();
  const washBase = 5.6;
  let showT0 = 0;
  let beatFn: (() => number | null) | null = null;
  let tempo = 110, tempoT = 0, tempoB = 0;
  // t초 시점의 조명 상태를 쓴다. 꺼져 있으면 멈춘 흰 빛줄기로 되돌린다
  function applyShow(t: number) {
    const on = showing();
    showU.uShow.value = on ? 1 : 0;
    showU.uT.value = reduce ? 0 : t;
    // 박: 곡이 붙어 있으면 재생 시각에서, 아니면 분당 110박으로
    const beat = reduce ? 0 : (beatFn?.() ?? (t * 110) / 60);
    showU.uBeat.value = beat;
    // 빠르기(분당 박)를 재서 느린 곡(90 아래)은 뛰지 않고 좌우로만 움직인다
    if (t > tempoT + 0.25) {
      if (beat > tempoB && tempoT > 0) tempo += ((beat - tempoB) / (t - tempoT) * 60 - tempo) * 0.3;
      tempoT = t; tempoB = beat;
    }
    showU.uHop.value = Math.min(1, Math.max(0, (tempo - 85) / 15));
    standJump.value = floorSeated ? 0 : 0.06;
    const pulse = reduce ? 0 : Math.pow(1 - (beat - Math.floor(beat)), 2);
    // 색은 네 박(한 마디)마다 다음 색으로, 마디 첫 박 동안 넘어간다
    const bar = beat / 4, barI = Math.floor(bar), palX = barI + Math.min(1, (bar - barI) * 4);
    for (const b of airItems) {
      if (!on) {
        b.mat.color.copy(C.light);
        b.mat.opacity = 0.07;
        b.pivot.quaternion.setFromUnitVectors(UP, airDir(b.yaw, b.pitch).negate());
        continue;
      }
      // 줄기마다 다른 빠르기로 좌우를 훑고 위아래로 끄덕인다. 아래로는 12도까지만(무대·전광판을 가리지 않게)
      const yaw = b.yaw + Math.sin((beat * Math.PI) / 8 + b.i * 1.9) * THREE.MathUtils.degToRad(26);
      const pitch = Math.max(THREE.MathUtils.degToRad(12), b.pitch + Math.sin((beat * Math.PI) / 12 + b.i * 1.1) * THREE.MathUtils.degToRad(10));
      b.pivot.quaternion.setFromUnitVectors(UP, airDir(yaw, pitch).negate());
      palAt(palX + b.i * 0.5, b.mat.color);
      b.mat.opacity = 0.24 + 0.16 * pulse;
    }
    // 객석으로 번지는 무대 빛도 같은 색으로 천천히 바뀐다(관객 머리·어깨가 그 색을 받는다)
    if (on) {
      palAt(palX, showCol);
      wash.color.copy(C.light).lerp(showCol, 0.7);
      wash.intensity = washBase * (1 + 0.3 * pulse);
    } else {
      wash.color.copy(C.light);
      wash.intensity = washBase;
    }
    cWash.color.copy(wash.color);
    cWash.intensity = wash.intensity;
  }

  // 전체 보기: 공연장 바깥 반지름이 세로·가로 시야각 중 좁은 쪽에 다 들어가는 거리에서 55도로 내려다본다
  function overviewPose() {
    // 무대 반대편 위에서 무대 쪽을 본다(가운데 무대면 배치도 아래쪽에서)
    const fr = stageFrame(map, currentStage);
    const fwd: Vec = fr.center ? [0, -1] : fr.fwd;
    const vFov = THREE.MathUtils.degToRad(FOV);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const R = outerR + 2;
    const d = R / Math.sin(Math.min(vFov, hFov) / 2);
    const el55 = THREE.MathUtils.degToRad(55);
    const h = d * Math.cos(el55);
    const eye = new THREE.Vector3(mcx - fwd[0] * -h, d * Math.sin(el55), mcz - fwd[1] * -h);
    return { eye, look: new THREE.Vector3(mcx, 0, mcz) };
  }

  function spotPose(spot: number | 'floor' | 'floor-seat', row: Row) {
    if ((spot === 'floor' || spot === 'floor-seat') && typeof row === 'object') {
      return { eye: new THREE.Vector3(row.x, spot === 'floor' ? STANDING_EYE : SEATED_EYE, row.z), look: stageFocus.clone() };
    }
    if (spot === 'floor' || spot === 'floor-seat') {
      // 본무대 앞 펜스 뒤에서 플로어 끝까지를 앞·가운데·뒤로. 돌출무대가 있으면 그 옆에 선다
      const t = typeof row === 'string' ? FLOOR_T[row] : 0.5;
      const q = floorSpot(map, currentStage, t, thrustOn && currentStage !== 'center' ? TIP_R + 2.2 : 0);
      return { eye: v3(q, spot === 'floor' ? STANDING_EYE : SEATED_EYE), look: stageFocus.clone() };
    }
    const s = bySection.get(spot)!;
    const n = rowsOf(map, s);
    const k = typeof row === 'number' ? THREE.MathUtils.clamp(row, 1, n) : row === 'front' ? 1 : row === 'back' ? n : Math.ceil(n / 2);
    const e = seatEye(s, k, n);
    return { eye: new THREE.Vector3(e[0], e[1], e[2]), look: stageFocus.clone() };
  }

  function report(eye: THREE.Vector3 | null) {
    onView(eye ? infoAt(eye) : null);
  }
  function infoAt(eye: THREE.Vector3): ViewInfo {
    const behind = behindAt(eye);
    const main = eye.distanceTo(worldOf(currentStage === 'center' ? centerPerformer : mainPerformer).setY(STAGE_H + 1.5));
    const thrust = thrustOn && currentStage !== 'center' ? eye.distanceTo(worldOf(tipPerformer).setY(1.2 + 1.5)) : null;
    const ang = angleAt(eye);
    return { main, thrust, behind, side: ang > SIDE_DEG && ang <= BEHIND_DEG };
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
  // 첫 자리는 날아가지 않고 바로 그 자리에서 시작한다(전체 보기에서 날아 들어오면 첫 화면이 자리를 찾아 헤매는 것처럼 보인다, 2026-12-28)
  let placed = false;
  function flyTo(eye: THREE.Vector3, look: THREE.Vector3) {
    if (reduce || !placed) {
      placed = true;
      camera.position.copy(eye);
      currentLook.copy(look);
      camera.lookAt(look);
      settle();
      draw();
      return;
    }
    const dist = camera.position.distanceTo(eye);
    // 멀리 갈수록 조금 더 오래, 가는 길에 살짝 떠오른다(관객 사이를 뚫고 가지 않게)
    anim = { from: camera.position.clone(), to: eye, lookFrom: currentLook.clone(), lookTo: look, t0: performance.now(), dur: Math.min(1300, 650 + dist * 6), lift: Math.min(9, dist * 0.1), hemiFrom: hemi.intensity, hemiTo: houseLight() };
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
  // 그리다가 그래픽 문맥을 잃었거나 셰이더가 안 만들어지면(휴대폰 메모리·기기 한계) 빈 화면으로 두지 않고 알린다
  let failed = false;
  const failOnce = (why: string) => { if (!failed) { failed = true; onLost(why); } };
  renderer.debug.onShaderError = (gl, program) => failOnce(`shader ${gl.getProgramInfoLog(program) ?? ''}`);
  // 첫 장면이 실제로 그려졌는지 몇 점을 읽어 본다(전부 바탕색이면 빈 화면). 원인 추적용으로 한 번만 알린다.
  let firstChecked = false;
  const checkFirst = () => {
    if (firstChecked) return;
    firstChecked = true;
    let blank = false;
    try {
      const gl = renderer.getContext();
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4);
      const seen = new Set<string>();
      for (let i = 1; i <= 4; i++) for (let j = 1; j <= 4; j++) {
        gl.readPixels(Math.floor((w * i) / 5), Math.floor((h * j) / 5), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        seen.add(`${px[0]},${px[1]},${px[2]}`);
      }
      blank = seen.size <= 1;
    } catch { /* 읽지 못하면 판단하지 않는다 */ }
    host.dispatchEvent(new CustomEvent('sv3:first', { detail: { blank, lite } }));
  };
  function draw() {
    if (failed) return;
    if (renderer.getContext().isContextLost()) { failOnce('lost-draw'); return; }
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
      checkFirst();
      return;
    }
    if (camera.aspect !== fullAspect) {
      camera.aspect = fullAspect;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
    checkFirst();
  }
  function loop() {
    cancelAnimationFrame(raf);
    let frame = 0;
    const step = () => {
      let again = false;
      // 공연 모드는 계속 그린다. 휴대폰은 두 장에 한 장만(약 30장/초)
      if (showing() && !reduce) {
        again = true;
        if (!anim && lite && frame++ % 2) { raf = requestAnimationFrame(step); return; }
        applyShow((performance.now() - showT0) / 1000);
      }
      if (anim) {
        const p = Math.min(1, (performance.now() - anim.t0) / anim.dur);
        const e = easeInOut(p);
        camera.position.lerpVectors(anim.from, anim.to, e);
        camera.position.y += Math.sin(Math.PI * e) * anim.lift;
        hemi.intensity = anim.hemiFrom + (anim.hemiTo - anim.hemiFrom) * e;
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
    const hit = ray.intersectObjects(map.noFloor ? [...meshes.values()] : [...meshes.values(), arena])[0];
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
      airBeams.visible = mode === 'seat';
      // 전체 보기는 배치를 읽는 화면이라 밝게(객석 조명을 켠 것처럼), 자리 보기는 공연 중처럼 어둡게
      if (reduce || !placed) hemi.intensity = houseLight();
      applyShow((performance.now() - showT0) / 1000);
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
        paint(sideFace, 512, 512);
        // 포스터의 주된 색(가장 선명한 쪽)을 무대 띠 조명·빛줄기·양끝 조명에 쓴다 → 공연마다 무대 색이 다르다
        try {
          const c = document.createElement('canvas');
          c.width = c.height = 24;
          const g = c.getContext('2d', { willReadFrequently: true })!;
          g.drawImage(img, 0, 0, 24, 24);
          const d = g.getImageData(0, 0, 24, 24).data;
          let best = -1; const acc = new THREE.Color(); const hsl = { h: 0, s: 0, l: 0 };
          const bins = new Map<number, { w: number; r: number; g: number; b: number }>();
          for (let i = 0; i < d.length; i += 4) {
            const col = new THREE.Color().setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace);
            col.getHSL(hsl);
            const w = hsl.s * (1 - Math.abs(hsl.l - 0.5) * 1.6);
            if (w <= 0.12) continue;
            const k = Math.floor(hsl.h * 12);
            const bin = bins.get(k) ?? { w: 0, r: 0, g: 0, b: 0 };
            bin.w += w; bin.r += col.r * w; bin.g += col.g * w; bin.b += col.b * w;
            bins.set(k, bin);
          }
          for (const bin of bins.values()) if (bin.w > best) { best = bin.w; acc.setRGB(bin.r / bin.w, bin.g / bin.w, bin.b / bin.w); }
          // 공연 모드 색: 포스터에서 많이 쓰인 색 셋(색상환 칸이 서로 떨어진 것). 하나뿐이면 그 색의 이웃 색을 더한다
          showPal.length = 0;
          const used: number[] = [];
          for (const [k, bin] of [...bins.entries()].sort((a, b) => b[1].w - a[1].w)) {
            if (bin.w < 3 || showPal.length >= 3 || used.some((u) => Math.min(Math.abs(u - k), 12 - Math.abs(u - k)) < 2)) continue;
            used.push(k);
            const c = new THREE.Color().setRGB(bin.r / bin.w, bin.g / bin.w, bin.b / bin.w);
            c.getHSL(hsl);
            showPal.push(c.setHSL(hsl.h, Math.min(0.95, Math.max(0.8, hsl.s)), 0.56));
          }
          if (showPal.length === 1) {
            showPal[0].getHSL(hsl);
            showPal.push(new THREE.Color().setHSL((hsl.h + 0.1) % 1, hsl.s, 0.6), new THREE.Color().setHSL((hsl.h + 0.9) % 1, hsl.s, 0.6));
          }
          if (showPal.length) showPal.push(C.light.clone());
          if (best > 6) {
            acc.getHSL(hsl);
            acc.setHSL(hsl.h, Math.min(0.85, Math.max(0.55, hsl.s)), 0.62);
            accentMat.color.copy(acc);
            beamMat.color.copy(C.light).lerp(acc, 0.65);
            stageSpots.forEach((sp, i) => { if (stageSpots.length > 1 && i !== 1) sp.color.copy(C.light).lerp(acc, 0.7); });
          }
        } catch { /* 다른 출처 그림이라 못 읽으면 기본 색 그대로 */ }
        draw();
      };
      img.src = url;
    },
    snapshot(width = 1200) {
      draw();
      const src = renderer.domElement;
      const out = document.createElement('canvas');
      out.width = width;
      out.height = Math.round((width * src.height) / src.width);
      out.getContext('2d')!.drawImage(src, 0, 0, out.width, out.height);
      return out;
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
    setShow(on) {
      if (show === on) return;
      show = on;
      if (on) showT0 = performance.now();
      applyShow(0);
      if (reduce || mode !== 'seat') { hemi.intensity = houseLight(); draw(); return; }
      // 객석 밝기는 0.6초에 걸쳐 바꾼다
      const from = hemi.intensity, to = houseLight(), t0 = performance.now();
      const fade = () => {
        const p = Math.min(1, (performance.now() - t0) / 600);
        if (!anim) hemi.intensity = from + (to - from) * p;
        if (p < 1) requestAnimationFrame(fade);
        else if (!showing()) draw();
      };
      fade();
      loop();
    },
    setBeat(fn) {
      beatFn = fn;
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
      return isBehindAt(map, currentStage, sectionPoint(s, 0.5, 0));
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
  airBeams.visible = false;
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
