// 공연장 3D 시야 모형 (three.js). 공연장 페이지의 SeatView3D 컴포넌트가 화면에 들어올 때 불러온다.
//
// 좌석 구역은 src/data/seatmaps/<공연장>.json 의 각도·반지름·높이로 그린다(공식 좌석배치도 기준 근사값).
// 각도는 12시 방향(배치도 위쪽)을 0도로 시계 방향. 월드 좌표는 위쪽이 -z, 오른쪽이 +x, 높이가 +y.
// - 전체 보기: 위에서 내려다보고 끌어서 돌린다. 구역을 누르면 그 자리로 간다.
// - 자리 보기: 고른 구역·열의 눈높이에서 무대를 본다. 끌면 고개를 돌린다.
// 색은 BaseLayout의 CSS 변수에서 읽는다.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface SeatSection { no: number; floor: number; block: string; seats: number; a0: number; a1: number; box?: boolean }
export interface SeatMap {
  radius: { floor: number; tier2: [number, number]; tier3: [number, number] };
  height: { tier2: [number, number]; tier3: [number, number] };
  metersPerUnit: number;
  sections: SeatSection[];
}
export type Row = 'front' | 'mid' | 'back';
export type StageDir = 'A' | 'B' | 'C' | 'D';
export interface SeatViewHandle {
  select(no: number | null, row?: Row): void;
  setStage(dir: StageDir, thrust: boolean): void;
  resize(): void;
  dispose(): void;
}

const STAGE_ANGLE: Record<StageDir, number> = { C: 0, D: 90, A: 180, B: 270 };
const ROW_T: Record<Row, number> = { front: 0.1, mid: 0.5, back: 0.9 };
const EYE = 1.2; // 앉은 눈높이(m)
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

const cssColor = (name: string, fallback: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return new THREE.Color(v || fallback);
};

