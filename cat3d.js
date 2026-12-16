/* =========================================================
   트윈핏(Twinfit) 웹 — 3D 헬냥이 (3D 최소판, 2026-12-13)
   홈 냥이 방을 실시간 3D로 그려요. 앱은 아래 창구 함수만 불러요(three 객체는 앱 코드에 나오지 않아요).
     check · state · mount · update · unmount · dispose · play · moveTo · act · react · setAuto · setBody
     setSkin · hasSkin · catRect · look · on/off · stats · moveItem · anchorOf (꾸미기)
     이벤트: ready · fallback · catmove(고양이 화면 상자) · itemrects(꾸미는 중 방 물건 화면 상자, 손잡이용)
   - 기획: docs/3D_앱연결_기획.md 3-3절(창구), 2절(방·자리·카메라), docs/3D_기획.md 10절(합본 결정)
   - 무엇을 할지는 catlife.js(CatLife)가 고르고, 여기서는 걸어가기·동작·시선·눈 깜빡임만 해요.
   - three.js는 lib/three-lite.js(scripts/3d/build_three.mjs로 만든 묶음), 고양이는 assets/3d/cat.glb
     + 털 텍스처 assets/3d/cat-basic.webp (scripts/3d/make_cat.sh)
   - 동물 스킨(헬냥이 몸 스킨: 거북이 …)은 assets/3d/skins/<id>.glb + 재질별 텍스처. 뼈대·동작이 헬냥이와 같아서
     모델만 바꿔 끼워요(SKIN3D, setSkin). 만드는 법: scripts/3d/make_<동물>_skin.py → rig_skin.py → optimize_glb.mjs
   - 이 파일은 모듈이에요. app.js가 3D를 켤 때 import()로 불러요(CSP script-src 'self' 그대로).
   ========================================================= */
const MODEL_VER = 1;                                   // 모델·텍스처를 다시 만들면 올려요(서비스 워커가 그림을 저장본 먼저 줘서). sw.js SHELL의 ?v=도 같이
const BASE = new URL('./', import.meta.url);
const url = p => new URL(p, BASE).href;

let T = null;                                          // three-lite 모듈
let st = 'idle', failReason = null, checked = null;
const handlers = {};
const emit = (ev, d) => (handlers[ev] || []).slice().forEach(fn => { try { fn(d); } catch (e) { console.error(e); } });

/* ---------- 방 크기·자리 (docs/3D_앱연결_기획.md 2-1·2-2) ---------- */
const ROOM = { x0: -1.48, x1: 1.48, z0: -1.08, z1: 0.75, h: 2.3 };
const WALK = { x0: -1.25, x1: 1.25, z0: -0.78, z1: 0.6 };       // 고양이가 다닐 수 있는 바닥
const TABLE = { x: 0.95, z: 0.36 }, EAT_GAP = 0.36;            // 밥상: 고양이는 밥상 뒤에서 카메라 쪽을 보고 먹어요
const WATER = { x: 1.3, z: -0.25 }, BED = { x: -0.95, z: -0.5 }, MAT = { x: 0, z: 0.3 };
const BALL_HOME = { x: -0.8, z: 0.42 };
const SPOTS = {
  center: { x: 0, z: 0.1 }, front: { x: 0, z: 0.5 }, mat: { x: 0, z: 0.28 },
  window: { x: 0.85, z: -0.62, face: Math.PI }, guest: { x: -0.45, z: 0.45 }, friend: { x: 0.45, z: 0.3 },
  corner: { x: -1.15, z: -0.1 }, door: { x: -1.3, z: 0.2 }, toy: { x: 0.9, z: -0.55 },
  bowl: { x: TABLE.x, z: TABLE.z - EAT_GAP }, water: { x: WATER.x - 0.3, z: WATER.z }, bed: { x: BED.x, z: BED.z },
  ball: { x: BALL_HOME.x, z: BALL_HOME.z - 0.32 },
};
const CAM = { fov: 30, pos: [0, 1.05, 3.4], target: [0, 0.62, -0.2] };
// 세로 화면(홈 전체화면, 2026-12-16): 더 높은 곳에서 내려다보는 2.5D 각도. 방 폭 중 width(약 2.3)만 보이고 냥이를 살짝 따라가요.
// 숫자는 시야 계산(화면 위 24% = HUD 아래 벽 y≈1.8, 냥이 바닥 z 0.1 → 화면 66%, 탭바 85% = 바닥 z≈1.25)으로 골랐어요
const CAM_P = { pos: [0, 3.4, 3.9], target: [0, 0.7, -0.3], width: 2.3, pan: 0.3, follow: 0.5 };
const WALL_H = 3.4;                                       // 벽은 세로 화면 위까지 보이게 ROOM.h보다 높게
const TURN_SPEED = Math.PI;                             // 제자리 돌기 초당 180도

/* ---------- 장면 ---------- */
let renderer, scene, camera, roomGroup, itemGroup, sky, skyTex, hemi, key, rim;
let mats = {}, furniture = {}, ballObj = null, food = null;
let container = null, lastEl = null, mounted = false, raf = 0, visible = true, io = null, ro = null;
let spec = null, life = null, mem = null;

/* ---------- 고양이 ---------- */
let rig, mesh, mixer, bones = {}, GAIT = {}, INFO = {};
// refCam: 저장된 물건 자리(화면 %)를 3D로 바꿀 때만 쓰는 기준 카메라(예전 4:2.7 방 그대로, 그리지 않아요).
// 화면 비율·냥이 따라가기와 상관없이 물건 자리가 늘 같아요. 화면에 보이는 자리(고양이 칸·손잡이)는 camera로 계산
let refCam = null, portrait = false, camX = 0;
const _look = { x: 0, y: 0, z: 0 };
let meshes = [], catRoot = null, skinId = 'basic', skinP = null;   // meshes: 고양이(스킨)의 모든 메시, mesh: 몸(눈 찾기·체형)
const layers = { body: {}, tail: {} };
let cur = { body: null, tail: null }, curName = 'idle', tailMode = null;
let bodyCur = 0, bodyTarget = 0;
const lids = [];
let lidsClosed = false, blinkT = 2, blinkPhase = -1;
let lookMode = null, lookPoint = null, lookTimer = 0;
const lookCur = { yaw: 0, pitch: 0 };

/* ---------- 실행 상태 ---------- */
let runId = 0, auto = true, motion = null, curSpot = 'center', ballKick = 0, stepFx = {};
const timers = [];
let fps = 0, fpsN = 0, fpsT = 0, slowN = 0, slowT = 0, slowChecked = false, lastRect = null, rectT = 0;

/* =========================================================
   창구 함수
   ========================================================= */
function check() {
  if (failReason) return { ok: false, reason: failReason };
  if (checked) return checked;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    checked = gl ? { ok: true } : { ok: false, reason: 'no-webgl2' };
    if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
  } catch (e) { checked = { ok: false, reason: 'no-webgl2' }; }
  return checked;
}

let loadP = null, buildP = null;
/* 동물 스킨 3D: 헬냥이와 같은 뼈대·동작의 다른 모델. tex는 재질 이름 → 텍스처, body는 몸 재질(눈 찾기·체형) */
const SKIN3D = {
  turtle: { glb: 'assets/3d/skins/turtle.glb', body: 'turtle_clay',
    tex: { turtle_clay: 'assets/3d/skins/turtle-turtle_clay.webp', shell_clay: 'assets/3d/skins/turtle-shell_clay.webp' } },
};
const SKIN_VER = 1;                                    // 스킨 모델·텍스처를 다시 만들면 올려요
function loadAll() {
  if (!loadP) loadP = import('./lib/three-lite.js').then(m => { T = m; });
  return loadP;
}
/* 모델 하나 불러오기: basic = 헬냥이(cat.glb + 털 텍스처), 그 밖 = SKIN3D */
async function loadModel(id) {
  await loadAll();
  const gl = new T.GLTFLoader(), tl = new T.TextureLoader();
  if (!SKIN3D[id]) {
    const [gltf, tex] = await Promise.all([
      gl.loadAsync(url(`assets/3d/cat.glb?v=${MODEL_VER}`)),
      tl.loadAsync(url(`assets/3d/cat-basic.webp?v=${MODEL_VER}`)),
    ]);
    return { id: 'basic', gltf, tex: { '*': tex }, body: '*' };
  }
  const sk = SKIN3D[id], names = Object.keys(sk.tex);
  const [gltf, ...texs] = await Promise.all([gl.loadAsync(url(`${sk.glb}?v=${SKIN_VER}`)), ...names.map(n => tl.loadAsync(url(`${sk.tex[n]}?v=${SKIN_VER}`)))]);
  const tex = {}; names.forEach((n, i) => { tex[n] = texs[i]; });
  return { id, gltf, tex, body: sk.body };
}

