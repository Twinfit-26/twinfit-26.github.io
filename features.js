/* =========================================================
   트윈핏(Twinfit) 웹 — 기획 기능 (docs/기능_아이디어.md)
   재화·퀘스트·출석·가챠·꾸미기·교환소·상점·산책·도감·식단·물·일기·설정·로딩창
   - 숫자·콘텐츠는 catalog.js 에 있어요.
   - 이 파일은 app.js 보다 먼저 불러와요. 여기 있는 함수는 화면을 그릴 때 호출돼서,
     app.js 의 me()·render()·toast() 같은 함수를 그대로 써요.
   ========================================================= */
'use strict';

SKINS.forEach(s => { s.cat = 'skin'; });
BACKGROUNDS.forEach(b => { b.cat = 'bg'; });

/* ---------------------------------------------------------
   F1. 시간 (테스트 도구로 날짜를 앞당길 수 있어요)
   --------------------------------------------------------- */
function now() { return Date.now() + ((typeof db !== 'undefined' && db.devOffset) || 0); }
function dayKey(t = now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function parseDay(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime(); }
function addDays(k, n) { const [y, m, d] = k.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n).getTime()); }
function daysBetween(a, b) { return Math.round((parseDay(b) - parseDay(a)) / DAY_MS); }
function weekKey(t = now()) { const d = new Date(t); return addDays(dayKey(t), -((d.getDay() + 6) % 7)); } // 월요일 시작
function rangeOfDay(k) { return [parseDay(k), parseDay(addDays(k, 1))]; }
function rangeOfWeek(k) { return [parseDay(k), parseDay(addDays(k, 7))]; }
function fmtLeft(ms) {
  ms = Math.max(0, ms);
  const d = Math.floor(ms / DAY_MS), h = Math.floor((ms % DAY_MS) / 3600000), m = Math.ceil((ms % 3600000) / 60000);
  if (d > 0) return `${d}일 ${h}시간`;
  if (h > 0) return `${h}시간 ${m}분`;
  return `${m}분`;
}
function fmtMD(k) { const [, m, d] = k.split('-').map(Number); return `${m}월 ${d}일`; }
function hashStr(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; }
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const fmtWon = n => `${n.toLocaleString('ko-KR')}원`;

/* ---------------------------------------------------------
   F2. 사용자 기본값 (예전 기록에도 새 칸을 채워 넣어요)
   --------------------------------------------------------- */
function normalizeExtra(u) {
  u.blankets = u.blankets || 0;
  u.shards = u.shards || 0;
  u.shields = u.shields || 0;
  u.skins = u.skins || ['basic'];
  u.skin = u.skin || 'basic';
  u.bgs = u.bgs || [];
  u.bg = u.bg || 'auto';
  u.character = u.character || 'hellnyang';
  u.pity = u.pity || 0;
  u.gachaLog = u.gachaLog || [];
  u.meals = u.meals || [];
  u.water = u.water || {};
  u.diary = u.diary || [];
  u.attend = u.attend || { days: [], streak: 0, last: null, shielded: [] };
  u.quests = u.quests || { day: null, done: [], week: null, wdone: [] };
  u.ads = u.ads || { day: null, n: 0 };
  if (u.monthly === undefined) u.monthly = null;
  u.seasonPass = u.seasonPass || {};
  u.seasonItems = u.seasonItems || [];
  u.purchases = u.purchases || {};
  u.spentKRW = u.spentKRW || 0;
  if (u.walk === undefined) u.walk = null;
  u.walkDay = u.walkDay || null;
  u.walkLog = u.walkLog || [];
  u.souvenirs = u.souvenirs || {};
  u.dex = u.dex || {};
  u.settings = Object.assign({ sfx: 0.6, bgm: 0, notify: false, notifyAt: '19:00', notified: null, bmiMode: 'number', height: null }, u.settings || {});
}

function seedDemoExtra(u) {
  normalizeExtra(u);
  const today = dayKey(), t = now();
  u.demoV = 2;
  u.blankets = 450; u.shards = 35; u.shields = 1;
  u.skins = ['basic', 'gray', 'calico'];
  u.bgs = ['beach'];
  u.inventory.plant = 1;
  u.pity = 37;
  u.attend = { days: [5, 4, 3, 2, 1].map(n => addDays(today, -n)), streak: 5, last: addDays(today, -1), shielded: [] };
  u.meals = [
    { t: t - DAY_MS - 3600000 * 5, kind: 'food', tag: 'healthy', name: '닭가슴살 100g', kcal: 110 },
    { t: t - DAY_MS, kind: 'quick', tag: 'snack', name: '간식' },
    { t: t - 3600000, kind: 'quick', tag: 'healthy', name: '건강식' },
  ];
  u.water = { [addDays(today, -1)]: 6, [today]: 3 };
  u.diary = [{ t: t - DAY_MS, text: '하이킹 한 시간! 다리가 후들거렸지만 뿌듯했다.', stickers: ['proud', 'strong'], q: DIARY_QUESTIONS[0], a: '포기하지 않은 것' }];
  u.dex = { spot: t - 3 * DAY_MS };
  u.souvenirs = { clover: 1, leaf: 2 };
  u.walkLog = [{ t: t - DAY_MS, min: 60, place: '근처 공원', story: '근처 공원에서 비둘기랑 달리기 시합을 했다냥. 아깝게 졌다냥!', souvenir: 'clover', coins: 80 }];
}

/* ---------------------------------------------------------
   F3. 재화
   --------------------------------------------------------- */
function curIcon(k) { return `<span class="cur-icon cur-${k}" aria-hidden="true">${CURRENCY[k].icon}</span>`; }
function priceTag(k, n) { return `<span class="price-tag">${curIcon(k)}<span class="num">${fmtInt(n)}</span></span>`; }
function wallet(u) {
  const label = `보유 재화: 코인 ${fmtInt(u.coins)}, 구름담요 ${fmtInt(u.blankets)}, 꿈조각 ${fmtInt(u.shards)}. 상점으로 가기`;
  return `<button class="wallet" data-nav="shop" aria-label="${label}">${['coins', 'blankets', 'shards']
    .map(k => `<span class="w-chip">${curIcon(k)}<span class="num">${fmtInt(u[k])}</span></span>`).join('')}</button>`;
}
function grant(u, r) {
  ['coins', 'blankets', 'shards', 'shields'].forEach(k => { if (r[k]) u[k] = (u[k] || 0) + r[k]; });
}
function rewardText(r) {
  const parts = [];
  if (r.coins) parts.push(`코인 ${fmtInt(r.coins)}`);
  if (r.blankets) parts.push(`구름담요 ${fmtInt(r.blankets)}`);
  if (r.shards) parts.push(`꿈조각 ${fmtInt(r.shards)}`);
  if (r.shields) parts.push(`${SHIELD.name} ${r.shields}`);
  return parts.join(' · ');
}

/* 날이 바뀌면 일퀘·광고 횟수를, 주가 바뀌면 주간퀘를 새로 시작해요 */
function syncDay(u) {
  const d = dayKey(), w = weekKey();
  if (u.quests.day !== d) { u.quests.day = d; u.quests.done = []; }
  if (u.quests.week !== w) { u.quests.week = w; u.quests.wdone = []; }
  if (u.ads.day !== d) { u.ads.day = d; u.ads.n = 0; }
}

/* ---------------------------------------------------------
   F4. 스킨·배경·등급 효과
   --------------------------------------------------------- */
const skinById = id => SKINS.find(s => s.id === id);
const bgById = id => BACKGROUNDS.find(b => b.id === id);
const anyItem = id => skinById(id) || bgById(id);
const equippedSkin = u => skinById(u.skin) || SKINS[0];
function seasonBgId(t = now()) {
  const m = new Date(t).getMonth() + 1;
  return BACKGROUNDS.find(b => b.kind === 'season' && b.months.includes(m)).id;
}
const currentBgId = u => (u.bg === 'auto' ? seasonBgId() : u.bg);
function owns(u, item) {
  if (item.cat === 'skin') return u.skins.includes(item.id);
  return !!item.free || u.bgs.includes(item.id);
}
function addOwned(u, item) {
  if (item.cat === 'skin') { if (!u.skins.includes(item.id)) u.skins.push(item.id); }
  else if (!u.bgs.includes(item.id)) u.bgs.push(item.id);
}
function rankBadge(rank) { return rank ? `<span class="rank rank-${rank}">${RANKS[rank].name}</span>` : ''; }
function coinMultiplier(u) {
  const parts = [];
  let mult = 1;
  if (hasSeasonPass(u)) { mult *= SEASON_PASS.coinMult; parts.push(`시즌 패스 ×${SEASON_PASS.coinMult}`); }
  const sk = equippedSkin(u);
  if (sk.rank) { mult *= 1 + RANKS[sk.rank].bonus; parts.push(`${sk.name} +${Math.round(RANKS[sk.rank].bonus * 100)}%`); }
  return { mult, parts };
}
function itemThumb(item, stage = 2) {
  if (item.cat === 'skin') return `<div class="thumb thumb-skin">${catSVG(stage, { skin: item, label: item.name })}</div>`;
  return `<div class="thumb room bg-${item.id}" role="img" aria-label="${esc(item.name)}"><div class="window"></div></div>`;
}

/* ---------------------------------------------------------
   F5. 시즌 패스 · 월정액 · 광고
   --------------------------------------------------------- */
function seasonOf(t = now()) {
  const d = new Date(t), y = d.getFullYear(), idx = Math.floor(d.getMonth() / 2);
  return { id: `${y}-${idx}`, label: `${y}년 ${idx * 2 + 1}~${idx * 2 + 2}월 시즌`, end: new Date(y, idx * 2 + 2, 1).getTime(), item: SEASON_ITEMS[idx] };
}
const hasSeasonPass = u => !!u.seasonPass[seasonOf().id];
const monthlyActive = u => !!(u.monthly && dayKey() <= u.monthly.until);
const monthlyClaimable = u => monthlyActive(u) && !u.monthly.claimed.includes(dayKey());
const monthlyDaysLeft = u => (monthlyActive(u) ? daysBetween(dayKey(), u.monthly.until) + 1 : 0);
const adsLeft = u => AD_REWARD.perDay - u.ads.n;

/* ---------------------------------------------------------
   F6. 한정 출시 (림버스식)
   --------------------------------------------------------- */
function bannerAt(t = now()) {
  const span = BANNER_DAYS * DAY_MS;
  const n = Math.max(0, Math.floor((t - BANNER_START) / span));
  const start = BANNER_START + n * span;
  return { ...BANNERS[n % BANNERS.length], n, start, end: start + span, paidOnlyUntil: start + LIMITED_PAID_ONLY_DAYS * DAY_MS, upcoming: t < start };
}
function firstRelease(id) {
  const i = BANNERS.findIndex(b => b.skin === id || b.bg === id);
  return i < 0 ? null : BANNER_START + i * BANNER_DAYS * DAY_MS;
}
/** 'unreleased'(아직 안 나옴) / 'paid-only'(첫 1주, 유료 가챠로만) / 'open'(코인·꿈조각으로도) */
function limitedPhase(item, t = now()) {
  if (!item.limited) return 'open';
  const r = firstRelease(item.id);
  if (r === null || t < r) return 'unreleased';
  return t < r + LIMITED_PAID_ONLY_DAYS * DAY_MS ? 'paid-only' : 'open';
}