export function mountSeatView(
  host: HTMLElement,
  map: SeatMap,
  onPick: (no: number | null) => void,
): SeatViewHandle | null {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;

  const M = map.metersPerUnit;
  const pos = (angleDeg: number, r: number, y: number) => {
    const a = THREE.MathUtils.degToRad(angleDeg);
    return new THREE.Vector3(Math.sin(a) * r * M, y, -Math.cos(a) * r * M);
  };
  const tierOf = (s: SeatSection) =>
    s.floor === 2 ? { r: map.radius.tier2, h: map.height.tier2 } : { r: map.radius.tier3, h: map.height.tier3 };
  const span = (s: SeatSection) => {
    const a1 = s.a1 < s.a0 ? s.a1 + 360 : s.a1;
    return { a0: s.a0, a1, mid: (s.a0 + a1) / 2 };
  };

  const C = {
    bg: cssColor('--bg', '#11100e'),
    deep: cssColor('--bg-deep', '#0a0908'),
    floor: cssColor('--card-2', '#221f1c'),
    seat: cssColor('--line-2', '#403b35'),
    box: cssColor('--line', '#2e2a26'),
    stage: cssColor('--fg-3', '#aaa397'),
    screen: cssColor('--fg-2', '#cfc8bb'),
    pick: cssColor('--cheese', '#ef8a3a'),
    label: getComputedStyle(document.documentElement).getPropertyValue('--fg').trim() || '#f3eee4',
  };

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(C.bg);
  host.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(C.bg, 120, 260);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 600);

  scene.add(new THREE.HemisphereLight(0xffffff, C.deep, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(30, 80, 40);
  scene.add(sun);

  // 바닥과 바깥 벽
  const floorR = map.radius.floor * M;
  const outerR = map.radius.tier3[1] * M + 2;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(outerR, 96), new THREE.MeshLambertMaterial({ color: C.deep }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);
  const arena = new THREE.Mesh(new THREE.CircleGeometry(floorR, 96), new THREE.MeshLambertMaterial({ color: C.floor }));
  arena.rotation.x = -Math.PI / 2;
  scene.add(arena);
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR, outerR, map.height.tier3[1] + 8, 96, 1, true),
    new THREE.MeshLambertMaterial({ color: C.deep, side: THREE.BackSide }),
  );
  wall.position.y = (map.height.tier3[1] + 8) / 2;
  scene.add(wall);

  // 열 줄무늬: 계단식 좌석처럼 보이게
  const stripeCanvas = document.createElement('canvas');
  stripeCanvas.width = 4;
  stripeCanvas.height = 32;
  const sg = stripeCanvas.getContext('2d')!;
  sg.fillStyle = '#ffffff';
  sg.fillRect(0, 0, 4, 32);
  sg.fillStyle = '#8a8a8a';
  sg.fillRect(0, 24, 4, 8);
  const stripes = new THREE.CanvasTexture(stripeCanvas);
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;

  // 구역 하나 = 바깥으로 올라가는 경사면 + 앞 난간
  function sectionGeometry(s: SeatSection) {
    const { r, h } = tierOf(s);
    const { a0, a1 } = span(s);
    const gap = 0.35;
    const A0 = a0 + gap, A1 = a1 - gap;
    const segs = Math.max(2, Math.ceil((A1 - A0) / 2));
    const rowsN = Math.round(((r[1] - r[0]) * M) / 0.85);
    const P: number[] = [], UV: number[] = [], I: number[] = [];
    // 경사면
    for (let i = 0; i <= segs; i++) {
      const a = A0 + ((A1 - A0) * i) / segs;
      for (let j = 0; j <= 1; j++) {
        const p = pos(a, r[j], h[j]);
        P.push(p.x, p.y, p.z);
        UV.push(i / segs, j * rowsN);
      }
    }
    for (let i = 0; i < segs; i++) {
      const k = i * 2;
      I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    // 앞 난간(구역 앞 가장자리 아래로 1.1m)
    const base = P.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = A0 + ((A1 - A0) * i) / segs;
      const top = pos(a, r[0], h[0]);
      const bottom = pos(a, r[0], h[0] - 1.1);
      P.push(top.x, top.y, top.z, bottom.x, bottom.y, bottom.z);
      UV.push(0, 0.1, 0, 0.1);
    }
    for (let i = 0; i < segs; i++) {
      const k = base + i * 2;
      I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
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
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    sp.scale.set(5.5, 5.5, 1);
    return sp;
  }

  const meshes = new Map<number, THREE.Mesh>();
  const labels = new THREE.Group();
  for (const s of map.sections) {
    const mat = new THREE.MeshLambertMaterial({ color: s.box ? C.box : C.seat, map: stripes, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(sectionGeometry(s), mat);
    mesh.userData.no = s.no;
    scene.add(mesh);
    meshes.set(s.no, mesh);
    const { r, h } = tierOf(s);
    const sp = labelSprite(String(s.no));
    sp.position.copy(pos(span(s).mid, (r[0] + r[1]) / 2, (h[0] + h[1]) / 2 + 2.5));
    labels.add(sp);
  }
  scene.add(labels);

  // 무대: 플로어 가장자리에 놓는 본무대 + 뒤 전광판 + (켜면) 가운데로 뻗는 돌출무대
  const stage = new THREE.Group();
  const stageMat = new THREE.MeshLambertMaterial({ color: C.stage });
  const STAGE_W = 34, STAGE_D = 10, STAGE_H = 1.8;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(STAGE_W, STAGE_H, STAGE_D), stageMat);
  deck.position.set(0, STAGE_H / 2, 0);
  stage.add(deck);
  // 전광판: 앞면(로컬 -z, 객석 쪽)만 밝고 나머지는 구조물 색. 무대 뒤 자리에선 뒷면이 시야를 가린다.
  const back = new THREE.MeshLambertMaterial({ color: C.box });
  const face = new THREE.MeshBasicMaterial({ color: C.screen });
  // BoxGeometry 면 순서: +x, -x, +y, -y, +z, -z
  const screen = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 0.8), [back, back, back, back, back, face]);
  screen.position.set(0, STAGE_H + 9, STAGE_D / 2 - 0.5);
  stage.add(screen);
  const runway = new THREE.Group();
  const walk = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 16), stageMat);
  walk.position.set(0, 0.7, -STAGE_D / 2 - 8);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 1.4, 40), stageMat);
  tip.position.set(0, 0.7, -STAGE_D / 2 - 16 - 3);
  runway.add(walk, tip);
  stage.add(runway);
  scene.add(stage);
  const stageFocus = new THREE.Vector3();

  function placeStage(dir: StageDir) {
    const a = STAGE_ANGLE[dir];
    const centerR = floorR - STAGE_D / 2 - 1;
    const p = pos(a, centerR / M, 0);
    stage.position.copy(p);
    // 무대 정면(로컬 -z)이 공연장 가운데를 보게: (0,0,-1)을 θ만큼 돌리면 (-sinθ,0,-cosθ) = 가운데 방향(-sin a,0,cos a)
    stage.rotation.y = Math.PI - THREE.MathUtils.degToRad(a);
    stageFocus.copy(pos(a, (centerR - 2) / M, STAGE_H + 3));
  }

  // 카메라
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 40;
  controls.maxDistance = 240;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(80);

  let mode: 'overview' | 'seat' = 'overview';
  let picked: number | null = null;
  let yaw = 0, pitch = 0;
  const lookBase = new THREE.Vector3();
  let anim: { from: THREE.Vector3; to: THREE.Vector3; lookFrom: THREE.Vector3; lookTo: THREE.Vector3; t0: number; dur: number } | null = null;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let currentStage: StageDir = 'A';
  let currentRow: Row = 'mid';

  function overviewPose() {
    const back = (STAGE_ANGLE[currentStage] + 180) % 360;
    // 세로 화면에선 양옆 3층이 잘리지 않게 더 뒤로 물러난다
    const k = camera.aspect < 1 ? Math.min(1.7, 0.9 / camera.aspect) : 1;
    return { eye: pos(back, 470 * k, 125 * k), look: pos(back, 110, 0) };
  }

  function seatPose(no: number, row: Row) {
    const s = map.sections.find((x) => x.no === no)!;
    const { r, h } = tierOf(s);
    const t = ROW_T[row];
    const eye = pos(span(s).mid, r[0] + (r[1] - r[0]) * t, h[0] + (h[1] - h[0]) * t + EYE);
    return { eye, look: stageFocus.clone() };
  }

  const currentLook = new THREE.Vector3();
  function flyTo(eye: THREE.Vector3, look: THREE.Vector3) {
    if (reduce) {
      camera.position.copy(eye);
      currentLook.copy(look);
      camera.lookAt(look);
      draw();
      return;
    }
    anim = { from: camera.position.clone(), to: eye, lookFrom: currentLook.clone(), lookTo: look, t0: performance.now(), dur: 900 };
    loop();
  }

  function paintPick() {
    for (const [no, m] of meshes) {
      const s = map.sections.find((x) => x.no === no)!;
      // 자리 보기에선 내 구역이 화면 아래를 크게 덮으므로 칠하지 않는다(포인트 색이 넓게 깔리지 않게)
      (m.material as THREE.MeshLambertMaterial).color.copy(no === picked && mode === 'overview' ? C.pick : s.box ? C.box : C.seat);
    }
  }

  let raf = 0;
  function draw() {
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
          if (mode === 'overview') {
            controls.target.copy(currentLook);
            controls.enabled = true;
            controls.update();
          } else {
            lookBase.copy(currentLook);
          }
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

  // 누르기(끌지 않고 뗀 것) = 구역 고르기, 자리 보기에서 끌기 = 고개 돌리기
  const ray = new THREE.Raycaster();
  let down: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, yaw, pitch }; });
  el.addEventListener('pointermove', (e) => {
    if (!down || mode !== 'seat' || anim) return;
    const k = 0.005;
    yaw = down.yaw + (e.clientX - down.x) * k;
    pitch = down.pitch + (e.clientY - down.y) * k;
    applySeatLook();
  });
  el.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || mode !== 'overview') return;
    const rect = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
    const hit = ray.intersectObjects([...meshes.values()])[0];
    if (hit) onPick(hit.object.userData.no as number);
  });

  const handle: SeatViewHandle = {
    select(no, row = 'mid') {
      picked = no;
      currentRow = row;
      mode = no == null ? 'overview' : 'seat';
      paintPick();
      yaw = pitch = 0;
      if (no == null) {
        mode = 'overview';
        labels.visible = true;
        const o = overviewPose();
        controls.enabled = false;
        flyTo(o.eye, o.look);
      } else {
        mode = 'seat';
        labels.visible = false;
        controls.enabled = false;
        const s = seatPose(no, row);
        flyTo(s.eye, s.look);
        if (reduce) lookBase.copy(s.look);
      }
    },
    setStage(dir, thrust) {
      currentStage = dir;
      placeStage(dir);
      runway.visible = thrust;
      if (mode === 'seat' && picked != null) {
        const s = seatPose(picked, currentRow);
        lookBase.copy(s.look);
        yaw = pitch = 0;
        applySeatLook();
      } else draw();
    },
    resize() {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      draw();
    },
    dispose() {
      cancelAnimationFrame(raf);
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };

  placeStage('A');
  handle.resize();
  const o = overviewPose();
  camera.position.copy(o.eye);
  currentLook.copy(o.look);
  controls.target.copy(o.look);
  controls.update();
  draw();
  return handle;
}
