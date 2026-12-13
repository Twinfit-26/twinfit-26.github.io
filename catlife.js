/* =========================================================
   트윈핏(Twinfit) 웹 — 3D 헬냥이의 하루 생활 규칙 (3D 최소판, 2026-12-13)
   그림을 그리지 않는 순수 규칙이에요. room3dSpec(u).life(앱 데이터 요약)를 받아
   '첫 장면'과 '다음 행동'을 골라 줘요. 3D 그리기(cat3d.js)는 고른 행동을 실행만 해요.
   - 기획: docs/3D_생활_기획.md 3·4절, 합본 결정 docs/3D_기획.md 10절
   - 새로 저장하는 값은 없어요. 기운·최근 행동·쿨타임은 화면 안에서만 들고 있어요(mem).
   - 최소판 행동: 돌아다니기 L01 · 앉아 쉬기 L02 · 밥 먹기 L04 · 밥 조르기 L05 · 낮잠 L07 · 밤잠 L08 · 공 놀이 L13
     + 첫 장면(산책에서 돌아옴·방금 운동·친밀도 변화·배고픔·첫 인사·밤/휴식일) + 돌봄 반응
   숫자는 모두 [임시]예요. 바꿀 땐 tests.js의 catlife 테스트도 같이 봐요.
   ========================================================= */
'use strict';

