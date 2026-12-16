/* =========================================================
   트윈핏(Twinfit) 웹 — 돌봄 · 포만감 · 친밀도 · 홈 상태 카드 (59·60·52·70번, 2026-12-13 결정)
   무브펫(Google Play)과 비교해서 정했어요. 그림체는 따라 하지 않고 화면 구조만 참고해요.
   - 밥 = 식단 기록: 식단을 기록하면 고양이도 같이 먹어요(포만감 +35, 코인 없음).
   - 끼니 시간(8·12·18시)이 지날 때마다 포만감 −35. 코인으로 산 사료·간식을 돌봄 버튼으로 주면 더 차요.
   - 포만감이 30 아래면 친밀도가 하루 −10, 0이면 하루 −30 줄어요(머문 시간만큼). 예외 없음.
   - 친밀도 5단계. 점수가 단계 기준 아래로 떨어지면 바로 내려가요. 단계마다 대사·행동·방 반응이 열려요.
   - 홈: 냥이 방 왼쪽 위 상태 카드(레벨·포만감·기분·하트), 고양이를 누르면 돌봄 버튼이 펼쳐져요.
   포만감·친밀도는 '마지막으로 계산한 때(care.at)'부터 지금까지를 한꺼번에 계산해요(앱이 닫혀 있던 시간도).
   식단·운동 기록을 그대로 읽어서 반영하니, 기록하는 쪽 코드는 손대지 않아도 돼요.
   숫자는 catalog.js 의 CARE · BOND_STAGES · BOND_LINES 에 있어요. 이 파일은 guide.js 다음, app.js 앞에 불러와요.
   ========================================================= */
'use strict';

/* ---------------------------------------------------------
   C1. 기본값
   --------------------------------------------------------- */
function normalizeCare(u) {
  u.care = Object.assign({
    full: CARE.startFull,  // 포만감 0~100
    bond: 0,               // 친밀도 점수 (소수까지 저장, 보여줄 땐 버림)
    at: null,              // 마지막으로 계산한 시각 (처음엔 비워 두고 첫 계산 때 지금으로)
    days: {},              // 날짜별로 받은 친밀도 { 날짜: { ex, exMin, meal, attend, care, pet, play } } (하루 한도용)
    food: {},              // 가진 사료·간식 { feed, snack }
    shown: null,           // 마지막으로 보여준 친밀도 단계 (단계가 바뀌면 알려줘요)
    greet: null,           // 첫 인사를 한 날
    snackDay: null,        // 운동 뒤 '같이 간식 먹자' 장면을 본 날 (하루 한 번, 보상 없음)
    warned: null,          // 위험 경고를 보낸 날 (하루 1번)
  }, u.care || {});
  u.care.food = Object.assign({ feed: 0, snack: 0 }, u.care.food);
  if (u.settings && u.settings.careNotify === undefined) u.settings.careNotify = true; // 위험 경고 휴대폰 알림 (설정에서 꺼요)
}

/* ---------------------------------------------------------
   C2. 친밀도 단계 · 하루 점수
   --------------------------------------------------------- */
function bondStageOf(points) {
  let s = 0;
  BOND_STAGES.forEach((x, i) => { if (points >= x.min) s = i; });
  return s;
}
const bondPoints = u => Math.floor(u.care.bond);
function bondInfo(u) {
  const pts = bondPoints(u), s = bondStageOf(u.care.bond);
  const next = BOND_STAGES[s + 1] || null;
  return { pts, stage: s, name: BOND_STAGES[s].name, next, toNext: next ? next.min - pts : 0, toDrop: s > 0 ? pts - BOND_STAGES[s].min : null };
}
function careDay(u, k = dayKey()) {
  return u.care.days[k] || (u.care.days[k] = { ex: false, exMin: 0, meal: 0, attend: false, care: 0, pet: 0, play: 0 });
}
/** 친밀도를 올려요. 하루 한도를 넘으면 0. 실제로 오른 점수를 돌려줘요 */
function careGain(u, kind, k = dayKey()) {
  const g = CARE.gain, d = careDay(u, k);
  let n = 0;
  if (kind === 'exercise') { if (d.ex) return 0; d.ex = true; n = g.exercise; }
  else if (kind === 'meal') { if (d.meal >= g.mealPerDay) return 0; d.meal++; n = g.meal; }
  else if (kind === 'attend') { if (d.attend) return 0; d.attend = true; n = g.attend; }
  else { // 돌봄: 간식 · 놀기 · 쓰다듬기 (합계 한도 careCap)
    if (kind === 'pet' && d.pet >= g.petPerDay) return 0;
    if (kind === 'play' && d.play >= g.playPerDay) return 0;
    const want = kind === 'snack' ? CARE.foods.snack.bond : g[kind];
    n = Math.min(want, g.careCap - d.care);
    if (n <= 0) return 0;
    d.care += n;
    if (kind === 'pet' || kind === 'play') d[kind]++;
  }
  u.care.bond += n;
  return n;
}
/** 포만감에 따라 하루에 줄어드는 친밀도 */
const bondLossPerDay = full => (full <= 0 ? CARE.lossZero : full < CARE.lowFull ? CARE.lossLow : 0);