async function mount(el, s) {
  if (st === 'failed') throw new Error(failReason || 'failed');
  const c = check();
  if (!c.ok) { fail(c.reason); throw new Error(c.reason); }
  container = el;
  if (!renderer) {
    st = 'loading';
    if (!buildP) buildP = build(s && s.cat && hasSkin(s.cat.skin) ? s.cat.skin : 'basic');                     // 불러오는 동안 다시 그려도 한 번만 만들어요
    try { await buildP; } catch (e) { buildP = null; fail('load-failed'); throw e; }
    if (container !== el) return;                       // 기다리는 동안 다른 칸으로 바뀜
  }
  if (renderer.domElement.parentNode !== el) el.appendChild(renderer.domElement);
  watch(el);
  const fresh = el !== lastEl;
  lastEl = el;
  mounted = true;
  resize();                                             // 물건 자리를 화면 %로 잡으니 카메라 비율을 먼저 맞춰요
  applySpec(s, fresh);
  if (!raf) { clock.getDelta(); raf = requestAnimationFrame(frame); }
  if (st !== 'ready') { renderer.render(scene, camera); st = 'ready'; emit('ready'); }
}
function update(s) { if (renderer && mounted) applySpec(s, false); }
function unmount() {
  mounted = false;
  runId++;
  if (motion) motion.resolve(false);
  motion = null;
  timers.splice(0).forEach(t => t.resolve());          // 기다리던 행동은 alive() 검사에서 멈춰요
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  if (io) { io.disconnect(); io = null; }
  if (ro) { ro.disconnect(); ro = null; }
  if (renderer && renderer.domElement.parentNode) renderer.domElement.remove();
  container = null; lastEl = null;
}
function dispose() {
  unmount();
  if (scene) scene.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); });
  });
  if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
  renderer = scene = camera = rig = mesh = mixer = catRoot = null;
  meshes = []; skinId = 'basic'; skinP = null;
  bones = {}; layers.body = {}; layers.tail = {}; lids.length = 0; furniture = {}; mats = {};
  recs = []; modelCache = {}; texCache = {}; lastRects = '';
  loadP = null; buildP = null; T = null;
  if (st !== 'failed') st = 'idle';
}
function fail(reason) {
  failReason = reason;
  st = 'failed';
  emit('fallback', { reason });
}

/* 동작 재생. 없는 동작이면 idle (콘솔에 한 번) */
const warned = new Set();
function play(name, opt = {}) {
  if (!mixer) return Promise.resolve();
  if (!layers.body[name]) { if (!warned.has(name)) { warned.add(name); console.info('3D 동작 없음:', name); } name = 'idle'; }
  const fade = opt.fade != null ? opt.fade : (name === 'eat' || name === 'sleep' || curName === 'eat' || curName === 'sleep' || name === 'sit' || curName === 'sit' || name === 'beg' || curName === 'beg') ? 0.45 : 0.25;
  const once = opt.loop === false || (opt.loop == null && INFO.loops && INFO.loops[name] === false);
  curName = name;
  const a = fadeTo('body', name, fade, once, opt.speed || 1);
  fadeTo('tail', tailMode === 'happy' ? 'tail_happy' : (layers.tail[name] ? name : 'idle'), fade, once && tailMode !== 'happy', opt.speed || 1);
  if (!once || !a) return Promise.resolve();
  return wait(a._clip.duration / (opt.speed || 1) - 0.05);
}
function fadeTo(layer, name, dur, once, speed) {
  const next = layers[layer][name];
  if (!next) return null;
  if (next === cur[layer] && !once) { next.timeScale = speed; return next; }
  next.reset().setEffectiveWeight(1).setEffectiveTimeScale(speed);
  next.setLoop(once ? T.LoopOnce : T.LoopRepeat, Infinity);
  next.clampWhenFinished = !!once;
  next.fadeIn(dur).play();
  const prev = cur[layer];
  // 걷기 ↔ 뛰기처럼 박자가 다른 반복 동작은 발 위치(주기 비율)를 이어 받아요
  if (prev && prev !== next && GAIT[name] && GAIT[prev._clip.name.split(':')[0]]) next.time = (prev.time / prev._clip.duration) * next._clip.duration;
  if (prev && prev !== next) prev.fadeOut(dur);
  cur[layer] = next;
  return next;
}

/* 자리(이름 또는 {x, z})로 걸어가요. 도착하면 true, 다른 일로 끊기면 false */
function moveTo(target, opt = {}) {
  if (!rig) return Promise.resolve(false);
  const p = typeof target === 'string' ? spotPos(target) : target;
  if (!p) return Promise.resolve(false);
  if (typeof target === 'string') curSpot = target;
  const pts = findPath({ x: rig.position.x, z: rig.position.z }, clampWalk(p));
  return new Promise(resolve => {
    if (motion) motion.resolve(false);
    motion = { pts, run: !!opt.run, resolve, phase: 'turn' };
  });
}
/* 생활 행동 하나 실행 (자리로 가기 + 동작 묶음). 하던 행동은 멈춰요 */
function act(id) { const my = ++runId; return runAct(id, my).then(() => { if (my === runId && auto) lifeLoop(false); }); }
/* 돌봄 반응 (care.js careReact의 kind: eat · pet · purr · play · flinch) */
function react(kind) {
  const id = { eat: 'feed', snack: 'feed', pet: 'pet', purr: 'purr', play: 'play', flinch: 'flinch' }[kind];
  if (!id || !rig || !rig.visible) return Promise.resolve();
  const my = ++runId;
  if (motion) { motion.resolve(false); motion = null; }   // 걸어가던 중이면 멈추고 바로 반응해요
  reactRun = my;
  return runAct(id, my).then(() => { if (reactRun === my) reactRun = 0; if (my === runId) (auto ? lifeLoop(false) : comeHere()); });
}
let reactRun = 0;                                      // 돌봄 반응 중(runId). 그동안 setAuto는 값만 바꾸고, 반응이 끝나면 이어서 해요
/* 혼자 돌아다니기 켜기·끄기. 끄면 가운데로 와서 사용자를 봐요(돌봄 버튼이 열렸을 때) */
function setAuto(on) {
  if (auto === !!on) return;
  auto = !!on;
  if (!rig || !rig.visible) return;
  if (reactRun && reactRun === runId) return;          // 돌봄 반응을 먼저 끝까지 보여 줘요(버튼을 고르면 메뉴가 닫히면서 켜져요)
  if (auto) lifeLoop(false); else comeHere();
}
function comeHere() { const my = ++runId; runAct('come', my); }
function setBody(v) { bodyTarget = Math.max(-1, Math.min(1, Number(v) || 0)); }
const hasSkin = id => id === 'basic' || !!SKIN3D[id];
/* 스킨 바꾸기: 모델을 불러와 같은 자리에서 바꿔 끼워요(뼈대·동작이 같아서 하던 동작을 이어 해요). 없는 스킨이면 false */
function setSkin(id) {
  if (!hasSkin(id)) return Promise.resolve(false);
  if (!rig || id === skinId) return Promise.resolve(true);
  const want = id;
  skinP = loadModel(id).then(m => {
    if (!rig || want !== m.id || skinP !== p) return rig ? want === skinId : false;   // 기다리는 동안 또 바뀜·정리됨
    buildCat(m); return true;
  }).catch(e => { console.info('3D 스킨을 불러오지 못했어요:', id, e && e.message); return false; });
  const p = skinP;
  return p;
}
function look(target) { lookMode = target || null; }
function catRect() { return lastRect; }
function on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); }
function off(ev, fn) { handlers[ev] = (handlers[ev] || []).filter(f => f !== fn); }
function stats() {
  const r = renderer && renderer.info.render;
  return { fps, tris: r ? r.triangles : 0, calls: r ? r.calls : 0, texMB: renderer ? +(renderer.info.memory.textures * 0.25).toFixed(1) : 0, act: curName, spot: curSpot, energy: mem ? Math.round(mem.energy) : null };
}

/* =========================================================
   장면 만들기
   ========================================================= */
async function build(skin) {
  let model;
  try { model = await loadModel(skin); } catch (e) { if (skin === 'basic') throw e; console.info('3D 스킨 대신 헬냥이로:', skin); model = await loadModel('basic'); }
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const cv = renderer.domElement;
  cv.className = 'r3d-canvas';
  cv.setAttribute('aria-hidden', 'true');
  // 지금 쓰는 캔버스가 끊길 때만 실패예요. 일부러 끈 것(dispose → forceContextLoss, 알림은 나중에 와요)은 아니에요
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (renderer && e.target === renderer.domElement) fail('context-lost'); });
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(CAM.fov, 4 / 2.7, 0.05, 30);
  camera.position.set(...CAM.pos);
  camera.lookAt(new T.Vector3(...CAM.target));
  refCam = new T.PerspectiveCamera(CAM.fov, 4 / 2.7, 0.05, 30);
  refCam.position.set(...CAM.pos);
  refCam.lookAt(new T.Vector3(...CAM.target));
  refCam.updateMatrixWorld(); refCam.updateProjectionMatrix();

  hemi = new T.HemisphereLight(0xFFF8F0, 0xE9C9A9, 1.5);
  key = new T.DirectionalLight(0xFFF1E0, 2.0);
  key.position.set(1.2, 2.6, 2.0); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.bias = -0.0005;
  Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
  rim = new T.DirectionalLight(0xFFE2C8, 0.9); rim.position.set(-1.5, 1.6, -2);
  scene.add(hemi, key, rim);

  buildRoom();
  buildCat(model);
}

const clay = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function box(w, h, d, mat, x, y, z) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.receiveShadow = true; return m; }

