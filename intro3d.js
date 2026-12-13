/* =========================================================
   트윈핏(Twinfit) 웹 — 로딩창·시작화면 3D 헬냥이 (2026-12-13)
   - 'walk' : 로딩창. 2D 걷기 그림(ex-walk-sheet)이 로딩 막대 위를 걷다가, 납작한 종이 고양이 → 입체 클레이 고양이로 바뀌어요.
              자리·변신 정도는 features.js runLoader가 매 장면 walk()로 알려 줘요.
   - 'gym'  : 로그인 화면. 3D 헬냥이가 아령을 들고 번갈아 들기(컬) → 아령 들고 스쿼트를 반복해요. 누르면 기뻐해요.
   - 모델·동작은 홈 방과 같은 assets/3d/cat.glb(idle·walk·squat·happy)를 써요. 아령은 방의 공·밥그릇처럼 코드로 만든 도형이에요.
   - 캔버스는 하나만 써요. 로딩창이 끝나면 같은 그리기 도구를 로그인 화면으로 옮기고, 로그인하면 dispose()로 정리해요(홈은 cat3d.js).
   - 창구: check · state · mount(el, mode, opt) · walk(s) · unmount · dispose · on/off(fallback)
   ========================================================= */
const MODEL_VER = 1;                                   // cat3d.js MODEL_VER와 같게 (sw.js SHELL의 ?v=도)
const BASE = new URL('./', import.meta.url);
const url = p => new URL(p, BASE).href;

let T = null, st = 'idle', failReason = null;
const handlers = {};
const emit = (ev, d) => (handlers[ev] || []).slice().forEach(fn => { try { fn(d); } catch (e) { console.error(e); } });

let renderer, scene, camera, hemi, key, rim;
let flat, rig, model, mesh, mat, mixer, shadow, fxGroup;
const acts = {}, bones = {}, arm = {}, dumbbells = [];
let curAct = null, curName = '';
let container = null, mode = null, raf = 0, visible = true, io = null, ro = null, opt = {};
let lastT = 0, fps = 0, fpsN = 0, fpsT = 0, slowN = 0, slowT = 0, slowChecked = false;

/* ---------- 창구 ---------- */
function check() {
  if (failReason) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    return !!gl;
  } catch (e) { return false; }
}