/* ---------------------------------------------------------
   C3. 시간 흐름 계산: care.at 부터 T 까지
   끼니 시간(−35)·식단 기록(+35)·운동 기록을 시간 순서로 적용하고, 그 사이 시간만큼 친밀도를 깎아요.
   --------------------------------------------------------- */
const CARE_MAX_CATCHUP = 30 * DAY_MS; // 아주 오래 안 열었으면 최근 30일만 계산해요 (그 전엔 이미 바닥이에요)
function syncCare(u, T = now()) {
  const c = u.care;
  if (!c) return;
  if (c.at == null) { c.at = T; return; } // 처음: 지금부터 시작 (예전 기록은 세지 않아요)
  if (T <= c.at) return;
  const from = c.at, a = Math.max(from, T - CARE_MAX_CATCHUP);
  const ev = [];
  u.meals.forEach(m => { if (m.t > from && m.t <= T) ev.push({ t: Math.max(m.t, a), k: 'meal' }); });
  u.workouts.forEach(w => { if (!w.free && w.t > from && w.t <= T) ev.push({ t: Math.max(w.t, a), k: 'work', sec: w.sec }); });
  for (let k = dayKey(a); k <= dayKey(T); k = addDays(k, 1)) {
    CARE.mealHours.forEach(h => { const bt = parseDay(k) + h * 3600000; if (bt > a && bt <= T) ev.push({ t: bt, k: 'drop' }); });
  }
  ev.sort((x, y) => x.t - y.t || (x.k === 'drop' ? -1 : 1)); // 같은 시각이면 끼니 시간이 먼저
  let cur = a;
  const lose = to => { c.bond = Math.max(0, c.bond - (bondLossPerDay(c.full) * (to - cur)) / DAY_MS); cur = to; };
  ev.forEach(e => {
    lose(e.t);
    const k = dayKey(e.t);
    if (e.k === 'drop') c.full = Math.max(0, c.full - CARE.mealDrop);
    else if (e.k === 'meal') { c.full = Math.min(CARE.fullMax, c.full + CARE.mealFull); careGain(u, 'meal', k); }
    else { const d = careDay(u, k); d.exMin += e.sec / 60; if (d.exMin >= CARE.gain.exerciseMin) careGain(u, 'exercise', k); }
  });
  lose(T);
  c.at = T;
  if (attendedToday(u)) careGain(u, 'attend');
  const cut = addDays(dayKey(T), -CARE.keepDays);
  Object.keys(c.days).forEach(k => { if (k < cut) delete c.days[k]; });
}
/** 오늘 기록한 식단을 지웠을 때: 그 끼니로 찬 포만감과 친밀도를 되돌려요 (기록·지우기를 되풀이해서 채우지 않게) */
function careUnmeal(u, t) {
  const c = u.care;
  if (!c || c.at == null || t > c.at) return; // 아직 계산에 안 들어간 기록
  syncCare(u);
  c.full = Math.max(0, c.full - CARE.mealFull);
  const d = c.days[dayKey(t)];
  if (d && d.meal > 0) { d.meal--; c.bond = Math.max(0, c.bond - CARE.gain.meal); }
}

/* ---------------------------------------------------------
   C4. 기분 게이지 [임시 계산] — 식단·물·운동·돌봄·포만감을 섞어요 (무엇을 넣을지는 아직 정하지 않았어요)
   --------------------------------------------------------- */