function buildRoom() {
  roomGroup = new T.Group(); scene.add(roomGroup);
  itemGroup = new T.Group(); scene.add(itemGroup);
  mats.wall = clay(0xFFF0E0, { roughness: 0.95 });
  mats.side = clay(0xFFF0E0, { roughness: 0.95 });
  mats.floor = clay(0xF3D8BA, { roughness: 0.9 });
  mats.frame = clay(0xEBD3BA);
  const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0;
  roomGroup.add(box(W + 2, 0.1, D + 2.6, mats.floor, 0, -0.05, (ROOM.z0 + ROOM.z1) / 2 + 1.1)); // 세로 화면 아래까지 바닥
  roomGroup.add(box(W + 2.4, WALL_H, 0.08, mats.wall, 0, WALL_H / 2, ROOM.z0 - 0.04));
  roomGroup.add(box(0.08, WALL_H, D + 0.6, mats.side, ROOM.x0 - 0.04, WALL_H / 2, (ROOM.z0 + ROOM.z1) / 2 - 0.3));
  roomGroup.add(box(0.08, WALL_H, D + 0.6, mats.side, ROOM.x1 + 0.04, WALL_H / 2, (ROOM.z0 + ROOM.z1) / 2 - 0.3));
  // 걸레받이 (바닥과 벽 사이 선)
  mats.edge = clay(0xE9C9A6);
  roomGroup.add(box(W + 2.4, 0.06, 0.03, mats.edge, 0, 0.03, ROOM.z0 + 0.015));
  // 창문 (뒷벽 오른쪽): 하늘 판 + 창틀 + 십자 + 창턱 + 아래 선반
  const wx = 0.85, wy = 1.15, ww = 0.62, wh = 0.52, z = ROOM.z0 + 0.005;
  skyTex = canvasTex(64, 128, () => {});
  sky = new T.Mesh(new T.PlaneGeometry(ww, wh), new T.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
  sky.position.set(wx, wy, z + 0.002); roomGroup.add(sky);
  const fr = mats.frame, t = 0.045;
  roomGroup.add(box(ww + t * 2, t, 0.05, fr, wx, wy + wh / 2 + t / 2, z + 0.02), box(ww + t * 2, t, 0.05, fr, wx, wy - wh / 2 - t / 2, z + 0.02),
    box(t, wh, 0.05, fr, wx - ww / 2 - t / 2, wy, z + 0.02), box(t, wh, 0.05, fr, wx + ww / 2 + t / 2, wy, z + 0.02),
    box(0.025, wh, 0.03, fr, wx, wy, z + 0.02), box(ww, 0.025, 0.03, fr, wx, wy, z + 0.02));
  roomGroup.add(box(ww + 0.16, 0.035, 0.12, fr, wx, wy - wh / 2 - t - 0.015, z + 0.06));      // 창턱 (화분 자리)
  mats.shelf = clay(0xC9946A);
  roomGroup.add(box(0.66, 0.035, 0.16, mats.shelf, wx, 0.62, z + 0.08));                      // 선반 (장난감 쥐 자리)

  // 기본 가구 (상점 물건 아님): 밥상 + 밥그릇, 물그릇, 방석, 운동 매트
  const TABLE_H = INFO.tableH || 0.16;
  const tbl = new T.Group();
  const top = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.03, 40), clay(0xE8B59A)); top.position.y = TABLE_H - 0.015;
  const leg = new T.Mesh(new T.CylinderGeometry(0.05, 0.08, TABLE_H - 0.03, 24), clay(0xD9A184)); leg.position.y = (TABLE_H - 0.03) / 2;
  tbl.add(top, leg, makeBowl(0x9FC7E8, TABLE_H));
  food = new T.Group();
  const kib = clay(0xA86A3E);
  const mound = new T.Mesh(new T.SphereGeometry(0.095, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), clay(0xC98B5A, { roughness: 0.95 }));
  mound.scale.y = 0.35; mound.position.y = TABLE_H + 0.03; food.add(mound);
  for (let i = 0; i < 12; i++) {
    const k = new T.Mesh(new T.SphereGeometry(0.014, 8, 6), kib), a = i * 2.4, r = 0.02 + (i % 4) * 0.018;
    k.position.set(Math.cos(a) * r, TABLE_H + 0.055, Math.sin(a) * r); food.add(k);
  }
  tbl.add(food);
  tbl.position.set(TABLE.x, 0, TABLE.z); roomGroup.add(tbl);
  furniture.table = tbl;
  const water = new T.Group(); water.add(makeBowl(0xB9DDF2, 0));
  const wv = new T.Mesh(new T.CylinderGeometry(0.098, 0.098, 0.01, 32), new T.MeshStandardMaterial({ color: 0x8FD3F7, roughness: 0.1, metalness: 0.1 })); wv.position.y = 0.045; water.add(wv);
  water.position.set(WATER.x, 0, WATER.z); roomGroup.add(water);
  // 방석: 납작한 원판 + 도톰한 테두리
  const bed = new T.Group();
  const cush = new T.Mesh(new T.CylinderGeometry(0.4, 0.42, 0.06, 40), clay(0xF4A6B5)); cush.position.y = 0.03;
  const rimT = new T.Mesh(new T.TorusGeometry(0.38, 0.07, 14, 40), clay(0xF08DA1)); rimT.rotation.x = Math.PI / 2; rimT.position.y = 0.07; rimT.scale.z = 0.8;
  bed.add(cush, rimT); bed.position.set(BED.x, 0, BED.z); roomGroup.add(bed);
  furniture.bed = bed;
  // 운동 매트
  const mat = new T.Mesh(new T.BoxGeometry(1.0, 0.012, 0.42), clay(0x8FD1B5)); mat.position.set(MAT.x, 0.006, MAT.z); mat.receiveShadow = true; roomGroup.add(mat);
  roomGroup.traverse(o => { if (o.isMesh) { o.receiveShadow = true; } });
}
function makeBowl(color, y) {
  const prof = [[0, 0], [0.085, 0], [0.11, 0.015], [0.125, 0.06], [0.12, 0.07], [0.105, 0.065], [0.095, 0.02], [0, 0.02]].map(([x, yy]) => new T.Vector2(x, yy));
  const b = new T.Mesh(new T.LatheGeometry(prof, 32), clay(color)); b.position.y = y; return b;
}
function makeBall() {
  const g = new T.Group();
  g.add(new T.Mesh(new T.SphereGeometry(0.06, 24, 16), clay(0xF27A8C)));
  for (let i = 0; i < 4; i++) {
    const t = new T.Mesh(new T.TorusGeometry(0.06, 0.005, 6, 32), clay(0xE0566E));
    t.rotation.set(i * 0.8, i * 1.3, 0); g.add(t);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function buildCat({ id, gltf, tex, body }) {
  if (!rig) { rig = new T.Group(); scene.add(rig); }
  if (catRoot) {                                       // 스킨 바꾸기: 앞 모델·동작·눈꺼풀 정리
    if (mixer) { mixer.stopAllAction(); mixer.uncacheRoot(catRoot); }
    rig.remove(catRoot);
    catRoot.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); });
    });
  }
  bones = {}; layers.body = {}; layers.tail = {}; cur = { body: null, tail: null }; lids.length = 0; meshes = []; mesh = null; INFO = {};
  const root = gltf.scene; rig.add(root); catRoot = root; skinId = id;
  root.traverse(o => {
    if (o.isSkinnedMesh) meshes.push(o);
    if (o.isBone) bones[o.name] = o;
    if (o.userData && o.userData.twinfit) { try { INFO = JSON.parse(o.userData.twinfit); } catch (e) { /* 무시 */ } }
  });
  GAIT = INFO.gait || { walk: { speed: 0.3086, sec: 0.5833, D: 0.5 }, run: { speed: 0.9, sec: 0.4167, D: 0.32 } };
  for (const m of meshes) {
    const name = m.material && m.material.name, t = tex['*'] || tex[name];
    if (t) {
      t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      const old = m.material;
      m.material = new T.MeshPhysicalMaterial({ map: t, roughness: 0.82, sheen: 0.9, sheenRoughness: 0.55, sheenColor: new T.Color(0xFFE6D0) });
      m.material.name = name || ''; if (old) old.dispose();
    } else if (m.material && !m.material.transparent) m.material.roughness = Math.max(m.material.roughness, 0.45);   // 단색 부품(수경 끈 …)은 glb 색 그대로
    m.castShadow = !(m.material && m.material.transparent); m.frustumCulled = false;
    if (!mesh && (body === '*' || name === body)) mesh = m;
  }
  if (!mesh) mesh = meshes[0];
  mixer = new T.AnimationMixer(root);
  const isTail = t => /^tail\d/.test(t.name.split('.')[0]);
  for (const c of gltf.animations) {
    const bodyT = c.tracks.filter(t => !isTail(t)), tail = c.tracks.filter(isTail);
    if (bodyT.length) layers.body[c.name] = mixer.clipAction(new T.AnimationClip(c.name + ':body', c.duration, bodyT));
    if (tail.length) layers.tail[c.name] = mixer.clipAction(new T.AnimationClip(c.name + ':tail', c.duration, tail));
  }
  const bt = tex['*'] || tex[body];
  if (bt) setupEyelids(bt.image);
  const keep = curName;
  play(layers.body[keep] ? keep : 'idle');
  updateBody(0);
}

