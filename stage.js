/* =========================================================
   트윈핏(Twinfit) 웹 — 스테이지 (45번, 2026-12-11 승인)
   링피트처럼 악몽 몬스터를 만나면 운동으로 공격해요.
   - 실내: 공격 동작(스쿼트·점핑잭 등)을 골라 화면 박자를 따라 해요. 휴대폰에서는 동작 센서로 자동으로 셀 수도 있어요.
   - 야외: 걷기·달리기 중 화면을 안 봐도 되게 소리로 안내해요.
           음성 인터벌 미션(기본) / 걸은 시간으로 자동 공격 / GPS 거리로 공격 중에서 골라요.
   - 모드 3가지: 모험(월드맵 + 챕터 보스) · 꿈의 탑(무한) · 오늘의 스테이지(매일)
   - 숫자와 몬스터는 catalog.js 의 STAGE_* · MONSTERS · TOWER 에 있어요.
   이 파일은 features.js 다음, app.js 앞에 불러와요. app.js 의 me()·render()·toast() 를 화면을 그릴 때 써요.
   ========================================================= */
'use strict';

const monById = id => MONSTERS.find(m => m.id === id);
const moveById = id => STAGE_MOVES.find(m => m.id === id);
const WORLD_NAME = { in: '실내', out: '야외' };

/* ---------------------------------------------------------
   S1. 사용자 기본값
   --------------------------------------------------------- */
function normalizeStage(u) {
  const s = u.stage = u.stage || {};
  s.cleared = s.cleared || {};                                  // 모험 스테이지 id → { t, n }
  // 꿈의 탑 (시즌제): 이번 시즌에 오른 층, 보상을 준 층(실내·야외 중 높은 쪽), 패스 코인을 준 층, 받은 배지·트로피
  // 여기는 저장소를 읽는 중에도 불려서 now() 대신 Date.now() 를 써요 (시즌이 맞는지는 syncTowerSeason 이 다시 봐요)
  if (!s.tower || !s.tower.season) {
    const old = s.tower || {}, top = Math.min(TOWER.maxFloor, Math.max(old.in || 0, old.out || 0));
    s.tower = { season: seasonOf(Date.now()).id, in: Math.min(TOWER.maxFloor, old.in || 0), out: Math.min(TOWER.maxFloor, old.out || 0), rewarded: top, passRewarded: 0, items: [] };
  }
  s.towerLog = s.towerLog || [];                                // 지난 시즌 탑 기록 (최근 12시즌)
  s.daily = s.daily || { day: null, done: [] };                 // 오늘의 스테이지를 깬 세계 (in/out)
  s.dex = s.dex || {};                                          // 몬스터 id → 처음 쓰러뜨린 시각
  s.kills = s.kills || {};                                      // 몬스터 id → 쓰러뜨린 수
  s.calib = s.calib || {};                                      // 자세 맞추기: 동작 id → { tilt: 내 기준 각도, peak, at }
  s.prefs = Object.assign({ inCount: 'beat', outMode: 'voice', outKind: 'walk', voice: true, restSec: STAGE_REST.defaultSec, restAuto: true }, s.prefs || {});
  if (u.stageRun === undefined) u.stageRun = null;
  if (u.stageRun && u.stageRun.uhp === undefined) Object.assign(u.stageRun, fightDefaults(u));
}
function syncStageDay(u) {
  if (u.stage.daily.day !== dayKey()) u.stage.daily = { day: dayKey(), done: [] };
  return u.stage.daily;
}

/* ---------------------------------------------------------
   S2. 스테이지 만들기 (모험 · 꿈의 탑 · 오늘의 스테이지)
   id: adv:세계:챕터:번호(3=보스) / tower:세계:층 / daily:세계:YYYY-MM-DD
   --------------------------------------------------------- */
function advStage(world, c, i) {
  const ch = STAGE_WORLDS[world] && STAGE_WORLDS[world].chapters[c];
  if (!ch || !(i >= 0 && i <= 3)) return null;
  const boss = i === 3;
  return {
    id: `adv:${world}:${c}:${i}`, kind: 'adv', world, chapter: c, idx: i, boss,
    label: `${c + 1}-${boss ? '보스' : i + 1}`, name: boss ? `${ch.name} · 보스` : `${ch.name} ${i + 1}`,
    monsters: (boss ? [ch.boss] : ch.stages[i]).map(id => ({ id, hp: Math.round(monById(id).hp * ch.hpMult) })),
  };
}
const advList = world => STAGE_WORLDS[world].chapters.flatMap((ch, c) => [0, 1, 2, 3].map(i => advStage(world, c, i)));
function advUnlocked(u, st) {
  const list = advList(st.world), k = list.findIndex(x => x.id === st.id);
  return k === 0 || (k > 0 && !!u.stage.cleared[list[k - 1].id]);
}
const advNext = st => { const list = advList(st.world), k = list.findIndex(x => x.id === st.id); return list[k + 1] || null; };

const towerHpMult = (world, floor) => 1 + TOWER.grow[world].hp * (floor - 1);
function towerStage(world, floor) {
  if (!(floor >= 1 && floor <= TOWER.maxFloor) || !STAGE_WORLDS[world]) return null;
  const boss = floor % TOWER.bossEvery === 0;
  const rng = seededRng(hashStr(`tower|${world}|${floor}`));
  const normals = MONSTERS.filter(m => m.world === world && !m.boss), bosses = MONSTERS.filter(m => m.world === world && m.boss);
  const n = Math.min(TOWER.grow[world].maxMonsters, 1 + Math.floor((floor - 1) / 4));
  const ids = boss ? [bosses[(floor / TOWER.bossEvery - 1) % bosses.length].id]
    : Array.from({ length: n }, () => normals[Math.floor(rng() * normals.length)].id);
  return {
    id: `tower:${world}:${floor}`, kind: 'tower', world, floor, boss,
    label: `${floor}층`, name: `꿈의 탑 ${floor}층${boss ? ' · 보스' : ''}`,
    monsters: ids.map(id => ({ id, hp: Math.round(monById(id).hp * towerHpMult(world, floor)) })),
  };
}
function dailyStage(world, day = dayKey()) {
  if (!STAGE_WORLDS[world]) return null;
  const rng = seededRng(hashStr(`daily|${world}|${day}`));
  const normals = MONSTERS.filter(m => m.world === world && !m.boss);
  const ids = Array.from({ length: 2 + (rng() < 0.4 ? 1 : 0) }, () => normals[Math.floor(rng() * normals.length)].id);
  return {
    id: `daily:${world}:${day}`, kind: 'daily', world, day,
    label: '오늘', name: `오늘의 스테이지 (${fmtMD(day)})`,
    monsters: ids.map(id => ({ id, hp: Math.round(monById(id).hp * 1.2) })),
  };
}
function stageDef(id) {
  const [kind, world, a, b] = String(id).split(':');
  if (kind === 'adv') return advStage(world, Number(a), Number(b));
  if (kind === 'tower') return towerStage(world, Number(a));
  if (kind === 'daily') return dailyStage(world, a);
  return null;
}
const stageHp = st => st.monsters.reduce((s, m) => s + m.hp, 0);

/* ---------- 꿈의 탑 시즌 (시즌 패스와 같은 두 달, 100층, 시즌이 바뀌면 1층부터) ---------- */
function seasonRange(t = now()) {
  const se = seasonOf(t), [y, i] = se.id.split('-').map(Number);
  return { ...se, start: new Date(y, i * 2, 1).getTime() };
}
const seasonLabelOf = id => { const [y, i] = String(id).split('-').map(Number); return seasonOf(new Date(y, i * 2, 1).getTime()).label; };
/** 이 시즌에 나오는 한정(배너 시작일이 시즌 안)과, 1주 뒤 코인으로 살 때 가격 합 */
function seasonLimited(t = now()) {
  const se = seasonRange(t), span = BANNER_DAYS * DAY_MS, items = [];
  for (let n = Math.max(0, Math.floor((se.start - BANNER_START) / span)); BANNER_START + n * span < se.end; n++) {
    if (BANNER_START + n * span < se.start) continue;
    const b = BANNERS[n % BANNERS.length];
    [skinById(b.skin), bgById(b.bg)].forEach(x => { if (x && x.limited && LIMITED_COIN_PRICE[x.rank]) items.push({ item: x, price: LIMITED_COIN_PRICE[x.rank] }); });
  }
  return { items, cost: items.reduce((a, x) => a + x.price, 0) };
}
const towerFreeTotal = () => TOWER.floorCoins * TOWER.maxFloor;
/** 패스 코인 합: (시즌 한정 코인 가격 합 × 80%) − 무료 층 코인 합 */
const towerPassTotal = (t = now()) => Math.max(0, Math.round(seasonLimited(t).cost * TOWER.passShare) - towerFreeTotal());
/** 층 f 에서 받는 패스 코인 (똑같이 나누고, 남는 코인은 100층에) */
function towerPassAt(f, t = now()) {
  const total = towerPassTotal(t), per = Math.floor(total / TOWER.maxFloor);
  return per + (f === TOWER.maxFloor ? total - per * TOWER.maxFloor : 0);
}
function towerPassSum(from, to, t = now()) { let sum = 0; for (let f = from + 1; f <= to; f++) sum += towerPassAt(f, t); return sum; }
/** 시즌이 바뀌었으면 지난 시즌을 기록에 남기고 1층부터 다시 시작해요 */
function syncTowerSeason(u) {
  const T = u.stage.tower, id = seasonOf().id;
  if (T.season === id) return T;
  if (T.in || T.out) {
    u.stage.towerLog.unshift({ season: T.season, in: T.in, out: T.out, items: T.items.slice() });
    u.stage.towerLog.splice(12);
  }
  u.stage.tower = { season: id, in: 0, out: 0, rewarded: 0, passRewarded: 0, items: [] };
  return u.stage.tower;
}
/** 시즌 중간에 패스를 샀을 때 이미 오른 층의 패스 코인 */
const towerPassPending = u => { const T = syncTowerSeason(u); return hasSeasonPass(u) ? towerPassSum(T.passRewarded, T.rewarded) : 0; };
function claimTowerPass(u) {
  const n = towerPassPending(u), T = u.stage.tower;
  if (!n) return 0;
  T.passRewarded = T.rewarded;
  u.coins += n;
  return n;
}
/** 탑 한 층 보상: 실내·야외 중 처음 오른 층이면 무료 코인·10층마다 구름담요·배지/트로피, 패스가 있으면 패스 코인(밀린 것까지) */
function towerReward(u, st) {
  const T = syncTowerSeason(u);
  if (st.floor !== T[st.world] + 1) return {}; // 이미 오른 층이거나 시즌이 바뀌었어요
  const r = {};
  if (st.floor > T.rewarded) {
    r.coins = TOWER.floorCoins;
    if (st.floor % TOWER.blanketsEvery === 0) r.blankets = TOWER.blankets;
    const c = TOWER.cosmetics.find(x => x.floor === st.floor);
    if (c) r.item = c;
  }
  if (hasSeasonPass(u)) {
    const pass = towerPassSum(T.passRewarded, Math.max(T.rewarded, st.floor));
    if (pass) { r.pass = pass; r.coins = (r.coins || 0) + pass; }
  }
  return r;
}
const towerCosmetic = id => TOWER.cosmetics.find(c => c.id === id);
/* 탑 배지·트로피는 71번부터 보관함 치장이에요 (decor.js decorDefs 'tower:id', 받은 시즌 수만큼) */

/** 깼을 때 받을 보상 (아직 주지 않아요). 모험은 첫 클리어·다시 깨기, 탑은 시즌마다 처음 오른 층만, 오늘의 스테이지는 하루 1번 */
function clearReward(u, st) {
  if (st.kind === 'adv') {
    const first = !u.stage.cleared[st.id];
    if (st.boss) return first ? STAGE_REWARD.bossFirst(st.chapter) : { ...STAGE_REWARD.bossRepeat };
    return first ? STAGE_REWARD.first(st.chapter) : { ...STAGE_REWARD.repeat };
  }
  if (st.kind === 'tower') return towerReward(u, st);
  if (st.kind === 'daily') return st.day === dayKey() && !syncStageDay(u).done.includes(st.world) ? { ...STAGE_REWARD.daily } : {};
  return {};
}
/** 깬 것으로 적고 보상을 줘요.
 *  srv: 서버 계정(④-2)이면 서버가 계산한 클리어 보상 { coins, blankets, pass, faint_cut } (workout_submit 결과의 clear)
 *       또는 아직 서버에 못 올렸을 때 { wait: true }. 이때는 이 기기에서 보상을 주지 않고 깬 것만 적어요(곧 서버 값으로 맞춰요) */
function clearStage(u, st, faints = 0, srv = null) {
  let r = clearReward(u, st);
  if (srv) {
    const s = srv.wait ? {} : srv;
    r = { ...(s.coins > 0 ? { coins: s.coins } : {}), ...(s.blankets > 0 ? { blankets: s.blankets } : {}),
      ...(s.pass > 0 ? { pass: s.pass } : {}), ...(s.faint_cut > 0 ? { faintCut: s.faint_cut } : {}),
      ...(r.item ? { item: r.item } : {}), ...(srv.wait ? { srvWait: true } : {}) };
  } else {
    const cut = faintCut(r, faints);
    if (cut) { r.coins -= cut; r.faintCut = cut; }
  }
  if (st.kind === 'adv') { const c = u.stage.cleared[st.id] || { t: now(), n: 0 }; c.n++; u.stage.cleared[st.id] = c; }
  if (st.kind === 'tower') {
    const T = syncTowerSeason(u), before = Math.max(T.in, T.out);
    if (st.floor === T[st.world] + 1) {
      T[st.world] = st.floor;
      if (typeof rivalTower === 'function') rivalTower(u, before, Math.max(T.in, T.out)); // 47번: 친구를 지나갔는지
      T.rewarded = Math.max(T.rewarded, st.floor);
      if (r.pass) T.passRewarded = T.rewarded;
      if (r.item && !T.items.includes(r.item.id)) T.items.push(r.item.id);
    }
  }
  if (st.kind === 'daily' && st.day === dayKey()) { const d = syncStageDay(u); if (!d.done.includes(st.world)) d.done.push(st.world); }
  if (!srv) grant(u, r);
  return r;
}

/* ---------------------------------------------------------
   S3. 전투 계산
   --------------------------------------------------------- */
/** 실내: 동작 1회 데미지 (약점이면 ×1.5) */
function repDamage(moveId, monId) {
  const mv = moveById(moveId), mon = monById(monId);
  return Math.round(mv.power * (mon && mon.weak === mv.id ? STAGE_WEAK_MULT : 1));
}
/* ---------- 사용자 체력 · 몬스터 공격 ---------- */
const userHpMax = u => STAGE_FIGHT.hp.base + STAGE_FIGHT.hp.perLevel * levelInfo(u.exp).level;
/** 몬스터 공격력: 기본(보스는 더 셈) × (1 + 스테이지에서 체력이 오른 배수 × 30%) */
function monAtk(st, mi) {
  const m = st.monsters[mi], base = monById(m.id), A = STAGE_FIGHT.atk;
  return Math.round((base.boss ? A.boss : A.normal) * (1 + Math.max(0, m.hp / base.hp - 1) * A.grow));
}
/** 몬스터가 공격하는 방식인지 (실내 전부, 야외는 GPS 모드만) */
const fightsBack = r => r.world === 'in' || r.mode === 'gps';
const fightDefaults = u => { const max = userHpMax(u); return { uhp: max, uhpMax: max, taken: 0, faints: 0, guardSec: 0, turn: null, idleAt: null, gpsWin: null }; };
/** 버티기 방어로 받는 피해 (ratio: 버틴 비율 0~1) */
const guardDamage = (atk, ratio) => Math.round(atk * (1 - STAGE_FIGHT.guardBlock * Math.max(0, Math.min(1, ratio))));
/** 기절한 만큼 줄어드는 클리어 코인 (패스 코인은 빼고) */
function faintCut(r, faints) {
  if (!faints || !r.coins) return 0;
  const F = STAGE_FIGHT.faint, base = r.coins - (r.pass || 0);
  return Math.round(base * Math.min(F.coinCutMax, F.coinCut * faints));
}

