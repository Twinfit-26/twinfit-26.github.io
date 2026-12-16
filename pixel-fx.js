/* =========================================================
   도트 연출 공통 (docs/연출_기획.md 2절) — 창구 PFX
   - 파티클: canvas 하나(.pfx-layer)를 필요할 때만 만들고, 파티클이 다 사라지면 지워요.
   - 그림: assets/pixel/fx/ (web/tools/pixel_fx.py 가 만들어요)
   - '움직임 줄이기'(기기) 또는 설정 '연출 줄이기'(u.settings.fxLess)면 모든 연출이 바로 끝 상태로 가요.
   app.js 보다 먼저 불러요. me()·reducedMotion()·bumpCoin()·Sound 는 부를 때 찾아요.
   ========================================================= */
const PFX_PARTICLES = ['star', 'heart', 'paw', 'sparkle', 'coin', 'gem', 'star-normal', 'star-rare', 'star-epic'];
const PFX_FONT = '0123456789+xLVUP!';
const PFX_CELL = 16;
const PFX_DREAM_SHEETS = ['dream-bg', 'dream-cloud', 'dream-door', 'door-light-normal', 'door-light-rare', 'door-light-epic', 'door-light-legend',
  'card-back', 'card-flip', 'card-frame-normal', 'card-frame-rare', 'card-frame-epic', 'card-frame-legend',
  'legend-paw', 'legend-band', 'dream-bg-limited', 'dream-door-limited', 'cloud-blanket', 'light-pillar', 'stamp-paw', 'star-stamp', 'loader-bar', 'dissolve-0', 'dissolve-1', 'dissolve-2', 'dissolve-3'];