/* ---------- 눈꺼풀: 털색 타원을 눈 위에 붙여 깜빡일 때만 펼쳐요 (web/tests/3d-motion.html에서 옮김) ---------- */
function lidTexture(fur) {
  return canvasTex(128, 128, g => {
    const rg = g.createRadialGradient(64, 64, 20, 64, 64, 64);
    rg.addColorStop(0, fur); rg.addColorStop(0.7, fur); rg.addColorStop(1, fur.replace('rgb(', 'rgba(').replace(')', ',0)'));
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#4a2c1c'; g.lineWidth = 10; g.lineCap = 'round';
    g.beginPath(); g.arc(64, 40, 42, Math.PI * 0.22, Math.PI * 0.78); g.stroke();
  });
}
function findEyes(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const px = uv => g.getImageData(Math.floor((uv.x % 1) * (img.width - 1)), Math.floor((uv.y % 1) * (img.height - 1)), 1, 1).data;
  const rc = new T.Raycaster();
  const cast = (x, y) => { rc.set(new T.Vector3(x, y, 1), new T.Vector3(0, 0, -1)); return rc.intersectObject(mesh)[0]; };
  const CX = -0.02, sides = { L: [], R: [] };
  for (let y = 0.70; y <= 0.84; y += 0.006) for (let x = CX - 0.17; x <= CX + 0.17; x += 0.006) {
    if (Math.abs(x - CX) < 0.025) continue;
    const h = cast(x, y); if (!h || !h.uv) continue;
    const d = px(h.uv);
    if ((d[0] + d[1] + d[2]) / 3 < 60) sides[x > CX ? 'L' : 'R'].push(h);
  }
  return Object.values(sides).filter(hs => hs.length > 3).map(hs0 => {
    const med = k => hs0.map(h => h.point[k]).sort((a, b) => a - b)[hs0.length >> 1];
    const mx = med('x'), my = med('y');
    const hs = hs0.filter(h => Math.hypot(h.point.x - mx, h.point.y - my) < 0.03);
    const p = new T.Vector3(), n = new T.Vector3(), lo = new T.Vector3(9, 9, 9), hi = new T.Vector3(-9, -9, -9);
    for (const h of hs) { p.add(h.point); n.add(h.face.normal); lo.min(h.point); hi.max(h.point); }
    p.divideScalar(hs.length); n.normalize();
    const side = cast(p.x + Math.sign(p.x - CX) * ((hi.x - lo.x) / 2 + 0.02), p.y); const f = side && side.uv ? px(side.uv) : [242, 167, 102];
    return { p, n, w: (hi.x - lo.x) * 1.35 + 0.012, h: (hi.y - lo.y) * 1.35 + 0.012, fur: `rgb(${f[0]},${f[1]},${f[2]})` };
  });
}
function setupEyelids(img) {
  scene.updateMatrixWorld(true);
  const head = bones.head;
  let eyes = [];
  try { eyes = findEyes(img); } catch (e) { console.info('3D 눈 찾기 실패', e); }
  for (const e of eyes) {
    const m = new T.Mesh(new T.PlaneGeometry(e.w, e.h),
      new T.MeshStandardMaterial({ map: lidTexture(e.fur), transparent: true, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    head.add(m);
    m.position.copy(head.worldToLocal(e.p.clone().addScaledVector(e.n, 0.004)));
    const face = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), e.n);
    const hq = new T.Quaternion(); head.getWorldQuaternion(hq);
    m.quaternion.copy(hq.invert()).multiply(face);
    const ws = new T.Vector3(); head.getWorldScale(ws); m.scale.setScalar(1 / ws.x);
    m.userData.s = 1 / ws.x; m.visible = false; lids.push(m);
  }
}

/* =========================================================
   설명서 → 장면 (테마·아이템·날씨·체형·생활)
   ========================================================= */
function applySpec(s, fresh) {
  const old = spec;
  spec = s;
  life = s.life || {};
  if (!mem || fresh) mem = window.CatLife ? window.CatLife.newMem(life) : { recent: [], last: {}, energy: 60, t: 0 };
  if (!old || old.theme !== s.theme || fresh) applyTheme();
  if (!old || fresh || JSON.stringify(old.items) !== JSON.stringify(s.items)) applyItems(s.items || []);
  if (!old || fresh || JSON.stringify(old.weather) !== JSON.stringify(s.weather) || old.theme !== s.theme) applyWeather(s.weather);
  setBody(s.cat.body);
  if (s.cat.skin && hasSkin(s.cat.skin) && s.cat.skin !== skinId) setSkin(s.cat.skin);
  if (fresh) bodyCur = bodyTarget;
  food.visible = life.full == null || life.full >= 30;
  const present = s.cat.present !== false;
  if (!present) { rig.visible = false; runId++; motion = null; return; }
  if (!rig.visible || fresh) { rig.visible = true; startLife(); }
}
function startLife() {
  const L = window.CatLife;
  const first = L ? L.opening(life) : null;
  const a = first && L.ACTS[first];
  // 첫 장면 자리에서 시작해요. 걸어오는 장면(첫 인사 2~4단계·귀가)은 다른 데서 출발해요
  let start = 'center';
  if (a) start = a.from || (a.spot === 'here' || /^greet[234]$|^back$/.test(first) ? (first === 'back' ? 'door' : 'center') : a.spot);
  else start = ['center', 'mat', 'window', 'friend'][Math.floor(Math.random() * 4)];
  const p = spotPos(start);
  rig.position.set(p.x, 0, p.z);
  curSpot = start;
  rig.rotation.y = a && a.face === 'camera' ? faceCamYaw() : p.face != null ? p.face : 0;
  if (a && a.steps[0]) { stepFx = a.steps[0]; play(a.steps[0].play, { fade: 0 }); }
  const my = ++runId;
  if (first) runAct(first, my).then(() => { if (my === runId) (auto ? lifeLoop(false) : comeHere()); });
  else if (auto) lifeLoop(false);
  else comeHere();
}

/* 테마 색은 CSS 변수(.room.bg-*)에서 읽어요 → 2D 방과 같은 색, 테마를 새로 만들 때 CSS만 고치면 돼요 */
function cssColors(str) { return (String(str).match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) || []); }
function applyTheme() {
  const room = container && container.closest('.room');
  const cs = room ? getComputedStyle(room) : null;
  const get = (k, d) => { const c = cs ? cssColors(cs.getPropertyValue(k)) : []; return c.length ? c : [d]; };
  const wall = get('--wall', '#FFF0E0'), floor = get('--floor', '#F3D8BA'), floor2 = get('--floor2', '#EFD1B0'), edge = get('--floor-edge', '#E9C9A6'), dots = get('--dots', 'rgba(226,101,44,.1)'), frame = get('--frame', '#EBD3BA');
  const wallTex = canvasTex(128, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, wall[0]); gr.addColorStop(1, wall[wall.length - 1]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = dots[0];
    for (let y = 8; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); }
  });
  wallTex.wrapS = wallTex.wrapT = T.RepeatWrapping; wallTex.repeat.set(6, 2);
  setMap(mats.wall, wallTex);
  const sideTex = wallTex.clone(); sideTex.repeat.set(2.5, 2); sideTex.needsUpdate = true;
  setMap(mats.side, sideTex);
  const floorTex = canvasTex(256, 16, (g, w, h) => {
    g.fillStyle = floor[0]; g.fillRect(0, 0, w, h);
    g.fillStyle = floor2[0]; for (let x = 0; x < w; x += 64) g.fillRect(x + 54, 0, 10, h);
  });
  floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping; floorTex.repeat.set(5, 1);
  setMap(mats.floor, floorTex);
  mats.edge.color.set(edge[0]); mats.frame.color.set(frame[0]);
  scene.background = new T.Color(wall[0]);
  const dark = luminance(new T.Color(wall[0])) < 0.25;   // 밤하늘·등불 테마
  hemi.intensity = dark ? 1.1 : 1.5;
}
function setMap(m, t) { if (m.map) m.map.dispose(); m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }
const luminance = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/* 창밖 하늘 (docs/3D_앱연결_기획.md 2-5). 날씨를 끈 사람·친구 방은 테마 하늘(--sky) */
let skyAnim = null;
function applyWeather(w) {
  const room = container && container.closest('.room');
  const themeSky = room ? cssColors(getComputedStyle(room).getPropertyValue('--sky')) : [];
  const SK = {
    clear: ['#7CC8F8', '#DDF3FF'], cloudy: ['#AEB9C6', '#E3E8EE'], rain: ['#8592A1', '#C3CBD4'], snow: ['#BFCDE0', '#EEF3FA'],
    dusk: ['#FF8F6B', '#FFD8A8'], night: ['#151B46', '#38407A'],
  };
  const pal = !w ? (themeSky.length >= 2 ? themeSky : SK.clear) : w.tod === 'night' ? SK.night : w.tod === 'dusk' ? SK.dusk : SK[w.kind] || SK.clear;
  const kind = w ? w.kind : null, night = w && w.tod === 'night';
  const tex = canvasTex(64, 128, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, pal[0]); gr.addColorStop(1, pal[pal.length - 1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (night) { g.fillStyle = '#fff'; for (let i = 0; i < 18; i++) g.fillRect((i * 37) % W, (i * 53) % (H * 0.7), 1.5, 1.5); }
    if (kind === 'cloudy' || kind === 'clear') {
      g.fillStyle = 'rgba(255,255,255,.85)';
      for (const [x, y, r] of kind === 'clear' ? [[18, 30, 9]] : [[14, 26, 10], [44, 50, 12], [20, 80, 9]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.arc(x + r, y + 2, r * 0.8, 0, 7); g.arc(x - r, y + 3, r * 0.7, 0, 7); g.fill(); }
    }
    if (w && w.dust) { g.fillStyle = 'rgba(205,190,150,.4)'; g.fillRect(0, 0, W, H); }
  });
  setMap(sky.material, tex);
  // 비·눈: 창 안에만 내리는 작은 줄·점 (텍스처를 아래로 흘려요)
  if (skyAnim) { sky.remove(skyAnim); skyAnim.material.map.dispose(); skyAnim.material.dispose(); skyAnim.geometry.dispose(); skyAnim = null; }
  if (kind === 'rain' || kind === 'snow') {
    const ft = canvasTex(64, 64, g => {
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.fillStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) {
        const x = (i * 23) % 64, y = (i * 41) % 64;
        if (kind === 'rain') { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y + 7); g.stroke(); }
        else { g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
      }
    });
    ft.wrapS = ft.wrapT = T.RepeatWrapping; ft.repeat.set(2, 2);
    skyAnim = new T.Mesh(sky.geometry.clone(), new T.MeshBasicMaterial({ map: ft, transparent: true, toneMapped: false, depthWrite: false }));
    skyAnim.position.z = 0.001; skyAnim.userData.speed = kind === 'rain' ? 1.6 : 0.25;
    sky.add(skyAnim);
  }
  // 방 안 빛: 밤은 어둡고 따뜻하게, 노을은 주황 (테마가 어두우면 applyTheme가 이미 낮춰요)
  key.color.set(w && w.tod === 'dusk' ? 0xFFC490 : 0xFFF1E0);
  key.intensity = night ? 0.9 : kind === 'rain' || kind === 'cloudy' ? 1.6 : 2.0;
  hemi.color.set(night ? 0xFFE1C0 : 0xFFF8F0);
}