let buildP = null;
async function build() {
  T = await import('./lib/three-lite.js');
  const [gltf, tex] = await Promise.all([
    new T.GLTFLoader().loadAsync(url(`assets/3d/cat.glb?v=${MODEL_VER}`)),
    new T.TextureLoader().loadAsync(url(`assets/3d/cat-basic.webp?v=${MODEL_VER}`)),
  ]);
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const cv = renderer.domElement;
  cv.className = 'intro3d-canvas';
  cv.setAttribute('aria-hidden', 'true');
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (renderer && e.target === renderer.domElement) fail('context-lost'); });
  cv.addEventListener('pointerdown', () => { if (mode === 'gym') cheer(); });

  scene = new T.Scene();
  camera = new T.PerspectiveCamera(26, 1, 0.05, 30);
  hemi = new T.HemisphereLight(0xFFF8F0, 0xE9C9A9, 1.6);
  key = new T.DirectionalLight(0xFFF1E0, 2.1); key.position.set(1.4, 2.6, 2.4);
  rim = new T.DirectionalLight(0xFFE2C8, 1.0); rim.position.set(-1.6, 1.6, -2);
  scene.add(hemi, key, rim);

  // 바닥 그림자: 부드러운 타원 (그림자 지도 없이 가볍게)
  const sc = document.createElement('canvas'); sc.width = sc.height = 64;
  const g = sc.getContext('2d'), rg = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  rg.addColorStop(0, 'rgba(120,70,40,.34)'); rg.addColorStop(1, 'rgba(120,70,40,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  const stex = new T.CanvasTexture(sc);
  shadow = new T.Mesh(new T.PlaneGeometry(0.62, 0.36), new T.MeshBasicMaterial({ map: stex, transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002;

  // flat(변신 때 앞뒤로 납작) > rig(자리·방향) > model
  flat = new T.Group(); rig = new T.Group(); flat.add(rig); flat.add(shadow); scene.add(flat);
  fxGroup = new T.Group(); scene.add(fxGroup);
  model = gltf.scene;
  model.traverse(o => { if (o.isSkinnedMesh) mesh = o; if (o.isBone) bones[o.name.replace(/[.\s]/g, '')] = o; });   // three가 이름의 '.'을 지워요(upperarm.L → upperarmL)
  tex.flipY = false; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  // 변신 때: color 0 + emissive 1 → 빛을 안 받는 '그림' 같은 모습, color 1 + emissive 0 → 클레이 입체
  mat = new T.MeshPhysicalMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.82, sheen: 0.9, sheenRoughness: 0.55, sheenColor: new T.Color(0xFFE6D0) });
  mesh.material = mat; mesh.frustumCulled = false;
  setupArms();
  rig.add(model);
  mixer = new T.AnimationMixer(model);
  for (const c of gltf.animations) acts[c.name] = mixer.clipAction(c);
  buildDumbbells();
  play('idle', 0);
}

async function mount(el, m, o = {}) {
  if (st === 'failed') throw new Error(failReason || 'failed');
  if (!check()) { fail('no-webgl2'); throw new Error('no-webgl2'); }
  container = el; mode = m; opt = o;
  if (!renderer) {
    st = 'loading';
    if (!buildP) buildP = build();
    try { await buildP; } catch (e) { buildP = null; fail('load-failed'); throw e; }
    if (container !== el) return false;                 // 기다리는 동안 다른 칸으로 바뀜
  }
  if (renderer.domElement.parentNode !== el) el.appendChild(renderer.domElement);
  watch(el);
  resetFor(m);
  resize();
  if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
  frameOnce();
  st = 'ready';
  return true;
}
function unmount() {
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  if (io) { io.disconnect(); io = null; }
  if (ro) { ro.disconnect(); ro = null; }
  if (renderer && renderer.domElement.parentNode) renderer.domElement.remove();
  container = null; mode = null;
  if (st === 'ready') st = 'idle';
}
function dispose() {
  unmount();
  if (scene) scene.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { if (x.map) x.map.dispose(); x.dispose(); });
  });
  if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
  renderer = scene = camera = flat = rig = model = mesh = mat = mixer = shadow = fxGroup = null;
  for (const o of [acts, bones, arm]) for (const k in o) delete o[k];
  dumbbells.length = 0; curAct = null; curName = '';
  buildP = null; T = null;
  if (st !== 'failed') st = 'idle';
}
function fail(reason) {
  failReason = reason; st = 'failed';
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  emit('fallback', { reason });
}
const on = (ev, fn) => { (handlers[ev] = handlers[ev] || []).push(fn); };
const off = (ev, fn) => { handlers[ev] = (handlers[ev] || []).filter(f => f !== fn); };

/* ---------- 동작 ---------- */
function play(name, fade = 0.3, once = false, speed = 1) {
  const a = acts[name];
  if (!a) return null;
  if (a === curAct && !once) { a.setEffectiveTimeScale(speed); return a; }
  a.reset().setEffectiveWeight(1).setEffectiveTimeScale(speed);
  a.setLoop(once ? T.LoopOnce : T.LoopRepeat, Infinity);
  a.clampWhenFinished = once;
  a.fadeIn(fade).play();
  if (curAct && curAct !== a) curAct.fadeOut(fade);
  curAct = a; curName = name;
  return a;
}

/* 팔: 동작(mixer) 위에 덮어써서 아령 들기 자세를 만들어요.
   축은 모델 기준(x 옆, y 위, z 앞)을 뼈 자기 기준으로 바꿔 둬요(처음 자세에서 한 번). */