function moodScore(u) {
  const [from, to] = rangeOfDay(dayKey());
  const meals = u.meals.filter(m => m.t >= from && m.t < to);
  const n = tag => meals.filter(m => m.tag === tag).length;
  const water = u.water[dayKey()] || 0;
  const d = u.care.days[dayKey()] || { care: 0 };
  let s = 50;
  s += Math.min(20, n('healthy') * 10) - Math.max(0, n('snack') - 1) * 10;
  s += water >= WATER_GOAL ? 10 : water >= 4 ? 5 : 0;
  s += todayStats(u).exMin >= CARE.gain.exerciseMin ? 15 : 0;
  s += Math.min(10, Math.floor(d.care / 2));
  if (u.care.full < CARE.lowFull) s -= 20;
  return clamp(Math.round(s), 0, 100);
}
const moodFace = s => (s >= 75 ? '😻' : s >= 50 ? '😺' : s >= 30 ? '😐' : '😿');

/* ---------------------------------------------------------
   C5. 위험 경고 · 단계 변화 · 첫 인사
   --------------------------------------------------------- */
/** 배고파서 친밀도가 줄고 있고, 단계가 내려가기까지 warnWithin 점 이하 */
function careDanger(u) {
  const b = bondInfo(u);
  return b.stage > 0 && u.care.full < CARE.lowFull && b.toDrop <= CARE.warnWithin;
}
const careable = u => !!(u && u.care && typeof me === 'function' && me() === u); // 내 방에서만 (친구 방 X)
/** 홈을 그리기 전에: 시간을 반영하고 단계 변화·첫 인사를 정해요 (저장은 그린 뒤에) */
function careBeforeHome(u) {
  syncCare(u);
  const c = u.care, s = bondStageOf(c.bond), t = Date.now();
  if (c.shown == null) c.shown = s;
  if (c.shown !== s) {
    state.bondChange = { to: s, up: s > c.shown, until: t + 60000, toast: true };
    c.shown = s;
  }
  if (c.greet !== dayKey()) { c.greet = dayKey(); state.greetUntil = t + 60000; state.greetFx = true; }
  snackTime(u);
}
/* 냥이와 간식 시간 (UI 개선 2026-12-16, 포켓캠프 리뷰의 '주민이랑 같이 밥 먹기'):
   그날 운동을 하고 홈에 처음 돌아오면 하루 한 번 같이 간식을 먹는 짧은 장면. 분위기만 — 포만감·친밀도·재화는 바뀌지 않아요. */
const SNACK_LINES = [
  '{name}, 운동 끝났다냥? 같이 간식 먹자냥 🍪',
  '수고했다냥! 오늘 간식은 반띵이다냥 🍪',
  '땀 흘린 {name} 옆에서 냠냠… 같이 먹으니까 더 맛있다냥 🍪',
  '헬냥이도 응원하느라 배고팠다냥. 같이 먹자냥 🍪',
];
function snackTime(u) {
  const c = u.care, today = dayKey();
  if (c.snackDay === today || state.careSay) return;
  if (!(u.workouts || []).some(w => !w.test && dayKey(w.t) === today)) return;
  c.snackDay = today;
  const line = SNACK_LINES[hashStr(today) % SNACK_LINES.length].replace(/\{name\}/g, esc(nameOf(u)));
  state.careSay = { text: line, until: Date.now() + 9000 };
  state.careFx = { kind: 'snack', until: Date.now() + 2600 };
}
/** 홈을 그린 뒤에: 저장하고, 단계 변화·위험 경고를 알려요 */
function careAfterHome(u) {
  if (!u.care) return;
  saveDB();
  const bc = state.bondChange;
  if (bc && bc.toast) {
    bc.toast = false;
    if (bc.up) { Sound.play('legend'); confetti(40); if (typeof PFX !== 'undefined') PFX.bondUp(); toast(`💕 친밀도가 '${BOND_STAGES[bc.to].name}' 단계가 됐어요! ${BOND_STAGES[bc.to].act}`); }
    else toast(`💔 친밀도가 '${BOND_STAGES[bc.to].name}' 단계로 내려갔어요. 밥을 챙겨 주면 다시 오를 수 있어요`);
  }
  if (careDanger(u) && u.care.warned !== dayKey()) {
    u.care.warned = dayKey();
    saveDB();
    const msg = `배고프다냥… 친밀도가 ${bondInfo(u).toDrop}점 더 줄면 '${BOND_STAGES[bondInfo(u).stage - 1].name}'(으)로 내려가요`;
    toast(`💔 ${msg}`);
    if (u.settings.careNotify && 'Notification' in window && Notification.permission === 'granted') showNotice(msg);
  }
  if (state.greetFx) setTimeout(() => { state.greetFx = false; }, 2500); // 마중 효과는 한 번만
  if (typeof fetchWeather === 'function') fetchWeather();
}