/* =========================================================
   방 물건 (가구 + 치장, 71번 보관함에서 방에 놓인 것 하나하나)
   - 가구: 털실 공은 3D 공, 나머지는 지금 그림을 판자로(2-4절 최소판)
   - 치장(보상 소품·탑 배지·트로피·안내서·모빌·기념품): AI 3D 모델 assets/3d/decor/<m>.glb
     (TRELLIS는 텍스처 <m>.webp, TripoSR는 점 색이라 텍스처 없음. scripts/3d/make_decor.sh)
     불러오는 동안·실패하면 이모지 판자. 같은 모델은 한 번만 받아 여러 개에 나눠 써요.
   - 자리: 꾸미기 저장값(2D 방 %) → 기준점(화면 %) → 카메라 광선이 닿는 바닥·선반·창턱·벽(레이캐스트).
     2D 방에서 보이던 자리 그대로 3D에서도 보여요. 꾸미는 중엔 moveItem으로 하나만 옮기고, 손잡이 자리(itemrects)를 알려요.
   ========================================================= */
const DECOR_VER = 2;                                   // 치장 모델·텍스처를 다시 만들면 올려요(서비스 워커가 저장본을 먼저 줘서)
const SHELF = { x0: 0.52, x1: 1.18, y: 0.6375, z: ROOM.z0 + 0.08 };      // buildRoom 선반 윗면
const SILL = { x0: 0.46, x1: 1.24, y: 0.8475, z: ROOM.z0 + 0.06 };       // 창턱 윗면
const WIN = { x0: 0.5, x1: 1.2, y0: 0.85, y1: 1.45 };                    // 창문(벽에 걸 수 없는 곳)
const MOBILE = { z: -0.3, top: 1.78, x0: -1.1, x1: 1.1 };                // 모빌: 천장(화면 밖)에서 줄로 내려와요
let recs = [], modelCache = {}, texCache = {}, rectsT = 0, lastRects = '';
const ITEM_H = { 'floor-left': 0.3, 'floor-right': 0.3, shelf: 0.2, sill: 0.24, wall: 0.24, wall2: 0.3 };

function disposeRec(r) {
  itemGroup.remove(r.obj);
  r.obj.traverse(x => {
    if (x.userData.ownMat) x.material.dispose();
    if (x.userData.shared) return;                         // 모델 조각은 다른 물건과 나눠 써요(dispose()에서 한꺼번에)
    if (x.geometry) x.geometry.dispose();
    if (x.material) x.material.dispose();                  // 판자 텍스처는 texCache가 들고 있어요
  });
}
function applyItems(items) {
  const old = new Map(recs.map(r => [r.it.i + '|' + r.it.k, r]));
  const next = [];
  for (const it of items) {
    const key = it.i + '|' + it.k;
    let r = old.get(key);
    if (r && r.it.kind === it.kind) { old.delete(key); r.it = it; }
    else r = makeRec(it);
    next.push(r);
  }
  old.forEach(disposeRec);
  recs = next;
  ballObj = (recs.find(r => r.it.id === 'ball') || {}).obj || null;
  recs.forEach(placeRec);
  SPOTS.ball = ballObj ? ballSpot(ballObj.userData.home) : { x: 0, z: 0.1 };   // 공이 없으면 가운데서 혼자 놀아요
  rectsT = 0;
}
const ballSpot = p => (p.z - 0.32 >= WALK.z0 ? { x: p.x, z: p.z - 0.32 } : { x: p.x + (p.x < 0 ? 0.3 : -0.3), z: p.z });   // 공 뒤가 벽이면 옆에서
function makeRec(it) {
  const r = { it, obj: new T.Group(), body: null, size: null, bracket: null };
  itemGroup.add(r.obj);
  if (it.kind === 'item') {
    if (it.id === 'ball') { r.body = makeBall(); r.obj.add(r.body); }
    else if (it.img) {
      const h = ITEM_H[it.slot] || 0.25;
      const m = new T.Mesh(new T.PlaneGeometry(h, h), new T.MeshStandardMaterial({ transparent: true, alphaTest: 0.4, roughness: 0.9, side: T.DoubleSide }));
      boardTex(it.img).then(t => { m.material.map = t; m.material.needsUpdate = true; });
      m.castShadow = it.slot.startsWith('floor');
      m.position.y = h / 2;
      r.body = m; r.obj.add(m);
      r.size = { w: h, h, d: 0.01 };
    }
    return r;
  }
  // 치장: 먼저 이모지 판자, 모델이 오면 바꿔요
  const md = it.model || { s: 0.2, mount: 'stand' };
  r.body = emojiBoard(it.emoji, md.s);
  r.obj.add(r.body);
  r.size = { w: md.s, h: md.s, d: 0.01 };
  if (it.model) loadDecor(it.model.m).then(src => {
    if (!r.obj.parent) return;                             // 기다리는 동안 방에서 빠짐
    r.obj.remove(r.body); r.body.geometry.dispose(); r.body.material.dispose();
    r.body = md.mount === 'ceil' ? makeMobile(src, md.s) : decorMesh(src, md.s, it.hard);
    r.obj.add(r.body);
    const b = new T.Box3().setFromObject(md.mount === 'ceil' ? src.scene : r.body);
    r.size = md.mount === 'ceil' ? { w: md.s, h: md.s, d: md.s } : { w: b.max.x - b.min.x, h: b.max.y - b.min.y, d: b.max.z - b.min.z };
    placeRec(r);
    rectsT = 0;
  }).catch(e => console.info('3D 치장 모델 실패(그림 판자로):', it.model.m, e && e.message));
  return r;
}
function boardTex(src) {
  if (!texCache[src]) texCache[src] = new T.TextureLoader().loadAsync(src).then(t => { t.colorSpace = T.SRGBColorSpace; return t; });
  return texCache[src];
}
function emojiBoard(emoji, s) {
  const key = 'emoji:' + emoji;
  if (!texCache[key]) texCache[key] = Promise.resolve(canvasTex(128, 128, g => {
    g.font = '104px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(emoji, 64, 70);
  }));
  const m = new T.Mesh(new T.PlaneGeometry(s, s), new T.MeshStandardMaterial({ transparent: true, alphaTest: 0.3, roughness: 0.9, side: T.DoubleSide }));
  texCache[key].then(t => { m.material.map = t; m.material.needsUpdate = true; });
  m.position.y = s / 2;
  return m;
}
/* 치장 모델 받기: 모양(glb) + 텍스처(webp, glb 밖). 모델은 가장 긴 변 1, 원점은 바닥 가운데 (scripts/3d/build_decor.py) */
function loadDecor(m) {
  if (!modelCache[m]) {
    const base = `assets/3d/decor/${m}`;
    // 모양 먼저 받고, 점 색(TripoSR 모델)이 없을 때만 텍스처를 받아요
    modelCache[m] = new T.GLTFLoader().loadAsync(url(`${base}.glb?v=${DECOR_VER}`)).then(async gltf => {
      let colors = false;
      gltf.scene.traverse(o => { if (o.isMesh && o.geometry.attributes.color) colors = true; });
      const tex = colors ? null : await new T.TextureLoader().loadAsync(url(`${base}.webp?v=${DECOR_VER}`)).catch(() => null);
      if (tex) { tex.flipY = false; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; }
      const mat = new T.MeshStandardMaterial({ map: tex, vertexColors: colors, roughness: 0.72, metalness: 0 });   // 클레이 질감은 앱이 한 가지로 입혀요
      gltf.scene.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = true; o.receiveShadow = true; } o.userData.shared = true; });
      return { scene: gltf.scene, mat };
    });
    modelCache[m].catch(() => { delete modelCache[m]; });
  }
  return modelCache[m];
}
function decorMesh(src, s, hard) {
  const g = src.scene.clone(true);
  g.scale.setScalar(s);
  if (hard) g.traverse(o => { if (o.isMesh) { o.material = src.mat.clone(); o.material.emissive = new T.Color(0x3A2A00); o.userData.ownMat = true; } });  // 어려움 소품은 살짝 금빛
  return g;
}
/* 모빌: 천장(화면 밖)에서 막대 + 줄 3개 + 장식 3개, 천천히 돌아요 */
function makeMobile(src, s) {
  const g = new T.Group();
  const wood = clay(0xC9946A), str = clay(0x8A6A55, { roughness: 1 });
  const bar = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.5, 8), wood); bar.rotation.z = Math.PI / 2; g.add(bar);
  const hook = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.5, 6), str); hook.position.y = 0.25; g.add(hook);
  [[-0.22, 0.3, 0], [0, 0.42, 0.5], [0.22, 0.34, 1.1]].forEach(([x, len, rot]) => {
    const line = new T.Mesh(new T.CylinderGeometry(0.0025, 0.0025, len, 6), str); line.position.set(x, -len / 2, 0); g.add(line);
    const o = src.scene.clone(true); o.scale.setScalar(s);
    o.position.set(x, -len - s, 0); o.rotation.y = rot; o.userData.spin = 0.4 + rot * 0.2;
    g.add(o);
  });
  g.userData.mobile = true;
  return g;
}