const ARM_SIDES = ['L', 'R'];
function setupArms() {
  model.updateMatrixWorld(true);
  const q = new T.Quaternion();
  const local = (b, v) => { b.getWorldQuaternion(q); return v.clone().applyQuaternion(q.clone().invert()).normalize(); };
  for (const s of ARM_SIDES) {
    const up = bones['upperarm' + s], fo = bones['forearm' + s];
    if (!up || !fo) continue;
    arm[s] = {
      up, fo, up0: up.quaternion.clone(), fo0: fo.quaternion.clone(),
      upX: local(up, new T.Vector3(1, 0, 0)), upZ: local(up, new T.Vector3(0, 0, 1)),
      foX: local(fo, new T.Vector3(1, 0, 0)), foZ: local(fo, new T.Vector3(0, 0, 1)),
    };
  }
}
const qa = () => new T.Quaternion();
const D2R = Math.PI / 180;
/* c: 0(팔 내림) ~ 1(아령을 어깨까지). w: 덮어쓰는 정도(0이면 동작 그대로) */
function poseArm(s, c, w) {
  const A = arm[s];
  if (!A || w <= 0) return;
  const sg = s === 'L' ? 1 : -1;
  // 어깨 앞으로(f) · 몸 쪽으로(a) · 팔꿈치 굽히기(b) · 아래팔 안쪽 비틀기(z), 도(°). c=0일 때 값 + c=1일 때 더하는 값
  const P = G.P || { f0: 25, f1: 50, a0: -12, a1: -10, b0: 20, b1: 100, z0: 0, z1: 75 };
  const flex = (P.f0 + P.f1 * c) * D2R, add = sg * (P.a0 + P.a1 * c) * D2R, bend = (P.b0 + P.b1 * c) * D2R, tw = sg * (P.z0 + P.z1 * c) * D2R;
  const up = A.up0.clone().multiply(qa().setFromAxisAngle(A.upZ, add)).multiply(qa().setFromAxisAngle(A.upX, -flex));
  const fo = A.fo0.clone().multiply(qa().setFromAxisAngle(A.foZ, tw)).multiply(qa().setFromAxisAngle(A.foX, -bend));
  if (w >= 1) { A.up.quaternion.copy(up); A.fo.quaternion.copy(fo); }
  else { A.up.quaternion.slerp(up, w); A.fo.quaternion.slerp(fo, w); }
}

/* 아령: 손 소켓 뼈(hand.L·hand.R)에 붙이고, 매 장면 손잡이가 모델의 옆(x) 방향이 되게 돌려요 */
function buildDumbbells() {
  const plate = new T.MeshStandardMaterial({ color: 0x4B505E, roughness: 0.55, metalness: 0.05 });
  const plate2 = new T.MeshStandardMaterial({ color: 0x5E6474, roughness: 0.5 });
  const bar = new T.MeshStandardMaterial({ color: 0xB8BCC8, roughness: 0.35, metalness: 0.3 });
  for (const s of ARM_SIDES) {
    const hand = bones['hand' + s];
    if (!hand) continue;
    const g = new T.Group();
    const h = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.105, 12), bar); h.rotation.z = Math.PI / 2; g.add(h);
    for (const x of [-0.045, 0.045]) {
      const p = new T.Mesh(new T.CylinderGeometry(0.036, 0.036, 0.03, 20), plate); p.rotation.z = Math.PI / 2; p.position.x = x; g.add(p);
      const cap = new T.Mesh(new T.CylinderGeometry(0.024, 0.03, 0.012, 20), plate2); cap.rotation.z = Math.PI / 2 * (x > 0 ? -1 : 1); cap.position.x = x + Math.sign(x) * 0.02; g.add(cap);
    }
    g.visible = false;
    hand.add(g);
    // 소켓 뼈는 모델 크기로 줄어 있어서 크기를 되돌려요
    model.updateMatrixWorld(true);
    const ws = new T.Vector3(); hand.getWorldScale(ws); g.scale.setScalar(1.25 / ws.x);
    dumbbells.push({ g, hand, s });
  }
}
const _q1 = () => new T.Quaternion();
function updateDumbbells() {
  if (!dumbbells.length || !dumbbells[0].g.visible) return;
  rig.updateMatrixWorld(true);
  const rq = _q1(); rig.getWorldQuaternion(rq);
  const hq = _q1();
  for (const d of dumbbells) {
    d.hand.getWorldQuaternion(hq);
    d.g.quaternion.copy(hq.invert().multiply(rq));
    d.g.position.set(0, 0.006, 0.006);
  }
}

/* ---------- 장면별 준비 ---------- */
const W = { x: 0, p: 0, m: 0, v: 0, end: false, endT: 0, yaw: 0 };   // 로딩창 걷기 상태
const G = { t: 0, cheer: 0, sweat: 0, phase: '', cL: 0.12, cR: 0.12, w: 1 };                    // 시작화면 운동 상태
function resetFor(m) {
  fxGroup.clear();
  rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); rig.scale.setScalar(1);
  flat.position.set(0, 0, 0); flat.scale.set(1, 1, 1);
  setLook(1);
  const gym = m === 'gym';
  for (const d of dumbbells) d.g.visible = gym;
  Object.assign(W, { x: 0, p: 0, m: 0, v: 0, end: false, endT: 0, yaw: 0 });
  Object.assign(G, { t: 0, cheer: 0, sweat: 1.2, phase: '', cL: 0.12, cR: 0.12, w: 1 });
  if (gym) { rig.rotation.y = 0.32; play('idle', 0); }
  else { flat.scale.z = 0.03; setLook(0); play('walk', 0); }
}
/* 변신 정도 k: 0 = 빛 없는 그림, 1 = 클레이 입체 */
function setLook(k) {
  mat.color.setScalar(k);
  mat.emissiveIntensity = 1 - k;
  mat.sheen = 0.9 * k;
}