/* ---------------------------------------------------------
   F7. 가챠
   --------------------------------------------------------- */
function rollRank(rates) {
  const keys = RANK_ORDER.filter(k => rates[k]);
  let r = Math.random() * keys.reduce((s, k) => s + rates[k], 0);
  for (const k of keys) { if ((r -= rates[k]) < 0) return k; }
  return keys[0];
}
const standardPool = rank => [...SKINS, ...BACKGROUNDS].filter(x => x.rank === rank && !x.limited);

function pullOne(u, type) {
  const g = GACHA[type], b = bannerAt();
  let rank = rollRank(g.rates), pityHit = false;
  if (type === 'limited') {
    u.pity++;
    if (rank !== 'legend' && u.pity >= g.pity) { rank = 'legend'; pityHit = true; }
  }
  let item;
  if (type === 'limited' && rank === 'legend') item = skinById(b.skin);
  else if (type === 'limited' && rank === 'epic' && Math.random() < g.featuredBgShare) item = bgById(b.bg);
  else item = pick(standardPool(rank));
  if (type === 'limited' && item.id === b.skin) u.pity = 0; // 한정 스킨이 나오면 천장 초기화 [확정]
  const dup = owns(u, item);
  let refund = 0;
  if (dup) {
    refund = type === 'limited' ? RANKS[item.rank].refund : RANKS[item.rank].shard;
    u[g.dup] += refund;
  } else addOwned(u, item);
  u.gachaLog.push({ t: now(), type, id: item.id, dup });
  if (u.gachaLog.length > 300) u.gachaLog.splice(0, u.gachaLog.length - 300);
  return { item, dup, refund, cur: g.dup, pityHit };
}

/* ---------------------------------------------------------
   F8. 기록 통계 · 퀘스트
   --------------------------------------------------------- */
function statsIn(u, [from, to]) {
  const inR = t => t >= from && t < to;
  const ws = u.workouts.filter(w => inR(w.t));
  let water = 0;
  Object.entries(u.water).forEach(([k, n]) => { if (inR(parseDay(k))) water += n; });
  const meals = u.meals.filter(m => inR(m.t)).length;
  const diary = u.diary.filter(d => inR(d.t)).length;
  return {
    exMin: ws.reduce((s, w) => s + w.sec, 0) / 60,
    kcal: ws.reduce((s, w) => s + w.kcal, 0),
    exDays: new Set(ws.map(w => dayKey(w.t))).size,
    meals, diary, water, appActions: meals + diary + water,
  };
}
const todayStats = u => statsIn(u, rangeOfDay(dayKey()));
function dailyQuests() {
  const idx = Math.abs(daysBetween('2026-01-01', dayKey())) % DAILY_APP_QUESTS.length;
  return [...DAILY_QUESTS, DAILY_APP_QUESTS[idx]];
}
function questRows(u) {
  syncDay(u);
  const ds = todayStats(u), ws = statsIn(u, rangeOfWeek(weekKey()));
  const row = (q, s, done) => ({ ...q, cur: Math.min(q.goal, Math.floor(s[q.metric])), ok: s[q.metric] >= q.goal, done: done.includes(q.id) });
  return {
    daily: dailyQuests().map(q => row(q, ds, u.quests.done)),
    weekly: WEEKLY_QUESTS.map(q => row(q, ws, u.quests.wdone)),
  };
}
function claimableCount(u) {
  const q = questRows(u);
  return [...q.daily, ...q.weekly].filter(r => r.ok && !r.done).length + (monthlyClaimable(u) ? 1 : 0);
}

/* ---------------------------------------------------------
   F9. 출석
   --------------------------------------------------------- */
const attendedToday = u => u.attend.days.includes(dayKey());
function checkIn(u) {
  const a = u.attend, today = dayKey();
  if (a.days.includes(today)) return null;
  const notes = [], got = [];
  const gap = a.last ? daysBetween(a.last, today) : null;
  if (gap === 1) a.streak++;
  else if (gap > 1 && a.streak > 0 && u.shields >= gap - 1) {
    const use = gap - 1;
    u.shields -= use;
    for (let i = 1; i <= use; i++) a.shielded.push(addDays(a.last, i));
    a.streak++;
    notes.push(`${SHIELD.emoji} 보호권 ${use}개로 연속 출석을 지켰어요`);
  } else {
    if (gap > 1 && a.streak > 1) notes.push(`연속 출석이 ${a.streak}일에서 끊겼어요. 다시 시작해요!`);
    a.streak = 1;
  }
  a.days.push(today);
  a.last = today;
  grant(u, ATTEND.daily); got.push(rewardText(ATTEND.daily));
  const monthCount = a.days.filter(d => d.slice(0, 7) === today.slice(0, 7)).length;
  ATTEND.monthly.filter(m => m.days === monthCount).forEach(m => { grant(u, m.reward); got.push(`이번 달 ${m.days}일 출석: ${rewardText(m.reward)}`); });
  const s = a.streak, last = ATTEND.streak[ATTEND.streak.length - 1];
  const hit = ATTEND.streak.find(x => x.days === s) || (s > last.days && s % last.days === 0 ? last : null);
  if (hit) { grant(u, hit.reward); got.push(`${s}일 연속 출석: ${rewardText(hit.reward)}`); }
  return { notes, got, streak: s, monthCount };
}

/* ---------------------------------------------------------
   F10. 산책
   --------------------------------------------------------- */
const walkEnd = u => (u.walk ? u.walk.startedAt + u.walk.min * 60000 : 0);
const walkDone = u => !!u.walk && now() >= walkEnd(u);
function walkState(u) {
  if (u.walk) return walkDone(u) ? 'back' : 'out';
  if (u.walkDay === dayKey()) return 'rested';
  return todayStats(u).exMin >= WALK_REQUIRE_MIN ? 'ready' : 'locked';
}
function finishWalk(u) {
  const opt = WALK_OPTIONS.find(o => o.min === u.walk.min) || WALK_OPTIONS[0];
  const rank = rollRank(opt.odds);
  const sv = pick(SOUVENIRS.filter(s => s.rank === rank));
  const story = pick(WALK_STORIES).replace('{place}', opt.place);
  u.souvenirs[sv.id] = (u.souvenirs[sv.id] || 0) + 1;
  u.coins += opt.coins;
  const entry = { t: now(), min: opt.min, place: opt.place, story, souvenir: sv.id, coins: opt.coins };
  u.walkLog.push(entry);
  if (u.walkLog.length > 60) u.walkLog.shift();
  u.walk = null;
  return entry;
}

/* ---------------------------------------------------------
   F11. 손님 (방 물건에 따라 날마다 다른 손님)
   --------------------------------------------------------- */
function guestToday(u) {
  const d = dayKey();
  const ok = GUESTS.filter(g => g.needs.every(id => (u.inventory[id] || 0) > 0));
  if (!ok.length || hashStr(u.id + d) / 4294967296 > GUEST_VISIT_CHANCE) return null;
  return ok[hashStr(d + ':' + u.id) % ok.length];
}

/* ---------------------------------------------------------
   F12. 식단 · 물 → 냥이 기분
   --------------------------------------------------------- */
function moodOf(u) {
  const [from, to] = rangeOfDay(dayKey());
  const meals = u.meals.filter(m => m.t >= from && m.t < to);
  const water = u.water[dayKey()] || 0;
  const n = tag => meals.filter(m => m.tag === tag).length;
  if (n('snack') >= 2 && n('snack') > n('healthy')) return { emoji: '😵', name: '배빵빵', msg: '간식을 많이 먹었다냥… 배가 빵빵하다냥. 같이 걷자냥!', sweat: true };
  if (water >= WATER_GOAL) return { emoji: '💧', name: '촉촉', msg: '물을 듬뿍 마셔서 털까지 촉촉하다냥!', happy: true };
  if (n('healthy') >= 2) return { emoji: '😻', name: '기분 최고', msg: '건강하게 먹었더니 힘이 난다냥!', happy: true };
  if (meals.length && n('healthy') >= n('snack')) return { emoji: '😺', name: '든든', msg: '맛있게 먹었다냥. 오늘도 힘내자냥!' };
  if (meals.length) return { emoji: '😋', name: '냠냠', msg: '간식은 맛있지만… 조금만 먹자냥.' };
  return null;
}
const bmiOf = u => (u.settings.height ? u.currentWeight / Math.pow(u.settings.height / 100, 2) : null);

/* 사진을 작게 줄여서 저장해요 (브라우저 저장 공간이 작아서) */
function fileToThumb(file, max = 320) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽지 못했어요')); };
    img.src = url;
  });
}
const PHOTO_KEEP = 40;
function prunePhotos(u) {
  const withPhoto = [...u.meals.filter(m => m.photo), ...u.workouts.filter(w => w.proof)].sort((a, b) => b.t - a.t);
  withPhoto.slice(PHOTO_KEEP).forEach(x => { delete x.photo; delete x.proof; });
}

/* ---------------------------------------------------------
   F13. 소리 (16번 설정의 효과음·배경음) — 파일 없이 브라우저에서 만들어요
   --------------------------------------------------------- */
const Sound = {
  ctx: null, bgmTimer: null,
  ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },
  tone(f, at, dur, vol, type = 'triangle') {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(c.destination);
    o.start(at); o.stop(at + dur + 0.05);
  },
  play(kind) {
    const u = me();
    const v = u ? u.settings.sfx : 0.5;
    if (!v || !this.ensure()) return;
    const seq = { coin: [988, 1319], stamp: [392, 523, 784], pull: [523, 659, 784], legend: [523, 659, 784, 1047, 1319, 1568], ok: [660, 880], water: [880, 660, 520], tick: [1200] }[kind] || [660];
    seq.forEach((f, i) => this.tone(f, this.ctx.currentTime + i * 0.085, 0.18, 0.2 * v));
  },
  syncBgm() {
    const u = me();
    const v = u ? u.settings.bgm : 0;
    if (v > 0 && !this.bgmTimer && this.ensure()) {
      const notes = [523, 587, 659, 784, 880, 1047];
      let i = 0;
      this.bgmTimer = setInterval(() => {
        const cur = me();
        const vol = cur ? cur.settings.bgm : 0;
        if (!vol || document.hidden) return;
        const f = notes[(i * 3 + (i >> 2)) % notes.length] / (i % 4 === 0 ? 2 : 1);
        this.tone(f, this.ctx.currentTime, 0.9, 0.05 * vol, 'sine');
        i++;
      }, 650);
    } else if (!v && this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
  },
};