/* 화면 % → 카메라 광선이 닿는 곳. 서는 물건: 바닥·선반·창턱·벽 받침 / 거는 물건: 벽 / 모빌: 천장 */
const _ray = () => new T.Raycaster();
function rayAt(ax, ay) {
  const rc = _ray();
  rc.setFromCamera(new T.Vector2((ax / 100) * 2 - 1, 1 - (ay / 100) * 2), refCam); // 저장 자리는 늘 기준 카메라로
  return rc.ray;
}
const atY = (ray, y) => { const t = (y - ray.origin.y) / ray.direction.y; return ray.origin.clone().addScaledVector(ray.direction, t); };
const atZ = (ray, z) => { const t = (z - ray.origin.z) / ray.direction.z; return ray.origin.clone().addScaledVector(ray.direction, t); };
/** 기준점(화면 %) → { surf: floor·shelf·sill·wall·ceil, x, y, z } */
function surfaceAt(ax, ay, mount) {
  const ray = rayAt(ax, ay);
  if (mount === 'ceil') { const p = atZ(ray, MOBILE.z); return { surf: 'ceil', x: clampN(p.x, MOBILE.x0, MOBILE.x1), y: MOBILE.top, z: MOBILE.z }; }
  const w = atZ(ray, ROOM.z0);
  if (w.y < 0.3) { const f = atY(ray, 0); return { surf: 'floor', x: f.x, y: 0, z: f.z }; }   // 벽 아래쪽까지는 바닥
  if (w.x >= SILL.x0 && w.x <= SILL.x1 && w.y >= SILL.y - 0.03 && w.y <= WIN.y1) return { surf: 'sill', x: clampN(w.x, SILL.x0 + 0.06, SILL.x1 - 0.06), y: SILL.y, z: SILL.z };
  if (w.x >= SHELF.x0 && w.x <= SHELF.x1 && w.y >= SHELF.y - 0.03 && w.y <= SHELF.y + 0.2) return { surf: 'shelf', x: clampN(w.x, SHELF.x0 + 0.06, SHELF.x1 - 0.06), y: SHELF.y, z: SHELF.z };
  return { surf: 'wall', x: clampN(w.x, ROOM.x0 + 0.18, ROOM.x1 - 0.18), y: clampN(w.y, 0.35, 1.85), z: ROOM.z0 };
}
const anchorPct = it => it.pos && it.box ? { x: it.pos.x + it.box.w / 2, y: it.pos.y + it.box.h * it.box.fy } : null;
/* 물건 하나 자리 잡기 */
function placeRec(r) {
  const it = r.it, o = r.obj, a = anchorPct(it);
  if (r.bracket) { o.remove(r.bracket); r.bracket.geometry.dispose(); r.bracket = null; }
  o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
  if (it.kind === 'item') {
    if (it.id === 'ball') {
      const p = freePlace(a ? floorAt(a) : BALL_HOME, 0.08);
      o.position.set(p.x, 0.06, p.z); o.userData.home = o.position.clone();
      return;
    }
    const p = itemPos(it, ITEM_H[it.slot] || 0.25, a);
    o.position.set(p.x, p.y - (ITEM_H[it.slot] || 0.25) / 2, p.z);
    o.userData.moves = it.moves; o.userData.x0 = p.x;
    return;
  }
  const md = it.model || { mount: 'stand' }, sz = r.size || { w: 0.2, h: 0.2, d: 0.01 };
  const q = surfaceAt(a ? a.x : 50, a ? a.y : 60, md.mount);
  // 모빌: 모델은 줄째 천장에 걸고, 아직 이모지 판자(받는 중·못 받음)면 줄 끝 높이에 띄워요(천장은 화면 밖이라)
  if (q.surf === 'ceil') { o.position.set(q.x, r.body && r.body.userData.mobile ? q.y : q.y - 0.5, q.z); return; }
  if (q.surf === 'floor') {
    const p = freePlace(clampWalk(q), Math.max(sz.w, sz.d) * 0.45 + 0.02);
    o.position.set(p.x, 0, p.z);
    o.rotation.y = clampN(-p.x * 0.25, -0.35, 0.35);       // 살짝 방 가운데(카메라) 쪽으로
    return;
  }
  if (q.surf === 'shelf' || q.surf === 'sill') { o.position.set(q.x, q.y, q.z + Math.max(0, sz.d / 2 - 0.06)); return; }
  // 벽: 거는 물건은 납작하게, 서는 물건은 작은 받침 위에
  if (md.mount === 'hang') { o.position.set(q.x, q.y - sz.h / 2, ROOM.z0 + sz.d / 2 + 0.005); return; }
  const bw = Math.max(sz.w + 0.06, 0.16), bd = Math.max(sz.d + 0.04, 0.1);
  r.bracket = box(bw, 0.03, bd, mats.shelf, 0, -0.015, 0);
  r.bracket.castShadow = true;
  o.add(r.bracket);
  o.position.set(q.x, q.y, ROOM.z0 + bd / 2);
}
// 가구 바닥 자리(공·바닥 판자)
const floorAt = a => { const f = atY(rayAt(a.x, a.y), 0); return clampWalk({ x: f.x, z: f.z }); };
// 바닥 물건이 기본 가구(밥상·물그릇·방석)와 겹치면 가장 가까운 빈 곳으로 밀어요.
function freePlace(p, r) {
  const fixed = [{ x: TABLE.x, z: TABLE.z, r: 0.2 }, { x: WATER.x, z: WATER.z, r: 0.14 }, { x: BED.x, z: BED.z, r: 0.45 }];
  let q = { x: p.x, z: p.z };
  for (let n = 0; n < 3; n++) {
    for (const o of fixed) {
      const need = o.r + r, dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz);
      if (d >= need) continue;
      const ux = d > 1e-3 ? dx / d : 0, uz = d > 1e-3 ? dz / d : 1;
      q = clampWalk({ x: o.x + ux * need, z: o.z + uz * need });
      if (Math.hypot(q.x - o.x, q.z - o.z) < need - 1e-3) q = clampWalk({ x: o.x, z: o.z + need });   // 벽에 막히면 앞쪽으로
    }
  }
  return q;
}
// 가구 판자 자리(가운데 높이). a = 기준점(화면 %, 옮긴 적 없으면 null → 원래 자리). 가구는 제 칸(slot)을 지켜요
function itemPos(it, h, a) {
  const wallX = x => clampN(x, ROOM.x0 + 0.18, ROOM.x1 - 0.18);
  switch (it.slot) {
    case 'floor-left': { const p = freePlace(a ? floorAt(a) : { x: -1.2, z: 0.3 }, 0.12); return { x: p.x, y: h / 2, z: p.z }; }
    case 'floor-right': { const p = freePlace(a ? floorAt(a) : { x: 1.25, z: 0.55 }, 0.12); return { x: p.x, y: h / 2, z: p.z }; }
    case 'shelf': return { x: a ? clampN(atZ(rayAt(a.x, a.y), ROOM.z0).x, 0.6, 1.1) : 0.85, y: SHELF.y + h / 2 - 0.01, z: ROOM.z0 + 0.1 };
    case 'sill': return { x: a ? clampN(atZ(rayAt(a.x, a.y), ROOM.z0).x, 0.6, 1.1) : 1.02, y: SILL.y + h / 2 - 0.02, z: ROOM.z0 + 0.09 };
    case 'wall': case 'wall2': {
      if (!a) return it.slot === 'wall' ? { x: -0.85, y: 1.35, z: ROOM.z0 + 0.02 } : { x: -0.3, y: 1.45, z: ROOM.z0 + 0.02 };
      const w = atZ(rayAt(a.x, a.y), ROOM.z0);
      let x = wallX(w.x); const y = clampN(w.y, 0.9, 1.8);
      if (x + h / 2 > WIN.x0 - 0.05 && y - h / 2 < WIN.y1 + 0.05) x = Math.min(x, WIN.x0 - 0.05 - h / 2);   // 창문 위엔 못 걸어요
      return { x, y, z: ROOM.z0 + 0.02 };
    }
    default: return { x: 0, y: 1.3, z: ROOM.z0 + 0.02 };
  }
}

/* 꾸미기: 물건 하나만 바로 옮겨요(끄는 중·화살표). pos = 저장값(2D 방 %) */
function moveItem(i, pos) {
  const r = recs.find(x => x.it.i === i);
  if (!r || !pos) return;
  r.it = { ...r.it, pos: { x: pos.x, y: pos.y } };
  placeRec(r);
  if (r.obj === ballObj) SPOTS.ball = ballSpot(ballObj.userData.home);
  rectsT = 0;
}
/** 물건 i의 기준점(화면 %) — 옮긴 적 없는 가구(원래 자리)를 처음 끌 때 씀 */
function anchorOf(i) {
  const r = recs.find(x => x.it.i === i);
  if (!r || !camera) return null;
  const a = anchorPct(r.it);
  if (a) return a;
  r.obj.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(r.obj), fy = r.it.box ? r.it.box.fy : 0.5;
  const p = new T.Vector3((b.min.x + b.max.x) / 2, b.max.y - (b.max.y - b.min.y) * fy, (b.min.z + b.max.z) / 2).project(refCam);
  return { x: +((p.x + 1) * 50).toFixed(1), y: +((1 - p.y) * 50).toFixed(1) };
}
/** 화면 %(지금 카메라) → 저장 기준 %(refCam). 꾸미기 끌기에서 손가락 자리를 바꿀 때 (decor.js roomPct3)
    손가락이 가리키는 바닥(또는 뒷벽) 점을 찾아 기준 카메라로 다시 비춰요 */
function toRef(p) {
  if (!camera || !refCam || !p) return p;
  camera.updateMatrixWorld();
  const rc = _ray();
  rc.setFromCamera(new T.Vector2((p.x / 100) * 2 - 1, 1 - (p.y / 100) * 2), camera);
  const w = atZ(rc.ray, ROOM.z0);
  const q = w.y < 0.3 && rc.ray.direction.y < 0 ? atY(rc.ray, 0) : w;
  const v = q.project(refCam);
  return { x: +((v.x + 1) * 50).toFixed(1), y: +((1 - v.y) * 50).toFixed(1) };
}
/* 꾸미는 중: 물건마다 화면 상자(캔버스 안 %) → 앱이 투명 손잡이를 그 위에 둬요 */
function updateItemRects(dt) {
  if (!spec || !spec.editing) { lastRects = ''; return; }
  rectsT -= dt;
  if (rectsT > 0) return;
  rectsT = 0.1;
  const out = [], v = tmpV(), b = new T.Box3();
  for (const r of recs) {
    r.obj.updateMatrixWorld(true);
    b.makeEmpty();
    if (r.body && r.body.userData.mobile) r.body.children.forEach(c => { if (c.userData.spin != null) b.expandByObject(c); });   // 모빌은 장식만(줄·막대는 화면 밖까지)
    if (b.isEmpty()) b.setFromObject(r.obj);
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (let k = 0; k < 8; k++) {
      v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).project(camera);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    out[r.it.i] = { x: +((x0 + 1) * 50).toFixed(1), y: +((1 - y1) * 50).toFixed(1), w: +((x1 - x0) * 50).toFixed(1), h: +((y1 - y0) * 50).toFixed(1) };
  }
  const j = JSON.stringify(out);
  if (j !== lastRects) { lastRects = j; emit('itemrects', out); }
}
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));