const CatLife = (() => {
  /* 시간대 (생활 기획 4-3). 날씨가 켜져 있고 노을·밤이면 그쪽을 먼저 따라요 */
  function todOf(hour, wx) {
    if (wx && wx.tod === 'dusk' && hour >= 15 && hour < 21) return 'evening';
    if (wx && wx.tod === 'night' && hour >= 17 && hour < 23) return 'night';
    if (hour >= 23 || hour < 5) return 'late';
    if (hour < 7) return 'dawn';
    if (hour < 10) return 'morning';
    if (hour < 17) return 'day';
    if (hour < 21) return 'evening';
    return 'night';
  }
  // 끼니 시간(8·12·18시) 전 30분 ~ 후 1시간이면 밥그릇 근처 행동 ×2
  const MEAL_HOURS = [8, 12, 18];
  const mealTime = (hour, min = 0) => MEAL_HOURS.some(h => { const t = hour + min / 60; return t >= h - 0.5 && t < h + 1; });

  /* 자리 이름 (좌표는 cat3d.js SPOTS). 돌아다니기는 아래 자리 중 하나로 가요 */
  const WANDER = ['center', 'front', 'window', 'mat', 'guest', 'friend', 'corner'];

  /* 행동 표. steps = 동작 순서, sec = [최소, 최대] 초 (없으면 동작 한 번), look = 'camera'면 사용자 쪽 보기
     kind: 'run' 뛰는 행동(기운 −15) · 'rest' 잠(기운 +) · 'eat' 먹기(기운 +10) · 'life' 그 밖(기운 −3) */
  const ACTS = {
    wander: { id: 'wander', spot: 'wander', steps: [{ play: 'idle', sec: [3, 6], look: 'around' }], kind: 'life', base: 30 },
    sit:    { id: 'sit', spot: 'here', steps: [{ play: 'sit', sec: [5, 10] }], kind: 'life', base: 20 },
    eat:    { id: 'eat', spot: 'bowl', face: 'camera', steps: [{ play: 'eat', sec: [8, 12], food: true }], kind: 'eat', base: 4, cool: 600 },
    beg:    { id: 'beg', spot: 'bowl', face: 'camera', steps: [{ play: 'beg', sec: [6, 8], look: 'camera' }], kind: 'life', cool: 60 },
    nap:    { id: 'nap', spot: 'bed', face: 'camera', steps: [{ play: 'sleep', sec: [20, 60], sleep: true }], kind: 'rest', base: 6, cool: 300 },
    night:  { id: 'night', spot: 'bed', face: 'camera', steps: [{ play: 'sleep', sec: [600, 600], sleep: true }], kind: 'rest' },
    ball:   { id: 'ball', spot: 'ball', face: 'camera', steps: [{ play: 'play_ball', sec: [8, 15], ball: true }, { play: 'happy' }], kind: 'run', base: 10, cool: 180 },
    // 첫 장면·반응 전용 (점수로 뽑지 않아요)
    back:   { id: 'back', spot: 'center', face: 'camera', steps: [{ play: 'wave', sec: [4, 4], look: 'camera' }, { play: 'sit', sec: [4, 6], look: 'camera' }], kind: 'life' },
    cheer:  { id: 'cheer', spot: 'here', face: 'camera', steps: [{ play: 'happy' }, { play: 'happy' }, { play: 'sit', sec: [6, 8], look: 'camera' }], kind: 'life' },
    sulk:   { id: 'sulk', spot: 'corner', face: 'camera', steps: [{ play: 'sit', sec: [8, 8] }], kind: 'life' },
    hungry: { id: 'hungry', spot: 'bowl', face: 'camera', steps: [{ play: 'beg', sec: [8, 8], look: 'camera' }], kind: 'life' },
    greet0: { id: 'greet0', spot: 'corner', face: 'camera', steps: [{ play: 'sit', sec: [6, 6] }], kind: 'life' },
    greet1: { id: 'greet1', spot: 'here', face: 'camera', steps: [{ play: 'sit', sec: [5, 5], look: 'camera', tail: 'happy' }], kind: 'life' },
    greet2: { id: 'greet2', spot: 'front', face: 'camera', steps: [{ play: 'pet_react', sec: [3, 3], look: 'camera' }], kind: 'life' },
    greet3: { id: 'greet3', spot: 'front', run: true, face: 'camera', steps: [{ play: 'wave', sec: [3, 3], look: 'camera' }], kind: 'life' },
    greet4: { id: 'greet4', spot: 'front', from: 'corner', run: true, face: 'camera', steps: [{ play: 'happy' }, { play: 'wave', sec: [3, 3], look: 'camera' }], kind: 'life' },
    // 돌봄 반응 (care.js careReact의 kind 그대로)
    pet:    { id: 'pet', spot: 'here', face: 'camera', steps: [{ play: 'pet_react', sec: [2.5, 2.5], lids: true, tail: 'happy' }], kind: 'life' },
    purr:   { id: 'purr', spot: 'here', face: 'camera', steps: [{ play: 'pet_react', sec: [3.5, 3.5], lids: true, tail: 'happy' }], kind: 'life' },
    flinch: { id: 'flinch', spot: 'here', face: 'camera', steps: [{ play: 'turn', sec: [0.6, 0.6] }, { play: 'sit', sec: [2, 2] }], kind: 'life' },
    feed:   { id: 'feed', spot: 'bowl', run: true, face: 'camera', steps: [{ play: 'eat', sec: [5, 5], food: true }, { play: 'happy' }], kind: 'eat' },
    play:   { id: 'play', spot: 'ball', run: true, face: 'camera', steps: [{ play: 'play_ball', sec: [5, 5], ball: true, tail: 'happy' }, { play: 'happy' }], kind: 'run' },
    come:   { id: 'come', spot: 'center', run: true, face: 'camera', steps: [{ play: 'idle', sec: [600, 600], look: 'camera' }], kind: 'life' },
  };
  const PICKABLE = ['wander', 'sit', 'eat', 'nap', 'ball'];

  /* 기운 시작값 (생활 기획 4-2) */
  function energyStart(life) {
    const base = { dawn: 50, morning: 70, day: 80, evening: 85, night: 40, late: 20 }[todOf(life.hour, life.wx)];
    let e = base;
    if (life.exMin >= 10) e += 10;
    if (life.mood >= 75) e += 10;
    if (life.rest) e -= 30;
    if (life.full < 30) e -= 20;
    return Math.max(0, Math.min(100, e));
  }
  function newMem(life) { return { recent: [], last: {}, energy: energyStart(life), t: 0 }; }

  /* 첫 장면 (생활 기획 3절, homeBubble과 같은 순서). 고를 것이 없으면 null → next() */
  function opening(life) {
    if (life.walk === 'out') return null;                       // 고양이 없음 (산책 팻말)
    if (life.walk === 'back') return 'back';
    if (life.justWorked) return 'cheer';
    if (life.bondUp === true) return 'cheer';
    if (life.bondUp === false) return 'sulk';
    if (life.full < 30) return 'hungry';
    if (life.rest) return 'nap';                                 // 말풍선(homeBubble)처럼 휴식일이 첫 인사보다 먼저
    if (life.greet) return 'greet' + Math.max(0, Math.min(4, life.bond));
    if (todOf(life.hour, life.wx) === 'late') return 'night';
    return null;
  }

  /* 행동 하나의 점수 (0이면 못 해요) */
  function score(id, life, mem) {
    const a = ACTS[id], tod = todOf(life.hour, life.wx), e = mem.energy;
    if (a.cool && mem.last[id] != null && mem.t - mem.last[id] < a.cool) return 0;
    let s = a.base || 0;
    if (id === 'eat') {
      if (life.full >= 90) return 0;
      s *= 1 + (100 - life.full) / 25;
      if (mealTime(life.hour, life.min)) s *= 2;
    }
    if (id === 'sit' && e < 50) s *= 2;
    if (id === 'nap') {
      if (e < 30) s *= 4;
      if (life.hour >= 13 && life.hour < 15) s *= 2;
      if (life.rest) s *= 4;
      if (life.walk === 'rested') s *= 1.5;
      if (tod === 'morning' || tod === 'evening') s *= 0.5;
      if (tod === 'dawn') s *= 2;
    }
    if (id === 'ball') {
      if (!life.hasBall) return 0;
      if (life.mood >= 75) s *= 1.5;
      if (tod === 'evening' || tod === 'day') s *= 2;
      if (tod === 'dawn' || tod === 'night') s *= 0.5;
      if (e < 30) s *= 0.3; else if (e > 70) s *= 1.5;
      if (life.full < 30) s *= 0.5;
      if (life.rest) s *= 0.3;
      if (life.wx && life.wx.kind === 'rain') s *= 1.5;
    }
    if (id === 'sit' && tod === 'night') s *= 2;
    // 새로움: 바로 앞 행동은 0(돌아다니기·앉기는 0.3), 최근 4개 안이면 0.2
    const i = mem.recent.lastIndexOf(id);
    if (i >= 0) {
      const back = mem.recent.length - 1 - i;
      s *= back === 0 ? (id === 'wander' || id === 'sit' ? 0.3 : 0) : back < 4 ? 0.2 : 1;
    }
    return s;
  }

  /* 다음 행동 고르기. rnd: 0~1 난수 함수 (시험에서 고정할 수 있게) */
  function next(life, mem, rnd = Math.random) {
    const tod = todOf(life.hour, life.wx);
    // 급한 행동: 배고픔 → 조르기, 깊은 밤 → 밤잠, 휴식일 → 낮잠
    const cooling = id => mem.last[id] != null && mem.t - mem.last[id] < ACTS[id].cool;
    if (life.full < 30 && !cooling('beg')) return 'beg';
    if (tod === 'late') return 'night';
    if (life.rest && !cooling('nap')) return 'nap';
    const scores = PICKABLE.map(id => [id, score(id, life, mem)]).filter(([, s]) => s > 0);
    const total = scores.reduce((a, [, s]) => a + s, 0);
    if (!total) return 'wander';
    let r = rnd() * total;
    for (const [id, s] of scores) { r -= s; if (r < 0) return id; }
    return scores[scores.length - 1][0];
  }

  /* 행동을 시작할 때 (cat3d가 불러요): 최근 목록·쿨타임·기운 */
  function begin(id, mem) {
    mem.recent.push(id);
    if (mem.recent.length > 6) mem.recent.shift();
    mem.last[id] = mem.t;
    const k = ACTS[id] ? ACTS[id].kind : 'life';
    mem.energy = Math.max(0, Math.min(100, mem.energy + (k === 'run' ? -15 : k === 'eat' ? 10 : k === 'life' ? -3 : 0)));
  }
  /* 시간이 지날 때: 자는 동안 10초마다 기운 +10 */
  function tick(mem, dt, sleeping) {
    mem.t += dt;
    if (sleeping) mem.energy = Math.min(100, mem.energy + dt);
  }

  /* 행동 안 동작 길이 정하기 */
  const stepSec = (step, rnd = Math.random) => (step.sec ? step.sec[0] + (step.sec[1] - step.sec[0]) * rnd() : 0);
  /* 돌아다닐 자리 고르기 (지금 자리는 빼요) */
  function wanderSpot(cur, life, rnd = Math.random) {
    let pool = WANDER.filter(s => s !== cur);
    if (life.bond === 0) pool = ['corner', 'window', 'center'].filter(s => s !== cur); // 낯가림: 구석 쪽에서만
    return pool[Math.floor(rnd() * pool.length)];
  }

  return { ACTS, PICKABLE, WANDER, todOf, mealTime, energyStart, newMem, opening, score, next, begin, tick, stepSec, wanderSpot };
})();
if (typeof window !== 'undefined') window.CatLife = CatLife;
