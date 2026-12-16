/* =========================================================
   2D 도트 고양이 (2026-12-16)
   - 그림: assets/pixel/cat/cat-<단계>.png (tools/pixel_cat.py가 만든 스프라이트 시트)
   - 모양: pixel-cat.css (steps() 애니메이션, image-rendering: pixelated)
   - app.js catArt()·catAvatar()가 기본 스킨일 때 PCat.html()·PCat.avatar()를 불러요.
   - 3D가 꺼진 홈 방(.room:not(.is3d))에서는 고양이가 간단한 타이머로 생활해요:
     대기·걷기(좌우로 돌아다니기)·앉기·가끔 낮잠. 돌봄 효과(fx-eat·fx-snack → 먹기,
     fx-play·fx-pet·fx-purr·fx-greet → 기쁨)와 낮잠(.napping → 자기)이 먼저예요.
   - 동작 이름은 catlife.js 생활 동작에 맞춰 idle·walk·sit·sleep·eat·happy 예요.
   ========================================================= */
// 시트의 줄 순서·프레임 수 (tools/pixel_cat.py ACTIONS와 같아야 해요)
const PCAT_ACTIONS = { idle: [0, 6], walk: [1, 8], sit: [2, 4], sleep: [3, 4], eat: [4, 4], happy: [5, 6] };
const PCAT_FRAME = { w: 96, h: 112 };

const PCat = (() => {
  const loaded = new Set();
  const tried = new Set();
  const url = s => `assets/pixel/cat/cat-${s}.png`;
  const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function probe(s) {
    if (tried.has(s)) return;
    tried.add(s);
    const im = new Image();
    im.onload = () => { loaded.add(s); if (typeof scheduleRerender === 'function') scheduleRerender(); };
    im.src = url(s);
  }
  /** 이 단계 시트를 쓸 수 있는지 (아직이면 불러오기 시작하고 false) */
  function ready(s) { probe(s); return loaded.has(s); }

  /* ---------- 방 생활 상태 (화면을 다시 그려도 이어져요) ---------- */
  const RANGE = 42;          // 좌우로 움직이는 폭 (고양이 칸 너비의 %)
  const SPEED = 9;           // 걷는 속도 (%/초)
  const life = { act: 'idle', x: 0, from: 0, to: 0, t0: 0, t1: 0, until: 0, dir: 1 };
  const rand = (a, b) => a + Math.random() * (b - a);

  function nextPlan(t) {
    const r = Math.random();
    if (reduce()) { life.act = 'idle'; life.until = t + 8000; return; }
    if (r < 0.38) { life.act = 'idle'; life.until = t + rand(3500, 7000); }
    else if (r < 0.75) {
      let to = rand(-RANGE, RANGE);
      if (Math.abs(to - life.x) < 12) to = life.x > 0 ? to - RANGE / 2 : to + RANGE / 2;
      to = Math.max(-RANGE, Math.min(RANGE, to));
      life.act = 'walk'; life.from = life.x; life.to = to; life.t0 = t;
      life.t1 = t + (Math.abs(to - life.x) / SPEED) * 1000;
      life.until = life.t1; life.dir = to < life.x ? -1 : 1;
    } else if (r < 0.92) { life.act = 'sit'; life.until = t + rand(5000, 9000); }
    else { life.act = 'sleep'; life.until = t + rand(8000, 14000); }
  }
  function step(t) {
    if (life.act === 'walk') {
      const k = Math.min(1, (t - life.t0) / Math.max(1, life.t1 - life.t0));
      life.x = life.from + (life.to - life.from) * k;
    }
    if (t >= life.until) nextPlan(t);
  }
  /** 돌봄 효과·낮잠이 있으면 그 동작 (걷던 중이면 그 자리에 멈춰요) */
  function forced(slot) {
    const c = slot.classList;
    if (c.contains('fx-eat') || c.contains('fx-snack')) return 'eat';
    if (c.contains('fx-play') || c.contains('fx-pet') || c.contains('fx-purr') || c.contains('fx-greet')) return 'happy';
    if (c.contains('napping')) return 'sleep';
    return '';
  }

  function cls(act, extra = '') { return `pcat pa-${act}${extra}`; }

  /** catArt()가 부르는 그림 HTML. opts.act가 없으면 happy → 기쁨, 아니면 대기 */
  function html(stage, opts = {}) {
    const act = PCAT_ACTIONS[opts.act] ? opts.act : opts.happy ? 'happy' : 'idle';
    const label = `${(typeof STAGES !== 'undefined' && STAGES[stage]) ? STAGES[stage].name + ' ' : ''}고양이${opts.full ? ' (배가 볼록)' : ''}`;
    return `<span class="${cls(act, opts.full ? ' full-belly' : '')}" data-pcat="${stage}" role="img" aria-label="${label}"><i class="pcat-spr" style="background-image:url('${url(stage)}')" aria-hidden="true"></i></span>`;
  }
  /** 동그란 프로필 (대기 첫 칸 얼굴 확대) */
  function avatar(stage) {
    return `<span class="pcat-avatar" style="background-image:url('${url(stage)}')" aria-hidden="true"></span>`;
  }

  /* 홈 방(2D)에 있는 고양이 한 마리에 지금 상태를 입혀요 */
  function apply(t) {
    const el = document.querySelector('.room:not(.is3d) .cat-slot .pcat');
    if (!el) return;
    const slot = el.closest('.cat-slot');
    const f = forced(slot);
    const act = f || life.act;
    const full = el.classList.contains('full-belly') ? ' full-belly' : '';
    const flip = act === 'walk' && life.dir < 0 ? ' flip' : '';
    const want = cls(act, full + flip);
    if (el.className !== want) el.className = want;
    const left = `${life.x.toFixed(1)}%`;
    if (el.style.left !== left) el.style.left = left;
    // 정수배 확대: 칸 높이에 맞는 가장 큰 정수배로 (도트가 고르게 보여요)
    const h = slot.clientHeight;
    if (h >= PCAT_FRAME.h) {
      const px = `${Math.floor(h / PCAT_FRAME.h) * PCAT_FRAME.h}px`;
      if (el.style.height !== px) { el.style.height = px; el.style.marginTop = `${h - parseInt(px, 10)}px`; }
    }
    if (f && life.act === 'walk') { life.act = 'idle'; life.until = t + 3000; } // 돌봄을 받으면 걷기를 멈춰요
  }
  function tick() {
    const t = Date.now();
    if (!document.hidden && document.querySelector('.room:not(.is3d) .cat-slot .pcat')) step(t);
    apply(t);
  }

  function start() {
    for (let s = 0; s < 6; s++) probe(s);
    setInterval(tick, 200);
    // render()가 #view를 통째로 바꿔도 그리기 전에(마이크로태스크) 상태를 다시 입혀요 — 고양이가 가운데로 튀지 않게
    const view = document.getElementById('view');
    if (view && window.MutationObserver) new MutationObserver(() => apply(Date.now())).observe(view, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  return { ready, html, avatar, life, actions: PCAT_ACTIONS };
})();