/* ---------------------------------------------------------
   C6. 말풍선 — 우선순위 (2026-12-13 결정):
   돌봄 반응 > 단계 변화 > 배고픔(포만감 30 아래) > 산책 > 휴식일 > 그날 첫 인사 > 평소(식단 기분 · 체형 · 친밀도 · 날씨 대사를 돌아가며)
   --------------------------------------------------------- */
function bondLine(u, kind, stage = bondStageOf(u.care.bond), seed = '') {
  const pool = (BOND_LINES[stage] && BOND_LINES[stage][kind]) || [];
  if (!pool.length) return '';
  const i = hashStr(`${kind}|${seed}|${Math.floor(Date.now() / 45000)}`) % pool.length; // 45초마다 바뀌어요 (다시 그려도 깜빡이지 않게)
  return pool[i].replace(/\{name\}/g, esc(nameOf(u)));
}
function homeBubble(u, ws, mood, st) {
  const t = Date.now(), c = u.care;
  if (state.careSay && state.careSay.until > t) return state.careSay.text;
  if (state.bondChange && state.bondChange.until > t) return state.bondChange.up ? CARE_LINES.up(state.bondChange.to) : CARE_LINES.down(state.bondChange.to);
  if (c.full < CARE.lowFull) return pick2(c.full <= 0 ? CARE_LINES.starving : CARE_LINES.hungry, 'hungry');
  if (ws === 'out') return '헬냥이는 산책 중이에요. 곧 돌아온다냥!';
  if (ws === 'back') return '다녀왔다냥! 선물 가져왔다냥 🎁';
  if (restToday(u)) return restLine(); // 55번 휴식일
  if (state.greetUntil > t) return bondLine(u, 'greet');
  const pool = [mood ? mood.msg : null, st.msg, bondLine(u, 'idle'), typeof weatherLine === 'function' ? weatherLine() : null].filter(Boolean);
  return pool[Math.floor(t / 45000) % pool.length];
}
const pick2 = (arr, seed) => arr[hashStr(`${seed}|${Math.floor(Date.now() / 45000)}`) % arr.length];

/* ---------------------------------------------------------
   C7. 화면 조각: 상태 카드 · 고양이 단추 · 돌봄 버튼 · 하트
   --------------------------------------------------------- */