const PFX = {
  img: null, ready: false,
  cv: null, ctx: null, parts: [], raf: 0, last: 0,
  cap: 120, slow: 0,
  tap: null, // 마지막으로 누른 곳(코인이 날아갈 출발점)

  load() {
    if (this.img) return;
    this.img = new Image();
    this.img.onload = () => { this.ready = true; };
    this.img.src = 'assets/pixel/fx/particles.png';
    // 뽑기 장면 그림은 조금 뒤에 미리 받아 둬요(처음 뽑을 때 빈 칸이 안 보이게)
    setTimeout(() => PFX_DREAM_SHEETS.forEach(n => { new Image().src = `assets/pixel/fx/${n}.png`; }), 2500);
  },

  /** 연출을 줄여야 하나요? */
  reduced() {
    const rm = typeof reducedMotion === 'function' ? reducedMotion() : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const u = typeof me === 'function' ? me() : null;
    return rm || !!(u && u.settings && u.settings.fxLess);
  },
  /** 뽑기 연출을 짧게 보여 줘야 하나요? */
  short() { const u = typeof me === 'function' ? me() : null; return !!(u && u.settings && u.settings.pullShort); },

  /** 진동: 효과음을 끈 사람·연출 줄이기면 안 해요 */
  buzz(pattern) {
    const u = typeof me === 'function' ? me() : null;
    if (this.reduced() || (u && u.settings && !u.settings.sfx)) return;
    if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* 지원하지 않는 기기 */ } }
  },

  /** 화면 확대 배수: 작은 화면 2배, 큰 화면 3배(정수배라 도트가 고르게) */
  scale() { return Math.min(window.innerWidth, window.innerHeight) >= 700 ? 3 : 2; },

  /* ---------- canvas 층 ---------- */
  layer() {
    if (this.cv) return this.ctx;
    const cv = document.createElement('canvas');
    cv.className = 'pfx-layer';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    this.cv = cv;
    this.ctx = cv.getContext('2d');
    this.resize();
    return this.ctx;
  },
  resize() {
    if (!this.cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.round(window.innerWidth * dpr);
    this.cv.height = Math.round(window.innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  },
  stopAll() {
    this.parts = [];
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (this.cv) { this.cv.remove(); this.cv = null; this.ctx = null; }
  },

  add(p) {
    if (this.parts.length >= this.cap) return false;
    this.parts.push(Object.assign({ age: 0, fps: 8, f0: Math.floor(Math.random() * 4), rot: 0 }, p));
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); }
    return true;
  },

  tick(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    // 저사양: 프레임이 오래 걸리면 최대 개수를 절반으로(한 번만)
    if (dt > 0.034) { if (++this.slow > 20 && this.cap > 60) this.cap = 60; } else this.slow = Math.max(0, this.slow - 1);
    const ctx = this.layer();
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const k = this.scale(), S = PFX_CELL;
    this.parts = this.parts.filter(p => {
      p.age += dt;
      if (p.age < 0) return true; // 아직 출발 전(차례 지연)
      if (p.path) { // 정해진 길(지갑으로 날아가기)
        const u = Math.min(1, p.age / p.dur), e = u * u * (3 - 2 * u);
        const [a, c, b] = p.path;
        p.x = (1 - e) * (1 - e) * a[0] + 2 * (1 - e) * e * c[0] + e * e * b[0];
        p.y = (1 - e) * (1 - e) * a[1] + 2 * (1 - e) * e * c[1] + e * e * b[1];
        if (u >= 1) { if (p.onArrive) p.onArrive(); return false; }
      } else {
        p.vy += (p.g || 0) * dt;
        p.vx *= p.drag || 1;
        p.x += p.vx * dt + (p.sway ? Math.sin(p.age * 3 + p.f0) * p.sway * dt : 0);
        p.y += p.vy * dt;
        if (p.age > p.life || p.y > window.innerHeight + 40) return false;
      }
      const row = Math.max(0, PFX_PARTICLES.indexOf(p.kind));
      const fr = (p.f0 + Math.floor(p.age * p.fps)) % 4;
      const fade = p.life ? Math.min(1, (p.life - p.age) / 0.35) : 1;
      const sz = S * k * (p.size || 1);
      ctx.globalAlpha = Math.max(0, fade);
      if (this.ready) ctx.drawImage(this.img, fr * S, row * S, S, S, Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
      return true;
    });
    ctx.globalAlpha = 1;
    if (this.parts.length) this.raf = requestAnimationFrame(tt => this.tick(tt));
    else this.stopAll();
  },

  /* ---------- 창구 ---------- */
  /** 한 점에서 터지기. kinds: 파티클 이름 배열 */
  burst(x, y, { n = 18, kinds = ['star', 'sparkle'], speed = 260, g = 520, life = 1.1, size = 1 } = {}) {
    if (this.reduced() || !this.ready) return false;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.45 + Math.random() * 0.6);
      this.add({ kind: kinds[i % kinds.length], x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, g, drag: 0.985, life: life * (0.7 + Math.random() * 0.5), size });
    }
    return true;
  },
  /** 위에서 쏟아지기 — confetti() 대신 */
  rain(n = 36, kinds = ['star', 'heart', 'paw', 'sparkle', 'star-rare', 'star-epic']) {
    if (this.reduced() || !this.ready) return false;
    const W = window.innerWidth;
    for (let i = 0; i < n; i++) {
      this.add({ kind: kinds[i % kinds.length], x: Math.random() * W, y: -20 - Math.random() * 60, vx: (Math.random() - 0.5) * 60, vy: 120 + Math.random() * 160,
        g: 140, sway: 50, life: 3.2, age: -Math.random() * 0.4, size: Math.random() < 0.25 ? 1.5 : 1 });
    }
    return true;
  },
  /** 코인(또는 젬)이 출발점에서 지갑으로 날아가요. 다 도착하면 onDone */
  flyTo(from, to = '.wallet', { kind = 'coin', n = 6, onDone } = {}) {
    const target = typeof to === 'string' ? document.querySelector(to) : to;
    if (this.reduced() || !this.ready || !target) { if (onDone) onDone(); return false; }
    const r = target.getBoundingClientRect();
    const b = [r.left + Math.min(r.width, 28) / 2, r.top + r.height / 2];
    const a = from && from.getBoundingClientRect ? (rr => [rr.left + rr.width / 2, rr.top + rr.height / 2])(from.getBoundingClientRect())
      : Array.isArray(from) ? from : (this.tap || [window.innerWidth / 2, window.innerHeight / 2]);
    let left = n;
    for (let i = 0; i < n; i++) {
      const s = [a[0] + (Math.random() - 0.5) * 50, a[1] + (Math.random() - 0.5) * 30];
      const c = [(s[0] + b[0]) / 2 + (Math.random() - 0.5) * 120, Math.min(s[1], b[1]) - 80 - Math.random() * 60];
      this.add({ kind, path: [s, c, b], dur: 0.55 + Math.random() * 0.15, age: -i * 0.06, fps: 10, onArrive: () => {
        if (i === 0 && typeof Sound !== 'undefined') Sound.play('coin-fly');
        if (--left === 0) { this.burst(b[0], b[1], { n: 6, kinds: ['sparkle'], speed: 120, g: 0, life: 0.45 }); if (onDone) onDone(); }
      } });
    }
    return true;
  },
  /** 받은 보상 연출 한 번에: 누른 곳에서 코인이 지갑으로 → 지갑 통통 */
  gain(kind = 'coin', n = 6) {
    const bump = () => { if (typeof bumpCoin === 'function') bumpCoin(); };
    if (this.tap) this.burst(this.tap[0], this.tap[1], { n: 10, kinds: ['sparkle', 'star'], speed: 160, g: 300, life: 0.6 }); // 누른 자리에서 반짝
    if (!this.flyTo(null, '.wallet', { kind, n, onDone: bump })) bump();
  },
  /** 숫자 차르르 올리기 (끝 값은 항상 정확히) */
  countUp(el, from, to, ms = 900, fmt = v => Math.round(v).toLocaleString('ko-KR')) {
    if (!el) return;
    if (this.reduced() || from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = t => {
      if (!el.isConnected || el.dataset.pfxDone) return; // 건너뛰면 멈춰요
      const u = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - u, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  /** 도트 글자(숫자·LV UP 등) HTML. color: 'gold' | 'sky', big: 2배 */
  text(str, { color = 'gold', big = false } = {}) {
    const row = color === 'sky' ? 1 : 0;
    const chars = String(str).split('').map((ch, n) => {
      if (ch === ' ') return '<i class="pfx-ch sp"></i>';
      const i = PFX_FONT.indexOf(ch);
      return i < 0 ? '' : `<i class="pfx-ch" style="--i:${i};--r:${row};--d:${n}"></i>`; // --d: 튀어오르기 차례
    }).join('');
    return `<span class="pfx-text${big ? ' big' : ''}" role="img" aria-label="${String(str).replace(/[<>"&]/g, '')}">${chars}</span>`;
  },
  /** 연출 중 탭하면 onSkip(한 번만). 돌려준 함수를 부르면 감시를 그만둬요 */
  skippable(root, onSkip) {
    let done = false;
    const h = e => { if (done) return; if (e.target.closest && e.target.closest('button, a, input')) return; done = true; off(); onSkip(); };
    const off = () => root.removeEventListener('pointerup', h, true);
    root.addEventListener('pointerup', h, true);
    return off;
  },
};

/* =========================================================
   뽑기 — 꿈속 문 열기 (연출_기획.md 3절 ①, 2단계)
   잠든 헬냥이 → 꿈 구름 → 문틈 빛이 하늘빛에서 등급색까지 → 문 열림·빛 터짐 → 아이템 → onDone()
   결과는 부르기 전에 이미 저장돼 있어야 해요. 탭하면 바로 onDone, '뽑기 연출 짧게'면 약 1초.
   ========================================================= */
const PFX_RANK_STAR = { normal: 'star-normal', rare: 'star-rare', epic: 'star-epic', legend: 'star' };
const PFX_RANK_SOUND = { normal: 'ok', rare: 'rank-rare', epic: 'rank-epic', legend: 'legend-cut' };

Object.assign(PFX, {
  dream({ results, type, onDone }) {
    const order = typeof RANK_ORDER !== 'undefined' ? RANK_ORDER : ['normal', 'rare', 'epic', 'legend'];
    const bestIdx = results.reduce((b, r) => Math.max(b, order.indexOf(r.item.rank)), 0);
    const best = order[bestIdx];
    const pick = results.find(r => r.item.rank === best) || results[0];
    let finished = false, root = null, wob = 0;
    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      clearInterval(wob);
      if (root) root.remove();
      onDone();
    };
    if (this.reduced() || !this.ready) { finish(); return; }

    const u = typeof me === 'function' ? me() : null;
    const stage = u && typeof progressOf === 'function' ? progressOf(u).stage : 0;
    const cat = typeof catArt === 'function' ? catArt(stage, { act: 'sleep' }) : '';
    const thumb = typeof itemThumb === 'function' ? itemThumb(pick.item) : '';
    root = document.createElement('div');
    root.className = `pfx-dream${type === 'limited' ? ' limited' : ''}`;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '헬냥이가 꿈을 꾸는 중이에요. 화면을 누르면 결과로 넘어가요');
    root.innerHTML = `<div class="pd-bg"></div>
      <div class="pd-stage" aria-hidden="true">
        <div class="pd-cloud" style="--f:0"></div>
        <div class="pd-door-box">
          <div class="pd-light r-normal"></div>
          <div class="pd-door" style="--f:0"></div>
          <div class="pd-item">${thumb}</div>
        </div>
        <div class="pd-cat">${cat}${type === 'limited' ? '<i class="pd-blanket"></i>' : ''}<span class="pd-zzz">Z z z</span></div>
      </div>
      <p class="pd-skip">화면을 누르면 넘어가요</p>`;
    document.body.appendChild(root);
    this.skippable(root, finish);
    const $ = sel => root.querySelector(sel);
    const cloud = $('.pd-cloud'), door = $('.pd-door'), light = $('.pd-light'), box = $('.pd-door-box');
    const setRank = r => { light.className = `pd-light r-${r}`; light.style.animation = 'none'; void light.offsetWidth; light.style.animation = ''; }; // 바뀔 때마다 번쩍
    const center = () => { const b = box.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height * 0.55]; };
    const short = this.short();
    // 타임라인 (ms). 짧게: 배경·문이 바로 보이고 1초 안에 끝나요
    const T = short ? { cloud: 0, door: 0, rise: 150, step: 0, open: 250, item: 650, end: 1050 }
      : { cloud: 900, door: 1900, rise: 2250, step: 350, open: 0, item: 0, end: 0 };
    const cut = !short && best === 'legend' && results.length === 1; // 10연 전설은 카드 뒤집을 때 컷인
    if (!short) {
      T.open = T.rise + bestIdx * T.step + 350 + (cut ? 1650 : 0);
      T.item = T.open + 560;
      T.end = T.item + 1000;
    }
    root.classList.add('on');
    if (short) { root.classList.add('quick'); }
    if (typeof Sound !== 'undefined') Sound.play('pull');

    // 구름: 커지는 3프레임 → 일렁임 4프레임 반복
    at(T.cloud, () => {
      cloud.classList.add('show');
      [1, 2].forEach(f => at(f * 180, () => cloud.style.setProperty('--f', f))); // 여기 안의 at()은 지금부터 잰 시간
      at(560, () => { let w = 0; wob = setInterval(() => cloud.style.setProperty('--f', 3 + (w++ % 4)), 220); });
      if (!short) this.rain(10, ['sparkle', 'star-normal']);
    });
    // 문 등장 + 빛이 등급까지 한 단계씩
    at(T.door, () => { box.classList.add('show'); if (typeof Sound !== 'undefined') Sound.play('door'); });
    for (let i = 0; i <= bestIdx; i++) {
      at(T.rise + i * T.step, () => {
        setRank(order[i]);
        if (i > 0 && !short) {
          if (typeof Sound !== 'undefined') Sound.play(i >= 2 ? 'rank-epic' : 'rank-rare');
          if (i >= 2) { root.classList.remove('shake'); void root.offsetWidth; root.classList.add('shake'); this.buzz(i >= 3 ? [80, 40, 160] : 60); }
        }
      });
    }
    if (cut) at(T.open - 1650, () => this.cutIn(root, pick.item));
    // 문 열림 (8프레임) → 빛 터짐
    for (let f = 1; f < 8; f++) at(T.open + f * (short ? 40 : 70), () => door.style.setProperty('--f', f));
    at(T.open + (short ? 160 : 280), () => {
      const [x, y] = center();
      const star = PFX_RANK_STAR[best];
      this.burst(x, y, { n: best === 'legend' ? 40 : bestIdx >= 2 ? 28 : 18, kinds: [star, 'sparkle', star], speed: bestIdx >= 2 ? 340 : 260 });
      if (typeof Sound !== 'undefined') Sound.play(cut ? 'door' : PFX_RANK_SOUND[best]); // 컷인에서 이미 전설 소리·진동을 냈어요
      if (best === 'legend' && !cut) this.buzz([120, 60, 240]);
      root.classList.add('opened');
    });
    // 1회: 아이템이 문에서 튀어나와요 / 10연: 카드 10장이 깔리고 하나씩 뒤집어요(짧게면 바로 결과)
    if (results.length > 1) {
      at(T.item - 200, () => (short ? finish() : this.cards(root, results, finish)));
      return;
    }
    at(T.item, () => root.classList.add('item'));
    at(T.end, finish);
  },

  /** 창 안 요소(sel)에서 등급 별이 터지고, coins>0 이면 그 자리에서 코인이 지갑으로 (산책 선물 등) */
  pop(sel, rank = 'normal', coins = 0) {
    const el = document.querySelector(sel);
    if (!el) return;
    const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const lv = ['normal', 'rare', 'epic', 'legend'].indexOf(rank);
    this.burst(x, y, { n: 10 + Math.max(0, lv) * 8, kinds: [PFX_RANK_STAR[rank] || 'star', 'sparkle'], speed: 200 + Math.max(0, lv) * 40 });
    if (coins > 0) setTimeout(() => this.flyTo([x, y], '.wallet', { n: Math.min(8, 3 + Math.ceil(coins / 20)), onDone: () => { if (typeof bumpCoin === 'function') bumpCoin(); } }), 250);
  },
  /** 출석 도장이 쾅 찍힌 순간: 먼지 반짝 + 짧은 진동 */
  stampPlay() {
    setTimeout(() => {
      const el = document.querySelector('#modal-root .pfx-stamp');
      if (!el) return;
      const b = el.getBoundingClientRect();
      this.burst(b.left + b.width / 2, b.top + b.height * 0.75, { n: 12, kinds: ['sparkle', 'paw'], speed: 170, g: 260, life: 0.7 });
      this.buzz(40);
    }, 300);
  },
  /** 친밀도가 올랐을 때: 방 고양이 둘레에 하트 + 잠깐 기쁨 동작(.fx-purr) */
  bondUp() {
    const slot = document.querySelector('.room .cat-slot');
    if (!slot) return;
    const b = slot.getBoundingClientRect();
    this.burst(b.left + b.width / 2, b.top + b.height * 0.35, { n: 18, kinds: ['heart', 'heart', 'sparkle'], speed: 200, g: 200, life: 1.2 });
    slot.classList.add('fx-purr');
    setTimeout(() => slot.classList.remove('fx-purr'), 2400);
  },

  /* 운동 끝 (연출_기획.md 3절 ④, 6단계): 헬냥이 + 별 도장 칸(star-stamp 48×48 ×5: 0 빈 칸 · 1~4 쾅 → 금별).
     resultHead()를 창 맨 위에 넣고, 창을 연 뒤 resultPlay()가 .result-grid 숫자를 차르르 올리고 별을 0.25초 간격으로 찍어요. 창 누르면 바로 끝 */
  resultHead(cleared, stars) {
    const u = typeof me === 'function' ? me() : null;
    const stage = u && typeof progressOf === 'function' ? progressOf(u).stage : 0;
    const cat = typeof catArt === 'function' ? catArt(stage, { act: cleared ? 'happy' : 'idle' }) : '';
    const slots = cleared ? `<div class="pr-stars" role="img" aria-label="별 ${stars}개">${[0, 1, 2].map(i => `<i class="pr-star${i < stars ? ' get' : ''}"></i>`).join('')}</div>` : '';
    return `<div class="pfx-result${cleared ? ' clear' : ''}"><span class="pr-cat" aria-hidden="true">${cat}</span>${slots}</div>`;
  },
  resultPlay(stars) {
    const modal = document.querySelector('#modal-root .modal');
    if (!modal) return;
    const timers = [], finals = [];
    // 숫자: '12:34'(시간) · '+1,234'(정수) · '56.7'(소수 한 자리) 모양만 올려요. 끝 값은 원래 글자 그대로
    const nums = [...modal.querySelectorAll('.result-grid b.num')];
    nums.forEach((el, k) => {
      const txt = el.textContent.trim();
      let m, fmt, to;
      if ((m = txt.match(/^(\d+):(\d{2})$/))) { to = +m[1] * 60 + +m[2]; fmt = v => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`; }
      else if ((m = txt.match(/^(\+?)([\d,]+)$/))) { to = +m[2].replace(/,/g, ''); const pre = m[1]; fmt = v => pre + Math.round(v).toLocaleString('ko-KR'); }
      else if ((m = txt.match(/^(\d+)\.(\d)$/))) { to = parseFloat(txt); fmt = v => v.toFixed(1); }
      else return;
      finals.push([el, txt]);
      el.textContent = fmt(0);
      timers.push(setTimeout(() => { this.countUp(el, 0, to, 700, fmt); setTimeout(() => { if (el.isConnected) el.textContent = txt; }, 760); }, 150 + k * 150));
    });
    const starEls = [...modal.querySelectorAll('.pr-star.get')];
    starEls.forEach((el, i) => timers.push(setTimeout(() => {
      el.classList.add('on');
      if (typeof Sound !== 'undefined') Sound.play('stamp');
      const b = el.getBoundingClientRect();
      this.burst(b.left + b.width / 2, b.top + b.height / 2, { n: 8 + i * 4, kinds: ['star', 'sparkle'], speed: 170, life: 0.7 });
      this.buzz(30 + i * 20);
    }, 1200 + i * 250)));
    this.skippable(modal, () => {
      timers.forEach(clearTimeout);
      modal.classList.add('pfx-end');
      finals.forEach(([el, txt]) => { el.dataset.pfxDone = '1'; el.textContent = txt; });
      starEls.forEach(el => el.classList.add('on'));
    });
  },

  /** 화면(탭) 전환 때 0.24초 픽셀 디졸브. 처음 그릴 때·연출 줄이기면 안 해요 */
  dissolve(el) {
    if (!el || this.reduced()) return;
    el.classList.remove('pfx-dissolve'); void el.offsetWidth; el.classList.add('pfx-dissolve');
    clearTimeout(this._dis);
    this._dis = setTimeout(() => el.classList.remove('pfx-dissolve'), 300);
  },
  /** 로딩창이 2D일 때: 도트 고양이(걷기 줄)와 도트 막대로 바꿔요. features.js → runLoader() 가 불러요 */
  loader2d(sprite, bar) {
    if (typeof PCat === 'undefined' || !sprite) return;
    const u = typeof me === 'function' ? me() : null;
    const stage = u && typeof progressOf === 'function' ? progressOf(u).stage : 0;
    const url = `assets/pixel/cat/cat-${stage}.png`;
    const apply = () => {
      if (!sprite.isConnected) return;
      sprite.classList.add('pfx-cat');
      sprite.style.backgroundImage = `url('${url}')`;
      if (bar) bar.classList.add('pfx');
    };
    // 앱을 막 켰을 때는 시트가 아직 없어요: 받는 대로 바꾸고, 그 전까지는 예전 걷기 그림
    if (PCat.ready(stage)) apply();
    else { const im = new Image(); im.onload = apply; im.src = url; }
  },

  /* 레벨업 (연출_기획.md 3절 ③, 5단계): 빛 기둥(light-pillar 64×192 ×6) 속 기쁨 헬냥이 + 도트 'LV UP!' + 레벨 숫자 바뀜.
     lvupHead()를 창 맨 위에 넣고, 창을 연 뒤 lvupPlay()로 움직여요. 창을 누르면 바로 끝 모양. 보상 줄(.pfx-drop li)은 CSS로 하나씩 떨어져요 */
  lvupHead(from, to) {
    const u = typeof me === 'function' ? me() : null;
    const stage = u && typeof progressOf === 'function' ? progressOf(u).stage : 0;
    const cat = typeof catArt === 'function' ? catArt(stage, { act: 'happy' }) : '';
    return `<div class="pfx-lvup" aria-hidden="true"><i class="pl-pillar"></i><span class="pl-cat">${cat}</span></div>
      <div class="pl-head"><span class="pfx-hop">${this.text('LV UP!', { big: true })}</span><span class="pl-num">${this.text('LV ' + from, { color: 'sky' })}</span></div>`;
  },
  lvupPlay(from, to) {
    const box = document.querySelector('#modal-root .pfx-lvup');
    if (!box) return;
    const modal = box.closest('.modal') || box.parentElement;
    const num = modal.querySelector('.pl-num');
    const end = () => { modal.classList.add('pfx-end'); if (num && !num.dataset.done) { num.dataset.done = '1'; num.innerHTML = this.text('LV ' + to); num.classList.add('pfx-hop'); } };
    const t = setTimeout(() => { end(); const b = box.getBoundingClientRect(); this.burst(b.left + b.width / 2, b.top + b.height * 0.3, { n: 22, kinds: ['star', 'sparkle', 'star-normal'], speed: 240 }); this.buzz(60); }, 900);
    this.skippable(modal, () => { clearTimeout(t); end(); });
  },

  /* 전설 컷인 (연출_기획.md 3절 ①, 4단계): 금빛 번쩍 → 가로 띠 → 꿈빛(별빛) 앞발이 문을 꾹 밀고 → 손바닥 위로 아이템을 꺼내 내밀어요.
     legend-paw 240×160 ×10 (0~3 밀기 · 4~7 손바닥 위로 · 8~9 내밀기), legend-band 180×160. 약 1.6초, 체형 단계와 무관한 한 그림 */
  cutIn(root, item) {
    if (!root || !root.isConnected) return;
    const thumb = typeof itemThumb === 'function' ? itemThumb(item) : '';
    const el = document.createElement('div');
    el.className = 'pd-cut';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="pd-cut-band"><i class="pd-paw" style="--f:0"></i><span class="pd-cut-item">${thumb}</span></div>`;
    root.appendChild(el);
    const paw = el.querySelector('.pd-paw');
    const live = () => el.isConnected;
    const frame = (ms, f, fn) => setTimeout(() => { if (!live()) return; paw.style.setProperty('--f', f); if (fn) fn(); }, ms);
    if (typeof Sound !== 'undefined') Sound.play('door');
    [0, 1, 2, 3].forEach(f => frame(140 + f * 110, f));
    frame(560, 3, () => {
      const b = paw.getBoundingClientRect();
      this.burst(b.left + b.width * 0.42, b.top + b.height * 0.4, { n: 36, kinds: ['star', 'sparkle', 'star'], speed: 320 });
      if (typeof Sound !== 'undefined') Sound.play('legend-cut');
      this.buzz([120, 60, 240]);
    });
    [4, 5, 6, 7].forEach((f, i) => frame(680 + i * 110, f, f === 5 ? () => el.classList.add('hold') : null));
    [8, 9, 8, 9].forEach((f, i) => frame(1140 + i * 110, f, i === 0 ? () => el.classList.add('offer') : null));
    setTimeout(() => { if (live()) el.classList.add('out'); }, 1480);
    setTimeout(() => el.remove(), 1700);
  },

  /* 10연 카드 (연출_기획.md 3절 ①, 3단계): 뒷면 10장을 3·4·3줄로 깔고, 눌러서 하나씩 / '모두 뒤집기'로 0.1초 차례.
     에픽 이상 뒷면은 살짝 반짝여요(등급 색은 미리 안 보여 줘요). 다 뒤집으면 '결과 보기' → done() */
  cards(root, results, done) {
    const thumb = it => (typeof itemThumb === 'function' ? itemThumb(it) : '');
    const rname = r => (typeof RANKS !== 'undefined' && RANKS[r] ? RANKS[r].name : r);
    const order = typeof RANK_ORDER !== 'undefined' ? RANK_ORDER : ['normal', 'rare', 'epic', 'legend'];
    const card = (r, i) => `<button type="button" class="pd-card${order.indexOf(r.item.rank) >= 2 ? ' glint' : ''}" data-i="${i}" style="--d:${i}" aria-label="${i + 1}번째 카드 뒤집기">
        <i class="pd-back" aria-hidden="true"></i><i class="pd-front r-${r.item.rank}" aria-hidden="true"><span class="pd-thumb">${thumb(r.item)}</span></i></button>`;
    const rows = [[0, 3], [3, 7], [7, 10]].map(([a, b]) => `<div class="pd-row">${results.slice(a, b).map((r, k) => card(r, a + k)).join('')}</div>`).join('');
    const box = document.createElement('div');
    box.className = 'pd-cards';
    box.innerHTML = `${rows}<div class="pd-card-actions"><button type="button" class="btn btn-ghost pd-all">모두 뒤집기</button><button type="button" class="btn btn-primary pd-done" hidden>결과 보기</button></div>`;
    root.appendChild(box);
    root.classList.add('cards');
    const tip = root.querySelector('.pd-skip');
    if (tip) tip.textContent = '카드를 눌러 뒤집어요 · 빈 곳을 누르면 바로 결과로';
    let left = results.length;
    const flip = btn => {
      if (!btn || btn.classList.contains('flipping')) return;
      const r = results[Number(btn.dataset.i)], rank = r.item.rank, lv = order.indexOf(rank);
      btn.classList.add('flipping');
      btn.setAttribute('aria-label', `${rname(rank)} ${r.item.name}`);
      if (typeof Sound !== 'undefined') Sound.play('flip');
      setTimeout(() => btn.classList.add('front'), 170);
      const after = lv >= 3 ? 1700 : 340; // 전설: 앞발 컷인(약 1.6초)을 먼저 보여 줘요
      if (lv >= 3) setTimeout(() => this.cutIn(root, r.item), 200);
      setTimeout(() => {
        if (!btn.isConnected) return;
        const b = btn.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        if (lv >= 2) {
          this.burst(x, y, { n: lv >= 3 ? 30 : 14, kinds: [PFX_RANK_STAR[rank], 'sparkle'], speed: lv >= 3 ? 300 : 200, life: 0.9 });
          if (lv < 3 && typeof Sound !== 'undefined') Sound.play(PFX_RANK_SOUND[rank]); // 전설 소리·진동은 컷인에서
        } else if (lv === 1 && typeof Sound !== 'undefined') Sound.play('rank-rare');
        if (--left === 0) { box.querySelector('.pd-all').hidden = true; const d = box.querySelector('.pd-done'); d.hidden = false; d.focus(); }
      }, after);
    };
    box.addEventListener('click', e => {
      const c = e.target.closest('.pd-card');
      if (c) return flip(c);
      if (e.target.closest('.pd-all')) {
        [...box.querySelectorAll('.pd-card:not(.flipping)')].forEach((c2, k) => setTimeout(() => flip(c2), k * 100));
        return;
      }
      if (e.target.closest('.pd-done')) done();
    });
    const first = box.querySelector('.pd-card');
    if (first) first.focus();
  },
});

PFX.load();
document.addEventListener('pointerdown', e => { PFX.tap = [e.clientX, e.clientY]; }, true);
window.addEventListener('resize', () => PFX.resize());