/* =========================================================
   생활 실행
   ========================================================= */
const alive = my => my === runId && mounted && rig && rig.visible;
async function lifeLoop(first) {
  const L = window.CatLife;
  if (!L) return;
  const my = ++runId;
  while (alive(my) && auto) {
    const id = L.next(life, mem);
    L.begin(id, mem);
    await runAct(id, my);
    if (!alive(my)) return;
    await wait(0.3 + Math.random() * 0.6);
  }
}
async function runAct(id, my) {
  const L = window.CatLife;
  const a = L && L.ACTS[id];
  if (!a || !alive(my)) return;
  let spot = a.spot;
  if (spot === 'wander') spot = L.wanderSpot(curSpot, life);
  if (spot && spot !== 'here') {
    const p = spotPos(spot), d = Math.hypot(p.x - rig.position.x, p.z - rig.position.z);
    const run = a.run || (mem.energy > 70 && d > 1.2 && Math.random() < 0.3);
    if (d > 0.05) {
      stepFx = {}; tailMode = null; lookMode = null;
      const okArrive = await moveTo(spot, { run });
      if (!okArrive || !alive(my)) return;
    }
    const face = a.face === 'camera' ? faceCamYaw() : p.face;
    if (face != null) { await turnTo(face, my); if (!alive(my)) return; }
  } else if (a.face === 'camera') { await turnTo(faceCamYaw(), my); if (!alive(my)) return; }
  for (const s of a.steps) {
    if (!alive(my)) return;
    stepFx = s;
    tailMode = s.tail || null;
    const sec = L.stepSec(s);
    if (sec > 0) { play(s.play); await wait(sec); }
    else await play(s.play, { loop: false });
  }
  if (alive(my)) { stepFx = {}; tailMode = null; }
}
// 사용자(카메라) 쪽을 보는 방향
const faceCamYaw = () => Math.atan2(CAM.pos[0] - rig.position.x, CAM.pos[2] - rig.position.z);
function turnTo(yaw, my) {
  const diff = angDiff(yaw, rig.rotation.y);
  if (Math.abs(diff) < 0.12) return Promise.resolve();
  return new Promise(resolve => {
    if (motion) motion.resolve(false);
    motion = { pts: [], yaw, resolve, phase: 'turn' };
  }).then(() => (alive(my) ? null : null));
}
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
function wait(sec) { return new Promise(resolve => timers.push({ t: Math.max(0, sec), resolve })); }

function spotPos(name) {
  const p = SPOTS[name];
  return p ? { ...p } : null;
}
const clampWalk = p => ({ ...p, x: clampN(p.x, WALK.x0, WALK.x1), z: clampN(p.z, WALK.z0, WALK.z1) });

/* 길 찾기: 곧장 가다 장애물(밥상·물그릇·바닥 물건)에 걸리면 그 옆으로 돌아가요 (2-3절, 장애물이 몇 개뿐이라 간단히) */
function obstacles() {
  const o = [{ x: TABLE.x, z: TABLE.z, r: 0.3 }, { x: WATER.x, z: WATER.z, r: 0.22 }];
  if (ballObj) o.push({ x: ballObj.userData.home.x, z: ballObj.userData.home.z, r: 0.16 });
  for (const m of itemGroup.children) if (m !== ballObj && m.position.y < 0.3) o.push({ x: m.position.x, z: m.position.z, r: 0.2 });
  return o;
}
function findPath(a, b, depth = 0) {
  const hit = obstacles().find(o => {
    if (Math.hypot(a.x - o.x, a.z - o.z) < o.r || Math.hypot(b.x - o.x, b.z - o.z) < o.r) return false;
    return segDist(a, b, o) < o.r;
  });
  if (!hit || depth > 2) return [b];
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
  const nx = -dz / L, nz = dx / L;
  const side = (hit.x - a.x) * nx + (hit.z - a.z) * nz > 0 ? -1 : 1;
  let wp = clampWalk({ x: hit.x + nx * side * (hit.r + 0.1), z: hit.z + nz * side * (hit.r + 0.1) });
  if (segDist(a, wp, hit) < hit.r * 0.8) wp = clampWalk({ x: hit.x - nx * side * (hit.r + 0.1), z: hit.z - nz * side * (hit.r + 0.1) });
  return [...findPath(a, wp, depth + 1), ...findPath(wp, b, depth + 1)];
}
function segDist(a, b, p) {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
  const t = clampN(((p.x - a.x) * dx + (p.z - a.z) * dz) / L2, 0, 1);
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

/* 매 프레임 이동: 먼저 제자리에서 돌고(turn), 걷거나 뛰어요. 동작 빠르기를 이동 속도에 맞춰 발이 미끄러지지 않게 */
function speedK() { return 1 - 0.15 * Math.max(0, bodyCur) + 0.1 * Math.max(0, -bodyCur); }
function updateMove(dt) {
  const m = motion;
  if (!m) return;
  const p = rig.position;
  const tgt = m.pts[0];
  const yaw = tgt ? Math.atan2(tgt.x - p.x, tgt.z - p.z) : m.yaw;
  const d = angDiff(yaw, rig.rotation.y);
  if (m.phase === 'turn') {
    if (Math.abs(d) > 0.5 || (!tgt && Math.abs(d) > 0.05)) {
      if (curName !== 'turn') play('turn');
      const step = Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * dt);
      rig.rotation.y += step;
      return;
    }
    if (!tgt) { rig.rotation.y = yaw; motion = null; play(stepFx.play || 'idle'); m.resolve(true); return; }
    m.phase = 'go';
    play(m.run ? 'run' : 'walk', { speed: speedK() });
  }
  if (!tgt) { motion = null; m.resolve(true); return; }
  // 실제 걷는 동작의 무게만큼만 속도를 줘요 → 출발할 때 덜 미끄러져요
  const g = GAIT[m.run ? 'run' : 'walk'], k = speedK();
  const a = layers.body[m.run ? 'run' : 'walk'];
  const v = g.speed * k * (a ? Math.min(1, a.getEffectiveWeight() + 0.25) : 1);
  rig.rotation.y += Math.sign(d) * Math.min(Math.abs(d), 4 * dt);
  const dist = Math.hypot(tgt.x - p.x, tgt.z - p.z);
  if (dist <= v * dt) {
    p.x = tgt.x; p.z = tgt.z; m.pts.shift();
    if (!m.pts.length) { motion = null; play(stepFx.play || 'idle'); m.resolve(true); }
    return;
  }
  p.x += Math.sin(rig.rotation.y) * v * dt;
  p.z += Math.cos(rig.rotation.y) * v * dt;
}

/* 방석 위에 있으면 살짝 올라가요 */
function updateLift(dt) {
  const onBed = Math.hypot(rig.position.x - BED.x, rig.position.z - BED.z) < 0.32;
  rig.position.y += ((onBed ? 0.05 : 0) - rig.position.y) * Math.min(1, dt * 8);
}