function heartsHTML(u) {
  const b = bondInfo(u), danger = careDanger(u);
  return BOND_STAGES.map((_, i) => {
    const on = i <= b.stage;
    const broken = danger && i === b.stage;
    return `<i class="ht${on ? ' on' : ''}${broken ? ' broken' : ''}" aria-hidden="true">${broken ? '💔' : on ? '♥' : '♡'}</i>`;
  }).join('');
}
function careCardHTML(u) {
  const b = bondInfo(u), ms = moodScore(u), full = Math.round(u.care.full);
  const danger = careDanger(u);
  return `<div class="care-card${danger ? ' danger' : ''}">
    <div class="cc-row" role="img" aria-label="포만감 ${full} / 100"><span aria-hidden="true">🍚</span><span class="cc-bar full${full < CARE.lowFull ? ' low' : ''}"><i style="width:${full}%"></i></span></div>
    <div class="cc-row" role="img" aria-label="기분 ${ms} / 100"><span aria-hidden="true">${moodFace(ms)}</span><span class="cc-bar mood"><i style="width:${ms}%"></i></span></div>
    <button class="care-hearts" data-action="bond-info" aria-label="친밀도 ${b.name}, ${b.pts}점${danger ? ', 배고파서 줄고 있어요' : ''}. 자세히 보기">${heartsHTML(u)}<span class="cc-name">${b.name}</span></button>
  </div>`;
}
/** 고양이를 감싸는 단추의 class (친밀도 단계 행동 + 방금 한 돌봄 효과) */
function careCatCls(u) {
  const s = bondStageOf(u.care.bond), fx = state.careFx && state.careFx.until > Date.now() ? state.careFx.kind : '';
  return ` cat-btn bond-${s + 1}${fx ? ' fx-' + fx : ''}${state.greetFx && s >= 4 ? ' fx-greet' : ''}`;
}
function careFxHTML() {
  const fx = state.careFx && state.careFx.until > Date.now() ? state.careFx : null;
  if (!fx) return '';
  const art = { pet: '💕', play: '✨', eat: '😋', snack: '🍪', flinch: '❗', purr: '♪' }[fx.kind] || '💕';
  return `<span class="care-pop" aria-hidden="true">${art}<b>${art}</b></span>`;
}
function careRingHTML(u) {
  if (!state.careOpen) return '';
  const f = u.care.food, toy = careToy(u);
  const b = (cls, attrs, emoji, label, sub = '') => `<button type="button" class="cr-btn ${cls}" ${attrs} aria-label="${label}${sub ? ' ' + sub.replace('×', '') + (sub.startsWith('×') ? '개' : '') : ''}"><span aria-hidden="true">${emoji}</span><b aria-hidden="true">${label}</b>${sub ? `<small class="num" aria-hidden="true">${sub}</small>` : ''}</button>`;
  return `<div class="care-ring" role="group" aria-label="돌봄">
    ${b('cr-meal', 'data-action="care-meal"', '🍚', '밥', '식단 기록')}
    ${b('cr-feed', 'data-action="care-give" data-food="feed"', CARE.foods.feed.emoji, '사료', `×${f.feed}`)}
    ${b('cr-snack', 'data-action="care-give" data-food="snack"', CARE.foods.snack.emoji, '간식', `×${f.snack}`)}
    ${b('cr-pet', 'data-action="care-pet"', '✋', '쓰다듬기')}
    ${b('cr-play', 'data-action="care-play"', toy ? ITEMS.find(i => i.id === toy).emoji : '🧸', '놀아주기', toy ? '' : '장난감 필요')}
  </div>`;
}
const careToy = u => CARE.toys.find(id => placedHas(u, id)) || null; // 71번: 방에 놓인 장난감만

/* 냥냥 스토어에 사료·간식 칸 (app.js coinStoreHTML 에서 불러요) */
function careStoreHTML(u) {
  return Object.entries(CARE.foods).map(([k, f]) => {
    const lack = f.price - u.coins;
    return `<article class="card item-card">
      ${u.care.food[k] ? `<span class="owned">${u.care.food[k]}개 보유</span>` : ''}
      <div class="item-art"><span class="emoji" aria-hidden="true">${f.emoji}</span></div>
      <span class="item-en">${k === 'feed' ? 'Food' : 'Treat'}</span>
      <h3 class="item-name">${f.name}</h3>
      <p class="item-desc">${f.desc}</p>
      <p class="item-price"><span class="price">${coinIcon()}<span class="num">${fmtInt(f.price)}</span></span></p>
      ${lack > 0 ? `<button class="btn" disabled>${fmtInt(lack)}코인 부족</button>` : `<button class="btn btn-primary" data-action="care-buy" data-food="${k}" data-n="1">구매하기</button>`}
    </article>`;
  }).join('');
}