/* 로딩창이 매 장면 알려 줘요: x(캔버스 안 px), m(변신 0~1), v(걷는 빠르기 px/초), end(도착) */
function walk(s) { Object.assign(W, s); }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const backOut = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
let layout = { W: 1, H: 1, cat: 1, foot: 1 };
function updateWalk(dt) {
  const L = layout;
  flat.position.x = (W.x - L.W / 2) / L.cat;
  // 1) 0~0.3 그림처럼 납작·빛 없음 2) 0.3~0.85 두께가 생기며(살짝 튕김) 빛을 받기 시작 3) 끝으로 갈수록 몸을 돌려 입체가 보여요
  const m = W.m;
  const thick = m <= 0.25 ? 0.03 : 0.03 + 0.97 * backOut(Math.min(1, (m - 0.25) / 0.6));
  flat.scale.z = Math.max(0.03, thick);
  setLook(smooth(0.2, 0.85, m));
  if (!W.end) {
    const yawT = 0.75 * smooth(0.45, 1, m);
    W.yaw += (yawT - W.yaw) * Math.min(1, dt * 6);
    const u = W.v / L.cat;                             // 초당 몸길이
    if (u < 0.05) play('idle', 0.25);
    else play('walk', 0.2, false, Math.min(2.6, Math.max(0.6, u / 0.3086)));
  } else {
    W.yaw += (0 - W.yaw) * Math.min(1, dt * 8);
    if (curName !== 'happy') play('happy', 0.2, true);
  }
  rig.rotation.y = W.yaw;
  rig.position.x = 0;
}
/* 시작화면: 번갈아 들기 6번(약 5초) → 아령 들고 스쿼트 2번(3.3초) → 반복 */
const CURL = 0.85, CURLS = 6, SQUAT = acts => (acts.squat ? acts.squat.getClip().duration : 1.67);
function updateGym(dt) {
  G.t += dt;
  const sq = SQUAT(acts), cycle = CURL * CURLS + sq * 2;
  const t = G.freeze != null ? G.freeze : G.t % cycle;          // freeze: 시험용으로 한 장면에 멈춰요(_debug.G.freeze)
  let cL = 0, cR = 0;
  if (G.cheer > 0) {
    G.cheer -= dt;                                          // 기뻐할 땐 팔을 동작에 맡겨요(아래 G.w가 0으로)
    cL = G.cL; cR = G.cR;
    if (G.cheer <= 0) { play('idle', 0.3); G.t = 0; }
  } else if (t < CURL * CURLS) {
    if (G.phase !== 'curl') { G.phase = 'curl'; play('idle', 0.35); }
    const i = Math.floor(t / CURL), k = (t % CURL) / CURL;
    const c = Math.sin(Math.PI * k) ** 1.4;                // 올렸다 내리기
    if (i % 2) cL = c; else cR = c;
    const base = 0.12;
    cL = Math.max(cL, base); cR = Math.max(cR, base);
    // 땀방울: 들 때마다 가끔
    G.sweat -= dt;
    if (G.sweat <= 0) { G.sweat = 1.6 + Math.random(); sweat(); }
  } else {
    if (G.phase !== 'squat') { G.phase = 'squat'; play('squat', 0.35); }
    cL = cR = 0.92;                                         // 아령을 어깨 앞에 들고 앉았다 일어나기
  }
  if (G.manual) { cL = G.manual.L; cR = G.manual.R; }          // 시험용(_debug.G.manual = {L, R})
  // 들기 ↔ 스쿼트, 기뻐하기 ↔ 운동이 바뀔 때 팔이 튀지 않게 부드럽게 따라가요
  const k = Math.min(1, dt * 9);
  G.cL += (cL - G.cL) * k; G.cR += (cR - G.cR) * k;
  G.w += ((G.cheer > 0 ? 0 : 1) - G.w) * Math.min(1, dt * 7);
  poseArm('L', G.cL, G.w); poseArm('R', G.cR, G.w);
  updateFx(dt);
}
function cheer() {
  if (G.cheer > 0) return;
  G.cheer = 1.0; G.phase = '';
  play('happy', 0.2, true);
  for (let i = 0; i < 3; i++) setTimeout(() => sweat(true), i * 90);
}
/* 땀방울(하늘색) · 반짝이(노랑) */
function sweat(star) {
  if (!fxGroup) return;
  const geo = new T.SphereGeometry(star ? 0.016 : 0.018, 10, 8);
  const m = new T.MeshBasicMaterial({ color: star ? 0xFFD84D : 0x8FD3F7, transparent: true, toneMapped: false });
  const d = new T.Mesh(geo, m);
  rig.updateMatrixWorld(true);
  const head = bones.head, p = new T.Vector3();
  if (head) head.getWorldPosition(p); else p.set(0, 0.8, 0);
  const sx = Math.random() < 0.5 ? -1 : 1;
  d.position.set(p.x + sx * (0.14 + Math.random() * 0.05), p.y + 0.12 + Math.random() * 0.05, p.z + 0.05);
  d.scale.set(1, star ? 1 : 1.45, 1);
  d.userData = { vx: sx * (star ? 0.35 : 0.18), vy: star ? 0.55 : 0.25, life: star ? 0.7 : 0.75, t: 0 };
  fxGroup.add(d);
}
function updateFx(dt) {
  for (let i = fxGroup.children.length - 1; i >= 0; i--) {
    const d = fxGroup.children[i], u = d.userData;
    u.t += dt; u.vy -= dt * 1.1;
    d.position.x += u.vx * dt; d.position.y += u.vy * dt;
    d.material.opacity = 1 - Math.max(0, (u.t / u.life - 0.5) * 2);
    if (u.t >= u.life) { fxGroup.remove(d); d.geometry.dispose(); d.material.dispose(); }
  }
}