/** 스테이지에서 쉰 시간을 뺀 운동 시간(초) */
const runElapsed = r => (r ? Math.max(0, Math.floor(((r.pausedAt || Date.now()) - r.startedAt - (r.pausedMs || 0)) / 1000)) : 0);

/** 야외 진행표: 몬스터마다 [탐험 → 전투] 구간. 단위는 초(음성·시간 모드) 또는 m(GPS 모드) */
function outdoorPlan(st, mode) {
  const O = STAGE_OUT, segs = [];
  let at = 0;
  st.monsters.forEach((m, mi) => {
    segs.push({ type: 'explore', mi, from: at, to: (at += mode === 'gps' ? O.exploreM : O.exploreSec) });
    if (mode === 'voice') {
      const rounds = Math.ceil(m.hp / O.fastDmg);
      for (let round = 0; round < rounds; round++) {
        segs.push({ type: 'fast', mi, round, rounds, dmg: Math.min(O.fastDmg, m.hp - round * O.fastDmg), from: at, to: (at += O.fastSec) });
        if (round < rounds - 1) segs.push({ type: 'slow', mi, round, rounds, from: at, to: (at += O.slowSec) });
      }
    } else {
      segs.push({ type: 'fight', mi, from: at, to: (at += mode === 'gps' ? m.hp : Math.round((m.hp / O.timeDpm) * 60)) });
    }
  });
  return { segs, total: at };
}
/** 진행량 p(초 또는 m)일 때의 상태: 지금 구간, 지금 몬스터와 남은 체력, 쓰러뜨린 수, 다 끝났는지 */
function outdoorAt(st, mode, p) {
  const plan = outdoorPlan(st, mode);
  const seg = plan.segs.find(s => p < s.to) || null;
  const mi = seg ? seg.mi : st.monsters.length;
  let hp = 0;
  if (seg) {
    const m = st.monsters[mi];
    if (mode === 'voice') hp = m.hp - plan.segs.filter(s => s.mi === mi && s.type === 'fast' && s.to <= p).reduce((a, s) => a + s.dmg, 0);
    else if (seg.type === 'fight') hp = Math.ceil((m.hp * (seg.to - p)) / (seg.to - seg.from));
    else hp = m.hp;
  }
  return { seg, mi, hp, killed: mi, done: !seg, left: seg ? seg.to - p : 0, plan };
}
const outProgress = r => (r.mode === 'gps' ? r.dist || 0 : runElapsed(r));

/** 운동 기록·코인·경험치 (실내는 횟수로, 야외는 시간으로 칼로리를 계산해요) */
function runWorkout(u, r) {
  const raw = runElapsed(r), sec = Math.min(raw, MAX_WORKOUT_SEC);
  const kcal = r.world === 'in'
    ? Object.entries(r.reps || {}).reduce((s, [id, n]) => s + n * moveById(id).kcal, 0) + (r.guardSec || 0) * STAGE_FIGHT.guardKcalPerSec
    : (sec / 3600) * STAGE_OUT.kinds[r.kind].kcalPerHour;
  const bonus = coinMultiplier(u);
  return { raw, sec, kcal, coins: Math.floor(kcal * bonus.mult), exp: workoutExp(u, sec), bonus };
}
/** 몬스터를 쓰러뜨렸어요: 도감·쓰러뜨린 수를 적어요. 처음이면 true */
function noteKill(u, monId) {
  const s = u.stage, first = !s.dex[monId];
  if (first) s.dex[monId] = now();
  s.kills[monId] = (s.kills[monId] || 0) + 1;
  if (first && u.stageRun) u.stageRun.newDex.push(monId);
  return first;
}

/* ---------------------------------------------------------
   S4. 소리 · 진동 · 화면 켜짐 (야외에서 화면을 보지 않아도 되게)
   --------------------------------------------------------- */
/* 음성 안내: 웹은 브라우저 음성(speechSynthesis), 안드로이드 앱은 휴대폰 음성 엔진(TTS 플러그인).
   앱 화면(WebView)에는 speechSynthesis가 아예 없어서, 예전 APK에서는 음성이 하나도 안 나왔어요(2026-12-12). */