/* 친밀도 자세히 (하트를 누르면) */
function bondInfoModal(u) {
  syncCare(u);
  const b = bondInfo(u), d = u.care.days[dayKey()] || careDay(u), g = CARE.gain;
  const rows = BOND_STAGES.map((x, i) => `<li class="${i <= b.stage ? 'on' : ''}"><b>${i <= b.stage ? '♥' : '♡'} ${x.name}</b> <span class="num muted">${fmtInt(x.min)}점</span><br><span class="small">${i <= b.stage ? x.act : '🔒 이 단계가 되면 열려요'}</span></li>`).join('');
  openModal(`<div class="modal-art">💕</div>
    <h3>헬냥이와의 친밀도 · ${b.name}</h3>
    <p><b class="num">${fmtInt(b.pts)}</b>점${b.next ? ` · '${b.next.name}'까지 <b class="num">${fmtInt(b.toNext)}</b>점` : ' · 최고 단계예요'}${b.toDrop != null ? `<br><span class="small muted">${fmtInt(b.toDrop)}점보다 더 줄면 '${BOND_STAGES[b.stage - 1].name}'(으)로 내려가요</span>` : ''}</p>
    ${careDanger(u) ? '<p class="warn-line">💔 배고파서 친밀도가 줄고 있어요. 식단을 기록하거나 사료를 주세요.</p>' : ''}
    <ul class="bond-steps">${rows}</ul>
    <div class="bond-today small"><b>오늘 받은 친밀도</b><br>
      운동 ${d.ex ? `+${g.exercise}` : `0 / ${g.exercise}`} · 끼니 ${d.meal * g.meal} / ${g.meal * g.mealPerDay} · 돌봄 ${d.care} / ${g.careCap} · 출석 ${d.attend ? `+${g.attend}` : `0 / ${g.attend}`}</div>
    <p class="small muted">포만감이 ${CARE.lowFull} 아래면 하루 −${CARE.lossLow}, 0이면 하루 −${CARE.lossZero}씩 줄어요. 끼니 시간(${CARE.mealHours.join('·')}시)이 지나면 배가 고파져요.</p>
    ${protoNote('하루 점수 나눔·단계 이름·대사는 임시값이에요. 단계별 새 자세 그림(비비기·꾹꾹이·배 보이기)은 아직 없어서 움직임 효과로 보여줘요. (catalog.js CARE · BOND_STAGES)', true)}
    <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">닫기</button></div>`);
}

/* ---------------------------------------------------------
   C8. 버튼 동작
   --------------------------------------------------------- */