/* 운동 알림: 앱이 열려 있을 때 정한 시각에 알려줘요 (실제 푸시 알림은 APK 단계) */
function checkReminder() {
  const u = me();
  if (!u || !u.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const d = new Date(now()), hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (hm >= u.settings.notifyAt && u.settings.notified !== dayKey() && todayStats(u).exMin < 1) {
    u.settings.notified = dayKey();
    saveDB();
    try { new Notification('트윈핏', { body: '운동할 시간이다냥! 헬냥이가 기다리고 있어요 🐾' }); } catch (e) { /* 일부 브라우저는 페이지에서 알림을 막아요 */ }
  }
}

/* ---------------------------------------------------------
   F14. 로딩창 (21번): 픽셀 도트 고양이 → 고화질 고양이
   --------------------------------------------------------- */
const loadState = { total: 0, done: 0 };
function runLoader() {
  const el = document.getElementById('loader');
  if (!el) return;
  const cv = el.querySelector('canvas'), g = cv.getContext('2d'), fill = el.querySelector('.loader-bar i');
  const S = cv.width, small = document.createElement('canvas');
  const hq = new Image();
  let hqOk = false, finished = false;
  hq.onload = () => { hqOk = true; };
  hq.src = 'assets/logo.webp';
  const fit = (ctx, size) => {
    const r = Math.min(size / hq.width, size / hq.height), w = hq.width * r, h = hq.height * r;
    ctx.drawImage(hq, (size - w) / 2, (size - h) / 2, w, h);
  };
  const t0 = performance.now(), MIN = 1600;
  const finish = () => {
    if (finished) return;
    finished = true;
    el.classList.add('done');
    setTimeout(() => el.remove(), 450);
  };
  const step = t => {
    if (finished) return;
    const loaded = loadState.total ? loadState.done / loadState.total : 0;
    const p = Math.min(loaded, (t - t0) / MIN);
    fill.style.width = (p * 100).toFixed(1) + '%';
    if (hqOk) {
      g.clearRect(0, 0, S, S);
      if (p >= 1) { g.imageSmoothingEnabled = true; fit(g, S); }
      else {
        const n = Math.round(16 + Math.pow(p, 2.2) * (S - 16)); // 16칸 도트에서 시작해 점점 고화질로
        small.width = small.height = n;
        const sg = small.getContext('2d');
        sg.clearRect(0, 0, n, n);
        fit(sg, n);
        g.imageSmoothingEnabled = false;
        g.drawImage(small, 0, 0, n, n, 0, 0, S, S);
      }
    }
    if (p >= 1 && (hqOk || t - t0 > 2500)) setTimeout(finish, 280);
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(finish, 6000); // 어떤 경우에도 6초 뒤에는 닫아요
}

/* ---------------------------------------------------------
   F15. 화면 공통 조각
   --------------------------------------------------------- */
function appBar(u) {
  return `<div class="appbar">
    <button class="me-btn" data-nav="me" aria-label="내 정보">${catAvatar(progressOf(u).stage)}</button>
    ${wallet(u)}
  </div>`;
}
function subHead(title, sub, back = 'home') {
  return `<header class="page-head sub">
    <button class="back-btn" data-nav="${back}" aria-label="뒤로">‹</button>
    <div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>
  </header>`;
}
function segTabs(key, tabs, cur) {
  return `<div class="seg seg-${tabs.length}" role="tablist">${tabs.map(([id, label]) =>
    `<button type="button" role="tab" aria-selected="${cur === id}" class="${cur === id ? 'on' : ''}" data-action="set-tab" data-key="${key}" data-tab="${id}">${label}</button>`).join('')}</div>`;
}
function progressBar(cur, goal, label) {
  const pct = goal ? clamp((cur / goal) * 100, 0, 100) : 0;
  return `<div class="mini-bar" role="progressbar" aria-label="${esc(label || '진행도')}" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${cur}"><i style="width:${pct}%"></i></div>`;
}
const protoNote = text => `<p class="proto-note">🧪 ${text}</p>`;

/* 냥이 방 (9번 방꾸미기 + 1번 배경 + 25번 손님 + 28번 시즌 치장템 + 22번 산책) */
function roomHTML(u, p, pop) {
  const owned = ITEMS.filter(it => it.slot && (u.inventory[it.id] || 0) > 0);
  const guest = guestToday(u);
  const season = seasonOf();
  const mobileId = u.seasonItems.includes(season.id) ? season.id : u.seasonItems[u.seasonItems.length - 1];
  const mobile = mobileId ? SEASON_ITEMS[Number(mobileId.split('-')[1])] : null;
  const bg = bgById(currentBgId(u));
  const ws = walkState(u);
  const label = `냥이 방(${bg.name}): ${ws === 'out' ? '헬냥이는 산책 중' : STAGES[p.stage].name + ' 고양이'}${owned.length ? ', ' + owned.map(i => i.name).join(', ') : ''}${guest ? ', 손님 ' + guest.name : ''}`;
  const cat = ws === 'out'
    ? `<div class="away-sign"><span aria-hidden="true">🐾</span><b>산책 중</b><span class="num" data-live="walk">${fmtLeft(walkEnd(u) - now())}</span></div>`
    : `<div class="cat-slot${pop ? ' pop' : ''}${equippedSkin(u).id === 'basic' ? blendCls(ASSETS.cat[p.stage]) : ''}">${catArt(p.stage, { skin: equippedSkin(u) })}</div>`;
  return `<div class="room bg-${bg.id}" role="img" aria-label="${esc(label)}">
      <div class="window"></div>
      <div class="shelf"></div>
      ${mobile ? `<div class="room-mobile" title="${mobile.name}">${mobile.emoji}</div>` : ''}
      ${owned.map(it => `<div class="room-item slot-${it.slot}${blendCls(ASSETS.item[it.id])}" title="${it.name}">${itemArt(it)}${u.inventory[it.id] > 1 ? `<span class="count">×${u.inventory[it.id]}</span>` : ''}</div>`).join('')}
      ${cat}
      ${guest && ws !== 'out' ? `<button class="room-guest" data-action="detail" data-kind="guest" data-id="${guest.id}" title="${esc(guest.name)}">${guest.emoji}</button>` : ''}
      ${ws === 'back' ? '<button class="room-gift" data-nav="walk" aria-label="산책 선물 받기">🎁</button>' : ''}
    </div>`;
}
/* 손님이 처음 오면 도감에 등록해요 (홈을 그린 뒤 호출) */
function noteGuest(u) {
  const g = guestToday(u);
  if (!g || u.dex[g.id] || walkState(u) === 'out') return;
  u.dex[g.id] = now();
  saveDB();
  toast(`${g.emoji} 새 손님 '${g.name}'이(가) 놀러 왔어요! 도감에 등록했어요`);
}

/* 홈의 '오늘 할 일' */
function todayCard(u) {
  const qs = questRows(u);
  const all = [...qs.daily, ...qs.weekly];
  const claim = claimableCount(u);
  const ws = walkState(u);
  const walkSub = { ready: '보낼 수 있어요', out: `${fmtLeft(walkEnd(u) - now())} 남음`, back: '돌아왔어요!', rested: '내일 또 가요', locked: `운동 ${Math.floor(todayStats(u).exMin)}/${WALK_REQUIRE_MIN}분` }[ws];
  const tile = (attrs, emoji, label, sub, dot) => `<button class="sc-tile" ${attrs}>${dot ? '<i class="sc-dot" aria-label="받을 보상 있음"></i>' : ''}<span class="sc-emoji" aria-hidden="true">${emoji}</span><b>${label}</b><span>${sub}</span></button>`;
  return `<section class="card today-card">
    <div class="shortcuts">
      ${attendedToday(u) ? tile('data-nav="quest"', '📅', '출석', `연속 ${u.attend.streak}일`, false) : tile('data-action="check-in"', '📅', '출석', '도장 찍기', true)}
      ${tile('data-nav="quest"', '📜', '퀘스트', `${all.filter(r => r.done).length}/${all.length} 완료`, claim > 0)}
      ${tile('data-nav="walk"', '🐾', '산책', walkSub, ws === 'ready' || ws === 'back')}
      ${tile('data-nav="dex"', '📖', '도감', `손님 ${Object.keys(u.dex).length}/${GUESTS.length}`, false)}
    </div>
  </section>`;
}

/* ---------------------------------------------------------
   F16. 화면: 퀘스트 · 출석 (2·3·4·23·27번)
   --------------------------------------------------------- */
function viewQuest(u) {
  const qs = questRows(u);
  return `${subHead('퀘스트 · 출석', '매일 조금씩, 헬냥이와 함께')}
  ${attendCard(u)}
  <section class="card">
    <div class="card-head"><h3>오늘의 퀘스트</h3><span class="small muted">자정에 바뀌어요</span></div>
    ${questList(qs.daily, 'daily')}
  </section>
  <section class="card">
    <div class="card-head"><h3>이번 주 퀘스트</h3><span class="small muted">월요일에 바뀌어요</span></div>
    ${questList(qs.weekly, 'weekly')}
  </section>
  ${freeBlanketCard(u)}`;
}
function questList(rows, kind) {
  return `<ul class="quest-list">${rows.map(r => `<li class="${r.done ? 'is-done' : ''}">
    <div class="q-main"><b>${r.title}</b><span class="q-reward">${rewardText(r.reward)}</span>${progressBar(r.cur, r.goal, r.title)}<span class="q-num num">${fmtInt(r.cur)} / ${fmtInt(r.goal)}</span></div>
    ${r.done ? '<span class="q-state">완료 ✓</span>'
      : r.ok ? `<button class="btn btn-primary btn-sm" data-action="claim-quest" data-kind="${kind}" data-id="${r.id}">받기</button>`
      : '<span class="q-state muted">진행 중</span>'}
  </li>`).join('')}</ul>`;
}
function attendCard(u) {
  const today = dayKey(), [y, m] = today.split('-').map(Number);
  const first = new Date(y, m - 1, 1), daysIn = new Date(y, m, 0).getDate();
  const monthDays = u.attend.days.filter(d => d.slice(0, 7) === today.slice(0, 7)).length;
  const cells = [];
  for (let i = 0; i < first.getDay(); i++) cells.push('<span class="cal-cell empty"></span>');
  for (let d = 1; d <= daysIn; d++) {
    const k = `${y}-${pad2(m)}-${pad2(d)}`;
    const on = u.attend.days.includes(k), sh = u.attend.shielded.includes(k);
    cells.push(`<span class="cal-cell${on ? ' on' : ''}${sh ? ' shield' : ''}${k === today ? ' today' : ''}" aria-label="${m}월 ${d}일${on ? ' 출석' : sh ? ' 보호권' : ''}"><span class="cal-d">${d}</span>${on ? '<i class="stamp" aria-hidden="true">🐾</i>' : sh ? '<i aria-hidden="true">🛡️</i>' : ''}</span>`);
  }
  const ms = ATTEND.monthly.map(x => `<span class="ms${monthDays >= x.days ? ' got' : ''}"><b>${x.days}일</b>${rewardText(x.reward)}</span>`).join('');
  return `<section class="card attend-card">
    <div class="card-head"><h3>${m}월 출석부</h3><span class="small muted">연속 <b class="num">${u.attend.streak}</b>일 · 이번 달 <b class="num">${monthDays}</b>일</span></div>
    <div class="cal-week" aria-hidden="true">${'일월화수목금토'.split('').map(c => `<span>${c}</span>`).join('')}</div>
    <div class="calendar">${cells.join('')}</div>
    <div class="milestones" aria-label="이번 달 누적 출석 보상">${ms}</div>
    <p class="small muted attend-info">${SHIELD.emoji} ${SHIELD.name} <b class="num">${u.shields}</b>개 · 출석을 하루 빠뜨려도 보호권이 있으면 연속 출석이 이어져요</p>
    ${attendedToday(u) ? '<button class="btn btn-block" disabled>오늘 출석 완료 🐾</button>'
      : `<button class="btn btn-primary btn-block" data-action="check-in">출석 도장 찍기 (+${rewardText(ATTEND.daily)})</button>`}
  </section>`;
}
function freeBlanketCard(u) {
  const ma = monthlyActive(u);
  return `<section class="card">
    <div class="card-head"><h3>오늘의 구름담요</h3></div>
    <div class="row-item">
      <span class="ri-emoji" aria-hidden="true">🌙</span>
      <span class="ri-main"><b>월정액</b><span>${ma ? `매일 구름담요 ${MONTHLY_PASS.daily}개 · ${monthlyDaysLeft(u)}일 남음` : '구독하면 매일 구름담요 100개'}</span></span>
      ${!ma ? '<button class="btn btn-ghost btn-sm" data-action="set-tab-nav" data-key="shopTab" data-tab="pass" data-to="shop">보기</button>'
        : monthlyClaimable(u) ? '<button class="btn btn-primary btn-sm" data-action="claim-monthly">받기</button>'
        : '<span class="q-state">받음 ✓</span>'}
    </div>
    <div class="row-item">
      <span class="ri-emoji" aria-hidden="true">📺</span>
      <span class="ri-main"><b>광고 보고 받기</b><span>코인 ${AD_REWARD.coins} + 구름담요 ${AD_REWARD.blankets} · 오늘 ${adsLeft(u)}/${AD_REWARD.perDay}회 남음</span></span>
      <button class="btn btn-secondary btn-sm" data-action="watch-ad"${adsLeft(u) > 0 ? '' : ' disabled'}>보기</button>
    </div>
  </section>`;
}

/* ---------------------------------------------------------
   F17. 화면: 산책 (22번)
   --------------------------------------------------------- */
function viewWalk(u) {
  const ws = walkState(u), p = progressOf(u), ts = todayStats(u);
  let body;
  if (ws === 'out') {
    const opt = WALK_OPTIONS.find(o => o.min === u.walk.min);
    body = `<div class="walk-scene out"><span class="walk-emoji" aria-hidden="true">🌳🐾🌳</span></div>
      <h3>${opt.place}(으)로 산책 중</h3>
      <p class="clock-sm num" data-live="walk">${fmtLeft(walkEnd(u) - now())}</p>
      <p class="muted small">돌아오면 이야기와 기념품을 가져와요. 앱을 닫아도 산책은 계속돼요.</p>`;
  } else if (ws === 'back') {
    body = `<div class="walk-scene">${catArt(p.stage, { skin: equippedSkin(u), happy: true })}<span class="gift" aria-hidden="true">🎁</span></div>
      <h3>산책에서 돌아왔다냥!</h3>
      <button class="btn btn-primary btn-lg btn-block" data-action="walk-claim">이야기 듣고 선물 받기</button>`;
  } else {
    const can = ws === 'ready';
    body = `<div class="walk-scene">${catArt(p.stage, { skin: equippedSkin(u) })}</div>
      <h3>${ws === 'rested' ? '오늘 산책은 다녀왔어요' : can ? '어디로 산책 갈까요?' : '먼저 운동을 해 볼까요?'}</h3>
      <p class="muted small">${ws === 'rested' ? '내일 또 운동하면 산책을 보낼 수 있어요.'
        : `오늘 운동 ${WALK_REQUIRE_MIN}분을 채우면 하루 한 번 산책을 보낼 수 있어요. (지금 ${Math.floor(ts.exMin)}분)`}</p>
      ${!can && ws === 'locked' ? progressBar(Math.floor(ts.exMin), WALK_REQUIRE_MIN, '오늘 운동 시간') : ''}
      <div class="walk-opts">${WALK_OPTIONS.map(o => `<button class="walk-opt" data-action="walk-start" data-min="${o.min}"${can ? '' : ' disabled'}>
        <b>${o.min < 60 ? o.min + '분' : o.min / 60 + '시간'}</b><span>${o.place}</span>
        <span class="odds">전설 ${o.odds.legend}% · 에픽 ${o.odds.epic}%</span></button>`).join('')}</div>`;
  }
  const log = u.walkLog.slice(-8).reverse();
  return `${subHead('헬냥이 산책', '길게 다녀올수록 좋은 기념품을 가져와요')}
  <section class="card walk-card">${body}</section>
  <section class="card">
    <div class="card-head"><h3>산책 일지</h3><span class="small muted">${u.walkLog.length}번</span></div>
    ${log.length ? `<ul class="walk-log">${log.map(w => {
      const sv = SOUVENIRS.find(s => s.id === w.souvenir);
      return `<li><span class="wl-emoji" aria-hidden="true">${sv ? sv.emoji : '🐾'}</span><div><span class="li-sub">${fmtDateTime(w.t)} · ${w.place}</span><p>${esc(w.story)}</p><span class="li-sub">${sv ? sv.name + ' · ' : ''}코인 +${w.coins}</span></div></li>`;
    }).join('')}</ul>` : '<p class="empty">아직 산책 기록이 없어요.</p>'}
  </section>`;
}

/* ---------------------------------------------------------
   F18. 화면: 도감 (25번 손님 + 산책 기념품)
   --------------------------------------------------------- */
function viewDex(u) {
  const seen = GUESTS.filter(g => u.dex[g.id]).length;
  const svCount = SOUVENIRS.filter(s => u.souvenirs[s.id]).length;
  const need = g => g.needs.map(id => itemById(id).name).join(' + ');
  return `${subHead('도감', '냥이 방에 놀러 온 손님과 산책 기념품')}
  <section class="card">
    <div class="card-head"><h3>손님 도감</h3><span class="small muted num">${seen} / ${GUESTS.length}</span></div>
    <p class="small muted" style="margin:-4px 0 12px">방에 있는 물건에 따라 날마다 다른 손님이 놀러 와요.</p>
    <div class="dex-grid">${GUESTS.map(g => u.dex[g.id]
      ? `<button class="dex-cell" data-action="detail" data-kind="guest" data-id="${g.id}"><span class="dex-art">${g.emoji}</span><b>${g.name}</b></button>`
      : `<div class="dex-cell unknown"><span class="dex-art">?</span><b>???</b><span class="dex-hint">힌트: ${need(g)}</span></div>`).join('')}</div>
  </section>
  <section class="card">
    <div class="card-head"><h3>산책 기념품</h3><span class="small muted num">${svCount} / ${SOUVENIRS.length}</span></div>
    <div class="dex-grid">${SOUVENIRS.map(s => u.souvenirs[s.id]
      ? `<button class="dex-cell" data-action="detail" data-kind="souvenir" data-id="${s.id}"><span class="dex-art">${s.emoji}</span><b>${s.name}</b>${rankBadge(s.rank)}<span class="dex-hint num">×${u.souvenirs[s.id]}</span></button>`
      : `<div class="dex-cell unknown"><span class="dex-art">?</span><b>???</b>${rankBadge(s.rank)}</div>`).join('')}</div>
  </section>`;
}

/* ---------------------------------------------------------
   F19. 화면: 기록 (6번 식단, 26번 물, 15번 일기)
   --------------------------------------------------------- */
function viewRecord(u) {
  const [from, to] = rangeOfDay(dayKey());
  const meals = u.meals.filter(m => m.t >= from && m.t < to);
  const eaten = meals.reduce((s, m) => s + (m.kcal || 0), 0);
  const water = u.water[dayKey()] || 0;
  const mood = moodOf(u);
  const p = progressOf(u);
  const diaries = u.diary.slice(-5).reverse();
  return `${appBar(u)}
  <header class="page-head"><div><h2>오늘의 기록</h2><p>먹고 마신 것에 따라 헬냥이 기분이 바뀌어요</p></div></header>
  <section class="card record-summary">
    <div class="rs-cat">${catArt(p.stage, { skin: equippedSkin(u), happy: mood && mood.happy, sweat: mood && mood.sweat })}</div>
    <div class="rs-main">
      <span class="mood-chip">${mood ? `${mood.emoji} ${mood.name}` : '😺 평온'}</span>
      <p>${mood ? mood.msg : '오늘 뭐 먹었는지 알려 달라냥!'}</p>
      <span class="small muted">식사 ${meals.length}번${eaten ? ` · 약 ${fmtInt(eaten)}kcal` : ''} · 물 ${water}잔</span>
    </div>
  </section>
  <section class="card">
    <div class="card-head"><h3>식단</h3><span class="small muted">편한 방법으로 기록해요</span></div>
    <div class="meal-quick">${Object.entries(MEAL_TAGS).map(([k, t]) => `<button class="meal-btn tag-${k}" data-action="meal-quick" data-tag="${k}"><span aria-hidden="true">${t.emoji}</span>${t.name}</button>`).join('')}</div>
    <div class="meal-more">
      <button class="btn btn-ghost btn-sm" data-action="meal-search">🔍 음식 검색</button>
      <label class="btn btn-ghost btn-sm" role="button" tabindex="0">📷 사진 기록<input type="file" accept="image/*" hidden data-change="meal-photo"></label>
    </div>
    ${meals.length ? `<ul class="list meal-list">${meals.slice().reverse().map(m => `<li>
      ${m.photo ? `<img class="meal-photo" src="${m.photo}" alt="식사 사진">` : `<span class="li-icon tag-${m.tag}" aria-hidden="true">${MEAL_TAGS[m.tag].emoji}</span>`}
      <span class="li-main"><span class="li-title">${esc(m.name || MEAL_TAGS[m.tag].name)}</span><span class="li-sub">${fmtDateTime(m.t)} · ${MEAL_TAGS[m.tag].name}${m.kcal ? ` · ${fmtInt(m.kcal)}kcal` : ''}</span></span>
      <button class="icon-btn" data-action="meal-del" data-t="${m.t}" aria-label="이 기록 지우기">✕</button>
    </li>`).join('')}</ul>` : '<p class="empty">오늘 식단 기록이 아직 없어요.</p>'}
  </section>
  <section class="card water-card">
    <div class="card-head"><h3>물 마시기</h3><span class="small muted num">${water} / ${WATER_GOAL}잔</span></div>
    <div class="water-row">
      <div class="water-cat" data-water-cat>${catArt(p.stage, { skin: equippedSkin(u), happy: true })}<span class="bowl" aria-hidden="true">🥣</span></div>
      <div class="cups" aria-label="오늘 물 ${water}잔">${Array.from({ length: WATER_GOAL }, (_, i) => `<span class="cup${i < water ? ' full' : ''}" aria-hidden="true"></span>`).join('')}</div>
    </div>
    <div class="action-row">
      <button class="btn btn-secondary" data-action="water" data-d="1">💧 물 한 잔 마셨어요</button>
      <button class="btn btn-ghost" data-action="water" data-d="-1"${water ? '' : ' disabled'}>한 잔 빼기</button>
    </div>
  </section>
  <section class="card">
    <div class="card-head"><h3>일기</h3><button class="btn btn-primary btn-sm" data-action="diary-new">✏️ 쓰기</button></div>
    ${diaries.length ? `<ul class="diary-list">${diaries.map(d => `<li>
      <div class="d-head"><span class="li-sub">${fmtDateTime(d.t)}</span><span class="d-stickers">${(d.stickers || []).map(id => (STICKERS.find(s => s.id === id) || {}).emoji || '').join('')}</span></div>
      ${d.text ? `<p>${esc(d.text).replace(/\n/g, '<br>')}</p>` : ''}
      ${d.a ? `<p class="d-qa"><b>Q. ${esc(d.q)}</b><br>${esc(d.a)}</p>` : ''}
    </li>`).join('')}</ul>` : '<p class="empty">오늘 하루를 짧게 남겨 볼까요?</p>'}
  </section>`;
}

/* ---------------------------------------------------------
   F20. 화면: 꿈 (11·12번 가챠, 10·18번 스킨, 1번 배경, 교환소)
   --------------------------------------------------------- */
function viewDream(u) {
  const tab = state.dreamTab || 'gacha';
  const body = tab === 'deco' ? decoHTML(u) : tab === 'exchange' ? exchangeHTML(u) : gachaHTML(u);
  return `${appBar(u)}
  <header class="page-head"><div><h2>꿈</h2><p>운동하고 잠든 헬냥이는 꿈속에서 다른 모습이 돼요</p></div></header>
  ${segTabs('dreamTab', [['gacha', '꿈 뽑기'], ['deco', '꾸미기'], ['exchange', '교환소']], tab)}
  ${body}`;
}
function ratesTable(type) {
  const g = GACHA[type], b = bannerAt();
  const rows = RANK_ORDER.filter(k => g.rates[k]).reverse().map(k => {
    let detail;
    if (type === 'limited' && k === 'legend') detail = `${skinById(b.skin).name} (한정)`;
    else if (type === 'limited' && k === 'epic') {
      const pool = standardPool('epic');
      const each = (g.rates.epic * (1 - g.featuredBgShare)) / pool.length;
      detail = `${bgById(b.bg).name} (한정) ${(g.rates.epic * g.featuredBgShare).toFixed(1)}% · ${pool.map(x => x.name).join(', ')} 각 ${each.toFixed(2)}%`;
    } else {
      const pool = standardPool(k);
      detail = `${pool.map(x => x.name).join(', ')} 각 ${(g.rates[k] / pool.length).toFixed(2)}%`;
    }
    return `<tr><td>${rankBadge(k)}</td><td class="num">${g.rates[k]}%</td><td>${detail}</td></tr>`;
  }).join('');
  return `<details class="rates"><summary>확률 보기</summary>
    <table class="data-table"><tbody>${rows}</tbody></table>
    <p class="small muted">${type === 'limited'
      ? `${g.pity}번째 뽑기에서는 한정 스킨이 확정으로 나와요. 뽑은 횟수는 다음 한정으로 이월되고, 한정 스킨이 나오면 0으로 돌아가요. 이미 가진 것이 나오면 등급에 따라 구름담요(노멀 ${RANKS.normal.refund}·레어 ${RANKS.rare.refund}·에픽 ${RANKS.epic.refund}·전설 ${RANKS.legend.refund}개)로 돌려줘요.`
      : `이미 가진 것이 나오면 꿈조각(노멀 ${RANKS.normal.shard}·레어 ${RANKS.rare.shard}·에픽 ${RANKS.epic.shard}개)으로 돌려줘요.`}</p>
  </details>`;
}
function gachaHTML(u) {
  const b = bannerAt(), skin = skinById(b.skin), bg = bgById(b.bg), G = GACHA.limited, S = GACHA.standard;
  const phase = limitedPhase(skin);
  const pity = u.pity;
  const pullBtns = (type, g) => [1, 10].map(n => `<button class="btn ${n === 10 ? 'btn-primary' : 'btn-ghost'}" data-action="pull" data-type="${type}" data-n="${n}"${b.upcoming && type === 'limited' ? ' disabled' : ''}>${n}회 ${priceTag(g.currency, g.cost * n)}</button>`).join('');
  return `<section class="card banner-card">
    <div class="banner-top"><span class="tag tag-limited">한정 꿈</span><span class="small muted">${b.upcoming ? `${fmtLeft(b.start - now())} 뒤 시작` : `${fmtLeft(b.end - now())} 남음`}</span></div>
    <h3>${b.title}</h3>
    <div class="banner-art room bg-${bg.id}"><div class="window"></div><div class="banner-cat">${catSVG(2, { skin, label: skin.name })}</div></div>
    <p class="banner-items">${rankBadge('legend')} ${skin.name} <span class="muted">·</span> ${rankBadge('epic')} 배경 ${bg.name}</p>
    <p class="limbus ${phase}">${phase === 'paid-only'
      ? `🔒 출시 첫 1주: ${fmtLeft(b.paidOnlyUntil - now())} 동안은 구름담요 뽑기로만 얻을 수 있어요`
      : phase === 'open' ? '🔓 출시 1주가 지나서 교환소에서 코인·꿈조각으로도 얻을 수 있어요' : '곧 공개돼요'}</p>
    <div class="pity"><div class="pity-head"><span>천장</span><b class="num">${pity} / ${G.pity}</b></div>${progressBar(pity, G.pity, '천장 진행도')}<span class="small muted">${G.pity - pity}번 더 뽑으면 한정 스킨 확정 · 다음 한정으로 이월돼요</span></div>
    <div class="pull-row">${pullBtns('limited', G)}</div>
    ${ratesTable('limited')}
  </section>
  <section class="card banner-card">
    <div class="banner-top"><span class="tag">상시 꿈</span><span class="small muted">코인으로 뽑아요</span></div>
    <h3>매일 밤 꾸는 꿈</h3>
    <p class="small muted" style="margin:4px 0 12px">털색·품종 스킨, 다른 동물 꿈, 테마 배경이 나와요.</p>
    <div class="pull-row">${pullBtns('standard', S)}</div>
    ${ratesTable('standard')}
  </section>
  ${protoNote('가챠 확률·상시 뽑기 가격·중복 환급량은 아직 정하지 않아 임시값이에요 (catalog.js).')}`;
}
function decoHTML(u) {
  const cur = equippedSkin(u);
  const bonus = coinMultiplier(u);
  const skinCell = s => {
    const own = owns(u, s), on = u.skin === s.id;
    return `<button class="deco-cell${own ? '' : ' locked'}${on ? ' on' : ''}" data-action="detail" data-kind="skin" data-id="${s.id}">
      ${itemThumb(s)}<b>${s.name}</b>${s.rank ? rankBadge(s.rank) : '<span class="rank">기본</span>'}${on ? '<span class="eq">장착 중</span>' : own ? '' : '<span class="lock" aria-label="아직 없음">🔒</span>'}</button>`;
  };
  const bgCell = b => {
    const own = owns(u, b), on = u.bg === b.id;
    return `<button class="deco-cell${own ? '' : ' locked'}${on ? ' on' : ''}" data-action="detail" data-kind="bg" data-id="${b.id}">
      ${itemThumb(b)}<b>${b.name}</b>${b.rank ? rankBadge(b.rank) : `<span class="rank">${b.kind === 'season' ? '계절' : '기본'}</span>`}${on ? '<span class="eq">사용 중</span>' : own ? '' : '<span class="lock" aria-label="아직 없음">🔒</span>'}</button>`;
  };
  const visibleSkins = SKINS.filter(s => !s.limited || limitedPhase(s) !== 'unreleased' || owns(u, s));
  const visibleBgs = BACKGROUNDS.filter(b => !b.limited || limitedPhase(b) !== 'unreleased' || owns(u, b));
  return `<section class="card">
    <div class="card-head"><h3>캐릭터</h3></div>
    <div class="char-row">${CHARACTERS.map(c => `<div class="char-cell${c.ready ? ' on' : ' locked'}">
      <div class="char-art">${c.ready ? catSVG(2, { skin: cur, label: c.name }) : '<span aria-hidden="true">❔</span>'}</div>
      <b>${c.name}</b><span class="small muted">${c.ready ? c.kind : `준비 중 · 꿈조각 ${fmtInt(NEW_CHARACTER_SHARD_PRICE)}`}</span></div>`).join('')}</div>
  </section>
  <section class="card">
    <div class="card-head"><h3>스킨</h3><span class="small muted">${u.skins.length} / ${SKINS.length}</span></div>
    <p class="small muted" style="margin:-4px 0 12px">등급이 높은 스킨을 입으면 운동 코인이 더 나와요. 지금 ${bonus.parts.length ? bonus.parts.join(' · ') : '보너스 없음'}</p>
    <div class="deco-grid">${visibleSkins.map(skinCell).join('')}</div>
  </section>
  <section class="card">
    <div class="card-head"><h3>배경</h3></div>
    <button class="deco-auto${u.bg === 'auto' ? ' on' : ''}" data-action="equip-bg" data-id="auto">
      ${itemThumb(bgById(seasonBgId()))}<span><b>계절 따라 자동</b><span class="small muted">지금은 ${bgById(seasonBgId()).name}</span></span>${u.bg === 'auto' ? '<span class="eq">사용 중</span>' : ''}</button>
    <div class="deco-grid">${visibleBgs.map(bgCell).join('')}</div>
  </section>`;
}
function exchangeHTML(u) {
  const items = [...SKINS, ...BACKGROUNDS].filter(x => x.rank && !owns(u, x));
  const row = x => {
    const phase = limitedPhase(x);
    if (phase === 'unreleased') return '';
    const sp = RANKS[x.rank].shardPrice;
    const cp = x.limited ? LIMITED_COIN_PRICE[x.rank] : null;
    const locked = phase === 'paid-only';
    return `<li class="ex-row">
      ${itemThumb(x)}
      <span class="ri-main"><b>${x.name}</b><span>${rankBadge(x.rank)} ${x.cat === 'skin' ? '스킨' : '배경'}${x.limited ? ' · 한정' : ''}</span>
        ${locked ? `<span class="small limbus paid-only">🔒 출시 첫 1주라 ${fmtLeft(firstRelease(x.id) + LIMITED_PAID_ONLY_DAYS * DAY_MS - now())} 뒤 열려요</span>` : ''}</span>
      <span class="ex-btns">
        <button class="btn btn-sm ${u.shards >= sp && !locked ? 'btn-primary' : 'btn-ghost'}" data-action="exchange" data-id="${x.id}" data-cur="shards"${locked ? ' disabled' : ''}>${priceTag('shards', sp)}</button>
        ${cp ? `<button class="btn btn-sm btn-ghost" data-action="exchange" data-id="${x.id}" data-cur="coins"${locked ? ' disabled' : ''}>${priceTag('coins', cp)}</button>` : ''}
      </span>
    </li>`;
  };
  return `<section class="card">
    <div class="card-head"><h3>꿈조각 교환소</h3><span class="w-chip">${curIcon('shards')}<span class="num">${fmtInt(u.shards)}</span></span></div>
    <p class="small muted" style="margin:-4px 0 12px">상시 꿈에서 이미 꾼 꿈이 또 나오면 부서져서 꿈조각이 돼요. 한정은 출시 1주 뒤부터 교환할 수 있어요.</p>
    <ul class="ex-list">
      <li class="ex-row">
        <div class="thumb thumb-skin q" aria-hidden="true">❔</div>
        <span class="ri-main"><b>새 캐릭터</b><span class="small muted">준비 중이에요</span></span>
        <span class="ex-btns"><button class="btn btn-sm" disabled>${priceTag('shards', NEW_CHARACTER_SHARD_PRICE)}</button></span>
      </li>
      ${items.map(row).join('') || ''}
    </ul>
    ${items.length ? '' : '<p class="empty">교환할 수 있는 걸 모두 모았어요!</p>'}
  </section>`;
}

/* ---------------------------------------------------------
   F21. 화면: 상점 (코인 스토어, 구름담요, 월정액·시즌 패스)
   --------------------------------------------------------- */
function viewShop(u) {
  const tab = state.shopTab || 'coin';
  const body = tab === 'blanket' ? blanketShopHTML(u) : tab === 'pass' ? passShopHTML(u) : coinStoreHTML(u);
  return `${appBar(u)}
  <header class="page-head"><div><h2>상점</h2><p>${tab === 'coin' ? '산 물건은 홈 화면 냥이 방에 놓여요' : '프로토타입이라 실제 결제는 되지 않아요'}</p></div></header>
  ${segTabs('shopTab', [['coin', '냥냥 스토어'], ['blanket', '구름담요'], ['pass', '패스']], tab)}
  ${body}`;
}
function blanketShopHTML(u) {
  return `<section class="card">
    <div class="row-item">
      <span class="ri-emoji" aria-hidden="true">📺</span>
      <span class="ri-main"><b>광고 보고 받기</b><span>코인 ${AD_REWARD.coins} + 구름담요 ${AD_REWARD.blankets} · 오늘 ${adsLeft(u)}/${AD_REWARD.perDay}회 남음</span></span>
      <button class="btn btn-secondary btn-sm" data-action="watch-ad"${adsLeft(u) > 0 ? '' : ' disabled'}>보기</button>
    </div>
  </section>
  <section class="card">
    <div class="card-head"><h3>구름담요</h3><span class="small muted">가챠 1회 = 150개</span></div>
    <p class="small muted" style="margin:-4px 0 12px">구름처럼 폭신한 담요를 덮으면 더 특별한 꿈(한정 스킨)을 꿔요. 상품마다 처음 살 때 한 번은 2배로 줘요.</p>
    <ul class="bundle-list">${BLANKET_BUNDLES.map(bd => {
      const first = !u.purchases[bd.id];
      return `<li class="bundle">
        <span class="bd-art" aria-hidden="true">${'☁'.repeat(Math.min(5, BLANKET_BUNDLES.indexOf(bd) + 1))}</span>
        <span class="ri-main"><b class="num">구름담요 ${fmtInt(bd.amount)}개${first ? ` <span class="x2">첫 구매 2배 → ${fmtInt(bd.amount * 2)}</span>` : ''}</b><span>${bd.note}</span></span>
        <button class="btn btn-primary btn-sm" data-action="buy-bundle" data-id="${bd.id}">${fmtWon(bd.price)}</button>
      </li>`;
    }).join('')}</ul>
  </section>
  ${protoNote(`결제 버튼을 누르면 결제한 것으로 처리해요. 지금까지 결제한 것으로 친 금액: ${fmtWon(u.spentKRW)}`)}`;
}
function passShopHTML(u) {
  const ma = monthlyActive(u), se = seasonOf(), sp = hasSeasonPass(u);
  return `<section class="card pass-card">
    <div class="pass-head"><span class="pass-emoji" aria-hidden="true">🌙</span><div><h3>월정액</h3><span class="small muted">${fmtWon(MONTHLY_PASS.price)} · ${MONTHLY_PASS.days}일</span></div></div>
    <p>한 달 동안 매일 접속하면 구름담요 <b>${MONTHLY_PASS.daily}개</b>를 받아요. 일퀘(50개)와 합치면 하루 가챠 1회분이에요.</p>
    ${ma ? `<p class="pass-status">이용 중 · ${monthlyDaysLeft(u)}일 남음 (${fmtMD(u.monthly.until)}까지)</p>` : ''}
    <div class="action-row">
      ${ma && monthlyClaimable(u) ? '<button class="btn btn-secondary" data-action="claim-monthly">오늘 보상 받기</button>' : ma ? '<button class="btn" disabled>오늘 받음 ✓</button>' : ''}
      <button class="btn btn-primary" data-action="buy-monthly">${ma ? '30일 연장' : '구독하기'} · ${fmtWon(MONTHLY_PASS.price)}</button>
    </div>
  </section>
  <section class="card pass-card">
    <div class="pass-head"><span class="pass-emoji" aria-hidden="true">${se.item.emoji}</span><div><h3>시즌 패스</h3><span class="small muted">${se.label} · ${fmtLeft(se.end - now())} 남음</span></div></div>
    <ul class="pass-perks">
      <li>시즌 동안 운동할 때 받는 <b>코인 ×${SEASON_PASS.coinMult}</b></li>
      <li>시즌 한정 치장템 <b>${se.item.emoji} ${se.item.name}</b> (냥이 방 천장에 달려요)</li>
    </ul>
    ${sp ? '<button class="btn btn-block" disabled>이번 시즌 패스 이용 중 ✓</button>'
      : `<button class="btn btn-primary btn-block" data-action="buy-season">구매하기 · ${fmtWon(SEASON_PASS.price)}</button>`}
  </section>
  ${protoNote('결제 버튼을 누르면 결제한 것으로 처리해요.')}`;
}

/* ---------------------------------------------------------
   F22. 화면: 설정 (16번 설정창, 8번 BMI 표시 방식)
   --------------------------------------------------------- */
function viewSettings(u) {
  const s = u.settings;
  const mode = (id, label, sub) => `<button class="opt${s.bmiMode === id ? ' on' : ''}" data-action="set-bmi-mode" data-mode="${id}" aria-pressed="${s.bmiMode === id}"><b>${label}</b><span>${sub}</span></button>`;
  const offsetDays = Math.round((db.devOffset || 0) / DAY_MS);
  return `${subHead('설정', '', 'me')}
  <section class="card">
    <div class="card-head"><h3>소리</h3></div>
    <label class="slider"><span>효과음</span><input type="range" min="0" max="1" step="0.1" value="${s.sfx}" data-change="sfx"><b class="num">${Math.round(s.sfx * 100)}</b></label>
    <label class="slider"><span>배경음</span><input type="range" min="0" max="1" step="0.1" value="${s.bgm}" data-change="bgm"><b class="num">${Math.round(s.bgm * 100)}</b></label>
  </section>
  <section class="card">
    <div class="card-head"><h3>알림</h3></div>
    <label class="switch-row"><span><b>운동 알림</b><span class="small muted">그날 운동을 안 했으면 정한 시각에 알려줘요 (앱이 열려 있을 때)</span></span><input type="checkbox" class="switch" data-change="notify"${s.notify ? ' checked' : ''}></label>
    ${s.notify ? `<label class="field" style="margin-top:10px"><span>알림 시각</span><input type="time" value="${s.notifyAt}" data-change="notify-at"></label>` : ''}
  </section>
  <section class="card">
    <div class="card-head"><h3>몸 정보 보여주기</h3></div>
    <p class="small muted" style="margin:-4px 0 12px">체형 스트레스를 받지 않게, 홈에서 보여주는 방식을 골라요.</p>
    <div class="opt-list">
      ${mode('shape', '캐릭터 체형으로만', '숫자 없이 헬냥이 모습으로만 보여줘요')}
      ${mode('progress', '목표 대비 진행률만', '진행률 막대만 보여줘요')}
      ${mode('number', '숫자 표시', '체중과 BMI 숫자도 보여줘요')}
    </div>
    <form data-form="height" class="height-form" novalidate>
      <label class="field"><span>키 (BMI 계산용, 선택)</span><div class="input-unit cm"><input name="h" type="number" inputmode="decimal" step="0.1" min="100" max="250" value="${s.height || ''}" placeholder="165"></div></label>
      <p class="form-error" hidden></p>
      <button class="btn btn-secondary btn-sm" type="submit">키 저장</button>
    </form>
  </section>
  <section class="card dev-card">
    <div class="card-head"><h3>🧪 프로토타입 테스트 도구</h3></div>
    <p class="small muted" style="margin:-4px 0 12px">날짜를 앞당겨서 출석·일퀘·한정 1주 규칙을 시험해요. 이 브라우저의 모든 계정에 적용돼요.</p>
    <p class="small">앱 안의 오늘: <b>${fmtDateLong(now())}</b>${offsetDays ? ` (실제보다 ${offsetDays}일 뒤)` : ''}</p>
    <div class="dev-row">
      <button class="btn btn-ghost btn-sm" data-action="dev-days" data-n="1">+1일</button>
      <button class="btn btn-ghost btn-sm" data-action="dev-days" data-n="7">+7일</button>
      <button class="btn btn-ghost btn-sm" data-action="dev-days" data-n="0"${offsetDays ? '' : ' disabled'}>원래 날짜로</button>
      <button class="btn btn-ghost btn-sm" data-action="dev-walk"${u.walk && !walkDone(u) ? '' : ' disabled'}>산책 바로 끝내기</button>
      <button class="btn btn-ghost btn-sm" data-action="dev-workout">운동 30분 기록</button>
    </div>
  </section>`;
}

/* ---------------------------------------------------------
   F23. 모달 조각
   --------------------------------------------------------- */
function pullResultHTML(results, type) {
  const best = results.reduce((a, r) => (RANK_ORDER.indexOf(r.item.rank) > RANK_ORDER.indexOf(a) ? r.item.rank : a), 'normal');
  return `<h3>${best === 'legend' ? '✨ 특별한 꿈을 꿨어요! ✨' : '꿈에서 깼어요'}</h3>
    <div class="pull-grid${results.length === 1 ? ' one' : ''}">${results.map(r => `<div class="pull-cell r-${r.item.rank}">
      ${itemThumb(r.item)}
      ${rankBadge(r.item.rank)}
      <b>${r.item.name}</b>
      <span class="pc-note">${r.dup ? `중복 → ${CURRENCY[r.cur].icon}${r.refund}` : '<span class="new">NEW</span>'}${r.pityHit ? ' · 천장' : ''}</span>
    </div>`).join('')}</div>
    <div class="modal-actions two">
      <button class="btn btn-ghost" data-action="close-modal">확인</button>
      <button class="btn btn-primary" data-action="set-tab-nav" data-key="dreamTab" data-tab="deco" data-to="dream">꾸미기</button>
    </div>
    ${type === 'limited' ? `<p class="small muted" style="margin:10px 0 0">천장 ${me().pity}/${GACHA.limited.pity}</p>` : ''}`;
}

/* ---------------------------------------------------------
   F24. 버튼 동작 (app.js 의 actions 에 합쳐져요)
   --------------------------------------------------------- */
function afterGain(msg, sound = 'coin') {
  saveDB();
  render();
  bumpCoin();
  Sound.play(sound);
  if (msg) toast(msg);
}
function needMore(cur, tab) {
  confirmModal({
    art: CURRENCY[cur].icon, title: `${CURRENCY[cur].name}이(가) 부족해요`,
    text: cur === 'coins' ? '코인은 운동, 퀘스트, 출석, 광고로 모을 수 있어요.' : cur === 'blankets' ? '구름담요는 일퀘, 월정액, 광고, 상점에서 얻을 수 있어요.' : '꿈조각은 상시 꿈에서 중복이 나오면 받아요.',
    ok: cur === 'blankets' ? '상점 가기' : '확인', cancel: '닫기',
    onOk: () => { if (cur === 'blankets') { state.shopTab = tab || 'blanket'; go('shop'); } },
  });
}
function fakePay(title, price, desc, onPaid) {
  confirmModal({
    art: '💳', title: `${title} · ${fmtWon(price)}`,
    text: `${desc}<br><span class="small">프로토타입이라 실제로 결제되지 않아요. 결제한 것으로 처리할게요.</span>`,
    ok: '결제한 것으로 하기', cancel: '그만두기',
    onOk: () => { const u = me(); u.spentKRW += price; onPaid(u); },
  });
}

const featureActions = {
  'set-tab': el => { state[el.dataset.key] = el.dataset.tab; render(); },
  'set-tab-nav': el => { state[el.dataset.key] = el.dataset.tab; closeModal(); go(el.dataset.to); },

  'check-in': () => {
    const u = me();
    const r = checkIn(u);
    if (!r) return;
    saveDB(); render(); bumpCoin();
    Sound.play('stamp');
    confetti(26);
    openModal(`<div class="modal-art stamp-pop">🐾</div>
      <h3>출석 도장 쾅!</h3>
      <p>연속 <b>${r.streak}</b>일 · 이번 달 <b>${r.monthCount}</b>일째</p>
      ${r.notes.map(n => `<p class="small">${n}</p>`).join('')}
      <ul class="got-list">${r.got.map(g => `<li>${g}</li>`).join('')}</ul>
      <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">좋아요</button></div>`);
  },

  'claim-quest': el => {
    const u = me();
    const rows = questRows(u)[el.dataset.kind];
    const r = rows.find(x => x.id === el.dataset.id);
    if (!r || !r.ok || r.done) return;
    (el.dataset.kind === 'daily' ? u.quests.done : u.quests.wdone).push(r.id);
    grant(u, r.reward);
    afterGain(`퀘스트 완료! ${rewardText(r.reward)}`);
  },

  'claim-monthly': () => {
    const u = me();
    if (!monthlyClaimable(u)) return;
    u.monthly.claimed.push(dayKey());
    if (u.monthly.claimed.length > 60) u.monthly.claimed.splice(0, 30);
    u.blankets += MONTHLY_PASS.daily;
    afterGain(`월정액 보상: 구름담요 ${MONTHLY_PASS.daily}개`);
  },

  'watch-ad': () => {
    const u = me();
    syncDay(u);
    if (adsLeft(u) <= 0) { toast('오늘 광고는 다 봤어요. 내일 또 만나요!'); return; }
    openModal(`<div class="ad-box" aria-live="polite"><span class="ad-label">광고</span><p>여기에 보상형 광고가 나와요<br><span class="small">(APK 단계에서 실제 광고를 붙여요)</span></p><b class="num" data-ad-left>${AD_REWARD.seconds}</b></div>
      <h3>광고를 끝까지 보면 보상을 받아요</h3>
      <p>코인 ${AD_REWARD.coins} + 구름담요 ${AD_REWARD.blankets}</p>
      <div class="modal-actions two"><button class="btn btn-ghost" data-action="close-modal">그만 보기</button><button class="btn btn-primary" data-action="ad-reward" disabled data-ad-btn>보상 받기</button></div>`);
    let left = AD_REWARD.seconds;
    const timer = setInterval(() => {
      const n = document.querySelector('[data-ad-left]');
      if (!n) { clearInterval(timer); return; }
      left--;
      n.textContent = Math.max(0, left);
      if (left <= 0) { clearInterval(timer); const b = document.querySelector('[data-ad-btn]'); if (b) { b.disabled = false; b.focus(); } }
    }, 1000);
  },
  'ad-reward': () => {
    const u = me();
    syncDay(u);
    if (adsLeft(u) <= 0) return closeModal();
    u.ads.n++;
    grant(u, { coins: AD_REWARD.coins, blankets: AD_REWARD.blankets });
    closeModal();
    afterGain(`광고 보상: 코인 ${AD_REWARD.coins} + 구름담요 ${AD_REWARD.blankets}`);
  },

  'buy-bundle': el => {
    const bd = BLANKET_BUNDLES.find(b => b.id === el.dataset.id);
    const first = !me().purchases[bd.id];
    const amount = bd.amount * (first ? 2 : 1);
    fakePay(`구름담요 ${fmtInt(bd.amount)}개`, bd.price, `구름담요 ${fmtInt(amount)}개를 받아요${first ? ' (첫 구매 2배)' : ''}.`, u => {
      u.purchases[bd.id] = (u.purchases[bd.id] || 0) + 1;
      u.blankets += amount;
      afterGain(`구름담요 ${fmtInt(amount)}개를 받았어요 ☁`);
    });
  },
  'buy-monthly': () => {
    fakePay('월정액', MONTHLY_PASS.price, `${MONTHLY_PASS.days}일 동안 매일 구름담요 ${MONTHLY_PASS.daily}개를 받아요.`, u => {
      if (monthlyActive(u)) u.monthly.until = addDays(u.monthly.until, MONTHLY_PASS.days);
      else u.monthly = { until: addDays(dayKey(), MONTHLY_PASS.days - 1), claimed: (u.monthly && u.monthly.claimed) || [] };
      afterGain('월정액을 시작했어요. 오늘 보상도 받아 가세요!', 'ok');
    });
  },
  'buy-season': () => {
    const se = seasonOf();
    fakePay('시즌 패스', SEASON_PASS.price, `${se.label} 동안 운동 코인 ×${SEASON_PASS.coinMult}, ${se.item.emoji} ${se.item.name}을(를) 받아요.`, u => {
      u.seasonPass[se.id] = true;
      if (!u.seasonItems.includes(se.id)) u.seasonItems.push(se.id);
      confetti(40);
      afterGain(`시즌 패스 시작! ${se.item.name}이(가) 냥이 방에 달렸어요`, 'ok');
    });
  },

  pull: el => {
    const u = me(), type = el.dataset.type, n = Number(el.dataset.n), g = GACHA[type];
    const cost = g.cost * n;
    if (u[g.currency] < cost) return needMore(g.currency);
    u[g.currency] -= cost;
    const results = Array.from({ length: n }, () => pullOne(u, type));
    saveDB();
    const legend = results.some(r => r.item.rank === 'legend');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Sound.play('pull');
    openModal(`<div class="capsule-machine${legend ? ' gold' : ''}" aria-label="꿈을 꾸는 중"><span class="capsule"></span><span class="zzz">Z z z</span></div><h3>헬냥이가 꿈을 꾸는 중…</h3><p class="small muted">${type === 'limited' ? '구름담요를 덮고 잠들었어요' : '스르륵 잠들었어요'}</p>`);
    setTimeout(() => {
      if (!document.querySelector('.capsule-machine')) return; // 그새 닫았으면 결과만 저장된 상태로 둬요
      openModal(pullResultHTML(results, type));
      if (legend) { confetti(90); Sound.play('legend'); }
      render();
    }, reduce ? 50 : 1300);
  },

  exchange: el => {
    const u = me(), item = anyItem(el.dataset.id), cur = el.dataset.cur;
    if (!item || owns(u, item) || limitedPhase(item) !== 'open') return;
    const price = cur === 'coins' ? LIMITED_COIN_PRICE[item.rank] : RANKS[item.rank].shardPrice;
    if (u[cur] < price) return needMore(cur);
    confirmModal({
      art: itemThumb(item), title: `${eulReul(item.name)} 교환할까요?`,
      text: `${CURRENCY[cur].name} ${fmtInt(price)}${CURRENCY[cur].unit === '코인' ? '' : '개'}를 써요.`,
      ok: '교환하기', cancel: '그만두기',
      onOk: () => { u[cur] -= price; addOwned(u, item); afterGain(`${item.name}을(를) 얻었어요!`, 'ok'); },
    });
  },

  detail: el => {
    const u = me(), kind = el.dataset.kind, id = el.dataset.id;
    if (kind === 'guest' || kind === 'souvenir') {
      const x = (kind === 'guest' ? GUESTS : SOUVENIRS).find(g => g.id === id);
      const sub = kind === 'guest'
        ? `좋아하는 물건: ${x.needs.map(n => itemById(n).name).join(', ')}${u.dex[id] ? ` · 처음 온 날 ${fmtDateLong(u.dex[id])}` : ''}`
        : `${RANKS[x.rank].name} · ${u.souvenirs[id] || 0}개 모음`;
      return openModal(`<div class="modal-art">${x.emoji}</div><h3>${x.name}</h3><p>${x.story}</p><p class="small muted">${sub}</p>
        <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">닫기</button></div>`);
    }
    const item = kind === 'skin' ? skinById(id) : bgById(id);
    const own = owns(u, item);
    const on = kind === 'skin' ? u.skin === id : u.bg === id;
    const phase = limitedPhase(item);
    const how = own ? '' : item.limited
      ? (phase === 'paid-only' ? '한정 꿈(구름담요)에서만 나와요. 출시 1주 뒤 교환소에 열려요.' : '한정 꿈 또는 교환소에서 얻을 수 있어요.')
      : '상시 꿈에서 뽑거나 교환소에서 꿈조각으로 바꿀 수 있어요.';
    const effect = kind === 'skin' && item.rank ? `<p class="small"><b>능력치</b>: 장착하면 운동 코인 +${Math.round(RANKS[item.rank].bonus * 100)}%</p>` : '';
    openModal(`<div class="modal-preview">${kind === 'skin' ? catSVG(2, { skin: item, label: item.name }) : itemThumb(item)}</div>
      <h3>${item.name} ${item.rank ? rankBadge(item.rank) : ''}</h3>
      <p class="story">“${item.story}”</p>
      ${effect}
      ${how ? `<p class="small muted">${how}</p>` : ''}
      <div class="modal-actions two">
        <button class="btn btn-ghost" data-action="close-modal">닫기</button>
        ${own ? (on ? '<button class="btn" disabled>사용 중</button>' : `<button class="btn btn-primary" data-action="${kind === 'skin' ? 'equip-skin' : 'equip-bg'}" data-id="${id}">${kind === 'skin' ? '입기' : '바꾸기'}</button>`)
          : '<button class="btn btn-primary" data-action="set-tab-nav" data-key="dreamTab" data-tab="gacha" data-to="dream">꿈 뽑기</button>'}
      </div>`);
  },
  'equip-skin': el => {
    const u = me(), s = skinById(el.dataset.id);
    if (!s || !owns(u, s)) return;
    u.skin = s.id;
    closeModal(); saveDB(); render(); Sound.play('ok');
    toast(`${s.name}(으)로 갈아입었어요`);
  },
  'equip-bg': el => {
    const u = me(), id = el.dataset.id;
    if (id !== 'auto' && !owns(u, bgById(id))) return;
    u.bg = id;
    closeModal(); saveDB(); render(); Sound.play('ok');
    toast(id === 'auto' ? '계절에 맞춰 배경이 바뀌어요' : `배경을 '${bgById(id).name}'(으)로 바꿨어요`);
  },

  'walk-start': el => {
    const u = me();
    if (walkState(u) !== 'ready') return;
    const opt = WALK_OPTIONS.find(o => o.min === Number(el.dataset.min));
    u.walk = { startedAt: now(), min: opt.min };
    u.walkDay = dayKey();
    saveDB(); render(); Sound.play('ok');
    toast(`헬냥이가 ${opt.place}(으)로 산책을 나갔어요 🐾`);
  },
  'walk-claim': () => {
    const u = me();
    if (!walkDone(u)) return;
    const w = finishWalk(u);
    const sv = SOUVENIRS.find(s => s.id === w.souvenir);
    saveDB(); render(); bumpCoin();
    Sound.play(sv.rank === 'legend' ? 'legend' : 'coin');
    if (RANK_ORDER.indexOf(sv.rank) >= 2) confetti(50);
    openModal(`<div class="modal-art">${sv.emoji}</div>
      <h3>${w.place} 산책 이야기</h3>
      <p class="story">“${esc(w.story)}”</p>
      <p>기념품 <b>${sv.name}</b> ${rankBadge(sv.rank)}<br>코인 +${w.coins}</p>
      <div class="modal-actions two"><button class="btn btn-ghost" data-action="close-modal">확인</button><button class="btn btn-primary" data-action="modal-nav" data-to="dex">도감 보기</button></div>`);
  },

  'meal-quick': el => {
    const u = me(), tag = el.dataset.tag;
    u.meals.push({ t: now(), kind: 'quick', tag, name: MEAL_TAGS[tag].name });
    saveDB(); render(); Sound.play('ok');
    toast(`${MEAL_TAGS[tag].emoji} ${MEAL_TAGS[tag].name}을(를) 기록했어요`);
  },
  'meal-search': () => {
    openModal(`<h3>음식 검색</h3>
      <label class="field"><span>음식 이름</span><input type="search" placeholder="예: 닭가슴살, 김밥" data-filter="food" autocomplete="off"></label>
      <ul class="food-list" data-food-list>${foodItems('')}</ul>
      <p class="small muted">칼로리는 1인분 대략값이에요.</p>
      <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">닫기</button></div>`);
  },
  'meal-food': el => {
    const u = me(), f = FOODS[Number(el.dataset.i)];
    u.meals.push({ t: now(), kind: 'food', tag: f.tag, name: f.name, kcal: f.kcal });
    closeModal(); saveDB(); render(); Sound.play('ok');
    toast(`${f.name} (${f.kcal}kcal)을 기록했어요`);
  },
  'meal-photo-save': el => {
    const u = me();
    if (!state.pendingPhoto) return closeModal();
    const name = (document.querySelector('[data-photo-name]') || {}).value || '';
    u.meals.push({ t: now(), kind: 'photo', tag: el.dataset.tag, name: name.trim().slice(0, 30) || '사진 기록', photo: state.pendingPhoto });
    state.pendingPhoto = null;
    prunePhotos(u);
    closeModal(); saveDB(); render(); Sound.play('ok');
    toast('사진으로 식단을 기록했어요 📷');
  },
  'meal-del': el => {
    const u = me(), t = Number(el.dataset.t);
    confirmModal({ art: '🗑️', title: '이 식단 기록을 지울까요?', text: '지운 기록은 되돌릴 수 없어요.', ok: '지우기', okClass: 'btn-danger', cancel: '그만두기',
      onOk: () => { u.meals = u.meals.filter(m => m.t !== t); saveDB(); render(); } });
  },
  water: el => {
    const u = me(), d = Number(el.dataset.d), k = dayKey();
    u.water[k] = Math.max(0, (u.water[k] || 0) + d);
    saveDB(); render();
    if (d > 0) {
      Sound.play('water');
      const c = document.querySelector('[data-water-cat]');
      if (c) { c.classList.remove('drinking'); void c.offsetWidth; c.classList.add('drinking'); }
      toast(u.water[k] === WATER_GOAL ? `💧 오늘 물 ${WATER_GOAL}잔 달성! 헬냥이도 꿀꺽꿀꺽` : '💧 헬냥이도 같이 물을 마셨어요');
    }
  },
  'diary-new': () => {
    const q = DIARY_QUESTIONS[Math.abs(daysBetween('2026-01-01', dayKey())) % DIARY_QUESTIONS.length];
    openModal(`<h3>오늘의 일기</h3>
      <form data-form="diary" novalidate class="diary-form">
        <fieldset class="stickers"><legend>오늘 기분 스티커 (여러 개 골라도 돼요)</legend>
          ${STICKERS.map(s => `<label class="sticker"><input type="checkbox" name="st" value="${s.id}"><span><i aria-hidden="true">${s.emoji}</i>${s.name}</span></label>`).join('')}
        </fieldset>
        <label class="field"><span>자유롭게 써요</span><textarea name="text" rows="4" maxlength="1000" placeholder="오늘 운동, 식단, 기분을 짧게 남겨 봐요"></textarea></label>
        <div class="diary-q"><b>마무리 질문</b><p>${q}</p><input type="hidden" name="q" value="${esc(q)}">
          <label class="field"><span>답하고 싶을 때만 적어요</span><input name="a" maxlength="200" autocomplete="off"></label></div>
        <p class="form-error" hidden></p>
        <div class="modal-actions two"><button type="button" class="btn btn-ghost" data-action="close-modal">취소</button><button type="submit" class="btn btn-primary">저장하기</button></div>
      </form>`);
  },

  'set-bmi-mode': el => { const u = me(); u.settings.bmiMode = el.dataset.mode; saveDB(); render(); toast('홈 화면 표시 방식을 바꿨어요'); },

  'dev-days': el => {
    const n = Number(el.dataset.n);
    db.devOffset = n ? (db.devOffset || 0) + n * DAY_MS : 0;
    saveDB(); render();
    toast(n ? `날짜를 ${n}일 앞당겼어요: ${fmtDateLong(now())}` : '원래 날짜로 돌아왔어요');
  },
  'dev-walk': () => { const u = me(); if (!u.walk) return; u.walk.startedAt = now() - u.walk.min * 60000; saveDB(); render(); toast('산책이 끝났어요. 선물을 받아 보세요!'); },
  'dev-workout': () => {
    const u = me(), ex = EXERCISES[0], sec = 1800, kcal = kcalOf(ex, sec), coins = Math.floor(kcal * coinMultiplier(u).mult);
    u.workouts.push({ t: now(), type: ex.id, sec, kcal: round1(kcal), coins, test: true });
    u.coins += coins;
    afterGain(`테스트용으로 ${ex.name} 30분을 기록했어요 (+${coins}코인)`);
  },
};

function foodItems(q) {
  q = q.trim();
  const list = FOODS.map((f, i) => ({ ...f, i })).filter(f => !q || f.name.includes(q));
  if (!list.length) return '<li class="empty">찾는 음식이 없어요. 버튼이나 사진으로 기록해 보세요.</li>';
  return list.slice(0, 30).map(f => `<li><button class="food-item" data-action="meal-food" data-i="${f.i}"><span>${MEAL_TAGS[f.tag].emoji} ${f.name}</span><b class="num">${f.kcal}kcal</b></button></li>`).join('');
}

/* 입력할 때마다 반응하는 칸 */
const featureFilters = {
  food: el => { const ul = document.querySelector('[data-food-list]'); if (ul) ul.innerHTML = foodItems(el.value); },
};
/* 값이 바뀌면 반응하는 칸 (슬라이더, 스위치, 파일) */
const featureChanges = {
  sfx: el => { const u = me(); u.settings.sfx = Number(el.value); saveDB(); render(); Sound.play('tick'); },
  bgm: el => { const u = me(); u.settings.bgm = Number(el.value); saveDB(); render(); Sound.syncBgm(); },
  notify: async el => {
    const u = me();
    if (el.checked && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch (e) { /* 무시 */ }
    }
    u.settings.notify = el.checked;
    saveDB(); render();
    if (el.checked && (!('Notification' in window) || Notification.permission !== 'granted')) toast('브라우저 알림이 꺼져 있어서 앱 안에서만 알려 드려요');
  },
  'notify-at': el => { const u = me(); u.settings.notifyAt = el.value || '19:00'; u.settings.notified = null; saveDB(); },
  'meal-photo': async el => {
    const file = el.files && el.files[0];
    if (!file) return;
    try {
      state.pendingPhoto = await fileToThumb(file);
    } catch (e) { toast('사진을 읽지 못했어요. 다른 사진으로 해 볼까요?'); return; }
    openModal(`<h3>사진으로 기록</h3>
      <img class="photo-preview" src="${state.pendingPhoto}" alt="고른 사진">
      <label class="field"><span>음식 이름 (선택)</span><input data-photo-name maxlength="30" placeholder="예: 점심 도시락" autocomplete="off"></label>
      <p class="small muted">어떤 식사였나요?</p>
      <div class="meal-quick">${Object.entries(MEAL_TAGS).map(([k, t]) => `<button class="meal-btn tag-${k}" data-action="meal-photo-save" data-tag="${k}"><span aria-hidden="true">${t.emoji}</span>${t.name}</button>`).join('')}</div>
      <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">취소</button></div>`);
  },
  proof: async el => {
    const file = el.files && el.files[0];
    const u = me(), w = u.workouts.find(x => x.t === Number(el.dataset.t));
    if (!file || !w) return;
    try { w.proof = await fileToThumb(file, 360); } catch (e) { toast('사진을 읽지 못했어요.'); return; }
    w.verified = true;
    prunePhotos(u);
    saveDB();
    const lab = el.closest('label');
    if (lab) { lab.classList.add('done'); lab.firstChild.textContent = '✓ 사진으로 인증했어요 '; }
    Sound.play('ok');
    toast('운동을 사진으로 인증했어요 📷');
  },
};

const featureForms = {
  diary(f) {
    const text = f.elements.text.value.trim();
    const stickers = [...f.querySelectorAll('input[name="st"]:checked')].map(i => i.value);
    const a = f.elements.a.value.trim();
    if (!text && !stickers.length && !a) return showError(f, '스티커를 붙이거나 한 줄이라도 적어 주세요.');
    const u = me();
    u.diary.push({ t: now(), text, stickers, q: f.elements.q.value, a });
    closeModal(); saveDB(); render(); Sound.play('ok');
    toast('일기를 저장했어요 📔');
  },
  height(f) {
    const raw = f.elements.h.value.trim();
    const u = me();
    if (!raw) { u.settings.height = null; saveDB(); render(); toast('키를 지웠어요'); return; }
    const h = round1(parseFloat(raw));
    if (!Number.isFinite(h) || h < 100 || h > 250) return showError(f, '키는 100~250cm 사이 숫자로 입력해 주세요.');
    u.settings.height = h;
    saveDB(); render();
    toast('키를 저장했어요');
  },
};