const Voice = {
  voice: null,
  warned: false,   // 앱에서 음성을 못 낼 때 알림은 한 번만
  checked: false,  // 앱에서 한국어 음성이 있는지 한 번만 확인
  on() { const u = me(); return !!(u && u.stage.prefs.voice); },
  /** 앱이고 TTS 플러그인이 있으면 휴대폰 음성 엔진을 써요 */
  native() {
    const c = window.Capacitor;
    return !!(c && typeof c.isNativePlatform === 'function' && c.isNativePlatform() && typeof c.isPluginAvailable === 'function' && c.isPluginAvailable('TextToSpeech'));
  },
  say(text, cut = false) {
    if (!this.on()) return;
    if (this.native()) { this.sayNative(text, cut); return; }
    if (!('speechSynthesis' in window)) return;
    const ss = window.speechSynthesis;
    if (cut) ss.cancel();
    if (!this.voice) this.voice = (ss.getVoices() || []).find(v => /^ko/i.test(v.lang)) || null;
    const ut = new SpeechSynthesisUtterance(text);
    ut.lang = 'ko-KR'; ut.rate = 1.08;
    if (this.voice) ut.voice = this.voice;
    ss.speak(ut);
  },
  /** 앱: cut이면 하던 말을 끊고(Flush = 0), 아니면 뒤에 이어서(Add = 1) 말해요. 다 말할 때까지 기다리지 않아요 */
  sayNative(text, cut) {
    const c = window.Capacitor;
    if (!this.checked) {
      this.checked = true;
      c.nativePromise('TextToSpeech', 'isLanguageSupported', { lang: 'ko-KR' })
        .then(r => { if (r && r.supported === false) this.fail('no-ko'); }).catch(() => {});
    }
    c.nativePromise('TextToSpeech', 'speak', { text, lang: 'ko-KR', rate: 1.0, pitch: 1.0, volume: 1.0, queueStrategy: cut ? 0 : 1 })
      .catch(() => this.fail());
  },
  fail(why) {
    if (this.warned) return;
    this.warned = true;
    toast(why === 'no-ko'
      ? '휴대폰에 한국어 음성이 없어요. 설정 › 텍스트 음성 변환(TTS)에서 한국어를 받아 주세요'
      : '음성 안내를 낼 수 없어요. 휴대폰 설정 › 텍스트 음성 변환(TTS) 엔진을 확인해 주세요');
  },
  /** 말하던 것을 멈춰요 */
  stop() {
    if (this.native()) { window.Capacitor.nativePromise('TextToSpeech', 'stop', {}).catch(() => {}); return; }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  },
  beep(f, dur = 0.12, vol = 0.22) {
    if (!this.on() || !Sound.ensure()) return;
    Sound.tone(f, Sound.ctx.currentTime, dur, vol);
  },
  buzz(pattern) { if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* 지원하지 않는 기기 */ } } },
};
const KO_COUNT = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const koCount = n => (n <= 10 ? KO_COUNT[n] : n < 20 ? '열' + KO_COUNT[n - 10] : n === 20 ? '스물' : String(n));
const iGa = w => w + (/[가-힣]$/.test(w) && (w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? '이' : '가');
const waGwa = w => w + (/[가-힣]$/.test(w) && (w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? '과' : '와');

/* 화면 켜짐 유지: 웹은 Wake Lock, 안드로이드 앱은 KeepAwake 플러그인(창에 '화면 켜 두기' 표시).
   앱 화면(WebView)에서 Wake Lock이 되는지 확실하지 않아서 앱은 플러그인으로 해요(2026-12-12). */
const wake = { lock: null, tried: 0, native: false };
const keepAwakeApp = () => { const c = window.Capacitor; return !!(c && typeof c.isNativePlatform === 'function' && c.isNativePlatform() && typeof c.isPluginAvailable === 'function' && c.isPluginAvailable('KeepAwake')); };
async function wakeOn() {
  if (keepAwakeApp()) {
    if (wake.native) return;
    wake.native = true;
    window.Capacitor.nativePromise('KeepAwake', 'keepAwake', {}).catch(() => { wake.native = false; });
    return;
  }
  if (wake.lock || !('wakeLock' in navigator) || document.visibilityState !== 'visible' || Date.now() - wake.tried < 10000) return;
  wake.tried = Date.now();
  try { wake.lock = await navigator.wakeLock.request('screen'); wake.lock.addEventListener('release', () => { wake.lock = null; }); }
  catch (e) { wake.lock = null; }
}
function wakeOff() {
  if (wake.native) { wake.native = false; window.Capacitor.nativePromise('KeepAwake', 'allowSleep', {}).catch(() => {}); }
  if (wake.lock) { wake.lock.release().catch(() => {}); wake.lock = null; }
}

/* GPS: 이동 거리를 더해요. 오차가 크거나 너무 빠른 튐은 버려요. */
const geo = { watch: null, last: null, err: null };
function haversine(a, b) {
  const R = 6371000, rad = d => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** 새 위치에서 더할 거리(m). 버릴 위치면 0 */
function gpsStep(last, pt) {
  if (!last || pt.acc > STAGE_OUT.gpsMaxAccuracy) return 0;
  const d = haversine(last, pt), dt = (pt.t - last.t) / 1000;
  if (!(dt > 0) || d / dt > STAGE_OUT.gpsMaxSpeed) return 0;
  return d;
}
/** GPS로 거리를 재야 하는지: GPS 공격 방식, 또는 야외 고스트(어떤 방식이든 실제로 움직인 거리로 겨뤄요, 49번) */
const needsGeo = r => !!r && r.world === 'out' && (r.mode === 'gps' || !!r.ghost);
function geoStart() {
  if (geo.watch !== null) return;
  if (!navigator.geolocation) { geo.err = '이 브라우저는 위치를 쓸 수 없어요.'; return; }
  geo.err = null; geo.last = null;
  geo.watch = navigator.geolocation.watchPosition(p => {
    const u = me(), r = u && u.stageRun;
    if (!needsGeo(r)) { geoStop(); return; }
    const c = p.coords, pt = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, t: p.timestamp || Date.now() };
    if (pt.acc > STAGE_OUT.gpsMaxAccuracy) return; // 너무 부정확한 위치는 기준점으로도 안 써요
    if (!r.pausedAt) r.dist = (r.dist || 0) + gpsStep(geo.last, pt);
    geo.last = pt;
    geo.err = null;
    stageSaveSoon();
  }, e => {
    geo.err = e.code === 1 ? '위치 권한이 꺼져 있어요. 브라우저 설정에서 허용하거나 다른 공격 방식을 골라 주세요.' : '위치를 찾는 중이에요. 하늘이 보이는 곳에서 잠시 기다려 주세요.';
    if (e.code === 1) { geoStop(); voidGhost(me(), '위치를 쓸 수 없었어요'); }
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
}
function geoStop() { if (geo.watch !== null && navigator.geolocation) navigator.geolocation.clearWatch(geo.watch); geo.watch = null; geo.last = null; }

let stageSaveTimer = null;
function stageSaveSoon() { if (!stageSaveTimer) stageSaveTimer = setTimeout(() => { stageSaveTimer = null; saveDB(); }, 3000); }

/* ---------------------------------------------------------
   S5. 실내 세트 엔진: 박자 따라 하기 / 동작 센서 자동 세기
   한 세트는 메모리에만 있어요(새로 고치면 세트는 끝나고, 그때까지 한 횟수는 남아요).
   --------------------------------------------------------- */
const S = { set: null, timers: [], motion: null, guard: null };
function clearSetTimers() { S.timers.forEach(clearTimeout); S.timers = []; }
function later(fn, ms) { S.timers.push(setTimeout(fn, ms)); }

/** 세트 시작: 3·2·1 뒤에 박자(또는 센서)로 세요 */
async function startSet(moveId) {
  const u = me(), r = u && u.stageRun;
  if (!r || r.world !== 'in' || S.set || S.guard || r.pausedAt || r.turn) return;
  if (r.rest && r.rest.faint) { toast('기절해서 쉬는 중이에요. 곧 다시 일어나요'); return; }
  if (r.rest && ghostLocked(r)) { toast('공식 도전 중에는 정해진 휴식이 끝나야 다음 세트를 시작해요'); return; }
  if (r.rest) r.rest = null;
  r.idleAt = null; // 쉬는 중에 동작을 고르면 휴식을 끝내고 바로 시작해요
  const mv = moveById(moveId);
  let how = r.count === 'sensor' && mv.sensor ? 'sensor' : 'beat';
  // 박자 따라 하기도 폰 움직임을 확인해요 (QA 2026-12-12). 허락을 묻는 브라우저(아이폰)는 여기서 묻고,
  // 허락 결과와 상관없이 센서 값이 실제로 들어오는지로 판단해요 (2.5초 동안 없으면 확인 없이: motionCheck)
  const hasMotion = typeof DeviceMotionEvent !== 'undefined';
  if (hasMotion) await motionAllowed();
  if (S.set || !me() || me().stageRun !== r) return;
  if (how === 'sensor' && !hasMotion) { how = 'beat'; toast('동작 센서를 쓸 수 없어서 박자 따라 하기로 할게요'); if (ghostLocked(r) && r.ghost.conds.count === 'sensor') voidGhost(u, '센서를 쓸 수 없었어요'); }
  // 각도로 세는 동작은 먼저 지금 자세를 알아봐요: 가만히 선 자세(매번) → 처음이면 연습 3번으로 내 각도
  const calib = how === 'sensor' && mv.how === 'tilt';
  const st = S.set = { move: mv.id, target: mv.set, done: 0, how, phase: calib ? 'still' : 'count', n: 3, miss: 0, misses: 0, checked: null, probe: null, say: '' };
  if (hasMotion) motionWatch(st); // 박자 따라 하기·다른 동작은 3·2·1 동안의 평균을 기준으로 잡아요
  else st.checked = false;
  Sound.ensure();
  if (calib) {
    st.say = `폰을 ${HOLD_TEXT[mv.hold]} 똑바로 서 주세요`;
    Voice.say(`${mv.name}. ${st.say}`, true);
    calibNag(st, 'still');
  } else Voice.say(`${mv.name} ${koCount(mv.set)}번! 폰은 ${HOLD_TEXT[mv.hold]}. 준비`, true);
  render();
  if (S.motion) later(() => { // 2.5초 동안 센서 값이 하나도 없으면(컴퓨터 등) 움직임 확인 없이 해요
    if (S.set !== st || !S.motion || S.motion.got) return;
    sensorOff(); st.checked = false;
    if (st.how === 'sensor') { st.how = 'beat'; toast('센서 값이 없어서 박자 따라 하기로 바꿨어요'); voidGhost(me(), '센서 값이 없었어요'); if (st.phase === 'go') beatLoop(); }
    if (st.phase === 'still' || st.phase === 'probe') { countdown(st); return; }
    render();
  }, 2500);
  if (!calib) later(() => countdown(st), 0);
}
/** 3·2·1 뒤에 박자(또는 센서)로 세기 시작 */
function countdown(st) {
  if (S.set !== st) return;
  const mv = moveById(st.move);
  if (st.phase !== 'count') { st.phase = 'count'; st.say = ''; Voice.say(`${mv.name} ${koCount(mv.set)}번! 준비`, true); render(); }
  const tick = n => {
    if (S.set !== st) return;
    st.n = n;
    setLive('cue', n ? String(n) : '시작!');
    Voice.beep(n ? 660 : 990, 0.15);
    if (n) later(() => tick(n - 1), 900);
    else later(() => { if (S.set !== st) return; st.phase = 'go'; if (st.how === 'beat') beatLoop(); else sensorOn(); setLive('cue', st.how === 'beat' ? mv.cue[0] : '움직여요!'); render(); }, 500);
  };
  later(() => tick(3), 700);
}
/** 자세 맞추기 중에 오래 안 되면 다시 알려 줘요 */
function calibNag(st, phase) {
  later(() => {
    if (S.set !== st || st.phase !== phase) return;
    const mv = moveById(st.move);
    const t = phase === 'still' ? `가만히 똑바로 서 주세요. 폰은 ${HOLD_TEXT[mv.hold]}`
      : `움직임이 작아요. 폰이 앞주머니에 세로로 있는지 보고 ${mv.name}를 크게 해 주세요`;
    calibSay(st, t); Voice.say(t, true);
    calibNag(st, phase);
  }, phase === 'still' ? 6000 : STAGE_CALIB.hintMs);
}
function calibSay(st, text) { st.say = text; setLive('calib', text); }
/** 선 자세가 잡혔어요: 처음이면 연습으로, 아니면 바로 3·2·1 */
function calibStood(st, m) {
  const u = me(), mv = moveById(st.move);
  if (!u) return;
  if (stageCalib(u, mv)) { countdown(st); return; }
  st.phase = 'probe'; st.probe = { armed: false, peak: 0, peaks: [] };
  calibSay(st, `좋아요! 이제 ${mv.name}를 천천히 ${STAGE_CALIB.reps}번 해 주세요. 내 각도를 재는 연습이라 공격은 안 돼요`);
  Voice.say(`좋아요. ${mv.name} 천천히 ${koCount(STAGE_CALIB.reps)}번. 연습이에요`, true);
  render();
  calibNag(st, 'probe');
}
/** 연습이 끝났어요: 내 기준 각도를 저장하고 다시 선 자세부터 */
function calibDone(st) {
  const u = me(), mv = moveById(st.move);
  if (!u) return;
  const tilt = calibTilt(st.probe.peaks);
  u.stage.calib[mv.id] = { tilt, peak: Math.round(median(st.probe.peaks)), at: Date.now() };
  saveDB();
  toast(`📐 ${mv.name} 자세를 맞췄어요 · 내 기준 ${tilt}°`);
  st.phase = 'still'; st.probe = null;
  if (S.motion) { S.motion.still = null; S.motion.flat = false; } // 안내 문구는 그대로 두고 다시 선 자세를 찾아요
  calibSay(st, '다시 똑바로 서면 시작해요');
  Voice.say('좋아요. 다시 똑바로 서면 시작해요', true);
  render();
  calibNag(st, 'still');
}
function beatLoop() {
  const st = S.set;
  if (!st || st.phase !== 'go') return;
  const mv = moveById(st.move), half = (mv.beat * 1000) / 2;
  if (S.motion) resetActivity(S.motion);
  setLive('cue', mv.cue[0]); pulseBeat('down'); Voice.beep(440);
  later(() => {
    if (S.set !== st) return;
    setLive('cue', mv.cue[1]); pulseBeat('up'); Voice.beep(660);
    later(() => {
      if (S.set !== st) return;
      // 폰 센서가 있으면 박자 한 번 동안 폰이 움직였을 때만 공격해요. 센서 값이 없는 기기(컴퓨터)는 확인 없이 해요
      if (S.motion && S.motion.got && !beatMoved(S.motion.act)) beatMiss(st, mv);
      else { st.miss = 0; if (S.motion && S.motion.got) st.checked = st.checked !== false; repDone(); }
      if (S.set === st && st.phase === 'go') beatLoop();
    }, half);
  }, half);
}
/** 박자 한 번 동안 폰이 움직였는지: 흔들림이나 기운 각도 폭 */
const beatMoved = act => act.shake >= STAGE_MOTION.beatMinShake || (act.hi - act.lo) >= STAGE_MOTION.beatMinTilt;
function beatMiss(st, mv) {
  st.miss++; st.misses++;
  setLive('cue', '움직임 없음'); pulseBeat('down'); Voice.beep(220, 0.2);
  if (st.miss === STAGE_MOTION.missWarn) { const t = `폰을 ${HOLD_TEXT[mv.hold]} 움직여야 공격이 들어가요`; toast(`📱 ${t}`); Voice.say(t, true); }
  if (st.miss >= STAGE_MOTION.missStop) {
    toast('움직임이 없어서 이번 세트를 멈췄어요');
    const done = st.done; stopSet();
    const u = me();
    if (done && u && u.stageRun) monsterTurn(u, false); else { saveDB(); render(); }
  }
}
/* 동작 센서: 가속도 크기에서 평균을 빼고, 아래로(−) 갔다가 위로(+) 튀면 1회로 세요 */
async function motionAllowed() {
  if (typeof DeviceMotionEvent === 'undefined') return false;
  if (typeof DeviceMotionEvent.requestPermission === 'function') { // iOS 사파리
    try { return (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch (e) { return false; }
  }
  return true;
}
/* 폰 움직임 보기: 박자 따라 하기의 움직임 확인과 센서 세기가 같이 써요.
   - g: 중력 방향(가속도를 부드럽게 한 값). base: 3·2·1 동안 가만히 선 자세의 중력 방향
   - 주머니 속 폰은 허벅지와 같이 기울어요. 무릎을 올리거나 앉으면 기준에서 40~90° 기울어요(tilt) */
function motionWatch(st) {
  const m = S.motion = { got: false, flat: false, still: null, g: null, base: null, baseN: 0, mean: 9.8, ang: 0, act: null, tilt: { armed: false, last: 0 }, bounce: { armed: false, last: 0 } };
  resetActivity(m);
  m.fn = e => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.x === undefined) return;
    if (S.set !== st) return;
    m.got = true;
    const v = [a.x, a.y, a.z], mag = Math.hypot(a.x, a.y, a.z), t = performance.now();
    m.g = m.g ? m.g.map((x, i) => x * 0.8 + v[i] * 0.2) : v;
    const d = mag - m.mean;
    m.mean = m.mean * 0.96 + mag * 0.04;
    if (st.phase === 'still') { // 자세 맞추기: 폰이 세로로 있고 가만히 선 자세를 기준으로
      const flat = isFlat(m.g);
      if (flat !== m.flat) { m.flat = flat; calibSay(st, flat ? '📱 폰이 누워 있어요. 바지 앞주머니에 세로로 넣어 주세요' : '그대로 가만히…'); }
      if (flat) { m.still = null; return; }
      m.still = m.still || { anchor: null, since: t, sum: [0, 0, 0], n: 0, from: t };
      const base = stillStep(m.still, m.g, d, t);
      if (base) { m.base = base; m.flat = null; calibStood(st, m); }
      return;
    }
    if (st.phase === 'count' && st.how === 'sensor' && moveById(st.move).how === 'tilt' && m.base) return; // 선 자세는 이미 잡았어요
    if (st.phase === 'count' || !m.base) { // 기준 자세: 준비하는 동안의 평균
      m.baseN++;
      m.base = m.base ? m.base.map((x, i) => x + (m.g[i] - x) / m.baseN) : m.g.slice();
      return;
    }
    const mv = moveById(st.move);
    m.ang = tiltDeg(m.g, m.base);
    if (st.phase === 'probe') {
      const peak = probeStep(st.probe, m.ang);
      if (peak) {
        st.probe.peaks.push(peak); Voice.beep(660);
        setLive('cue', `연습 ${st.probe.peaks.length}/${STAGE_CALIB.reps}`);
        if (st.probe.peaks.length >= STAGE_CALIB.reps) calibDone(st);
      }
      return;
    }
    m.act.shake = Math.max(m.act.shake, Math.abs(d));
    m.act.lo = Math.min(m.act.lo, m.ang); m.act.hi = Math.max(m.act.hi, m.ang);
    if (st.how !== 'sensor' || st.phase !== 'go') return;
    if (mv.how === 'tilt') {
      const thr = moveTilt(me(), mv);
      const n = tiltStep(m.tilt, m.ang, mv, t, thr);
      if (m.ang < thr * 0.25) m.base = m.base.map((x, i) => x * 0.995 + m.g[i] * 0.005); // 폰이 주머니에서 조금 밀려도 따라가요
      for (let k = 0; k < n; k++) { pulseBeat('up'); Voice.beep(660); repDone(); }
    } else if (mv.how === 'bounce') {
      if (!m.bounce.armed && d < -mv.thr * 0.5) m.bounce.armed = true;
      else if (m.bounce.armed && d > mv.thr && t - m.bounce.last > mv.beat * 450) { m.bounce.armed = false; m.bounce.last = t; pulseBeat('up'); Voice.beep(660); repDone(); }
    }
  };
  window.addEventListener('devicemotion', m.fn);
}
function resetActivity(m) { m.act = { shake: 0, lo: Infinity, hi: -Infinity }; }
/** 두 중력 방향 사이 각도(도) */
function tiltDeg(g, base) {
  const dot = g[0] * base[0] + g[1] * base[1] + g[2] * base[2];
  const n = Math.hypot(...g) * Math.hypot(...base);
  return n ? (Math.acos(Math.max(-1, Math.min(1, dot / n))) * 180) / Math.PI : 0;
}
/** 기울기 세기: tilt 도 넘게 기울었다가 tilt × tiltBack 아래로 돌아오면 perLift 번. 너무 빠른 반복(박자의 45% 안)은 안 세요 */
function tiltStep(s, ang, mv, t, thr = mv.tilt) {
  if (!s.armed) { if (ang >= thr) s.armed = true; return 0; }
  if (ang > thr * STAGE_MOTION.tiltBack) return 0;
  s.armed = false;
  if (t - s.last < mv.beat * 450) return 0;
  s.last = t;
  return mv.perLift || 1;
}
/** 폰이 누워 있는지(책상 위·손바닥 위): 화면 방향(z) 중력 비율 */
const isFlat = g => { const n = Math.hypot(...g); return !!n && Math.abs(g[2]) / n > STAGE_CALIB.flatZ; };
/** 가만히 선 자세 찾기: stillMs 동안 흔들림·기울기 변화가 작으면 그동안의 평균 방향을 돌려줘요.
    giveUpMs가 지나면 가만히 못 있어도 지금 평균으로 돌려줘요 */
function stillStep(s, g, d, t) {
  if (!s.anchor || Math.abs(d) > STAGE_CALIB.stillShake || tiltDeg(g, s.anchor) > STAGE_CALIB.stillDeg) {
    if (s.anchor && t - s.from >= STAGE_CALIB.giveUpMs && s.n) return s.sum.map(x => x / s.n);
    s.anchor = g.slice(); s.since = t; s.sum = [0, 0, 0]; s.n = 0;
  }
  s.sum = s.sum.map((x, i) => x + g[i]); s.n++;
  return t - s.since >= STAGE_CALIB.stillMs ? s.sum.map(x => x / s.n) : null;
}
/** 연습 한 번: probeArm 넘게 기울었다가 probeBack 아래로 돌아오면 그동안 가장 큰 각도 */
function probeStep(p, ang) {
  if (!p.armed) { if (ang >= STAGE_CALIB.probeArm) { p.armed = true; p.peak = ang; } return 0; }
  p.peak = Math.max(p.peak, ang);
  if (ang > STAGE_CALIB.probeBack) return 0;
  p.armed = false;
  return p.peak;
}
const median = a => { const b = [...a].sort((x, y) => x - y), h = b.length >> 1; return b.length ? (b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2) : 0; };
/** 연습 각도들 → 내 기준 각도 */
const calibTilt = peaks => Math.round(Math.min(STAGE_CALIB.max, Math.max(STAGE_CALIB.min, median(peaks) * STAGE_CALIB.ratio)));
const stageCalib = (u, mv) => (u && u.stage.calib && u.stage.calib[mv.id]) || null;
/** 이 동작을 셀 각도: 맞춘 값이 있으면 그 값, 없으면 기본값 */
const moveTilt = (u, mv) => { const c = stageCalib(u, mv); return c ? c.tilt : mv.tilt; };
function sensorOn() { // 센서 세기: 움직임 보기는 3·2·1 때 이미 켜 뒀어요
  const st = S.set;
  if (!S.motion && st) motionWatch(st);
}
function sensorOff() { if (S.motion) { window.removeEventListener('devicemotion', S.motion.fn); S.motion = null; } }
function stopSet() { clearSetTimers(); sensorOff(); S.set = null; }

/** 1회 했어요: 데미지 → 몬스터가 쓰러지면 다음 몬스터 → 다 쓰러뜨리면 클리어 */
function repDone(dev = false) { // dev: 테스트 도구로 지금 몬스터를 바로 쓰러뜨려요 (횟수는 세지 않아요)
  const u = me(), r = u && u.stageRun, st = S.set;
  if (!r || !st) return;
  const st0 = stageDef(r.id), mon = st0.monsters[r.mi];
  const dmg = dev ? r.hp : repDamage(st.move, mon.id);
  if (!dev) {
    st.done++; r.reps[st.move] = (r.reps[st.move] || 0) + 1;
    if (monById(mon.id).weak) { r.weakable = (r.weakable || 0) + 1; if (monById(mon.id).weak === st.move) r.weakReps = (r.weakReps || 0) + 1; } // 49번 스테이지 점수
    if (typeof rivalSetRep === 'function') rivalSetRep(u, st); // 48번: 한 세트 최다
  }
  r.hp = Math.max(0, r.hp - dmg);
  r.dealt += dmg;
  hitFx(dmg, monById(mon.id).weak === st.move);
  setLive('reps', String(st.done));
  setLive('hp', `${fmtInt(r.hp)} / ${fmtInt(mon.hp)}`);
  const bar = document.querySelector('[data-live="hpbar"]');
  if (bar) bar.style.width = (r.hp / mon.hp) * 100 + '%';
  const mv = moveById(st.move);
  if (mv.beat >= 2.5 || st.done % 5 === 0) Voice.say(koCount(st.done), true);
  if (r.hp <= 0) {
    stopSet();
    const m = monById(mon.id), first = noteKill(u, m.id);
    const heal = m.weak === st.move ? Math.min(r.uhpMax - r.uhp, Math.round(r.uhpMax * STAGE_FIGHT.weakKillHeal)) : 0;
    r.uhp += heal;
    r.mi++;
    (r.killAt = r.killAt || []).push(Math.floor((Date.now() - r.startedAt) / 1000)); // 고스트 비교용
    Voice.buzz([120, 60, 120]);
    if (r.mi >= st0.monsters.length) { finishRun(u, true); return; }
    r.hp = st0.monsters[r.mi].hp;
    const next = monById(st0.monsters[r.mi].id);
    Voice.say(`${iGa(m.name)} 쓰러졌다냥! 다음은 ${next.name}`, true);
    saveDB(); render();
    toast(`${m.emoji} ${m.name} 처치!${heal ? ` 약점 공격으로 체력 +${heal}` : ''}${first ? ' 도감에 새로 등록했어요' : ''}`);
    return;
  }
  if (st.done >= st.target) {
    stopSet();
    monsterTurn(u, true);
    return;
  }
  if (st.done % 5 === 0) saveDB();
}
function setLive(key, text) { document.querySelectorAll(`[data-live="${key}"]`).forEach(n => { n.textContent = text; }); }
function pulseBeat(dir) {
  const el = document.querySelector('[data-live-beat]');
  if (!el) return;
  el.classList.remove('down', 'up'); void el.offsetWidth; el.classList.add(dir);
}
function hitFx(dmg, weak) {
  const box = document.querySelector('[data-mon]');
  if (!box) return;
  box.classList.remove('hit'); void box.offsetWidth; box.classList.add('hit');
  const p = document.createElement('span');
  p.className = 'dmg-pop' + (weak ? ' weak' : '');
  p.textContent = `-${dmg}`;
  p.style.left = 30 + Math.random() * 40 + '%';
  box.appendChild(p);
  setTimeout(() => p.remove(), 900);
}

/* ---------------------------------------------------------
   S5-2. 몬스터 공격 · 버티기 방어 · 기절
   실내: 세트가 끝나면 몬스터 차례(r.turn). 버티기 방어(메모리 S.guard)로 피해를 줄이거나 그냥 맞아요.
         정한 휴식이 끝나고도 시작하지 않으면(r.idleAt) 몬스터가 공격해요.
   야외(GPS): 싸우는 동안 1분마다 움직인 속도를 보고 느리면 맞아요(r.gpsWin).
   체력 0: 기절 휴식(r.rest.faint) 뒤 체력 절반으로 이어서 싸워요.
   --------------------------------------------------------- */
const rerunView = () => { if (state.view === 'stagerun' && !document.getElementById('modal-root').childElementCount) render(); };
/** 세트가 끝났어요: 몬스터 차례. autoRest 면 막은 뒤 자동으로 쉬어요 */
function monsterTurn(u, autoRest) {
  const r = u.stageRun, st = stageDef(r.id), mon = monById(st.monsters[r.mi].id);
  r.turn = { atk: monAtk(st, r.mi), rest: ghostLocked(r) || !!(autoRest && u.stage.prefs.restAuto) }; // 공식 도전은 세트마다 정해진 휴식
  Voice.buzz([200, 80, 200]);
  Voice.say(`세트 끝! ${mon.name}의 공격이 온다! 버텨서 막아요`, true);
  saveDB(); render();
}
function startGuard(id) {
  const u = me(), r = u && u.stageRun, g = STAGE_FIGHT.guards.find(x => x.id === id);
  if (!r || !r.turn || S.guard || !g) return;
  S.guard = { id, sec: g.sec, at: 0, iv: null };
  Voice.say(`${g.name} ${g.sec}초! 버텨요`, true);
  render();
  const t0 = Date.now() + 1500; // 자세 잡을 시간
  S.guard.iv = setInterval(() => {
    const G = S.guard;
    if (!G) return;
    const held = Math.max(0, (Date.now() - t0) / 1000);
    G.at = Math.min(G.sec, held);
    const left = Math.ceil(G.sec - G.at);
    setLive('guard-left', Date.now() < t0 ? '준비' : String(left));
    const bar = document.querySelector('[data-live="guardbar"]');
    if (bar) bar.style.width = (G.at / G.sec) * 100 + '%';
    if (left <= 3 && left >= 1 && G.beep !== left && Date.now() >= t0) { G.beep = left; Voice.beep(660, 0.12); }
    if (G.at >= G.sec) resolveTurn(me(), 1);
  }, 200);
}
function stopGuard() { if (S.guard) { clearInterval(S.guard.iv); S.guard = null; } }
/** 몬스터 차례 끝: ratio = 버틴 비율 (0 = 그냥 맞기) */
function resolveTurn(u, ratio) {
  const r = u && u.stageRun, t = r && r.turn;
  if (!t) return;
  const held = S.guard ? Math.min(S.guard.sec, S.guard.at) : 0;
  stopGuard();
  r.guardSec = (r.guardSec || 0) + held;
  r.turns = (r.turns || 0) + 1; r.guardSum = (r.guardSum || 0) + Math.max(0, Math.min(1, ratio)); // 49번 스테이지 점수
  if (typeof rivalGuard === 'function') rivalGuard(u, held); // 48번: 버티기 최장
  r.turn = null;
  const dmg = guardDamage(t.atk, ratio);
  Voice.say(ratio >= 1 ? `방어 성공! 피해 ${dmg}만 받았다냥` : ratio > 0 ? `조금 막았다! 피해 ${dmg}` : `으악! 피해 ${dmg}`, true);
  const fainted = hurtUser(u, dmg);
  if (!fainted && t.rest) { startRest(u, restSecOf(u, r), false); return; }
  saveDB(); render();
}
/** 사용자가 맞았어요. 기절하면 true */
function hurtUser(u, dmg) {
  const r = u.stageRun;
  if (!r || !(dmg > 0)) return false;
  r.uhp = Math.max(0, r.uhp - dmg);
  r.taken = (r.taken || 0) + dmg;
  hurtFx(dmg);
  setLive('uhp', `${fmtInt(r.uhp)} / ${fmtInt(r.uhpMax)}`);
  const bar = document.querySelector('[data-live="uhpbar"]');
  if (bar) bar.style.width = (r.uhp / r.uhpMax) * 100 + '%';
  if (r.uhp <= 0) { faint(u); return true; }
  return false;
}
/** 몬스터가 막을 틈 없이 공격해요 (실내: 휴식 초과, 야외: 느려졌을 때) */
function monsterHit(u, why) {
  const r = u.stageRun, st = stageDef(r.id);
  const mi = r.world === 'in' ? r.mi : outdoorAt(st, r.mode, outProgress(r)).mi;
  const mon = monById(st.monsters[mi].id), dmg = monAtk(st, mi);
  Voice.buzz([300, 100, 300]);
  Voice.say(why === 'idle' ? `${iGa(mon.name)} 기다리다 공격했다! 피해 ${dmg}. 다음 세트를 시작해요`
    : `${mon.name}의 공격! 피해 ${dmg}. 조금 더 ${r.kind === 'run' ? '빨리 달려요' : '빨리 걸어요'}`, true);
  toast(`${mon.emoji} ${mon.name}의 공격! 피해 ${dmg}`);
  if (!hurtUser(u, dmg)) saveDB();
}
function faint(u) {
  const r = u.stageRun, F = STAGE_FIGHT.faint, t = Date.now();
  stopSet(); stopGuard();
  r.faints = (r.faints || 0) + 1;
  r.turn = null; r.idleAt = null; r.gpsWin = null;
  r.rest = { from: t, until: t + F.sec * 1000, sec: F.sec, faint: true };
  if (r.world === 'out' && !r.pausedAt) r.pausedAt = t;
  state.restBeep = null;
  Voice.buzz([500, 150, 500]);
  Voice.say(`헬냥이가 기절했다냥… ${fmtRest(F.sec)} 쉬고 다시 일어나요`, true);
  saveDB(); rerunView();
}
/** 실내: 정한 휴식이 끝나고도 시작하지 않으면 공격 (0.5초마다) */
function idleTick(u, r) {
  if (!r.idleAt || r.pausedAt || r.rest || r.turn || S.set || S.guard) { setLive('idle', ''); return; }
  const left = Math.ceil((r.idleAt - Date.now()) / 1000);
  setLive('idle', left > 0 ? `⏳ ${left}초 안에 다음 세트를 시작하지 않으면 몬스터가 공격해요` : '');
  if (left <= 0) { r.idleAt = Date.now() + STAGE_FIGHT.restRepeatSec * 1000; monsterHit(u, 'idle'); }
}
/** 야외 GPS: 싸우는 동안 1분마다 움직인 속도를 봐요 */
function gpsFightTick(u, r, at) {
  if (!at.seg || at.seg.type !== 'fight') { r.gpsWin = null; return; }
  const t = runElapsed(r), d = r.dist || 0, G = STAGE_FIGHT.gps;
  if (!r.gpsWin || r.gpsWin.mi !== at.mi) { r.gpsWin = { mi: at.mi, t, d }; return; }
  if (t - r.gpsWin.t < G.everySec) return;
  const mpm = ((d - r.gpsWin.d) / (t - r.gpsWin.t)) * 60;
  r.gpsWin = { mi: at.mi, t, d };
  r.gpsChecks = (r.gpsChecks || 0) + 1;
  if (mpm < G.minMpm[r.kind]) monsterHit(u, 'slow');
  else { r.gpsDodge = (r.gpsDodge || 0) + 1; Voice.say('몬스터 공격을 피했다냥!'); stageSaveSoon(); }
}
function hurtFx(dmg) {
  const run = document.querySelector('.stage-run');
  if (run) { run.classList.remove('hurt'); void run.offsetWidth; run.classList.add('hurt'); }
  const box = document.querySelector('[data-uhp-box]');
  if (!box) return;
  const p = document.createElement('span');
  p.className = 'dmg-pop me';
  p.textContent = `-${dmg}`;
  box.appendChild(p);
  setTimeout(() => p.remove(), 900);
}

/* ---------------------------------------------------------
   S6. 스테이지 시작 · 끝내기
   --------------------------------------------------------- */
function stageLocked(u, st) {
  if (!st) return '없는 스테이지예요.';
  if (st.kind === 'adv' && !advUnlocked(u, st)) return '앞 스테이지를 먼저 깨야 열려요.';
  if (st.kind === 'tower' && st.floor !== syncTowerSeason(u)[st.world] + 1) return '꿈의 탑은 한 층씩 올라가요.';
  if (st.kind === 'daily' && st.day !== dayKey()) return '오늘의 스테이지가 바뀌었어요.';
  return null;
}
/** opt.ghost: 49번 고스트 { vs, official, conds, void }. 공식 도전은 고스트 환경(세는 방법·공격 방식·운동 종류·휴식)으로 고정해요 */
/** 이미 깬 스테이지를 다시 하는지 (모험: 깬 적 있음, 오늘의 스테이지: 오늘 보상을 받음). 탑은 늘 다음 층이라 아니에요 */
function stageReplay(u, st) {
  if (st.kind === 'adv') return !!u.stage.cleared[st.id];
  if (st.kind === 'daily') return st.day !== dayKey() || syncStageDay(u).done.includes(st.world);
  return false;
}
/** 이 판의 보상 [확정 2026-12-12]: full = 코인·경험치 / exp = 경험치만 (고스트 대결, 이미 깬 스테이지)
    / none = 보상 없음 (오늘 고스트 대결 RIVAL.ghostPerDay번을 다 쓴 뒤). 첫 클리어 보상(코인·구름담요·탑 층 보상)은 따로 줘요 */
function runPay(u, st, ghost) {
  if (ghost && typeof ghostLeft === 'function' && ghostLeft(u) <= 0) return 'none';
  return ghost || stageReplay(u, st) ? 'exp' : 'full';
}
/** 운동 보상에 이 판의 보상 규칙을 적용해요 */
function applyPay(w, pay) {
  if (pay === 'exp' || pay === 'none') w.coins = 0;
  if (pay === 'none') w.exp = 0;
  return w;
}
function startRun(u, st, opt = {}) {
  const p = u.stage.prefs, G = opt.ghost || null, c = G && G.official ? G.conds : {};
  u.stageRun = {
    id: st.id, world: st.world, startedAt: Date.now(), pausedAt: null, pausedMs: 0,
    mi: 0, hp: st.monsters[0].hp, dealt: 0, reps: {}, newDex: [], killed: 0,
    count: c.count || p.inCount, mode: c.outMode || p.outMode, kind: c.outKind || p.outKind, dist: 0,
    weakReps: 0, weakable: 0, turns: 0, guardSum: 0, gpsChecks: 0, gpsDodge: 0, killAt: [], ghost: G, pay: runPay(u, st, G),
    ...fightDefaults(u),
  };
  state.stageKey = null;
}
/** 공식 도전이면 고스트의 휴식 길이, 아니면 내가 정한 휴식 길이 */
const restSecOf = (u, r) => (ghostLocked(r) && r.ghost.conds.rest ? r.ghost.conds.rest : u.stage.prefs.restSec);
/** 시작한 뒤: 첫 안내·GPS·화면 켜짐 → 전투 화면 */
function launchRun(u, st) {
  saveDB();
  closeModal();
  // 휴대폰 브라우저는 누른 순간에만 소리를 낼 수 있어서, 여기서 먼저 말해 둬요
  Sound.ensure();
  Voice.say(st.world === 'in' ? `${iGa(monById(st.monsters[0].id).name)} 나타났다! 공격 동작을 골라요` : '출발! 소리로 안내할게요', true);
  if (needsGeo(u.stageRun)) geoStart();
  wake.tried = 0; wakeOn();
  go('stagerun');
}
async function finishRun(u, cleared) {
  const r = u.stageRun;
  if (!r) return;
  stopSet(); stopGuard(); geoStop(); wakeOff();
  if (r.world === 'out') syncOutdoorKills(u, r);
  const st = stageDef(r.id), pay = r.pay || 'full', w = applyPay(runWorkout(u, r), pay), t = now();
  const newDex = r.newDex.slice();
  const srvAcct = typeof srvRewardsOn === 'function' && srvRewardsOn(u);
  const srv = w.sec > 0 && srvAcct; // ③ 서버 계정: 운동 코인·경험치는 서버가 계산 (rewards.js), ④-2 클리어 보상도 같이
  if (srv) { w.coins = 0; w.exp = 0; }
  if (r.ghost && pay !== 'none' && w.sec > 0 && typeof useGhost === 'function') useGhost(u); // 오늘 고스트 대결 1번
  u.stageRun = null;
  state.stageKey = null;
  const rec = w.sec > 0 ? { t, type: r.world === 'in' ? 'stage-in' : 'stage-out', sec: w.sec, kcal: round1(w.kcal), coins: w.coins, exp: w.exp, stage: r.id, cleared: !!cleared, ...(pay === 'none' ? { free: true } : {}) } : null;
  if (rec) u.workouts.push(rec);
  if (w.sec > 0 && typeof raidAssign === 'function') raidAssign(u, u.workouts[u.workouts.length - 1]); // 24번: 기본 보스
  if (typeof rivalLog === 'function') rivalLog(u, 'longest', Math.floor(w.sec / 60), t); // 48번: 앱이 센 운동 시간
  const rv = typeof rivalFinish === 'function' ? rivalFinish(u, r, st, cleared) : null;  // 49번: 별·고스트
  let res = null;
  if (srv) {
    res = await srvWorkout(u, rec, { type: rec.type, started_at: new Date(r.startedAt).toISOString(), sec: w.sec, kcal: rec.kcal,
      counted_by: 'stage', stage_id: r.id, cleared: !!cleared, out_kind: r.world === 'out' ? r.kind : null, pay, faints: r.faints || 0 });
    w.coins = res.coins; w.exp = res.exp;
  } else u.coins += w.coins;
  // 클리어 보상(코인·구름담요·탑 층·패스 코인): 서버 계정은 서버가 운동과 함께 계산해요(④-2). 체험 계정은 이 기기에서
  const reward = cleared && st ? clearStage(u, st, r.faints || 0, srvAcct ? ((res && res.clear) || { wait: true }) : null) : null;
  if (!srv) gainExp(u, w.exp);
  saveDB();
  render();
  bumpCoin();
  if (cleared) { confetti(70); Sound.play('legend'); Voice.say('스테이지 클리어! 정말 잘했다냥', true); }
  else if (w.coins > 0) Sound.play('coin');
  const repsText = Object.entries(r.reps).map(([id, n]) => `${moveById(id).name} ${n}회`).join(' · ');
  const next = cleared && st && st.kind === 'adv' ? advNext(st) : null;
  const nextBtn = cleared && st && st.kind === 'tower' && st.floor < TOWER.maxFloor ? `<button class="btn btn-primary" data-action="stage-open" data-id="tower:${st.world}:${st.floor + 1}">${st.floor + 1}층 도전</button>`
    : next ? `<button class="btn btn-primary" data-action="stage-open" data-id="${next.id}">다음 스테이지</button>`
    : '<button class="btn btn-primary" data-action="modal-nav" data-to="stage">스테이지 목록</button>';
  const defeated = st ? st.monsters.slice(0, cleared ? st.monsters.length : r.killed || r.mi).map(m => monById(m.id).emoji).join(' ') : '';
  // 도트 연출(pixel-fx.js): 헬냥이(클리어면 기쁨) + 별 도장 칸, 창을 연 뒤 숫자가 차르르 올라가고 별이 쾅
  const pfxStars = cleared && rv && rv.stars ? rv.stars : 0;
  const pfxOn = typeof PFX !== 'undefined' && PFX.ready && !PFX.reduced();
  openModal(`
    ${pfxOn ? PFX.resultHead(cleared, pfxStars) : `<div class="modal-art stage-result-art">${cleared ? '🏆' : '🌙'}</div>`}
    <h3>${cleared ? '스테이지 클리어!' : '여기까지 했다냥'}</h3>
    <p>${st ? esc(st.name) : '스테이지'}${defeated ? `<br><span class="mon-row">${defeated}</span>` : ''}${repsText ? `<br><span class="small">${repsText}</span>` : ''}${r.world === 'out' && r.mode === 'gps' ? `<br><span class="small">이동 거리 ${fmtDist(r.dist)}</span>` : ''}${r.taken || r.guardSec ? `<br><span class="small">받은 피해 ${fmtInt(r.taken || 0)}${r.guardSec ? ` · 버티기 ${Math.round(r.guardSec)}초` : ''}${r.faints ? ` · 기절 ${r.faints}번` : ''}</span>` : ''}</p>
    <div class="result-grid">
      <div class="stat"><span>운동 시간</span><b class="num">${fmtClock(w.sec)}</b></div>
      <div class="stat"><span>소모 칼로리</span><b class="num">${w.kcal.toFixed(1)}</b></div>
      ${res ? srvRewardCells(res, w.coins, w.exp) : `<div class="stat hl"><span>운동 코인</span><b class="num">+${fmtInt(w.coins)}</b></div>
      <div class="stat xp"><span>경험치</span><b class="num">+${fmtInt(w.exp)}</b></div>`}
    </div>
    ${res ? srvResultNote(res, w.sec) : ''}
    ${reward && rewardText(reward) ? `<ul class="got-list"><li>클리어 보상: ${rewardText(reward)}${reward.pass ? ` (시즌 패스 ${fmtInt(reward.pass)} 포함)` : ''}${reward.faintCut ? ` · 기절 ${r.faints}번으로 코인 −${fmtInt(reward.faintCut)}` : ''}</li></ul>` : ''}
    ${reward && reward.srvWait ? '<p class="small muted srv-note">클리어 보상은 이 운동이 서버에 올라가면 받아요.</p>' : ''}
    ${reward && reward.item ? `<ul class="got-list dex-new"><li>${reward.item.emoji} 시즌 한정 ${reward.item.name}을(를) 받았어요!</li></ul>` : ''}
    ${typeof rivalResultHTML === 'function' ? rivalResultHTML(rv, r) : ''}
    ${w.sec > 0 && typeof raidPickHTML === 'function' ? raidPickHTML(u, t) : ''}
    ${newDex.length ? `<ul class="got-list dex-new">${newDex.map(id => `<li>${monById(id).emoji} ${monById(id).name} · 몬스터 도감에 새로 등록!</li>`).join('')}</ul>` : ''}
    ${pay === 'none' ? `<p class="small muted">오늘 고스트 대결 ${RIVAL.ghostPerDay}번을 다 해서 보상 없이 했어요. 코인·경험치를 받지 않고 퀘스트·리그에도 들어가지 않아요.</p>`
      : pay === 'exp' ? `<p class="small muted">${r.ghost ? '고스트 대결이라' : '이미 깬 스테이지라'} 운동 코인 없이 경험치만 받아요.</p>`
      : !cleared ? '<p class="small muted">끝까지 깨지 않아도 운동한 만큼 코인과 경험치는 받아요.</p>' : ''}
    <div class="modal-actions two">
      <button class="btn btn-ghost" data-action="close-modal">확인</button>
      ${nextBtn}
    </div>`);
  if (pfxOn) PFX.resultPlay(pfxStars);
}
const fmtDist = m => (m >= 1000 ? `${(m / 1000).toFixed(2)}km` : `${Math.round(m)}m`);

/* 야외: 진행표에서 쓰러뜨린 몬스터를 도감에 적어요 */
function syncOutdoorKills(u, r) {
  const st = stageDef(r.id);
  if (!st) return 0;
  const at = outdoorAt(st, r.mode, outProgress(r));
  while ((r.killed || 0) < at.killed) { noteKill(u, st.monsters[r.killed].id); r.killed = (r.killed || 0) + 1; (r.killAt = r.killAt || []).push(Math.floor((Date.now() - r.startedAt) / 1000)); }
  return at;
}

/* ---------------------------------------------------------
   S7. 야외 안내 (0.5초마다): 구간이 바뀌면 소리·진동으로 알려요. 앱이 열려 있으면 다른 화면에서도 알려줘요.
   --------------------------------------------------------- */
function outdoorCall(st, at, r) {
  const seg = at.seg, k = STAGE_OUT.kinds[r.kind];
  const mon = seg && monById(st.monsters[seg.mi].id);
  if (!seg) return { title: '스테이지 클리어!', sub: '', say: '' };
  const unit = r.mode === 'gps' ? fmtDist(at.left) : `${Math.ceil(at.left)}초`;
  if (seg.type === 'explore') {
    const prev = seg.mi > 0 ? monById(st.monsters[seg.mi - 1].id) : null;
    return { title: '🧭 탐험 중', sub: `다음 몬스터까지 ${unit}`, say: prev ? `${iGa(prev.name)} 쓰러졌다냥! 다음 몬스터를 찾아 계속 ${r.kind === 'run' ? '달려요' : '걸어요'}.` : `탐험 시작! ${k.slow}로 몸을 풀어요.` };
  }
  if (seg.type === 'fight') {
    return { title: `⚔️ ${waGwa(mon.name)} 싸우는 중`, sub: `${r.mode === 'gps' ? '쓰러뜨리기까지' : '남은 시간'} ${unit}`, say: `${iGa(mon.name)} 나타났다! ${r.mode === 'gps' ? '움직인 거리만큼' : '계속 움직이면'} 공격해요.`, buzz: [300, 120, 300] };
  }
  if (seg.type === 'fast') {
    const appear = seg.round === 0 ? `${iGa(mon.name)} 나타났다! ` : '';
    return { title: `🔥 ${k.fast}!`, sub: `${unit} · 공격 ${seg.round + 1}/${seg.rounds}`, say: `${appear}${k.fast} ${STAGE_OUT.fastSec}초, 시작!`, buzz: [300, 120, 300] };
  }
  return { title: `🌿 ${k.slow}`, sub: `숨 고르기 ${unit}`, say: `공격 성공! ${mon.name} 체력 ${at.hp} 남았다냥. ${k.slow} ${STAGE_OUT.slowSec}초.`, buzz: [150] };
}
function stageTick() {
  const u = typeof me === 'function' ? me() : null, r = u && u.stageRun;
  if (!r) { if (geo.watch !== null) geoStop(); if (wake.lock || wake.native) wakeOff(); return; }
  if (!r.pausedAt || r.rest) wakeOn();
  setLive('sclock', fmtClock(runElapsed(r)));
  if (r.ghost && typeof ghostTick === 'function') ghostTick(u, r);
  if (r.rest && restTick(u, r)) return;
  if (r.world !== 'out') { idleTick(u, r); return; }
  if (needsGeo(r) && geo.watch === null && !r.pausedAt) geoStart();
  const st = stageDef(r.id);
  if (!st) return;
  const at = outdoorAt(st, r.mode, outProgress(r));
  if ((r.killed || 0) < at.killed) { syncOutdoorKills(u, r); saveDB(); }
  if (at.done) { finishRun(u, true); return; }
  const key = `${at.seg.type}:${at.seg.mi}:${at.seg.round || 0}`;
  const call = outdoorCall(st, at, r);
  if (state.stageKey !== key) {
    const firstLook = state.stageKey === null && r.announced === key; // 새로 고친 뒤 같은 구간이면 다시 말하지 않아요
    state.stageKey = key;
    if (!firstLook && !r.pausedAt) { Voice.say((state.stagePrefix || '') + call.say, true); if (call.buzz) Voice.buzz(call.buzz); }
    state.stagePrefix = null;
    r.announced = key;
    stageSaveSoon();
    if (state.view === 'stagerun' && !document.getElementById('modal-root').childElementCount) { render(); return; }
  }
  // 빠르게 구간 끝 3초 전부터 삑 소리
  if (at.seg.type === 'fast' && !r.pausedAt) {
    const left = Math.ceil(at.left);
    if (left <= 3 && left >= 1 && state.stageBeep !== key + left) { state.stageBeep = key + left; Voice.beep(left === 1 ? 990 : 660, 0.15); }
    if (left === 10 && state.stageBeep !== key + 'ten') { state.stageBeep = key + 'ten'; Voice.say('10초 남았어요'); }
  }
  if (r.mode === 'gps' && !r.pausedAt && !r.rest) gpsFightTick(u, r, at);
  setLive('phase-sub', call.sub);
  const mon = st.monsters[at.mi];
  setLive('hp', `${fmtInt(at.hp)} / ${fmtInt(mon.hp)}`);
  const bar = document.querySelector('[data-live="hpbar"]');
  if (bar) bar.style.width = (at.hp / mon.hp) * 100 + '%';
  setLive('dist', fmtDist(r.dist || 0));
  setLive('okcal', runWorkout(u, r).kcal.toFixed(1));
  const ge = document.querySelector('[data-live="geo-err"]');
  if (ge) { ge.textContent = geo.err || ''; ge.hidden = !geo.err; }
}
setInterval(stageTick, 500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake.tried = 0; stageTick(); } });

/* ---------------------------------------------------------
   휴식 타이머: 사용자가 정한 길이만큼 쉬어요. 시각만 저장해서 새로 고쳐도 이어져요.
   실내는 쉬는 시간도 운동 시간(세트 사이 휴식), 야외는 진행을 멈춰요(일시정지와 같은 방식).
   --------------------------------------------------------- */
const restLeft = r => (r && r.rest ? Math.max(0, Math.ceil((r.rest.until - Date.now()) / 1000)) : 0);
const fmtRest = sec => (sec >= 60 ? `${Math.floor(sec / 60)}분${sec % 60 ? ` ${sec % 60}초` : ''}` : `${sec}초`);
const fmtMS = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
function startRest(u, sec, speak) {
  const r = u.stageRun;
  if (!r || r.rest || r.turn) return;
  r.idleAt = null;
  stopSet();
  const t = Date.now();
  r.rest = { from: t, until: t + sec * 1000, sec };
  if (r.world === 'out' && !r.pausedAt) r.pausedAt = t; // 야외는 진행을 멈춰요
  state.restBeep = null;
  if (speak) Voice.say(`${fmtRest(sec)} 쉬어요. 몬스터는 기다려 준다냥`, true);
  saveDB(); render();
}
function resumeRun(r) {
  r.pausedMs = (r.pausedMs || 0) + (Date.now() - r.pausedAt);
  r.pausedAt = null;
  if (needsGeo(r)) geo.last = null; // 쉬는 동안 옮긴 거리는 빼요
  state.stageKey = null; r.announced = null; // 지금 구간을 다시 알려줘요
  wake.tried = 0; wakeOn();
}
/** 휴식 끝 (auto: 시간이 다 됐어요 / 아니면 사용자가 눌렀어요) */
function endRest(u, auto) {
  const r = u.stageRun;
  if (!r || !r.rest) return;
  const fainted = r.rest.faint;
  r.rest = null;
  if (fainted) r.uhp = Math.max(r.uhp, Math.ceil(r.uhpMax * STAGE_FIGHT.faint.hpBack));
  if (r.world === 'out' && r.pausedAt) resumeRun(r);
  if (r.world === 'in') r.idleAt = Date.now() + STAGE_FIGHT.restGraceSec * 1000; // 이 뒤로 오래 쉬면 몬스터가 공격해요
  Voice.buzz([200, 100, 200]);
  if (fainted) { if (r.world === 'in') Voice.say('다시 일어났다냥! 체력 절반으로 이어서 싸워요', true); else state.stagePrefix = '다시 일어났다냥! 체력 절반으로 다시 출발. '; }
  else if (r.world === 'in') Voice.say(auto ? '휴식 끝! 다음 세트 가자냥' : '다음 세트 가자냥', true);
  else state.stagePrefix = '휴식 끝! 다시 출발. '; // 야외는 곧 지금 구간 안내와 이어서 말해요
  if (auto) Sound.play('ok');
  saveDB();
  if (state.view === 'stagerun' && !document.getElementById('modal-root').childElementCount) render();
}
/** 0.5초마다: 남은 시간 표시, 끝나기 3초 전 삑, 다 되면 끝내요. 쉬는 중이면 true */
function restTick(u, r) {
  const left = restLeft(r);
  setLive('rest-left', fmtMS(left));
  const bar = document.querySelector('[data-live="restbar"]');
  if (bar) bar.style.width = (left / r.rest.sec) * 100 + '%';
  if (left <= 3 && left >= 1 && state.restBeep !== left) { state.restBeep = left; Voice.beep(660, 0.15); }
  if (left === 10 && state.restBeep !== 'ten' && r.rest.sec > 20 && !r.rest.faint) { state.restBeep = 'ten'; Voice.say('10초 남았어요'); }
  if (left <= 0) { endRest(u, true); return false; }
  return true;
}
function restPanelHTML(u, r) {
  const left = restLeft(r);
  if (r.rest.faint) {
    return `<div class="rest-panel faint">
    <p class="rest-title">💫 헬냥이가 기절했어요</p>
    <p class="rest-left num" data-live="rest-left" role="timer" aria-label="다시 일어날 때까지">${fmtMS(left)}</p>
    <div class="hp-bar rest-bar" aria-hidden="true"><i data-live="restbar" style="width:${(left / r.rest.sec) * 100}%"></i></div>
    <p class="small muted">숨을 고르면 체력 ${Math.round(STAGE_FIGHT.faint.hpBack * 100)}%로 다시 일어나요. 몬스터 체력은 그대로예요. 기절하면 클리어 코인이 ${Math.round(STAGE_FIGHT.faint.coinCut * 100)}%씩 줄어요(시즌 패스 코인은 그대로).</p>
  </div>`;
  }
  if (ghostLocked(r)) {
    return `<div class="rest-panel">
    <p class="rest-title">😮‍💨 정해진 휴식 (공식 도전)</p>
    <p class="rest-left num" data-live="rest-left" role="timer" aria-label="남은 휴식 시간">${fmtMS(left)}</p>
    <div class="hp-bar rest-bar" aria-hidden="true"><i data-live="restbar" style="width:${(left / r.rest.sec) * 100}%"></i></div>
    <p class="small muted">고스트와 같은 ${fmtRest(r.rest.sec)} 휴식이에요. 줄이거나 늘릴 수 없고, 쉬는 시간도 걸린 시간에 들어가요.</p>
  </div>`;
  }
  return `<div class="rest-panel">
    <p class="rest-title">😮‍💨 휴식 중</p>
    <p class="rest-left num" data-live="rest-left" role="timer" aria-label="남은 휴식 시간">${fmtMS(left)}</p>
    <div class="hp-bar rest-bar" aria-hidden="true"><i data-live="restbar" style="width:${(left / r.rest.sec) * 100}%"></i></div>
    <div class="chips rest-chips" role="group" aria-label="휴식 길이">${STAGE_REST.options.map(s => `<button class="chip${r.rest.sec === s ? ' on' : ''}" data-action="stage-rest-len" data-s="${s}" aria-pressed="${r.rest.sec === s}">${fmtRest(s)}</button>`).join('')}</div>
    <div class="action-row">
      <button class="btn btn-ghost" data-action="stage-rest-add">+${STAGE_REST.addSec}초</button>
      <button class="btn btn-secondary" data-action="stage-rest-end">${r.world === 'in' ? '휴식 끝내기' : '▶ 다시 출발'}</button>
    </div>
    <p class="small muted">${r.world === 'in' ? '쉬는 동안 몬스터 체력은 그대로예요. 아래에서 동작을 고르면 바로 다음 세트를 시작해요.' : '쉬는 동안은 진행이 멈추고 몬스터도 기다려 줘요. 끝나면 소리로 알려줘요.'}</p>
  </div>`;
}

/** app.js render() 가 화면을 바꾸기 전에 불러요: 전투 화면을 떠나면 진행 중이던 세트를 끝내요 */
function stageOnRender() {
  if ((S.set || S.guard) && state.view !== 'stagerun') { stopSet(); stopGuard(); saveDB(); }
}

/* ---------------------------------------------------------
   S8. 화면 조각
   --------------------------------------------------------- */
function stageEntryCard(u) {
  return `<section class="card stage-entry">
    <div class="se-head"><span class="se-emoji" aria-hidden="true">⚔️</span><div><h3>스테이지 모드</h3><p class="small muted">꿈에 나타난 악몽 몬스터를 운동으로 물리쳐요</p></div></div>
    ${u.stageRun ? `<button class="btn btn-primary btn-block" data-nav="stagerun">⚔️ 진행 중인 스테이지로 돌아가기</button>`
      : `<div class="se-btns">
      <button class="btn btn-secondary" data-action="stage-go" data-world="in">🏠 실내 스테이지<small>제자리 운동</small></button>
      <button class="btn btn-secondary" data-action="stage-go" data-world="out">🌳 야외 스테이지<small>걷기·달리기</small></button>
    </div>`}
  </section>`;
}
function stageBanner(u) {
  const r = u.stageRun, st = stageDef(r.id);
  return `<button class="active-banner stage" data-nav="stagerun">
    <span><i class="pulse${r.pausedAt ? ' paused' : ''}" aria-hidden="true"></i>${st ? esc(st.label) : ''} ${WORLD_NAME[r.world]} 스테이지 ${r.pausedAt ? '일시정지' : '중'} · <span class="num" data-live="sclock">${fmtClock(runElapsed(r))}</span></span>
    <span>이어서 ›</span>
  </button>`;
}
const monChips = st => st.monsters.map(m => { const x = monById(m.id); return `<span class="mon-chip${x.boss ? ' boss' : ''}" title="${esc(x.name)}">${x.emoji}</span>`; }).join('');

function viewStage(u) {
  const world = state.stageWorld === 'out' ? 'out' : 'in';
  const mode = ['adv', 'tower', 'daily'].includes(state.stageMode) ? state.stageMode : 'adv';
  const W = STAGE_WORLDS[world];
  const body = mode === 'adv' ? advHTML(u, world) : mode === 'tower' ? (isOpen(u, 'tower') ? towerHTML(u, world) : lockedCard('tower')) : dailyHTML(u, world);
  return `${subHead('스테이지', '악몽 몬스터를 운동으로 물리쳐요', 'exercise')}
  ${u.stageRun ? stageBanner(u) : ''}
  <div class="seg" role="tablist">${[['in', '🏠 실내'], ['out', '🌳 야외']].map(([id, label]) =>
    `<button type="button" role="tab" aria-selected="${world === id}" class="${world === id ? 'on' : ''}" data-action="set-tab" data-key="stageWorld" data-tab="${id}">${label}</button>`).join('')}</div>
  <p class="stage-world-desc">${W.emoji} <b>${W.name}</b> · ${W.desc}</p>
  ${segTabs('stageMode', [['adv', '🗺️ 모험'], ['tower', isOpen(u, 'tower') ? '🗼 꿈의 탑' : '🔒 꿈의 탑'], ['daily', '☀️ 오늘']], mode)}
  ${body}
  ${stageSoundCard(u)}
  ${monsterDexHTML(u, world)}`;
}
function advHTML(u, world) {
  return STAGE_WORLDS[world].chapters.map((ch, c) => {
    const nodes = [0, 1, 2, 3].map(i => advStage(world, c, i));
    const done = nodes.filter(st => u.stage.cleared[st.id]).length;
    return `<section class="card chapter-card">
      <div class="card-head"><h3>${c + 1}장 · ${ch.name}</h3><span class="small muted num">${done} / 4</span></div>
      <div class="st-path">${nodes.map(st => {
        const clr = !!u.stage.cleared[st.id], open = advUnlocked(u, st);
        const cls = `st-node${st.boss ? ' boss' : ''}${clr ? ' clear' : open ? ' open' : ' locked'}`;
        const label = `${st.label} ${clr ? '깸' : open ? '도전 가능' : '잠김'}`;
        return `<button class="${cls}" data-action="stage-open" data-id="${st.id}" aria-label="${label}"${open ? '' : ' disabled'}>
          <span class="st-ico" aria-hidden="true">${!open ? '🔒' : st.boss ? monById(st.monsters[0].id).emoji : clr ? '✓' : '▶'}</span><span class="st-lbl">${st.label}</span>${u.stage.stars && u.stage.stars[st.id] ? `<span class="st-stars" aria-label="별 ${u.stage.stars[st.id]}개">${'★'.repeat(u.stage.stars[st.id])}</span>` : ''}</button>`;
      }).join('<i class="st-line" aria-hidden="true"></i>')}</div>
    </section>`;
  }).join('');
}
function towerHTML(u, world) {
  const T = syncTowerSeason(u), top = T[world], max = TOWER.maxFloor, se = seasonRange();
  const next = top < max ? towerStage(world, top + 1) : null;
  const floors = [top + 3, top + 2, top + 1, top, top - 1].filter(f => f >= 1 && f <= max);
  const rw = next ? clearReward(u, next) : {};
  const other = T[world === 'in' ? 'out' : 'in'];
  const rwText = [rw.coins ? `코인 ${fmtInt(rw.coins)}${rw.pass ? ` (패스 ${fmtInt(rw.pass)} 포함)` : ''}` : '', rw.blankets ? `구름담요 ${rw.blankets}` : '', rw.item ? `${rw.item.emoji} ${rw.item.name}` : ''].filter(Boolean).join(' · ');
  return `<section class="card tower-card">
    <div class="card-head"><h3>🗼 꿈의 탑 (${WORLD_NAME[world]})</h3><span class="small muted" title="${se.label}">시즌 ${fmtLeft(se.end - now())} 남음</span></div>
    <div class="tower" aria-hidden="true">${floors.map(f => `<div class="tw-floor${f === top + 1 ? ' next' : f <= top ? ' done' : ''}${f % TOWER.bossEvery === 0 ? ' boss' : ''}"><span>${f}층</span>${typeof towerFloorFriends === 'function' ? towerFloorFriends(u, f) : ''}${f === top + 1 ? monChips(next) : f <= top ? '✓' : f % TOWER.bossEvery === 0 ? '👑' : '?'}</div>`).join('')}</div>
    <p class="small muted">이번 시즌 <b>${top}층</b> / ${max}층 · ${WORLD_NAME[world === 'in' ? 'out' : 'in']} 탑 ${other}층. 층이 오를수록 세지고(체력 +${Math.round(TOWER.grow[world].hp * 100)}%/층) ${TOWER.bossEvery}층마다 보스가 나와요. 시즌이 바뀌면 1층부터 다시 올라요.</p>
    ${next ? `<div class="st-reward">${rwText ? `이 층 보상: ${rwText}` : `보상은 ${WORLD_NAME[world === 'in' ? 'out' : 'in']} 탑에서 이미 받았어요 (실내·야외 중 높은 층 기준)`}</div>
    <button class="btn btn-primary btn-block btn-lg" data-action="stage-open" data-id="${next.id}">${next.floor}층 도전하기</button>`
      : '<div class="st-reward">🏆 이번 시즌 탑을 모두 올랐어요! 다음 시즌에 다시 도전해요</div>'}
  </section>
  ${typeof towerFriendsHTML === 'function' ? towerFriendsHTML(u, world) : ''}
  ${towerSeasonCard(u)}`;
}
/* 시즌 보상표: 무료(층 코인·10층 구름담요·배지·트로피) + 시즌 패스(한정 80%) */
function towerSeasonCard(u) {
  const T = syncTowerSeason(u), lim = seasonLimited(), passTotal = towerPassTotal(), pass = hasSeasonPass(u);
  const pending = towerPassPending(u);
  const target = towerFreeTotal() + passTotal;
  const blanketTotal = Math.floor(TOWER.maxFloor / TOWER.blanketsEvery) * TOWER.blankets;
  const got = T.rewarded, gotPass = pass ? towerPassSum(0, T.passRewarded) : 0;
  return `<section class="card tower-season">
    <div class="card-head"><h3>${seasonRange().label.replace(' 시즌', '')} 탑 보상</h3><span class="small muted num">${got} / ${TOWER.maxFloor}층</span></div>
    ${progressBar(got, TOWER.maxFloor, '이번 시즌 탑 보상 진행')}
    <p class="small muted">실내·야외 탑을 묶어서, 둘 중 더 높이 오른 층까지 한 번만 받아요.</p>
    <ul class="ts-list">
      <li><b>무료</b> 층마다 코인 ${TOWER.floorCoins} (100층까지 ${fmtInt(towerFreeTotal())}) · ${TOWER.blanketsEvery}층마다 구름담요 ${TOWER.blankets} (최대 ${blanketTotal})</li>
      <li><b>치장</b> ${TOWER.cosmetics.map(c => `${c.floor}층 ${c.emoji} ${c.name}${T.items.includes(c.id) ? ' ✓' : ''}`).join(' · ')}</li>
      <li class="pass"><b>시즌 패스</b> 한 층에 코인 약 +${fmtInt(towerPassSum(0, 1))} · 100층을 다 오르면 모두 +${fmtInt(passTotal)} (무료와 합쳐 ${fmtInt(target)})<br>
        <span class="small">이번 시즌 한정 ${lim.items.length}개(${lim.items.map(x => x.item.name).join(', ')})를 1주 뒤 코인으로 모두 사는 값 ${fmtInt(lim.cost)}코인의 ${Math.round(TOWER.passShare * 100)}%예요</span></li>
    </ul>
    ${pass ? (pending ? `<button class="btn btn-primary btn-block" data-action="tower-pass-claim">밀린 패스 코인 ${fmtInt(pending)} 받기</button>`
        : `<p class="small pass-status">시즌 패스 이용 중 · 패스 코인 ${fmtInt(gotPass)} / ${fmtInt(passTotal)} 받음</p>`)
      : `<button class="btn btn-secondary btn-block" data-action="set-tab-nav" data-key="shopTab" data-tab="pass" data-to="shop">시즌 패스 보기${got ? ` (산 뒤 지금까지 ${got}층 패스 코인 ${fmtInt(towerPassSum(0, got))}도 받아요)` : ''}</button>`}
    ${u.stage.towerLog.length ? `<details class="ts-log"><summary>지난 시즌 기록</summary><ul>${u.stage.towerLog.map(x => `<li>${seasonLabelOf(x.season)} · 실내 ${x.in}층 · 야외 ${x.out}층 ${x.items.map(id => towerCosmetic(id).emoji).join('')}</li>`).join('')}</ul></details>` : ''}
  </section>`;
}
function dailyHTML(u, world) {
  const st = dailyStage(world), done = syncStageDay(u).done.includes(world);
  return `<section class="card daily-card">
    <div class="card-head"><h3>☀️ ${esc(st.name)}</h3><span class="small muted">자정에 바뀌어요</span></div>
    <div class="daily-mons">${monChips(st)}</div>
    <p class="small muted">매일 실내 1개 · 야외 1개가 새로 나와요. 하루 한 번 보상을 받아요.</p>
    <div class="st-reward">${done ? '오늘 보상을 받았어요 ✓ (다시 해도 운동 코인은 받아요)' : `깨면: ${rewardText(STAGE_REWARD.daily)}`}</div>
    <button class="btn btn-primary btn-block btn-lg" data-action="stage-open" data-id="${st.id}">${done ? '한 번 더 하기' : '도전하기'}</button>
  </section>`;
}
function stageSoundCard(u) {
  const on = u.stage.prefs.voice;
  return `<section class="card">
    <label class="switch-row"><span><b>🔊 소리 안내</b><span class="small muted">박자 소리와 음성 안내예요. 야외에서는 화면 대신 소리로 싸워서 켜 두는 걸 권해요</span></span><input type="checkbox" class="switch" data-change="stage-voice"${on ? ' checked' : ''}></label>
  </section>`;
}
function monsterDexHTML(u, world = null) {
  const list = MONSTERS.filter(m => !world || m.world === world);
  const seen = list.filter(m => u.stage.dex[m.id]).length;
  return `<section class="card">
    <div class="card-head"><h3>몬스터 도감${world ? ` · ${WORLD_NAME[world]}` : ''}</h3><span class="small muted num">${seen} / ${list.length}</span></div>
    <div class="dex-grid">${list.map(m => u.stage.dex[m.id]
      ? `<button class="dex-cell${m.boss ? ' boss' : ''}" data-action="monster-detail" data-id="${m.id}"><span class="dex-art">${m.emoji}</span><b>${m.name}</b><span class="dex-hint num">${m.boss ? '보스 · ' : ''}${fmtInt(u.stage.kills[m.id] || 0)}번 물리침</span></button>`
      : `<div class="dex-cell unknown"><span class="dex-art">?</span><b>???</b><span class="dex-hint">${m.boss ? '보스' : WORLD_NAME[m.world]}</span></div>`).join('')}</div>
  </section>`;
}

/* 스테이지 정보 창: 몬스터 · 보상 · 세는 방법(실내) / 공격 방식·운동 종류(야외) */
function openStage(id) {
  const u = me(), st = stageDef(id);
  if (!st) return;
  const lock = stageLocked(u, st);
  const p = u.stage.prefs, rw = clearReward(u, st);
  const opt = (k, v, title, desc) => `<button class="opt${p[k] === v ? ' on' : ''}" data-action="stage-pref" data-k="${k}" data-v="${v}" data-id="${st.id}" aria-pressed="${p[k] === v}"><b>${title}</b><span>${desc}</span></button>`;
  const prefs = st.world === 'in'
    ? `<p class="opt-title">공격 세는 방법 <span class="small muted">(운동 1번 = 공격 1번이에요. 그 1번을 무엇으로 셀지 골라요)</span></p><div class="opt-list">
        ${opt('inCount', 'beat', '🎵 화면 박자 따라 하기 (기본)', '박자에 맞춰 하면 한 번마다 공격해요. 폰을 주머니에 넣거나 손에 쥐고 해요 — 폰이 안 움직이면 빗나가요')}
        ${opt('inCount', 'sensor', '📱 동작 센서로 자동 세기', '동작마다 정한 곳(앞주머니·손)에 폰을 두면 저절로 세요. 앞주머니 동작은 처음 한 번 자세를 맞춰요. 휴대폰에서만 돼요')}
      </div>`
    : `<p class="opt-title">공격 방식</p><div class="opt-list">
        ${Object.entries(STAGE_OUT.modes).map(([k, m]) => opt('outMode', k, `${m.emoji} ${m.name}${k === 'voice' ? ' (기본)' : ''}`, m.desc)).join('')}
      </div>
      <p class="opt-title">운동 종류</p><div class="opt-row">
        ${Object.entries(STAGE_OUT.kinds).map(([k, x]) => opt('outKind', k, `${x.emoji} ${x.name}`, `시간당 ${x.kcalPerHour}kcal`)).join('')}
      </div>`;
  const restOpts = `<p class="opt-title">휴식 시간 <span class="small muted">(전투 중 '쉬기'를 누르면 이만큼 쉬어요${st.world === 'in' ? ', 세트가 끝나면 자동으로' : ''})</span></p>
    <div class="chips rest-chips">${STAGE_REST.options.map(s => `<button class="chip${p.restSec === s ? ' on' : ''}" data-action="stage-pref" data-k="restSec" data-v="${s}" data-id="${st.id}" aria-pressed="${p.restSec === s}">${fmtRest(s)}</button>`).join('')}</div>`;
  const fightNote = st.world === 'in'
    ? `<p class="small muted fight-note">🐱 내 체력 ${userHpMax(u)} · 세트가 끝나면 몬스터가 공격해요. 버티기 방어로 막고, 정한 휴식보다 오래 쉬면 공격받아요. 0이 되면 기절했다가 체력 절반으로 이어서 싸워요.</p>`
    : `<p class="small muted fight-note">🐱 내 체력 ${userHpMax(u)} · ${p.outMode === 'gps' ? `GPS 모드에서는 싸우는 동안 1분에 ${STAGE_FIGHT.gps.minMpm[p.outKind]}m보다 적게 움직이면 몬스터가 공격해요.` : '이 방식에서는 몬스터가 공격하지 않아요 (GPS 모드만 공격해요).'}</p>`;
  const est = st.world === 'out' ? outdoorPlan(st, p.outMode).total : 0;
  const estText = st.world === 'out' ? (p.outMode === 'gps' ? `약 ${fmtDist(est)} 이동` : `약 ${Math.ceil(est / 60)}분`) : `몬스터 체력 합 ${fmtInt(stageHp(st))}`;
  openModal(`
    <h3>${esc(st.name)}</h3>
    <p class="small muted">${WORLD_NAME[st.world]} 스테이지 · ${estText}</p>
    <ul class="mon-list">${st.monsters.map((m, i) => {
      const x = monById(m.id), wk = x.weak && moveById(x.weak);
      return `<li><span class="ml-emoji" aria-hidden="true">${x.emoji}</span><span class="ml-main"><b>${x.name}${x.boss ? ' <span class="rank rank-legend">보스</span>' : ''}</b><span>체력 ${fmtInt(m.hp)}${st.world === 'out' && p.outMode === 'gps' ? 'm' : ''}${st.world === 'in' || p.outMode === 'gps' ? ` · 공격력 ${monAtk(st, i)}` : ''}${wk ? ` · 약점 ${wk.emoji} ${wk.name}` : ''}</span></span>${u.stage.dex[x.id] ? '' : '<span class="new-badge">NEW</span>'}</li>`;
    }).join('')}</ul>
    ${prefs}
    ${restOpts}
    ${fightNote}
    ${typeof ghostPickHTML === 'function' && isOpen(u, 'rival') ? ghostPickHTML(u, st) : ''}
    <div class="st-reward">${rewardText(rw) ? `깨면: ${rewardText(rw)} · 운동 코인·경험치` : '이미 깬 스테이지라 경험치만 받아요 (운동 코인 없음)'}</div>
    ${lock ? `<p class="form-error">${lock}</p>` : ''}
    <div class="modal-actions two">
      <button class="btn btn-ghost" data-action="close-modal">닫기</button>
      ${u.stageRun ? '<button class="btn btn-primary" data-action="modal-nav" data-to="stagerun">진행 중인 스테이지로</button>'
        : `<button class="btn btn-primary" data-action="stage-start" data-id="${st.id}"${lock || u.active ? ' disabled' : ''}>${u.active ? '운동 중이에요' : '시작하기'}</button>`}
    </div>`);
}

/* 전투 화면 */
function viewStageRun(u) {
  const r = u.stageRun;
  if (!r) return viewStage(u);
  const st = stageDef(r.id);
  if (!st) { u.stageRun = null; saveDB(); return viewStage(u); }
  return r.world === 'in' ? indoorRunHTML(u, r, st) : outdoorRunHTML(u, r, st);
}
/** 내 체력 막대 */
function userHpHTML(r) {
  return `<div class="user-hp" data-uhp-box>
    <span class="uh-label">🐱 내 체력</span>
    <div class="hp-bar me" role="img" aria-label="내 체력"><i data-live="uhpbar" style="width:${(r.uhp / r.uhpMax) * 100}%"></i></div>
    <span class="num small" data-live="uhp">${fmtInt(r.uhp)} / ${fmtInt(r.uhpMax)}</span>
  </div>`;
}
/** 몬스터 차례: 버티기 방어 고르기 / 버티는 중 */
function turnPanelHTML(r, st) {
  const mon = monById(st.monsters[r.mi].id), atk = r.turn.atk, G = S.guard;
  if (G) {
    const g = STAGE_FIGHT.guards.find(x => x.id === G.id);
    return `<div class="set-panel guard-panel">
      <p class="turn-title">🛡️ ${g.name} 버티는 중</p>
      <div class="beat-ring guard-ring"><span data-live="guard-left">${G.at ? Math.ceil(G.sec - G.at) : '준비'}</span></div>
      <div class="hp-bar guard-bar" aria-hidden="true"><i data-live="guardbar" style="width:${(G.at / G.sec) * 100}%"></i></div>
      <p class="small muted">${g.tip}. 끝까지 버티면 피해 ${guardDamage(atk, 1)}만 받아요.</p>
      <button class="btn btn-ghost btn-block" data-action="stage-guard-stop">여기까지 버티기</button>
    </div>`;
  }
  return `<div class="turn-panel">
    <p class="turn-title">⚡ ${esc(mon.name)}의 공격!</p>
    <p class="small muted">공격력 <b>${atk}</b> · 끝까지 버티면 피해 ${guardDamage(atk, 1)}만 받아요. 버틴 시간도 운동 시간이에요.</p>
    <div class="guard-grid">${STAGE_FIGHT.guards.map(g => `<button class="move-card guard" data-action="stage-guard" data-g="${g.id}">
      <span class="mv-emoji" aria-hidden="true">${g.emoji}</span><b>${g.name}</b><span>${g.sec}초 버티기</span></button>`).join('')}</div>
    <button class="btn btn-text btn-block" data-action="stage-guard-skip">그냥 맞기 (피해 ${atk})</button>
  </div>`;
}
function runTop(r, st) {
  return `<div class="sr-top"><span class="sr-name">${st.boss ? '👑 ' : ''}${esc(st.name)}</span><span class="sr-clock num" data-live="sclock" role="timer" aria-label="운동 시간">${fmtClock(runElapsed(r))}</span></div>`;
}
function monQueue(st, cur) {
  return `<div class="mon-queue" aria-label="몬스터 ${cur + 1}/${st.monsters.length}">${st.monsters.map((m, i) =>
    `<span class="mq${i < cur ? ' down' : i === cur ? ' now' : ''}" aria-hidden="true">${monById(m.id).emoji}</span>`).join('')}</div>`;
}
function runButtons(r) {
  if (ghostLocked(r)) {
    return `<div class="timer-btns">
      <button class="btn btn-ghost btn-lg" disabled>⏸ 공식 도전은 멈출 수 없어요</button>
      <button class="btn btn-primary btn-lg" data-action="stage-finish">여기까지 하기</button>
    </div>
    <button class="btn btn-text" data-action="stage-cancel">기록하지 않고 나가기</button>`;
  }
  const sec = me().stage.prefs.restSec;
  const canRest = !r.rest && !r.pausedAt && !r.turn && !(r.world === 'in' && S.set);
  return `${canRest ? `<button class="btn btn-secondary btn-block rest-btn" data-action="stage-rest">😮‍💨 ${fmtRest(sec)} 쉬기 <span class="small">(몬스터 체력은 그대로)</span></button>` : ''}
    <div class="timer-btns">
      ${r.rest && r.rest.faint ? '<button class="btn btn-ghost btn-lg" disabled>💫 기절 중</button>'
        : r.rest ? `<button class="btn btn-ghost btn-lg" data-action="stage-rest-end">${r.world === 'in' ? '휴식 끝내기' : '▶ 다시 출발'}</button>`
        : r.pausedAt ? '<button class="btn btn-secondary btn-lg" data-action="stage-resume">▶ 다시 시작</button>' : '<button class="btn btn-ghost btn-lg" data-action="stage-pause">⏸ 일시정지</button>'}
      <button class="btn btn-primary btn-lg" data-action="stage-finish">여기까지 하기</button>
    </div>
    <button class="btn btn-text" data-action="stage-cancel">기록하지 않고 나가기</button>`;
}
function indoorRunHTML(u, r, st) {
  const m = st.monsters[r.mi], mon = monById(m.id), set = S.set;
  const panel = set ? (() => {
    const mv = moveById(set.move), calibing = set.phase === 'still' || set.phase === 'probe';
    return `<div class="set-panel">
      <div class="beat-ring${calibing ? ' calib' : ''}" data-live-beat><span data-live="cue">${set.phase === 'still' ? '🧍' : set.phase === 'probe' ? `연습 ${set.probe.peaks.length}/${STAGE_CALIB.reps}` : set.phase === 'count' ? set.n || '준비' : set.how === 'sensor' ? '움직여요!' : mv.cue[0]}</span></div>
      ${calibing ? `<p class="calib-step"><b>📐 ${set.phase === 'still' ? '지금 자세 알아보는 중' : '내 각도 재는 중'}</b><span data-live="calib" aria-live="polite">${set.say}</span></p>` : ''}
      <p class="set-count"><b class="num" data-live="reps">${set.done}</b> / <span class="num">${set.target}</span> <span class="small muted">${mv.emoji} ${mv.name} · ${set.how === 'sensor' ? `센서로 세는 중${mv.how === 'tilt' && stageCalib(me(), mv) ? ` · 내 기준 ${moveTilt(me(), mv)}°` : ''}` : set.checked === false ? '박자 따라 하기 (움직임 확인 안 됨)' : '박자 따라 하기 · 폰 움직임 확인'}</span></p>
      <p class="hold-tip">📱 폰은 <b>${HOLD_TEXT[mv.hold]}</b> 해요</p>
      <p class="small muted">${mv.tip}</p>
      <button class="btn btn-ghost btn-block" data-action="stage-set-end">이번 세트 그만하기</button>
    </div>`;
  })() : r.turn ? turnPanelHTML(r, st) : r.rest && r.rest.faint ? restPanelHTML(u, r) : `${r.rest ? restPanelHTML(u, r) : ''}<p class="idle-warn" data-live="idle" aria-live="polite"></p><div class="move-head"><h3>${r.rest ? '다음 세트 동작' : '공격 동작을 골라요'}</h3>
      ${ghostLocked(r) ? `<span class="small muted">${r.count === 'sensor' ? '📱 센서' : '🎵 박자'} (고정)</span>` : `<div class="mini-seg" role="group" aria-label="공격 세는 방법">
        <button class="${r.count === 'beat' ? 'on' : ''}" data-action="stage-count" data-v="beat" aria-pressed="${r.count === 'beat'}">🎵 박자</button>
        <button class="${r.count === 'sensor' ? 'on' : ''}" data-action="stage-count" data-v="sensor" aria-pressed="${r.count === 'sensor'}">📱 센서</button>
      </div>`}</div>
    ${r.count === 'sensor' ? `<p class="calib-note small muted">📐 앞주머니 동작은 시작할 때 선 자세를 알아보고, 처음 한 번은 연습 ${STAGE_CALIB.reps}번으로 내 각도를 재요.${Object.keys(u.stage.calib).length ? ' <button class="btn-link" data-action="stage-calib-reset">자세 다시 맞추기</button>' : ''}</p>` : ''}
    <div class="move-grid">${STAGE_MOVES.map(mv => {
      const weak = mon.weak === mv.id;
      return `<button class="move-card${weak ? ' weak' : ''}" data-action="stage-move" data-move="${mv.id}"${r.pausedAt || (r.rest && ghostLocked(r)) ? ' disabled' : ''}>
        <span class="mv-emoji" aria-hidden="true">${mv.emoji}</span><b>${mv.name}</b>
        <span>${mv.set}회 · 1회 ${repDamage(mv.id, mon.id)}</span>
        <span class="mv-hold">${HOLD_SHORT[mv.hold]}</span>
        ${weak ? '<span class="weak-tag">약점 ×1.5</span>' : ''}${r.count === 'sensor' && !mv.sensor ? '<span class="mv-note">박자로 해요</span>' : r.count === 'sensor' && mv.how === 'tilt' && !stageCalib(u, mv) ? '<span class="mv-note">📐 처음 한 번 자세 맞추기</span>' : ''}
      </button>`;
    }).join('')}</div>
    ${ghostLocked(r) ? '' : `<label class="switch-row rest-auto"><span><b>세트가 끝나면 자동으로 쉬기</b><span class="small muted">${fmtRest(u.stage.prefs.restSec)} · 쉬는 시간은 휴식 중에 바꿀 수 있어요</span></span><input type="checkbox" class="switch" data-change="stage-rest-auto"${u.stage.prefs.restAuto ? ' checked' : ''}></label>`}`;
  return `<section class="stage-run in${r.pausedAt ? ' is-paused' : ''}">
    ${runTop(r, st)}
    <div class="arena">
      <div class="ar-cat">${catSVG(progressOf(u).stage, { sweat: !!set, skin: equippedSkin(u), label: '싸우는 헬냥이' })}</div>
      <div class="ar-vs" aria-hidden="true">VS</div>
      <div class="ar-mon" data-mon><span class="mon-emoji${mon.boss ? ' boss' : ''}" aria-hidden="true">${mon.emoji}</span></div>
    </div>
    <div class="mon-info">
      <b>${mon.name}</b>${mon.weak ? `<span class="weak-tag">약점 ${moveById(mon.weak).emoji} ${moveById(mon.weak).name}</span>` : ''}<span class="atk-tag">공격력 ${monAtk(st, r.mi)}</span>
      <div class="hp-bar" role="img" aria-label="몬스터 체력"><i data-live="hpbar" style="width:${(r.hp / m.hp) * 100}%"></i></div>
      <span class="num small" data-live="hp">${fmtInt(r.hp)} / ${fmtInt(m.hp)}</span>
    </div>
    ${monQueue(st, r.mi)}
    ${typeof ghostBarHTML === 'function' ? ghostBarHTML(u, r, st) : ''}
    ${userHpHTML(r)}
    <section class="card set-card">${r.pausedAt ? '<p class="paused-note">⏸ 일시정지 중이에요. 다시 시작하면 이어서 싸워요. 일시정지 중에는 몬스터가 공격하지 않아요.</p>' : panel}</section>
    ${runButtons(r)}
    ${stageDevCard(r)}
  </section>`;
}
function outdoorRunHTML(u, r, st) {
  const at = outdoorAt(st, r.mode, outProgress(r));
  const call = outdoorCall(st, at, r);
  const m = st.monsters[Math.min(at.mi, st.monsters.length - 1)], mon = monById(m.id);
  const fighting = at.seg && at.seg.type !== 'explore';
  const mode = STAGE_OUT.modes[r.mode], kind = STAGE_OUT.kinds[r.kind];
  return `<section class="stage-run out${r.pausedAt && !r.rest ? ' is-paused' : ''}">
    ${runTop(r, st)}
    ${r.rest ? `<section class="card set-card">${restPanelHTML(u, r)}</section>` : `<div class="phase-card ${at.seg ? at.seg.type : ''}">
      <p class="phase-title">${r.pausedAt ? '⏸ 일시정지' : call.title}</p>
      <p class="phase-sub num" data-live="phase-sub">${call.sub}</p>
    </div>`}
    <div class="out-mon${fighting ? ' fighting' : ''}">
      <span class="mon-emoji" aria-hidden="true">${fighting ? mon.emoji : '🌫️'}</span>
      <div class="mon-info">
        <b>${fighting ? mon.name : '다음 몬스터를 찾는 중…'}</b>
        <div class="hp-bar" role="img" aria-label="몬스터 체력"><i data-live="hpbar" style="width:${(at.hp / m.hp) * 100}%"></i></div>
        <span class="num small" data-live="hp">${fmtInt(at.hp)} / ${fmtInt(m.hp)}</span>
      </div>
    </div>
    ${monQueue(st, at.mi)}
    ${typeof ghostBarHTML === 'function' ? ghostBarHTML(u, r, st) : ''}
    ${r.mode === 'gps' ? userHpHTML(r) + `<p class="small muted gps-atk-note">싸우는 동안 1분에 ${STAGE_FIGHT.gps.minMpm[r.kind]}m보다 적게 움직이면 몬스터가 공격해요 (공격력 ${monAtk(st, Math.min(at.mi, st.monsters.length - 1))}).</p>` : ''}
    <div class="timer-stats">
      <div class="stat"><span>${r.mode === 'gps' ? '이동 거리' : '방식'}</span><b class="num"${r.mode === 'gps' ? ' data-live="dist"' : ''}>${r.mode === 'gps' ? fmtDist(r.dist || 0) : mode.emoji}</b></div>
      <div class="stat"><span>소모 칼로리</span><b class="num" data-live="okcal">${runWorkout(u, r).kcal.toFixed(1)}</b></div>
      <div class="stat"><span>운동</span><b>${kind.emoji} ${kind.name}</b></div>
    </div>
    <p class="form-error" data-live="geo-err"${geo.err && r.mode === 'gps' ? '' : ' hidden'}>${geo.err || ''}</p>
    ${r.mode === 'gps' && geo.err ? '<button class="btn btn-secondary btn-block" data-action="stage-to-time">⏱️ 시간으로 공격하는 방식으로 바꾸기</button>' : ''}
    <p class="out-note">📵 화면을 보지 않아도 소리와 진동으로 알려줘요. ${Voice.on() ? '' : '<b>소리 안내가 꺼져 있어요.</b> '}웹에서는 화면이 꺼지면 소리가 멈출 수 있어서, 이 화면을 연 동안 화면 켜짐을 유지해요.</p>
    ${runButtons(r)}
    ${stageDevCard(r)}
  </section>`;
}
function stageDevCard(r) {
  return `<details class="card dev-card stage-dev"><summary>🧪 프로토타입 테스트</summary>
    <div class="dev-row">
      ${fightsBack(r) ? '<button class="btn btn-ghost btn-sm" data-action="stage-dev-hurt">내 체력 −50</button>' : ''}
      ${r.world === 'in' ? '<button class="btn btn-ghost btn-sm" data-action="stage-dev-idle">휴식 초과 공격 받기</button>' : ''}
      ${r.world === 'in' ? '<button class="btn btn-ghost btn-sm" data-action="stage-dev-hit">지금 몬스터 바로 쓰러뜨리기</button>'
        : r.mode === 'gps' ? '<button class="btn btn-ghost btn-sm" data-action="stage-dev-move" data-m="100">100m 이동한 셈 치기</button>'
        : '<button class="btn btn-ghost btn-sm" data-action="stage-dev-time" data-s="30">30초 앞으로</button><button class="btn btn-ghost btn-sm" data-action="stage-dev-time" data-s="120">2분 앞으로</button>'}
    </div></details>`;
}

/* ---------------------------------------------------------
   S9. 체험 계정
   --------------------------------------------------------- */
function seedDemoStage(u) {
  normalizeStage(u);
  const t = now();
  ['adv:in:0:0', 'adv:in:0:1', 'adv:out:0:0'].forEach((id, i) => { u.stage.cleared[id] = { t: t - (3 - i) * DAY_MS, n: 1 }; });
  u.stage.tower = { season: seasonOf().id, in: 3, out: 1, rewarded: 3, passRewarded: 0, items: [] };
  ['slime', 'pillow', 'phone', 'crow'].forEach((id, i) => { u.stage.dex[id] = t - (4 - i) * DAY_MS; u.stage.kills[id] = 3 - (i % 3); });
  u.workouts.push({ t: t - 2 * DAY_MS + 3600000, type: 'stage-in', sec: 420, kcal: 18.6, coins: 18, exp: 70, stage: 'adv:in:0:1', cleared: true });
  u.workouts.sort((a, b) => a.t - b.t);
}

/* ---------------------------------------------------------
   S10. 버튼 동작 (featureActions 에 합쳐져서 app.js 의 actions 로 들어가요)
   --------------------------------------------------------- */
Object.assign(featureActions, {
  'stage-go': el => { state.stageWorld = el.dataset.world; go('stage'); },
  'stage-open': el => openStage(el.dataset.id),
  'stage-pref': el => {
    const u = me(), k = el.dataset.k;
    u.stage.prefs[k] = k === 'restSec' ? Number(el.dataset.v) : el.dataset.v;
    saveDB();
    openStage(el.dataset.id);
  },
  'stage-start': el => {
    const u = me(), st = stageDef(el.dataset.id);
    const lock = stageLocked(u, st);
    if (lock) { toast(lock); return; }
    if (u.active) { toast('진행 중인 운동을 먼저 끝내 주세요'); return; }
    if (u.stageRun) { closeModal(); go('stagerun'); return; }
    if (restGate(() => featureActions['stage-start'](el))) return; // 55번: 휴식일이면 취소할지 먼저 물어요
    startRun(u, st);
    launchRun(u, st);
  },
  'stage-move': el => startSet(el.dataset.move),
  'stage-calib-reset': () => { const u = me(); u.stage.calib = {}; saveDB(); render(); toast('📐 다음 세트에서 자세를 다시 맞춰요'); },
  'tower-pass-claim': () => { const u = me(), n = claimTowerPass(u); if (n) afterGain(`시즌 패스 탑 코인 ${fmtInt(n)}을(를) 받았어요`); },
  'stage-set-end': () => { const done = S.set ? S.set.done : 0; stopSet(); if (done) monsterTurn(me(), false); else { saveDB(); render(); } },
  'stage-count': el => { const u = me(); if (ghostLocked(u.stageRun)) return; u.stageRun.count = el.dataset.v; u.stage.prefs.inCount = el.dataset.v; saveDB(); render(); },
  'stage-pause': () => {
    const u = me(), r = u && u.stageRun;
    if (!r || r.pausedAt || (r.rest && r.rest.faint)) return;
    if (ghostLocked(r)) { toast('공식 도전은 일시정지할 수 없어요'); return; }
    stopSet(); stopGuard();
    r.rest = null;
    r.pausedAt = Date.now();
    wakeOff();
    saveDB(); render(); Sound.play('tick');
    Voice.say('잠깐 쉬어요', true);
  },
  'stage-resume': () => {
    const u = me(), r = u && u.stageRun;
    if (!r || !r.pausedAt) return;
    r.rest = null;
    resumeRun(r);
    if (r.idleAt) r.idleAt = Date.now() + STAGE_FIGHT.restGraceSec * 1000; // 일시정지한 동안은 공격하지 않아요
    saveDB(); render(); Sound.play('ok');
    if (r.world === 'in') Voice.say('다시 시작! 공격 동작을 골라요', true);
  },
  'stage-rest': () => {
    const u = me(), r = u && u.stageRun;
    if (!r || r.pausedAt || r.rest || r.turn || S.set || ghostLocked(r)) return;
    startRest(u, u.stage.prefs.restSec, true);
  },
  'stage-rest-end': () => { const u = me(), r = u && u.stageRun; if (r && r.rest && !r.rest.faint && !ghostLocked(r)) endRest(u, false); },
  'stage-guard': el => startGuard(el.dataset.g),
  'stage-guard-stop': () => { const G = S.guard; if (G) resolveTurn(me(), G.at / G.sec); },
  'stage-guard-skip': () => resolveTurn(me(), 0),
  'stage-rest-add': () => {
    const r = me().stageRun;
    if (!r || !r.rest || r.rest.faint || ghostLocked(r)) return;
    r.rest.until = Math.min(r.rest.until + STAGE_REST.addSec * 1000, r.rest.from + STAGE_REST.maxSec * 1000);
    r.rest.sec = Math.round((r.rest.until - r.rest.from) / 1000);
    state.restBeep = null;
    saveDB(); render();
  },
  'stage-rest-len': el => {
    const u = me(), r = u.stageRun, sec = Number(el.dataset.s);
    if (ghostLocked(r)) return;
    u.stage.prefs.restSec = sec;
    if (r && r.rest && !r.rest.faint) { r.rest.sec = sec; r.rest.until = r.rest.from + sec * 1000; state.restBeep = null; }
    saveDB(); render();
    if (r && r.rest && !r.rest.faint && restLeft(r) <= 0) endRest(u, true);
  },
  'stage-finish': () => {
    const u = me(), r = u && u.stageRun;
    if (!r) return;
    confirmModal({
      art: '🌙', title: '여기까지 할까요?',
      text: '스테이지는 깨지 못하지만, 지금까지 운동한 만큼 코인과 경험치를 받고 운동 기록에 남아요.',
      ok: '끝내기', cancel: '계속하기',
      onOk: () => finishRun(me(), false),
    });
  },
  'stage-cancel': () => confirmModal({
    art: '🛑', title: '기록하지 않고 나갈까요?',
    text: '이번 스테이지 운동은 기록되지 않고 코인도 받지 않아요. 쓰러뜨린 몬스터 도감은 남아요.',
    ok: '나가기', okClass: 'btn-danger', cancel: '계속하기',
    onOk: () => { const u = me(); stopSet(); stopGuard(); geoStop(); wakeOff(); u.stageRun = null; state.stageKey = null; saveDB(); go('stage'); toast('스테이지에서 나왔어요'); },
  }),
  'stage-to-time': () => { const u = me(), r = u.stageRun; voidGhost(u, '공격 방식이 바뀌었어요'); geoStop(); geo.err = null; r.mode = 'time'; state.stageKey = null; saveDB(); render(); toast('걸은 시간으로 공격하는 방식으로 바꿨어요'); },
});
Object.assign(featureChanges, {
  'stage-rest-auto': el => { const u = me(); u.stage.prefs.restAuto = el.checked; saveDB(); render(); },
  'stage-voice': el => {
    const u = me();
    u.stage.prefs.voice = el.checked;
    saveDB(); render();
    if (u.stage.prefs.voice) { Voice.warned = false; Voice.say('소리 안내를 켰어요', true); } else Voice.stop();
  },
});
Object.assign(featureActions, {
  'monster-detail': el => {
    const u = me(), m = monById(el.dataset.id);
    if (!m || !u.stage.dex[m.id]) return;
    const wk = m.weak && moveById(m.weak);
    openModal(`<div class="modal-art">${m.emoji}</div><h3>${m.name}${m.boss ? ' <span class="rank rank-legend">보스</span>' : ''}</h3>
      <p class="story">“${m.story}”</p>
      <p class="small muted">${WORLD_NAME[m.world]} 몬스터${wk ? ` · 약점 ${wk.emoji} ${wk.name}` : ''} · ${fmtInt(u.stage.kills[m.id] || 0)}번 물리침 · 처음 만난 날 ${fmtDateLong(u.stage.dex[m.id])}</p>
      <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">닫기</button></div>`);
  },
  // 프로토타입 테스트 도구
  'stage-dev-hit': () => {
    const u = me(), r = u.stageRun;
    if (!r || r.world !== 'in') return;
    stopSet();
    S.set = { move: STAGE_MOVES[0].id, target: 999, done: 0, how: 'beat', phase: 'dev' };
    repDone(true);
  },
  'stage-dev-hurt': () => { const u = me(); if (u.stageRun && !(u.stageRun.rest && u.stageRun.rest.faint)) { if (!hurtUser(u, 50)) { saveDB(); render(); } } },
  'stage-dev-idle': () => { const r = me().stageRun; if (r && !r.rest && !r.turn) { r.idleAt = Date.now(); stageTick(); } },
  'stage-dev-time': el => { const r = me().stageRun; if (!r) return; r.startedAt -= Number(el.dataset.s) * 1000; saveDB(); stageTick(); render(); },
  'stage-dev-move': el => { const r = me().stageRun; if (!r) return; r.dist = (r.dist || 0) + Number(el.dataset.m); saveDB(); stageTick(); render(); },
});