function careReact(kind, text, fx) {
  state.careSay = { text, until: Date.now() + 6000 };
  state.careFx = { kind: fx || kind, until: Date.now() + 1600 };
  if (typeof uiHide === 'function') uiHide('cat'); // 고양이가 반응하는 동안 UI를 숨겨요(ui-hide.js, 끝나면 저절로 보여요)
}
/* 받침이 있으면 '이', 없으면 '가' (간식이 · 사료가) */
function josaIGa(word) {
  const c = String(word).charCodeAt(String(word).length - 1);
  return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '이' : '가';
}
function buyFoodModal(k) {
  const f = CARE.foods[k], u = me();
  openModal(`<div class="modal-art">${f.emoji}</div>
    <h3>${f.name}${josaIGa(f.name)} 없어요</h3>
    <p>${f.desc}</p>
    <p class="small muted">가진 코인 ${fmtInt(u.coins)}</p>
    <div class="modal-actions two">
      <button class="btn btn-secondary" data-action="care-buy" data-food="${k}" data-n="1"${u.coins < f.price ? ' disabled' : ''}>1개 · ${fmtInt(f.price)}코인</button>
      <button class="btn btn-primary" data-action="care-buy" data-food="${k}" data-n="3"${u.coins < f.price * 3 ? ' disabled' : ''}>3개 · ${fmtInt(f.price * 3)}코인</button>
    </div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">그만두기</button></div>`);
}
Object.assign(featureActions, {
  'care-toggle': () => {
    const u = me();
    if (!u) return;
    state.careOpen = !state.careOpen;
    if (state.careOpen && bondStageOf(u.care.bond) === 0) state.careFx = { kind: 'flinch', until: Date.now() + 900 }; // 낯가림: 움찔
    render();
  },
  'care-meal': () => { state.careOpen = false; go('record'); },
  'care-give': el => {
    const u = me(), k = el.dataset.food, f = CARE.foods[k];
    if (!u || !f) return;
    syncCare(u);
    if (!(u.care.food[k] > 0)) return buyFoodModal(k);
    u.care.food[k]--;
    u.care.full = Math.min(CARE.fullMax, u.care.full + f.full);
    const got = f.bond ? careGain(u, 'snack') : 0;
    careReact('eat', bondLine(u, k === 'snack' ? 'snack' : 'feed', undefined, Date.now()));
    state.careOpen = false; // 행동을 고르면 돌봄 버튼을 닫아요: 버튼이 고양이 반응(모션)을 가리지 않게 (2026-12-15 사용자)
    saveDB(); render(); Sound.play('ok');
    toast(`${f.emoji} ${f.name}을(를) 줬어요 · 포만감 +${f.full}${got ? ` · 친밀도 +${got}` : f.bond ? ' (오늘 돌봄 친밀도는 다 받았어요)' : ''}`);
  },
  'care-buy': el => {
    const u = me(), k = el.dataset.food, f = CARE.foods[k], n = Math.max(1, Number(el.dataset.n) || 1);
    if (!u || !f) return;
    if (u.coins < f.price * n) return needMore('coins');
    u.coins -= f.price * n;
    u.care.food[k] = (u.care.food[k] || 0) + n;
    closeModal(); saveDB(); render(); bumpCoin(); Sound.play('coin');
    toast(`${f.emoji} ${f.name} ${n}개를 샀어요. 고양이를 누르면 줄 수 있어요`);
  },
  'care-pet': () => {
    const u = me();
    if (!u) return;
    syncCare(u);
    const s = bondStageOf(u.care.bond), got = careGain(u, 'pet');
    careReact('pet', bondLine(u, 'pet', s, Date.now()), s === 0 ? 'flinch' : s >= 2 ? 'purr' : 'pet');
    state.careOpen = false; // 반응을 가리지 않게 닫아요
    saveDB(); render(); Sound.play('tick');
    if (got) toast(`✋ 쓰다듬었어요 · 친밀도 +${got}`);
  },
  'care-play': () => {
    const u = me(), toy = careToy(u);
    if (!u) return;
    if (!toy) {
      openModal(`<div class="modal-art">🧸</div><h3>장난감이 필요해요</h3>
        ${CARE.toys.some(id => (u.inventory[id] || 0) > 0)
          ? `<p>놀아 주려면 장난감(장난감 쥐·털실 공)이 방에 놓여 있어야 해요. 보관함에 있으니 '꾸미기'에서 꺼내 놓아 주세요.</p>
        <div class="modal-actions two"><button class="btn btn-ghost" data-action="close-modal">닫기</button><button class="btn btn-primary" data-action="deco-open">꾸미기 열기</button></div>`
          : `<p>놀아 주려면 방에 장난감(장난감 쥐·털실 공)이 있어야 해요. 냥냥 스토어에서 사서 '꾸미기'로 방에 놓아요.</p>
        <div class="modal-actions two"><button class="btn btn-ghost" data-action="close-modal">닫기</button><button class="btn btn-primary" data-action="care-shop">상점 가기</button></div>`}`);
      return;
    }
    syncCare(u);
    const got = careGain(u, 'play');
    careReact('play', bondLine(u, 'play', undefined, Date.now()));
    state.careOpen = false; // 반응을 가리지 않게 닫아요
    saveDB(); render(); Sound.play('ok');
    toast(`${ITEMS.find(i => i.id === toy).emoji} 같이 놀았어요${got ? ` · 친밀도 +${got}` : ' (오늘 놀기 친밀도는 다 받았어요)'}`);
  },
  'care-shop': () => { closeModal(); state.careOpen = false; state.dreamTab = 'shop'; state.shopTab = 'coin'; go('dream'); },
  'bond-info': () => { const u = me(); if (u) bondInfoModal(u); },
});
Object.assign(featureChanges, {
  'care-notify': async el => {
    const u = me();
    if (el.checked && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch (e) { /* 무시 */ }
    }
    u.settings.careNotify = el.checked;
    saveDB(); render();
    if (el.checked && (!('Notification' in window) || Notification.permission !== 'granted')) toast('브라우저 알림이 꺼져 있어서 앱 안에서만 알려 드려요');
  },
});
/* 설정 › 알림 카드에 들어가는 줄 */
function careNotifyRow(u) {
  return `<label class="switch-row" style="margin-top:12px"><span><b>배고픔 경고 알림</b><span class="small muted">헬냥이가 배고파서 친밀도 단계가 곧 내려갈 것 같으면 하루 한 번 알려줘요. 앱 안 알림은 늘 보여요</span></span><input type="checkbox" class="switch" data-change="care-notify"${u.settings.careNotify ? ' checked' : ''}></label>`;
}