/* ---------- 눈 깜빡임 · 시선 · 체형 · 공 ---------- */
function updateBlink(dt) {
  if (!lids.length) return;
  const closed = !!(stepFx.sleep || stepFx.lids);
  let k = 0;
  if (closed) k = 1;
  else {
    const sleepy = curName === 'eat';
    if (blinkPhase < 0) { blinkT -= dt; if (blinkT <= 0) { blinkPhase = 0; blinkT = sleepy ? 0.8 + Math.random() : 2 + Math.random() * 3; } }
    if (blinkPhase >= 0) {
      blinkPhase += dt;
      const hold = sleepy ? 0.35 : 0.06;
      k = blinkPhase < 0.06 ? blinkPhase / 0.06 : blinkPhase < 0.06 + hold ? 1 : 1 - (blinkPhase - 0.06 - hold) / 0.08;
      if (k <= 0 && blinkPhase > 0.1) { blinkPhase = -1; k = 0; }
    }
  }
  for (const m of lids) { m.visible = k > 0.02; m.scale.set(m.userData.s, m.userData.s * Math.max(0.02, k), m.userData.s); }
}
const tmpV = () => new T.Vector3();
// 프레임 사이 시간(초). three의 Clock은 r187에서 없어질 예정이라 직접 재요
let lastT = performance.now();
const clock = { getDelta() { const n = performance.now(), d = (n - lastT) / 1000; lastT = n; return d; } };
function updateLook(dt) {
  const head = bones.head; if (!head) return;
  let yaw = 0, pitch = 0;
  const mode = lookMode || stepFx.look || (motion ? null : 'soft');
  let tgt = null;
  if (mode === 'camera') tgt = camera.position;
  else if (mode === 'around' || mode === 'soft') {
    lookTimer -= dt;
    if (lookTimer <= 0 || !lookPoint) {
      lookTimer = 1.5 + Math.random() * 2.5;
      lookPoint = Math.random() < (mode === 'soft' ? 0.5 : 0.35) ? null : new T.Vector3(-1.2 + Math.random() * 2.4, 0.3 + Math.random() * 0.9, -0.8 + Math.random() * 4);
      if (mode === 'soft' && Math.random() < 0.3) lookPoint = camera.position.clone();
    }
    tgt = lookPoint;
  }
  const busy = curName === 'eat' || curName === 'sleep' || curName === 'pet_react' || curName === 'play_ball' || curName === 'happy';
  if (tgt && !busy) {
    const local = rig.worldToLocal(tgt.clone());
    const hy = 0.75;
    yaw = Math.atan2(local.x, Math.max(0.05, local.z));
    pitch = Math.atan2(local.y - hy, Math.hypot(local.x, local.z));
    const lim = motion ? 0.4 : 0.75;
    yaw = clampN(yaw, -lim, lim); pitch = clampN(pitch, -0.3, 0.35);
    if (local.z < -0.2) yaw = 0;
  }
  const a = 1 - Math.exp(-dt * 5);
  lookCur.yaw += (yaw - lookCur.yaw) * a; lookCur.pitch += (pitch - lookCur.pitch) * a;
  if (Math.abs(lookCur.yaw) < 1e-3 && Math.abs(lookCur.pitch) < 1e-3) return;
  rig.updateMatrixWorld(true);
  const rq = rig.getWorldQuaternion(new T.Quaternion());
  for (const [b, k] of [[bones.neck, 0.3], [head, 0.7]]) {
    if (!b) continue;
    const d = new T.Quaternion().setFromEuler(new T.Euler(-lookCur.pitch * k, lookCur.yaw * k, 0, 'YXZ'));
    const dw = rq.clone().multiply(d).multiply(rq.clone().invert());
    const pw = b.parent.getWorldQuaternion(new T.Quaternion());
    b.userData.q0 = b.quaternion.clone();
    b.quaternion.premultiply(pw.clone().invert().multiply(dw).multiply(pw));
  }
}
function restoreLook() {
  for (const b of [bones.neck, bones.head]) if (b && b.userData.q0) { b.quaternion.copy(b.userData.q0); b.userData.q0 = null; }
}
function updateBody(dt) {
  if (Math.abs(bodyTarget - bodyCur) > 1e-3) bodyCur += clampN(bodyTarget - bodyCur, -dt / 0.6 * 2, dt / 0.6 * 2);
  for (const m of meshes) {                            // 스킨은 부품(등껍질 …)도 같이 통통·홀쭉해져요
    const d = m.morphTargetDictionary, inf = m.morphTargetInfluences;
    if (d && inf) { if (d.fat != null) inf[d.fat] = Math.max(0, bodyCur); if (d.thin != null) inf[d.thin] = Math.max(0, -bodyCur); }
  }
}
function updateProps(dt, t) {
  if (food) food.visible = stepFx.food || life.full == null || life.full >= 30;
  if (ballObj) {
    const h = ballObj.userData.home;
    // 공 놀이의 '치는 순간'(glb moments)마다 공이 톡 튀어요
    if (curName === 'play_ball' && cur.body) {
      const ph = (cur.body.time / cur.body._clip.duration) % 1, mo = (INFO.moments && INFO.moments.play_ball) || [0.3, 0.8];
      for (let i = 0; i < mo.length; i++) if (Math.abs(ph - mo[i]) < 0.03 && ballKick < 0.5) { ballKick = 1; ballObj.userData.dir = i % 2 ? -1 : 1; }
    }
    ballKick = Math.max(0, ballKick - dt * 1.6);
    const s = Math.sin(ballKick * Math.PI);
    ballObj.position.set(h.x + (ballObj.userData.dir || 1) * 0.06 * s, h.y + 0.03 * s, h.z);
    ballObj.rotation.z -= (ballObj.userData.dir || 1) * dt * 6 * ballKick;
  }
  for (const m of itemGroup.children) if (m.userData.moves) { // 태엽 쥐: 선반 위 왕복 (꾸미는 중엔 제자리)
    const k = spec && spec.editing ? 0 : Math.sin(t * 0.9);
    m.position.x = m.userData.x0 + 0.18 * k;
    m.scale.x = spec && spec.editing ? 1 : Math.cos(t * 0.9) >= 0 ? 1 : -1;
  }
  for (const r of recs) if (r.body && r.body.userData.mobile) {   // 모빌: 천천히 흔들리고 장식은 빙글
    r.body.rotation.y = Math.sin(t * 0.35 + r.it.i) * 0.35;
    for (const c of r.body.children) if (c.userData.spin != null) c.rotation.y += dt * c.userData.spin;
  }
  if (skyAnim) skyAnim.material.map.offset.y += dt * skyAnim.userData.speed * 0.5;
}

/* 고양이 화면 위치 (캔버스 안 %) → 투명 고양이 버튼 */
const RECT_PTS = [];
function updateRect(dt) {
  rectT -= dt;
  if (rectT > 0 || !rig.visible) return;
  rectT = 0.1;
  if (!RECT_PTS.length) for (const x of [-0.3, 0.3]) for (const y of [0, 0.98]) for (const z of [-0.22, 0.22]) RECT_PTS.push(new T.Vector3(x, y, z));
  rig.updateMatrixWorld(true);
  let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
  const v = tmpV();
  for (const p of RECT_PTS) {
    v.copy(p); v.y *= curName === 'sleep' || curName === 'sit' || curName === 'eat' || curName === 'beg' ? 0.85 : 1;
    v.applyMatrix4(rig.matrixWorld).project(camera);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  }
  const r = { x: (x0 + 1) * 50, y: (1 - y1) * 50, w: (x1 - x0) * 50, h: (y1 - y0) * 50 };
  const R = o => ({ x: +o.x.toFixed(1), y: +o.y.toFixed(1), w: +o.w.toFixed(1), h: +o.h.toFixed(1) });
  if (!lastRect || Math.abs(r.x - lastRect.x) > 0.5 || Math.abs(r.y - lastRect.y) > 0.5 || Math.abs(r.w - lastRect.w) > 0.5 || Math.abs(r.h - lastRect.h) > 0.5) {
    lastRect = R(r);
    emit('catmove', lastRect);
  }
}

/* =========================================================
   그리기 반복
   ========================================================= */
function watch(el) {
  if (ro) ro.disconnect();
  ro = new ResizeObserver(resize); ro.observe(el);
  if (io) io.disconnect();
  if ('IntersectionObserver' in window) { io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; }); io.observe(el); }
}
function resize() {
  if (!container || !renderer) return;
  const w = container.clientWidth, h = container.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  portrait = camera.aspect < 0.85;
  if (portrait) {
    // 세로 화면(홈 전체화면): 내려다보는 각도로, 방 폭 중 CAM_P.width만 보이게
    const d = Math.hypot(CAM_P.pos[0] - CAM_P.target[0], CAM_P.pos[1] - CAM_P.target[1], CAM_P.pos[2] - CAM_P.target[2]);
    camera.fov = 2 * Math.atan(CAM_P.width / 2 / d / camera.aspect) * (180 / Math.PI);
  } else {
    // 방 폭을 지키게: 기준 비율(4:2.7)보다 좁으면 시야각을 넓혀요
    const base = 4 / 2.7;
    camera.fov = camera.aspect < base ? 2 * Math.atan(Math.tan((CAM.fov * Math.PI) / 360) * (base / camera.aspect)) * (180 / Math.PI) : CAM.fov;
  }
  aimCamera(0, true);
  camera.updateProjectionMatrix();
  if (recs.length) { recs.forEach(placeRec); rectsT = 0; }      // 물건 자리는 화면 % 기준이라 비율이 바뀌면 다시 잡아요
}
/** 카메라 자리: 세로 화면이면 높은 곳에서 내려다보고 냥이 좌우를 살짝(follow배, ±pan) 따라가요. 꾸미는 중엔 가운데 고정 */
function aimCamera(dt, snap) {
  const B = portrait ? CAM_P : CAM;
  const want = portrait && rig && !(spec && spec.editing) ? clampN(rig.position.x * CAM_P.follow, -CAM_P.pan, CAM_P.pan) : 0;
  const next = snap ? want : camX + (want - camX) * Math.min(1, dt * 1.6);
  if (!snap && Math.abs(next - camX) < 1e-4) return;
  camX = next;
  camera.position.set(B.pos[0] + camX, B.pos[1], B.pos[2]);
  _look.x = B.target[0] + camX; _look.y = B.target[1]; _look.z = B.target[2];
  camera.lookAt(_look.x, _look.y, _look.z);
}
let elapsed = 0, sleepSkip = 0;
function frame() {
  raf = requestAnimationFrame(frame);
  if (!mounted || document.hidden || !visible || st === 'failed') { clock.getDelta(); return; }
  const raw = clock.getDelta();
  // 잠잘 땐 초당 약 15장으로 줄여요
  if (curName === 'sleep' && !motion) { sleepSkip += raw; if (sleepSkip < 1 / 15) return; }
  const dt = Math.min(0.05, curName === 'sleep' && !motion ? sleepSkip : raw);
  sleepSkip = 0;
  elapsed += dt;
  for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const t = timers.splice(i, 1)[0]; t.resolve(); } }
  if (window.CatLife && mem) window.CatLife.tick(mem, dt, curName === 'sleep');
  restoreLook();
  updateMove(dt);
  updateLift(dt);
  mixer.update(dt);
  updateLook(dt);
  updateBlink(dt);
  updateBody(dt);
  updateProps(dt, elapsed);
  aimCamera(dt);
  renderer.render(scene, camera);
  updateRect(dt);
  updateItemRects(dt);
  // 빠르기 재기 (설정 › 테스트 도구) + 처음 3초가 너무 느리면 2D로 (멈춘 틈은 빼고)
  fpsN++; fpsT += raw;
  if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  if (!slowChecked && raw < 0.25) {
    slowN++; slowT += raw;
    if (slowT >= 3) { slowChecked = true; if (slowN / slowT < 20) fail('slow'); }
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) clock.getDelta(); });

const cat3d = {
  // 시험·고장 찾기용 (앱은 쓰지 않아요)
  get _debug() { return rig && { x: +rig.position.x.toFixed(3), z: +rig.position.z.toFixed(3), yaw: +rig.rotation.y.toFixed(2), motion: motion && { phase: motion.phase, pts: motion.pts, run: motion.run }, spots: SPOTS, act: curName, step: stepFx, auto, life }; },
  check, get state() { return st; }, mount, update, unmount, dispose, play, moveTo, act, react, setAuto, setBody, setSkin, hasSkin, catRect, look, on, off, stats,
  moveItem, anchorOf, toRef,
};
window.cat3d = cat3d;
export default cat3d;