/* ---------- 카메라·크기 ---------- */
/* 1 = 고양이 키가 화면에서 opt.cat(px). 발바닥(y=0)이 opt.foot(px, 위에서부터)에 오게, 카메라는 수평으로 봐요.
   그래서 z=0 평면의 x는 화면 px과 곧게 대응해요(로딩창 2D 그림과 자리를 맞추려고). */
function resize() {
  if (!container || !renderer) return;
  const cv = renderer.domElement;                       // 캔버스가 칸보다 클 수 있어요(시작화면) → 캔버스 크기로 재요
  const w = cv.clientWidth || container.clientWidth, h = cv.clientHeight || container.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const cat = opt.cat ? opt.cat(w, h) : h * 0.72, foot = opt.foot ? opt.foot(w, h) : h - 4;
  layout = { W: w, H: h, cat, foot };
  const fov = 26, dist = h / (cat * 2 * Math.tan(fov * D2R / 2));
  camera.fov = fov; camera.aspect = w / h;
  const cy = (foot - h / 2) / cat;
  camera.position.set(mode === 'gym' ? (opt.cx || 0) : 0, cy, dist);
  camera.lookAt(camera.position.x, cy, 0);
  camera.updateProjectionMatrix();
}
function watch(el) {
  if (ro) ro.disconnect();
  ro = new ResizeObserver(resize); ro.observe(el);
  if (io) io.disconnect();
  visible = true;
  if ('IntersectionObserver' in window) { io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; }); io.observe(el); }
}

/* ---------- 그리기 반복 ---------- */
function step(dt) {
  if (mode === 'walk') updateWalk(dt);
  mixer.update(dt);
  if (mode === 'gym') updateGym(dt);
  updateDumbbells();
  renderer.render(scene, camera);
}
function frameOnce() { step(0); }
function frame() {
  raf = requestAnimationFrame(frame);
  const n = performance.now(), raw = (n - lastT) / 1000; lastT = n;
  if (!container || document.hidden || !visible || st === 'failed') return;
  step(Math.min(0.05, raw));
  fpsN++; fpsT += raw;
  if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  // 시작화면에서 처음 3초가 너무 느리면 그림으로 돌아가요 (로딩창은 짧아서 재지 않아요)
  if (mode === 'gym' && !slowChecked && raw < 0.25) {
    slowN++; slowT += raw;
    if (slowT >= 3) { slowChecked = true; if (slowN / slowT < 20) fail('slow'); }
  }
}
document.addEventListener('visibilitychange', () => { lastT = performance.now(); });

const intro3d = {
  check, get state() { return st; }, get mode() { return mode; }, mount, walk, unmount, dispose, cheer, on, off,
  get fps() { return fps; },
  // 시험·고장 찾기용
  get _debug() { return { T, scene, camera, rig, flat, bones, arm, W, G, layout, poseArm, dumbbells }; },
};
window.intro3d = intro3d;
export default intro3d;
