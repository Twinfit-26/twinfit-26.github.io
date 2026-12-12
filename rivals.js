/* =========================================================
   트윈핏(Twinfit) 웹 — 친구 기록 경쟁 (46~49번, 2026-12-12 승인)
   친구가 접속하지 않아도 친구가 '남긴 기록'과 겨뤄요. 지금은 봇 친구(FRIEND_BOTS)로 미리 보여줘요.
   - 46 기록 도전장: 내 기록을 친구에게 보내 "이 기록 깨 봐". 받은 사람은 3일 안에 넘기면 성공 (한 번 3일 연장)
   - 47 탑 친구 마커: 꿈의 탑에 친구가 이번 시즌 오른 층 표시 (실내·야외 중 높은 쪽), 지나가면 알림
   - 48 친구 기록 비교판 (예전 이름 '개인 최고 기록판', QA 2026-12-12에 이름 바꿈): 내 최고 기록을 친구와 나란히 (인증 ✔ / 인증 없음 ⚠, 항목별로 끄기)
   - 49 스테이지 고스트: 친구 고양이 그림자와 같은 스테이지. 공식 도전(같은 환경·일시정지 불가) / 연습
          두 번째 기준은 실내 = 소모 칼로리, 야외 = GPS로 잰 실제 이동 거리 (2026-12-12 결정)
   보상은 치장만: 누적 칭호(RIVAL.titles) + 친구별 추월 배지. 숫자는 catalog.js 의 RIVAL 에 있어요.
   이 파일은 stage.js 다음, app.js 앞에 불러와요.
   ========================================================= */
'use strict';

/* ---------------------------------------------------------
   R1. 기본값 · 기록판 항목
   --------------------------------------------------------- */
function normalizeRivals(u) {
  u.rivals = Object.assign({
    hidden: [],       // 기록판에서 끈 항목 key (친구에게 안 보이고, 그 항목으로는 도전장도 오가지 않아요)
    notify: true,     // 도전장을 받으면 알려줄지
    log: [],          // 앱이 직접 센 기록 { t, k, v } (도전장 기간 안의 기록을 찾을 때 써요)
    best: {},         // 동작별 한 세트 최다·버티기 최장 { key: { v, t } }
    inbox: {},        // 받은 도전장 (친구 id → 도전장). 같은 친구에게서 진행 중인 건 1개
    out: {},          // 보낸 도전장 (친구 id → 도전장)
    history: [],      // 끝난 도전장
    gen: [],          // 봇이 이미 보낸 도전장 id
    wins: 0,          // 도전 성공 수 (받은 도전장 성공 + 고스트 공식 승리)
    badges: {},       // 친구 id → { t, how } 처음 이긴 날
    shelf: [],        // 냥이 방에 전시할 추월 배지 (친구 id)
    ghosts: {},       // 스테이지 id → 내 공식 고스트 기록
    ghostLog: [],     // 고스트 대결 결과
    ghostDay: null,   // 오늘 한 고스트 대결 수 { day, n } (하루 RIVAL.ghostPerDay번까지 경험치)
    tower: { season: null, passed: [] }, // 이번 시즌 탑에서 지나간 친구
    notes: [],        // 아직 보여주지 않은 알림 문장
  }, u.rivals || {});
  if (u.stage) u.stage.stars = u.stage.stars || {}; // 모험 스테이지 id → 받은 별 (1~3)
}
const RIVAL_ALL = (() => {
  const moves = STAGE_MOVES.map(mv => ({ key: `move:${mv.id}`, group: 'move', name: `${mv.name} 한 세트`, unit: '회', challenge: true }));
  const out = [];
  RIVAL_RECORDS.forEach(r => { if (r.key === 'guard') out.push(...moves); out.push(r); });
  return out;
})();
const recordDef = key => RIVAL_ALL.find(r => r.key === key);
const recordLabel = key => { const d = recordDef(key); return d ? d.name : key; };
const fmtRecord = (key, v) => { const d = recordDef(key); return `${fmtInt(v || 0)}${d ? d.unit : ''}`; };
const rivalShown = (u, key) => !u.rivals.hidden.includes(key);

/* 앱이 직접 센 기록을 남겨요 (스테이지 세트·버티기·운동 시간·탑) */
function rivalLog(u, k, v, t = now()) {
  if (!u.rivals || !(v > 0)) return null;
  const e = { t, k, v };
  u.rivals.log.push(e);
  if (u.rivals.log.length > RIVAL.logMax) u.rivals.log.splice(0, u.rivals.log.length - RIVAL.logMax);
  return e;
}
function rivalBest(u, k, v) {
  const b = u.rivals.best[k];
  if (!b || v > b.v) u.rivals.best[k] = { v, t: now() };
}
/* stage.js 에서 불러요: 세트 1회마다 / 버티기 끝 / 운동 끝 / 탑 한 층 */
function rivalSetRep(u, set) {
  if (!u.rivals || !set || set.phase === 'dev') return;
  const k = `move:${set.move}`;
  rivalBest(u, k, set.done);
  if (set.logged) { set.logged.v = set.done; set.logged.t = now(); } else set.logged = rivalLog(u, k, set.done);
}
function rivalGuard(u, sec) {
  const v = Math.floor(sec);
  if (!u.rivals || v <= 0) return;
  rivalBest(u, 'guard', v);
  rivalLog(u, 'guard', v);
}

/* ---------------------------------------------------------
   R2. 내 기록 · 봇 기록 (48번 기록판)
   mark: 'ok' = 앱이 직접 셌거나 사진으로 인증 (✔) / 'warn' = 인증 없는 타이머 운동이 들어감 (⚠)
   app: 도전장에 쓰는 값 (앱이 직접 센 기록만)
   --------------------------------------------------------- */
const isStageWorkout = w => String(w.type).startsWith('stage');
const isProofWorkout = w => isStageWorkout(w) || !!w.verified;
function longestRun(days) { // 날짜 문자열 목록에서 가장 긴 연속 일수
  const set = new Set(days);
  let best = 0;
  set.forEach(d => { if (set.has(addDays(d, -1))) return; let n = 1; while (set.has(addDays(d, n))) n++; best = Math.max(best, n); });
  return best;
}
function myRecords(u) {
  const R = {}, ws = u.workouts.filter(w => !w.test);
  // 운동 시간
  let top = null, topApp = 0;
  ws.forEach(w => { const m = Math.floor(w.sec / 60); if (!top || m > top.m) top = { m, ok: isProofWorkout(w) }; if (isStageWorkout(w)) topApp = Math.max(topApp, m); });
  R.longest = { v: top ? top.m : 0, mark: top && !top.ok ? 'warn' : 'ok', app: topApp };
  const weeks = {};
  ws.forEach(w => { const k = weekKey(w.t), x = weeks[k] = weeks[k] || { min: 0, ok: true }; x.min += w.sec / 60; if (!isProofWorkout(w)) x.ok = false; });
  const wk = Object.values(weeks).sort((a, b) => b.min - a.min)[0];
  const goal = u.settings.weeklyGoal || LEAGUE.weeklyGoalDefault;
  R.weekMin = { v: wk ? Math.floor(wk.min) : 0, mark: wk && !wk.ok ? 'warn' : 'ok' };
  R.weekRate = { v: wk ? Math.round((wk.min / goal) * 100) : 0, mark: R.weekMin.mark };
  // 동작별 한 세트 최다 · 버티기 (스테이지에서 앱이 센 기록)
  RIVAL_ALL.filter(r => r.group === 'move').forEach(r => { const b = u.rivals.best[r.key]; R[r.key] = { v: b ? b.v : 0, mark: 'ok', app: b ? b.v : 0 }; });
  // 스테이지 · 탑
  const T = syncTowerSeason(u), season = Math.max(T.in, T.out);
  R.towerSeason = { v: season, mark: 'ok', app: season };
  R.towerAll = { v: Math.max(season, ...u.stage.towerLog.map(x => Math.max(x.in, x.out))), mark: 'ok' };
  R.stars = { v: Object.values(u.stage.stars || {}).reduce((a, n) => a + n, 0), mark: 'ok' };
  R.dex = { v: Object.keys(u.stage.dex).length, mark: 'ok' };
  // 출석 · 연속
  R.streakMax = { v: Math.max(u.attend.streak, longestRun([...u.attend.days, ...u.attend.shielded, ...(u.attend.rested || [])])), mark: 'ok' };
  R.exStreak = { v: longestRunRest(u, ws.map(w => dayKey(w.t))), mark: R.longest.mark }; // 55번: 휴식일은 끊지 않아요
  R.attendTotal = { v: u.attend.days.length, mark: 'ok' };
  return R;
}

const botRival = b => FRIEND_BOT_RIVAL[b.id] || { lvl: 0.5, proof: true, hide: [], count: 'beat', rest: 60, outMode: 'voice', outKind: 'walk' };
const botHides = (b, key) => { const d = recordDef(key); return !!d && botRival(b).hide.includes(d.group); };
/** 봇이 이번 시즌 꿈의 탑에 오른 층 (시즌 시작부터 지난 날 × 운동하는 날 비율 × 실력) */
function botTowerFloor(b, t = now()) {
  const days = Math.max(0, (t - seasonRange(t).start) / DAY_MS);
  return Math.min(TOWER.maxFloor, Math.floor(days * (b.days / 7) * (0.5 + botRival(b).lvl * 1.5)));
}
const botRecordMemo = new Map(); // 홈을 그릴 때마다 계산하지 않게, 봇·분 단위로 기억해요
function botRecords(b, t = now()) {
  const memoKey = `${b.id}|${Math.floor(t / 60000)}`;
  if (botRecordMemo.has(memoKey)) return botRecordMemo.get(memoKey);
  if (botRecordMemo.size > 200) botRecordMemo.clear();
  const R = {}, X = botRival(b), mark = X.proof ? 'ok' : 'warn';
  const rng = seededRng(hashStr(`rival|${b.id}`));
  let longest = 0, weekMin = 0;
  const actDays = [];
  for (let i = 0; i < 90; i++) {
    const d = addDays(dayKey(t), -i), x = botDay(b, d);
    if (x.active && x.at <= t) { longest = Math.max(longest, x.min); actDays.push(d); }
  }
  for (let i = 0; i < 8; i++) weekMin = Math.max(weekMin, botStatsIn(b, rangeOfWeek(addDays(weekKey(t), -7 * i)), t).min);
  R.longest = { v: longest, mark, app: X.proof ? longest : Math.round(longest * 0.7) };
  R.weekMin = { v: weekMin, mark };
  R.weekRate = { v: Math.round((weekMin / b.goal) * 100), mark };
  STAGE_MOVES.forEach(mv => { const v = Math.round(mv.set * (0.9 + X.lvl * 1.4) + rng() * 3); R[`move:${mv.id}`] = { v, mark: 'ok', app: v }; });
  const guard = Math.round(12 + X.lvl * 70 + rng() * 5);
  R.guard = { v: guard, mark: 'ok', app: guard };
  const tw = botTowerFloor(b, t);
  R.towerSeason = { v: tw, mark: 'ok', app: tw };
  R.towerAll = { v: Math.max(tw, Math.round(30 + X.lvl * 60)), mark: 'ok' };
  const advTotal = advList('in').length + advList('out').length;
  R.stars = { v: Math.round(advTotal * 3 * (0.15 + X.lvl * 0.6)), mark: 'ok' };
  R.dex = { v: Math.min(MONSTERS.length, Math.round(MONSTERS.length * (0.2 + X.lvl * 0.7))), mark: 'ok' };
  const streak = longestRun(actDays);
  R.streakMax = { v: streak + Math.round(rng() * 6), mark: 'ok' };
  R.exStreak = { v: streak, mark };
  R.attendTotal = { v: actDays.length + Math.round(rng() * 20), mark: 'ok' };
  botRecordMemo.set(memoKey, R);
  return R;
}

/* ---------------------------------------------------------
   R3. 칭호 · 추월 배지
   --------------------------------------------------------- */
function rivalTitle(wins) { let t = null; RIVAL.titles.forEach(x => { if (wins >= x.n) t = x; }); return t; }
const nextTitle = wins => RIVAL.titles.find(x => x.n > wins) || null;
const badgeName = b => `${b.nick}네 고양이 추월`;
/** 친구를 처음 이겼으면 배지를 줘요 (전시 칸이 비어 있으면 냥이 방에도 놓아요). 새로 받았으면 true */
function rivalBadge(u, id, how) {
  const R = u.rivals;
  if (R.badges[id]) return false;
  R.badges[id] = { t: now(), how };
  if (R.shelf.length < RIVAL.shelfMax) R.shelf.push(id);
  return true;
}
/** 도전 성공 (받은 도전장 성공 · 고스트 공식 승리). 새 칭호를 받으면 그 칭호 */
function rivalWin(u) {
  const before = rivalTitle(u.rivals.wins);
  u.rivals.wins++;
  const after = rivalTitle(u.rivals.wins);
  return after !== before ? after : null;
}
function rivalNote(u, text) { u.rivals.notes.push(text); }

/* ---------------------------------------------------------
   R4. 기록 도전장 (46번)
   도전장 { id, from, to, key, target, start, end, extended, expired }
   받은 도전장은 기간 안에 '앱이 직접 센 기록'으로 target 을 넘기면(초과) 성공이에요.
   --------------------------------------------------------- */
/** 기간 [from, to] 안에 앱이 센 내 기록 중 가장 좋은 값 */
function windowBest(u, key, from, to) {
  if (key === 'towerSeason') { const T = syncTowerSeason(u); return Math.max(T.in, T.out); } // 시즌 안에서는 줄지 않아요
  return u.rivals.log.reduce((a, e) => (e.k === key && e.t >= from && e.t <= to ? Math.max(a, e.v) : a), 0);
}
function challengeable(u, key) { const d = recordDef(key); return !!(d && d.challenge && rivalShown(u, key)); }
/** 내 기록으로 친구에게 도전장을 보내요. 오류면 문장, 성공하면 null */
function sendChallenge(u, id, key) {
  const R = u.rivals, b = botById(id);
  if (!b || !isFriend(u, id)) return '친구에게만 보낼 수 있어요.';
  if (R.out[id]) return '이 친구에게 보낸 도전장이 아직 진행 중이에요. 끝나야 다음 도전장을 보낼 수 있어요.';
  if (!challengeable(u, key)) return '도전장을 걸 수 없는 기록이에요.';
  if (botHides(b, key)) return `${b.nick}님은 이 기록을 비공개로 해 둬서 도전장을 보낼 수 없어요.`;
  const v = myRecords(u)[key].app || 0;
  if (!(v > 0)) return '앱이 직접 센 기록이 있어야 도전장을 보낼 수 있어요.';
  const t = now();
  R.out[id] = { id: `out|${id}|${t}`, from: 'me', to: id, key, target: v, start: t, end: t + RIVAL.challengeDays * DAY_MS, extended: false };
  return null;
}
/** 봇이 내 도전장을 깰지 (도전장마다 같은 결과가 나와요) */
function botAttempt(c) {
  const b = botById(c.to), mine = botRecords(b, c.start)[c.key].app || 0;
  const rng = seededRng(hashStr(c.id));
  const p = clamp(0.2 + 0.6 * (mine / Math.max(1, c.target) - 0.7), 0.05, 0.9);
  if (rng() < p) return { beat: true, at: c.start + rng() * RIVAL.challengeDays * DAY_MS };
  const extend = rng() < 0.5, end = c.start + RIVAL.challengeDays * DAY_MS;
  if (extend && rng() < p * 0.6) return { beat: true, at: end + rng() * RIVAL.extendDays * DAY_MS, extended: true };
  return { beat: false, at: end + (extend ? RIVAL.extendDays * DAY_MS : 0), extended: extend };
}
function pushHistory(u, c, result) {
  const R = u.rivals;
  R.history.unshift({ ...c, result, at: now() });
  if (R.history.length > RIVAL.historyMax) R.history.length = RIVAL.historyMax;
}
/** 봇이 이번 주·지난주에 보낸 도전장을 받아요 (같은 친구에게서 진행 중이면 받지 않아요) */
function receiveBotChallenges(u, t = now()) {
  const R = u.rivals, made = [];
  let mine = null; // 도전장을 만들 때만 계산해요
  [addDays(weekKey(t), -7), weekKey(t)].forEach(week => friendBots(u).forEach(b => {
    const id = `in|${b.id}|${week}|${u.id}`;
    if (R.gen.includes(id)) return;
    const rng = seededRng(hashStr(id));
    if (rng() >= RIVAL.botSendChance) { R.gen.push(id); return; }
    const start = parseDay(week) + rng() * 6 * DAY_MS;
    if (start > t) return; // 아직 안 보냈어요
    R.gen.push(id);
    if (R.inbox[b.id] || start < (u.friends.since[b.id] || 0)) return;
    const theirs = botRecords(b, start);
    mine = mine || myRecords(u);
    const keys = RIVAL_ALL.filter(r => r.challenge && challengeable(u, r.key) && !botHides(b, r.key) && (theirs[r.key].app || 0) > 0)
      .filter(r => r.key !== 'towerSeason' || (theirs.towerSeason.v >= mine.towerSeason.v && theirs.towerSeason.v <= mine.towerSeason.v + 5))
      .map(r => r.key);
    if (!keys.length) return;
    const key = keys[Math.floor(rng() * keys.length)];
    R.inbox[b.id] = { id, from: b.id, to: 'me', key, target: theirs[key].app, start, end: start + RIVAL.challengeDays * DAY_MS, extended: false };
    made.push(R.inbox[b.id]);
  }));
  if (R.gen.length > 60) R.gen.splice(0, R.gen.length - 60);
  return made;
}
/** 도전장 진행: 성공·실패를 정하고 알림 문장을 모아요 */
function syncRivals(u) {
  const R = u.rivals, t = now();
  Object.keys(R.inbox).concat(Object.keys(R.out)).forEach(id => { if (!isFriend(u, id)) { delete R.inbox[id]; delete R.out[id]; } });
  receiveBotChallenges(u, t).forEach(c => { if (R.notify) rivalNote(u, `📜 ${botById(c.from).nick}님이 도전장을 보냈어요: ${recordLabel(c.key)} ${fmtRecord(c.key, c.target)}을(를) 넘겨 봐!`); });
  Object.values(R.inbox).forEach(c => {
    const b = botById(c.from);
    const best = windowBest(u, c.key, c.start, Math.min(t, c.end));
    if (best > c.target) {
      delete R.inbox[c.from];
      pushHistory(u, { ...c, best }, 'won');
      const title = rivalWin(u), badge = rivalBadge(u, c.from, 'challenge');
      rivalNote(u, `🏆 ${b.nick}님의 도전장 성공! ${recordLabel(c.key)} ${fmtRecord(c.key, best)}${badge ? ` · 배지 '${badgeName(b)}'` : ''}${title ? ` · 새 칭호 ${title.badge} ${title.name}` : ''}`);
    } else if (t > c.end && !c.expired) {
      if (c.extended) { delete R.inbox[c.from]; pushHistory(u, { ...c, best }, 'lost'); }
      else c.expired = true; // 연장하거나 그만둘 수 있어요
    }
  });
  Object.values(R.out).forEach(c => {
    const a = botAttempt(c), b = botById(c.to);
    if (t < a.at) { c.extended = !!a.extended && t > c.end; return; }
    delete R.out[c.to];
    pushHistory(u, { ...c, extended: !!a.extended }, a.beat ? 'beaten' : 'held');
    rivalNote(u, a.beat ? `💥 ${b.nick}님이 내 ${recordLabel(c.key)} 기록(${fmtRecord(c.key, c.target)})을 깼어요!` : `🛡️ ${b.nick}님이 내 ${recordLabel(c.key)} 기록을 넘지 못했어요. 기록을 지켰어요!`);
  });
  return R;
}
function extendChallenge(u, id) {
  const c = u.rivals.inbox[id];
  if (!c || !c.expired || c.extended) return '연장할 수 있는 도전장이 아니에요.';
  c.extended = true; c.expired = false;
  c.end = Math.max(c.end, now()) + RIVAL.extendDays * DAY_MS;
  return null;
}
function dropChallenge(u, id) {
  const c = u.rivals.inbox[id];
  if (!c || !c.expired) return '진행 중인 도전장은 거절하거나 그만둘 수 없어요.';
  delete u.rivals.inbox[id];
  pushHistory(u, c, 'lost');
  return null;
}
const rivalInboxCount = u => (u.rivals ? Object.values(syncRivals(u).inbox).filter(c => c.expired).length : 0);
/** 모아 둔 알림을 하나씩 띄워요 */
function flushRivalNotes(u) {
  const list = u.rivals.notes.splice(0);
  if (!list.length) return;
  saveDB();
  list.forEach((text, i) => setTimeout(() => toast(text), 400 + i * 2600));
}

/* ---------------------------------------------------------
   R5. 꿈의 탑 친구 마커 (47번)
   --------------------------------------------------------- */
function towerFriends(u) {
  return friendBots(u).map(b => ({ b, floor: botTowerFloor(b) })).sort((a, c) => c.floor - a.floor);
}
/** 탑 한 층을 오른 뒤 (stage.js clearStage): 지나간 친구를 알리고, 처음이면 배지 */
function rivalTower(u, before, after) {
  if (!u.rivals || after <= before) return;
  const R = u.rivals, se = seasonOf().id;
  if (R.tower.season !== se) R.tower = { season: se, passed: [] };
  rivalLog(u, 'towerSeason', after);
  towerFriends(u).forEach(({ b, floor }) => {
    if (floor >= before && floor < after && floor > 0 && !R.tower.passed.includes(b.id)) {
      R.tower.passed.push(b.id);
      const badge = rivalBadge(u, b.id, 'tower');
      rivalNote(u, `🗼 꿈의 탑에서 ${b.nick}님(${floor}층)을 지나갔어요!${badge ? ` 배지 '${badgeName(b)}'을(를) 받았어요` : ''}`);
    }
  });
}
function towerFriendsHTML(u, world) {
  const T = syncTowerSeason(u), my = Math.max(T.in, T.out);
  const list = towerFriends(u);
  if (!list.length) return '';
  const rows = [...list.map(x => ({ ...x, me: false })), { me: true, floor: my }].sort((a, c) => c.floor - a.floor || (a.me ? -1 : 1));
  const above = list.filter(x => x.floor >= my).sort((a, c) => a.floor - c.floor)[0];
  return `<section class="card tower-friends">
    <div class="card-head"><h3>🐾 친구 위치</h3><span class="small muted">이번 시즌 · 실내·야외 중 높은 층</span></div>
    ${above ? `<p class="small tf-next">${above.b.nick}님까지 <b class="num">${above.floor - my + 1}</b>층 더 오르면 지나가요</p>` : '<p class="small tf-next">친구들을 모두 지나갔어요! 🏆</p>'}
    <ol class="tf-list">${rows.map(x => x.me
      ? `<li class="me"><span class="tf-floor num">${x.floor}층</span><span class="fr-ava tf-ava" aria-hidden="true">${catSVG(progressOf(u).stage, { crop: true, skin: equippedSkin(u) })}</span><b>나</b></li>`
      : `<li><span class="tf-floor num">${x.floor}층</span>${botAvatar(x.b)}<span>${x.b.nick}</span>${u.rivals.tower.season === seasonOf().id && u.rivals.tower.passed.includes(x.b.id) ? '<span class="small muted">지나감 ✓</span>' : ''}</li>`).join('')}</ol>
  </section>`;
}
/** 탑 층 칸에 앉아 있는 친구 고양이 */
function towerFloorFriends(u, f) {
  const here = towerFriends(u).filter(x => x.floor === f);
  return here.length ? `<span class="tw-friends" title="${esc(here.map(x => x.b.nick).join(', '))}">${here.slice(0, 3).map(x => botAvatar(x.b)).join('')}</span>` : '';
}

/* ---------------------------------------------------------
   R6. 스테이지 점수 · 별 · 고스트 (49번)
   스테이지 점수 0~100: 실내 = 약점 적중 40 + 버티기 방어 40 + 기절 안 함 20
                        야외 GPS = 공격 피하기 80 + 기절 안 함 20 / 음성·시간 모드는 공격이 없어서 기절 안 함만
   고스트 점수 (계산식은 [임시]): 스테이지 점수 × 40% + 칼로리(거리) × 30% + 걸린 시간 × 30%
     실내는 소모 칼로리, 야외는 어떤 공격 방식이든 GPS로 잰 실제 이동 거리예요 (음성·시간 모드도 고스트면 GPS를 켜요).
     칼로리(거리)는 둘 중 많은 쪽을 100으로, 걸린 시간은 둘 중 빠른 쪽을 100으로 바꿔서 더해요.
   --------------------------------------------------------- */
function stageScore(r) {
  const faint = Math.max(0, 1 - 0.5 * (r.faints || 0));
  if (r.world === 'in') {
    const weak = r.weakable ? (r.weakReps || 0) / r.weakable : 1;
    const guard = r.turns ? (r.guardSum || 0) / r.turns : 1;
    return Math.round(100 * (0.4 * weak + 0.4 * guard + 0.2 * faint));
  }
  if (r.mode === 'gps') return Math.round(100 * (0.8 * (r.gpsChecks ? (r.gpsDodge || 0) / r.gpsChecks : 1) + 0.2 * faint));
  return Math.round(100 * faint);
}
const starsOf = score => 1 + (score >= RIVAL.stars[0] ? 1 : 0) + (score >= RIVAL.stars[1] ? 1 : 0);
const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const ghostWall = r => Math.max(0, Math.floor((Date.now() - r.startedAt) / 1000)); // 공식 도전은 쉰 시간도 걸린 시간이에요
/** 고스트 두 번째 기준: 실내 = 소모 칼로리(동작 횟수 × 1회 칼로리 + 버티기), 야외 = GPS로 잰 이동 거리(m) */
function runTotal(r) {
  if (r.world !== 'in') return Math.round(r.dist || 0);
  const kcal = Object.entries(r.reps || {}).reduce((s, [id, n]) => s + n * moveById(id).kcal, 0) + (r.guardSec || 0) * STAGE_FIGHT.guardKcalPerSec;
  return Math.round(kcal * 10) / 10;
}
const fmtTotal = (world, v) => (world === 'in' ? `${(Math.round(v * 10) / 10).toFixed(1)}kcal` : fmtDist(v));

function ghostPoints(a, b) {
  const W = RIVAL.ghostWeight, top = Math.max(a.total, b.total), fast = Math.min(a.sec, b.sec);
  const pts = x => W.score * x.score + W.total * (top ? (100 * x.total) / top : 100) + W.time * (x.sec ? (100 * fast) / x.sec : 100);
  return { me: Math.round(pts(a) * 10) / 10, them: Math.round(pts(b) * 10) / 10 };
}
function ghostOutcome(me, them) { const p = ghostPoints(me, them); return { pMe: p.me, pThem: p.them, outcome: p.me > p.them ? 'win' : p.me < p.them ? 'lose' : 'draw' }; }

/** 내 공식 고스트를 남길 때의 환경 */
const condsFromPrefs = (u, world) => { const p = u.stage.prefs; return world === 'in' ? { rest: p.restSec, count: p.inCount } : { outMode: p.outMode, outKind: p.outKind }; };
function condsText(world, c) {
  if (world === 'in') return `휴식 ${fmtRest(c.rest)} · ${c.count === 'sensor' ? '📱 센서로 세기' : '🎵 박자 따라 하기'}`;
  return `${STAGE_OUT.modes[c.outMode].emoji} ${STAGE_OUT.modes[c.outMode].name} · ${STAGE_OUT.kinds[c.outKind].emoji} ${STAGE_OUT.kinds[c.outKind].name}`;
}
/** 이 기기에서 그 환경을 맞출 수 있는지 (센서·GPS가 없으면 연습만) */
function condsSupported(world, c) {
  if (world === 'in') return c.count !== 'sensor' || typeof DeviceMotionEvent !== 'undefined';
  return typeof navigator !== 'undefined' && 'geolocation' in navigator; // 야외 고스트는 어떤 방식이든 거리를 GPS로 재요
}
/** 봇 친구의 고스트 (그 스테이지를 깼을 때만). 같은 봇·스테이지면 늘 같은 기록이에요 */
function botGhost(b, st) {
  const X = botRival(b);
  if (st.kind === 'adv' && st.chapter >= 1 + Math.floor(X.lvl * STAGE_WORLDS[st.world].chapters.length)) return null;
  if (st.kind === 'tower' && st.floor > botTowerFloor(b)) return null;
  if (st.kind === 'daily' && !chance(`dghost|${b.id}|${st.id}`, 0.5)) return null;
  const rng = seededRng(hashStr(`ghost|${b.id}|${st.id}`));
  const conds = st.world === 'in' ? { rest: X.rest, count: X.count } : { outMode: X.outMode, outKind: X.outKind };
  let score, total, sec;
  if (st.world === 'in') {
    score = Math.round(clamp(45 + X.lvl * 45 + (rng() - 0.5) * 20, 30, 100));
    const w = score / 100, avg = k => STAGE_MOVES.reduce((a, m) => a + m[k], 0) / STAGE_MOVES.length;
    const reps = st.monsters.reduce((a, m) => a + Math.ceil(m.hp / (monById(m.id).weak ? avg('power') * (1 + 0.5 * w) : avg('power'))), 0);
    const sets = Math.ceil(reps / 12), guard = sets * 20 * (0.4 + 0.6 * w); // 세트마다 몬스터 차례에 버틴 초
    total = Math.round((reps * avg('kcal') + guard * STAGE_FIGHT.guardKcalPerSec) * 10) / 10; // 소모 칼로리
    sec = Math.round(reps * 2.2 + sets * (X.rest + 18) * (1.1 - X.lvl * 0.2));
  } else {
    const plan = outdoorPlan(st, conds.outMode);
    const speed = (conds.outKind === 'run' ? 2.6 : 1.3) * (0.9 + X.lvl * 0.3 + (rng() - 0.5) * 0.1); // 초속 m
    if (conds.outMode === 'gps') {
      score = Math.round(clamp(55 + X.lvl * 40 + (rng() - 0.5) * 16, 30, 100));
      total = plan.total; sec = Math.round(plan.total / speed);
    } else { score = 100; sec = plan.total; total = Math.round(sec * speed); } // 시간표는 같고, 그동안 움직인 거리가 달라요
  }
  let acc = 0;
  const hp = stageHp(st), kills = st.monsters.map(m => Math.round(sec * ((acc += m.hp) / hp)));
  return { score, total, sec, kills, conds, at: now() };
}
/** 이 스테이지에서 고를 수 있는 고스트: 내 공식 기록 + 봇 친구 기록 */
function ghostChoices(u, st) {
  const out = [];
  const mine = u.rivals.ghosts[st.id];
  if (mine) out.push({ vs: 'me', name: '내 공식 기록', g: mine });
  friendBots(u).forEach(b => { const g = botGhost(b, st); if (g) out.push({ vs: b.id, name: `${b.nick}네 ${b.cat}`, g, b }); });
  return out;
}
const ghostOf = (u, st, vs) => (vs === 'me' ? u.rivals.ghosts[st.id] || null : (botById(vs) && isFriend(u, vs) ? botGhost(botById(vs), st) : null));

/** 공식 도전이 무효가 됐어요 (앱을 벗어남·일시정지·환경이 바뀜). 운동 보상은 그대로예요 */
function voidGhost(u, why) {
  const r = u && u.stageRun, G = r && r.ghost;
  if (!G || !G.official || G.void) return;
  G.void = why;
  saveDB();
  toast(`공식 도전 기록이 무효가 됐어요 (${why}). 운동 코인·경험치는 그대로 받아요`);
  if (state.view === 'stagerun') render();
}
const ghostLocked = r => !!(r && r.ghost && r.ghost.official && !r.ghost.void);
/** 전투 화면의 고스트 줄: 같은 시간에 고스트가 몬스터를 몇 마리 쓰러뜨렸는지 */
function ghostLiveText(u, r, st) {
  const G = r.ghost;
  if (!G) return '';
  const g = G.vs ? ghostOf(u, st, G.vs) : null, n = st.monsters.length;
  const mine = r.world === 'in' ? r.mi : outdoorAt(st, r.mode, outProgress(r)).killed;
  const dist = r.world === 'out' ? ` · 이동 ${fmtDist(r.dist || 0)}` : '';
  if (!g) return `👻 내 공식 기록을 남기는 중 · 몬스터 ${mine}/${n}${dist}`;
  const el = ghostWall(r), theirs = g.kills.filter(k => k <= el).length;
  return `👻 고스트 ${theirs}/${n} · 나 ${mine}/${n}${dist}${theirs > mine ? ' · 고스트가 앞서요' : mine > theirs ? ' · 내가 앞서요!' : ''}`;
}
function ghostBarHTML(u, r, st) {
  const G = r.ghost;
  if (!G) return '';
  const who = G.vs === 'me' ? '내 공식 기록' : G.vs ? `${botById(G.vs).nick}네 ${botById(G.vs).cat}` : '';
  const badge = G.official ? (G.void ? `<span class="gh-tag void">무효 · ${esc(G.void)}</span>` : '<span class="gh-tag">공식 도전</span>') : '<span class="gh-tag practice">연습</span>';
  return `<div class="ghost-bar">${badge}<span>${who ? `vs ${who}` : '고스트 기록 남기기'}</span>
    <p class="small" data-live="ghost">${ghostLiveText(u, r, st)}</p>
    ${G.official && !G.void ? `<p class="small muted">일시정지·휴식 조절은 할 수 없어요 (${condsText(r.world, G.conds)}). 앱을 벗어나면 기록만 무효가 되고 운동 보상은 그대로예요.</p>` : ''}
  </div>`;
}
/** stage.js 의 stageTick 에서 0.5초마다 */
function ghostTick(u, r) {
  if (!r.ghost) return;
  const st = stageDef(r.id);
  if (st) setLive('ghost', ghostLiveText(u, r, st));
}
/** 스테이지가 끝났어요 (stage.js finishRun): 별을 적고, 고스트 승패·내 공식 기록을 정해요 */
function rivalFinish(u, r, st, cleared) {
  if (!u.rivals || !st) return null;
  const score = stageScore(r), res = { score };
  if (cleared) {
    res.stars = starsOf(score);
    if (st.kind === 'adv') u.stage.stars[st.id] = Math.max(u.stage.stars[st.id] || 0, res.stars);
  }
  const G = r.ghost;
  if (!G) return res;
  res.ghost = { vs: G.vs, official: G.official, void: G.void || null };
  if (!cleared) return res;
  const me = { score, total: runTotal(r), sec: ghostWall(r), kills: r.killAt || [] };
  res.ghost.me = me;
  const g = G.vs ? ghostOf(u, st, G.vs) : null;
  if (g) Object.assign(res.ghost, { them: g }, ghostOutcome(me, g));
  if (!G.official || G.void) return res;
  // 공식 기록: 내 기록보다 좋으면 바꿔요
  const prev = u.rivals.ghosts[st.id];
  if (!prev || ghostOutcome(me, prev).outcome === 'win') { u.rivals.ghosts[st.id] = { ...me, conds: G.conds, at: now() }; res.ghost.saved = true; }
  if (g && G.vs !== 'me') {
    const b = botById(G.vs);
    u.rivals.ghostLog.unshift({ t: now(), stage: st.id, vs: G.vs, me: res.ghost.me, them: { score: g.score, total: g.total, sec: g.sec }, outcome: res.ghost.outcome });
    if (u.rivals.ghostLog.length > 20) u.rivals.ghostLog.length = 20;
    if (res.ghost.outcome === 'win') {
      res.ghost.title = rivalWin(u);
      res.ghost.badge = rivalBadge(u, b.id, 'ghost') ? badgeName(b) : null;
    }
  }
  return res;
}
function rivalResultHTML(res, r) {
  if (!res) return '';
  const lines = [];
  if (res.stars) lines.push(`<li>별 <b class="stars">${starText(res.stars)}</b> <span class="small muted">스테이지 점수 ${res.score}</span></li>`);
  const G = res.ghost;
  if (G && G.me) {
    if (G.them) {
      const who = G.vs === 'me' ? '내 공식 기록' : `${botById(G.vs).nick}네 고스트`;
      const word = { win: '이겼어요!', lose: '아쉽게 졌어요', draw: '비겼어요' }[G.outcome];
      const row = (label, a, b) => `<tr><th>${label}</th><td class="num">${a}</td><td class="num">${b}</td></tr>`;
      lines.push(`<li class="ghost-res"><b>👻 ${who}에게 ${word}</b>${G.official && !G.void ? '' : ` <span class="small muted">(${G.void ? '무효라' : '연습이라'} 기록에 남지 않아요)</span>`}
        <table class="gh-table"><tr><th></th><td>나</td><td>고스트</td></tr>
        ${row('스테이지 점수', G.me.score, G.them.score)}${row(r.world === 'in' ? '소모 칼로리' : '이동 거리', fmtTotal(r.world, G.me.total), fmtTotal(r.world, G.them.total))}${row('걸린 시간', fmtClock(G.me.sec), fmtClock(G.them.sec))}
        ${row('합산 점수', G.pMe, G.pThem)}</table></li>`);
    }
    if (G.saved) lines.push('<li>👻 내 공식 고스트 기록을 새로 남겼어요. 친구도 이 기록에 도전할 수 있어요</li>');
    if (G.badge) lines.push(`<li>🏅 배지 '${esc(G.badge)}'을(를) 받았어요</li>`);
    if (G.title) lines.push(`<li>${G.title.badge} 새 칭호 '${G.title.name}'을(를) 받았어요</li>`);
  } else if (G && G.official && G.void) lines.push(`<li class="small muted">공식 도전은 무효예요 (${esc(G.void)}).</li>`);
  return lines.length ? `<ul class="got-list rival-res">${lines.join('')}</ul>` : '';
}

/* ---------------------------------------------------------
   R7. 화면: 친구 → 기록 경쟁 탭
   --------------------------------------------------------- */
const markHTML = m => (m === 'warn' ? '<span class="rv-mark warn" title="인증 없는 타이머 운동이 들어간 기록">⚠</span>' : '<span class="rv-mark ok" title="앱이 직접 셌거나 인증한 기록">✔</span>');
function friendsRivalHTML(u) {
  const R = syncRivals(u);
  setTimeout(() => flushRivalNotes(u), 0);
  return `${rivalTitleCard(u)}${challengeCard(u)}${boardCard(u)}${ghostLogCard(u)}`;
}
function rivalTitleCard(u) {
  const R = u.rivals, cur = rivalTitle(R.wins), next = nextTitle(R.wins);
  const badges = Object.entries(R.badges).map(([id, x]) => ({ b: botById(id), ...x })).filter(x => x.b);
  const how = { challenge: '도전장', ghost: '고스트', tower: '꿈의 탑' };
  return `<section class="card rv-title">
    <div class="card-head"><h3>추격 칭호</h3><span class="small muted">도전 성공 <b class="num">${R.wins}</b>번</span></div>
    <p class="rv-cur">${cur ? `<span class="rv-badge" aria-hidden="true">${cur.badge}</span><b>${cur.name}</b>` : '<span class="small muted">아직 칭호가 없어요. 받은 도전장을 깨거나 고스트를 이겨 보세요</span>'}</p>
    ${next ? `${progressBar(R.wins, next.n, '다음 칭호까지')}<p class="small muted" style="margin:6px 0 0">${next.n - R.wins}번 더 성공하면 ${next.badge} ${next.name}</p>` : '<p class="small">모든 칭호를 받았어요! 👑</p>'}
    <div class="title-row rv-titles">${RIVAL.titles.map(t => `<span class="title-cell${R.wins >= t.n ? ' got' : ''}${cur === t ? ' on' : ''}"><i aria-hidden="true">${R.wins >= t.n ? t.badge : '🔒'}</i><b>${t.name}</b><span class="num">${t.n}번</span></span>`).join('')}</div>
    <p class="small" style="margin:14px 0 6px"><b>추월 배지</b> <span class="muted">친구마다 처음 이기면 받아요 · 냥이 방에 ${RIVAL.shelfMax}개까지 놓아요</span></p>
    ${badges.length ? `<ul class="list rv-badges">${badges.map(x => { const on = R.shelf.includes(x.b.id); return `<li>${botAvatar(x.b)}<span class="li-main"><span class="li-title">🏅 ${badgeName(x.b)}</span><span class="li-sub">${fmtMD(dayKey(x.t))} · ${how[x.how] || ''}</span></span>
      <button class="btn btn-ghost btn-sm" data-action="rival-shelf" data-id="${x.b.id}" aria-pressed="${on}">${on ? '방에서 빼기' : '방에 놓기'}</button></li>`; }).join('')}</ul>`
      : '<p class="empty">아직 받은 배지가 없어요.</p>'}
  </section>`;
}
function challengeRow(u, c, dir) {
  const b = botById(dir === 'in' ? c.from : c.to), t = now();
  if (!b) return '';
  if (dir === 'in') {
    const best = windowBest(u, c.key, c.start, Math.min(t, c.end));
    return `<li class="rv-ch${c.expired ? ' expired' : ''}">${botAvatar(b)}<span class="li-main">
      <span class="li-title">${b.nick}님의 ${recordLabel(c.key)} <b class="num">${fmtRecord(c.key, c.target)}</b> 넘기기</span>
      <span class="li-sub">${c.expired ? '기한이 지났어요' : `${fmtLeft(c.end - t)} 남음${c.extended ? ' (연장함)' : ''}`} · 기간 안 내 최고 ${fmtRecord(c.key, best)} · 앱이 센 기록만</span>
      ${c.expired ? `<span class="rv-acts"><button class="btn btn-primary btn-sm" data-action="rival-extend" data-id="${b.id}">${RIVAL.extendDays}일 연장</button><button class="btn btn-ghost btn-sm" data-action="rival-drop" data-id="${b.id}">그만두기</button></span>` : ''}</span></li>`;
  }
  return `<li class="rv-ch">${botAvatar(b)}<span class="li-main">
    <span class="li-title">${b.nick}님에게: 내 ${recordLabel(c.key)} <b class="num">${fmtRecord(c.key, c.target)}</b></span>
    <span class="li-sub">${t <= c.end ? `${fmtLeft(c.end - t)} 남음` : `연장해서 도전 중`} · 결과는 친구가 깨거나 기한이 끝나면 알려줘요</span></span></li>`;
}
function challengeCard(u) {
  const R = u.rivals, inbox = Object.values(R.inbox), out = Object.values(R.out);
  const res = { won: '성공', lost: '실패', beaten: '친구가 깸', held: '기록 지킴' };
  const hist = R.history.slice(0, 20).map(h => {
    const b = botById(h.from === 'me' ? h.to : h.from) || { nick: '친구' };
    return `<li><span class="li-main"><span class="li-title">${h.from === 'me' ? `→ ${b.nick}` : `← ${b.nick}`} · ${recordLabel(h.key)} ${fmtRecord(h.key, h.target)}</span>
      <span class="li-sub">${fmtMD(dayKey(h.start))}${h.extended ? ' · 연장' : ''}${h.best !== undefined && h.from !== 'me' ? ` · 내 최고 ${fmtRecord(h.key, h.best)}` : ''}</span></span><span class="li-right rv-res ${h.result}">${res[h.result]}</span></li>`;
  }).join('');
  return `<section class="card rv-challenge">
    <div class="card-head"><h3>📜 기록 도전장</h3><span class="small muted">${RIVAL.challengeDays}일 · 한 번 연장</span></div>
    <p class="small muted" style="margin:-4px 0 10px">내 기록을 친구에게 보내 "이 기록 깨 봐!" 해요. 받은 도전장은 거절할 수 없고, 앱이 직접 센 기록(스테이지·박자·센서·GPS)만 인정해요. 성공하면 칭호·배지를 받아요.</p>
    <p class="small"><b>받은 도전장</b></p>
    ${inbox.length ? `<ul class="list">${inbox.map(c => challengeRow(u, c, 'in')).join('')}</ul>` : '<p class="empty">진행 중인 받은 도전장이 없어요.</p>'}
    <p class="small" style="margin-top:12px"><b>보낸 도전장</b></p>
    ${out.length ? `<ul class="list">${out.map(c => challengeRow(u, c, 'out')).join('')}</ul>` : '<p class="empty">진행 중인 보낸 도전장이 없어요.</p>'}
    <button class="btn btn-primary btn-block" style="margin-top:12px" data-action="rival-send-pick"${friendBots(u).length ? '' : ' disabled'}>📜 도전장 보내기</button>
    <label class="switch-row" style="margin-top:12px"><span><b>도전장을 받으면 알려주기</b><span class="small muted">꺼도 도전장은 오고, 여기에서 볼 수 있어요</span></span><input type="checkbox" class="switch" data-change="rival-notify"${R.notify ? ' checked' : ''}></label>
    <details class="ts-log rv-hist"><summary>도전장 기록 ${R.history.length ? `(${R.history.length})` : ''}</summary>${hist ? `<ul class="list">${hist}</ul>` : '<p class="empty">아직 끝난 도전장이 없어요.</p>'}</details>
  </section>`;
}
function boardCard(u) {
  const bots = friendBots(u), pick = botById(state.rivalVs) && isFriend(u, state.rivalVs) ? botById(state.rivalVs) : bots[0];
  const mine = myRecords(u), theirs = pick ? botRecords(pick) : null;
  const rows = Object.entries(RIVAL_GROUPS).map(([g, gname]) => {
    const items = RIVAL_ALL.filter(r => r.group === g).map(r => {
      const a = mine[r.key], z = theirs && theirs[r.key], hideMe = !rivalShown(u, r.key), hideThem = pick && botHides(pick, r.key);
      const lead = !hideThem && z && a.v > z.v ? ' lead' : '';
      return `<tr><th>${r.name}</th><td class="num${lead}">${fmtRecord(r.key, a.v)} ${markHTML(a.mark)}${hideMe ? ' <span title="친구에게 안 보여요">🔒</span>' : ''}</td>
        ${pick ? `<td class="num">${hideThem ? '<span class="small muted">🔒 비공개</span>' : `${fmtRecord(r.key, z.v)} ${markHTML(z.mark)}`}</td>` : ''}</tr>`;
    }).join('');
    return `<tbody><tr class="rv-group"><th colspan="3">${gname}</th></tr>${items}</tbody>`;
  }).join('');
  const toggles = Object.entries(RIVAL_GROUPS).map(([g, gname]) => `<p class="small" style="margin:10px 0 4px"><b>${gname}</b></p><div class="chips">${RIVAL_ALL.filter(r => r.group === g).map(r =>
    `<button class="chip${rivalShown(u, r.key) ? ' on' : ''}" data-action="rival-hide" data-key="${r.key}" aria-pressed="${rivalShown(u, r.key)}">${r.name}</button>`).join('')}</div>`).join('');
  return `<section class="card rv-board">
    <div class="card-head"><h3>🏅 친구 기록 비교판</h3><span class="small muted">내 최고 기록 ↔ 친구</span></div>
    ${bots.length ? `<div class="chips fr-chips">${bots.map(b => `<button class="chip${pick && pick.id === b.id ? ' on' : ''}" data-action="rival-vs" data-id="${b.id}">${b.nick}</button>`).join('')}</div>` : '<p class="small muted">친구를 맺으면 기록을 나란히 비교해요.</p>'}
    <table class="rv-table"><thead><tr><th></th><td>나</td>${pick ? `<td>${pick.nick}</td>` : ''}</tr></thead>${rows}</table>
    <p class="small muted">✔ 앱이 직접 셌거나(스테이지·센서·GPS) 사진으로 인증한 기록 · ⚠ 인증 없는 타이머 운동이 들어간 기록이에요. 기록을 빼지는 않고, 판단은 친구가 해요. BMI·식단·체중은 기록판에 나오지 않아요.</p>
    <details class="ts-log"><summary>내 기록 공개 설정</summary><p class="small muted" style="margin:6px 0 0">끈 항목은 친구에게 보이지 않고, 그 기록으로는 도전장도 오가지 않아요.</p>${toggles}</details>
  </section>`;
}
function ghostLogCard(u) {
  const L = u.rivals.ghostLog;
  return `<section class="card">
    <div class="card-head"><h3>👻 고스트 대결 기록</h3></div>
    <p class="small muted" style="margin:-4px 0 10px">스테이지를 열면 친구가 깬 기록(고스트)과 겨룰 수 있어요. 공식 도전은 친구와 같은 환경에서 일시정지 없이 해요.</p>
    ${L.length ? `<ul class="list">${L.slice(0, 8).map(x => { const b = botById(x.vs) || { nick: '친구' }, st = stageDef(x.stage); return `<li><span class="li-main"><span class="li-title">${b.nick} · ${st ? esc(st.name) : '스테이지'}</span>
      <span class="li-sub">${fmtMD(dayKey(x.t))} · 점수 ${x.me.score}:${x.them.score} · ${fmtClock(x.me.sec)} : ${fmtClock(x.them.sec)}</span></span><span class="li-right rv-res ${x.outcome === 'win' ? 'won' : x.outcome === 'lose' ? 'lost' : ''}">${{ win: '승리', lose: '패배', draw: '무승부' }[x.outcome]}</span></li>`; }).join('')}</ul>`
      : '<p class="empty">아직 공식 고스트 대결을 하지 않았어요.</p>'}
    <button class="btn btn-secondary btn-block" data-action="stage-go" data-world="in">스테이지로 가기</button>
  </section>`;
}
/* 냥이 방 선반: 전시한 추월 배지 */
function rivalShelfHTML(u) {
  const list = (u.rivals ? u.rivals.shelf : []).map(botById).filter(Boolean);
  return list.length ? `<div class="room-badges" title="${esc(list.map(badgeName).join(', '))}">${list.map(() => '🏅').join('')}</div>` : '';
}

/* 스테이지 정보 창의 고스트 칸 (stage.js openStage) */
/** 오늘 남은 고스트 대결 수. 공식·연습·내 기록 남기기 모두 세요 */
function ghostLeft(u) { const d = u.rivals && u.rivals.ghostDay; return Math.max(0, RIVAL.ghostPerDay - (d && d.day === dayKey() ? d.n : 0)); }
function useGhost(u) {
  const R = u.rivals, k = dayKey();
  if (!R.ghostDay || R.ghostDay.day !== k) R.ghostDay = { day: k, n: 0 };
  R.ghostDay.n++;
}
function ghostPickHTML(u, st) {
  if (!u.rivals) return '';
  const list = ghostChoices(u, st), left = ghostLeft(u);
  const row = x => {
    const ok = condsSupported(st.world, x.g.conds);
    return `<li>${x.b ? botAvatar(x.b) : '<span class="li-icon" aria-hidden="true">👻</span>'}<span class="li-main"><span class="li-title">${x.name}</span>
      <span class="li-sub">점수 ${x.g.score} · ${fmtTotal(st.world, x.g.total)} · ${fmtClock(x.g.sec)} · ${condsText(st.world, x.g.conds)}${ok ? '' : ' · 이 기기에서는 연습만'}</span></span>
      <span class="rv-acts"><button class="btn btn-primary btn-sm" data-action="ghost-start" data-id="${st.id}" data-vs="${x.vs}" data-mode="official"${ok && !u.stageRun && !u.active ? '' : ' disabled'}>공식</button><button class="btn btn-ghost btn-sm" data-action="ghost-start" data-id="${st.id}" data-vs="${x.vs}" data-mode="practice"${u.stageRun || u.active ? ' disabled' : ''}>연습</button></span></li>`;
  };
  return `<details class="ghost-pick"${list.length ? ' open' : ''}><summary>👻 고스트 대결 ${list.length ? `(${list.length})` : ''}</summary>
    <p class="small muted">공식 도전은 고스트와 같은 환경(${st.world === 'in' ? '휴식 길이·세는 방법' : '공격 방식·운동 종류'})으로 고정되고 일시정지를 쓸 수 없어요. 스테이지 점수·${st.world === 'in' ? '소모 칼로리' : '이동 거리(어떤 방식이든 GPS로 재요, 위치 권한 필요)'}·걸린 시간으로 겨뤄요. 연습은 평소처럼 하고 기록이 남지 않아요.</p>
    <p class="ghost-left${left ? '' : ' none'}">${left ? `오늘 남은 고스트 대결 <b>${left}/${RIVAL.ghostPerDay}</b> · 고스트 대결은 운동 코인 없이 경험치만 받아요 (첫 클리어 보상은 받아요)` : `오늘 고스트 대결 ${RIVAL.ghostPerDay}번을 다 했어요. 더 하면 코인·경험치 없이 해요 (내일 다시 ${RIVAL.ghostPerDay}번)`}</p>
    ${list.length ? `<ul class="list">${list.map(row).join('')}</ul>` : '<p class="empty">아직 이 스테이지를 깬 친구가 없어요.</p>'}
    <button class="btn btn-secondary btn-block btn-sm" data-action="ghost-start" data-id="${st.id}" data-vs="" data-mode="official"${u.stageRun || u.active ? ' disabled' : ''}>내 공식 기록 남기기 (${condsText(st.world, condsFromPrefs(u, st.world))})</button>
  </details>`;
}

/* ---------------------------------------------------------
   R8. 체험 계정
   --------------------------------------------------------- */
function seedDemoRivals(u) {
  normalizeRivals(u);
  const R = u.rivals, t = now();
  R.best = { 'move:squat': { v: 12, t: t - 2 * DAY_MS }, 'move:jack': { v: 22, t: t - 2 * DAY_MS }, guard: { v: 20, t: t - 2 * DAY_MS } };
  R.log = [
    { t: t - 2 * DAY_MS, k: 'move:squat', v: 12 }, { t: t - 2 * DAY_MS, k: 'move:jack', v: 22 }, { t: t - 2 * DAY_MS, k: 'guard', v: 20 },
    { t: t - 2 * DAY_MS + 3600000, k: 'longest', v: 7 },
  ];
  u.stage.stars = { 'adv:in:0:0': 3, 'adv:in:0:1': 2, 'adv:out:0:0': 3 };
  R.inbox.kong = { id: `in|kong|demo|${u.id}`, from: 'kong', to: 'me', key: 'move:squat', target: 14, start: t - DAY_MS, end: t + 2 * DAY_MS, extended: false };
  R.out.bori = { id: `out|bori|demo`, from: 'me', to: 'bori', key: 'move:jack', target: 22, start: t - DAY_MS / 2, end: t + 2.5 * DAY_MS, extended: false };
  R.history = [
    { id: 'h1', from: 'mochi', to: 'me', key: 'guard', target: 18, start: t - 6 * DAY_MS, end: t - 3 * DAY_MS, extended: false, best: 20, result: 'won', at: t - 4 * DAY_MS },
    { id: 'h2', from: 'me', to: 'haru', key: 'move:squat', target: 12, start: t - 9 * DAY_MS, end: t - 6 * DAY_MS, extended: false, result: 'beaten', at: t - 7 * DAY_MS },
  ];
  R.gen = [addDays(weekKey(t), -7), weekKey(t)].flatMap(w => FRIEND_BOTS.map(b => `in|${b.id}|${w}|${u.id}`)); // 체험 계정은 봇 도전장을 위 것만
  R.wins = 1;
  R.badges = { mochi: { t: t - 4 * DAY_MS, how: 'challenge' } };
  R.shelf = ['mochi'];
}

/* ---------------------------------------------------------
   R9. 버튼 동작
   --------------------------------------------------------- */
Object.assign(featureActions, {
  'rival-vs': el => { state.rivalVs = el.dataset.id; render(); },
  'rival-hide': el => {
    const u = me(), R = u.rivals, k = el.dataset.key;
    R.hidden = R.hidden.includes(k) ? R.hidden.filter(x => x !== k) : [...R.hidden, k];
    friendDone(null, R.hidden.includes(k) ? `${recordLabel(k)}을(를) 친구에게 보이지 않게 했어요` : `${recordLabel(k)}을(를) 다시 보여줘요`);
  },
  'rival-shelf': el => {
    const u = me(), R = u.rivals, id = el.dataset.id;
    if (R.shelf.includes(id)) R.shelf = R.shelf.filter(x => x !== id);
    else if (R.shelf.length >= RIVAL.shelfMax) { toast(`냥이 방에는 ${RIVAL.shelfMax}개까지 놓을 수 있어요`); return; }
    else R.shelf.push(id);
    friendDone(null, R.shelf.includes(id) ? '냥이 방 선반에 놓았어요 🏅' : '선반에서 뺐어요');
  },
  'rival-extend': el => friendDone(extendChallenge(me(), el.dataset.id), `도전장 기한을 ${RIVAL.extendDays}일 늘렸어요. 다시 힘내요!`),
  'rival-drop': el => {
    const b = botById(el.dataset.id);
    confirmModal({ art: '📜', title: '도전장을 그만둘까요?', text: `${b.nick}님의 도전장을 실패로 끝내요. 도전장 기록에 남아요.`, ok: '그만두기', cancel: '취소',
      onOk: () => friendDone(dropChallenge(me(), b.id), '도전장을 마쳤어요. 다음엔 꼭!') });
  },
  'rival-send-pick': el => {
    const u = me(), id = el.dataset.id;
    if (!id) {
      const bots = friendBots(u);
      openModal(`<div class="modal-art">📜</div><h3>누구에게 보낼까요?</h3>
        <p class="small muted">같은 친구에게는 진행 중인 도전장을 하나만 보낼 수 있어요.</p>
        <ul class="list fr-list">${bots.map(b => `<li>${botAvatar(b)}<span class="li-main"><span class="li-title">${b.nick}</span><span class="li-sub">${u.rivals.out[b.id] ? '보낸 도전장이 진행 중이에요' : b.cat}</span></span>
          <button class="btn btn-secondary btn-sm" data-action="rival-send-pick" data-id="${b.id}"${u.rivals.out[b.id] ? ' disabled' : ''}>고르기</button></li>`).join('')}</ul>
        <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">닫기</button></div>`);
      return;
    }
    const b = botById(id), mine = myRecords(u);
    const keys = RIVAL_ALL.filter(r => r.challenge);
    openModal(`<div class="modal-art">📜</div><h3>${b.nick}님에게 보낼 기록</h3>
      <p class="small muted">앱이 직접 센 내 기록이에요. ${b.nick}님이 ${RIVAL.challengeDays}일 안에 넘기면 친구가 이겨요.</p>
      <ul class="list">${keys.map(r => {
        const v = mine[r.key].app || 0, why = !rivalShown(u, r.key) ? '내가 비공개로 해 둔 기록' : botHides(b, r.key) ? `${b.nick}님이 비공개로 해 둔 기록` : !v ? '앱이 센 기록이 없어요' : '';
        return `<li><span class="li-main"><span class="li-title">${r.name}</span><span class="li-sub">${why || `내 기록 ${fmtRecord(r.key, v)}`}</span></span>
          <button class="btn btn-primary btn-sm" data-action="rival-send" data-id="${b.id}" data-key="${r.key}"${why ? ' disabled' : ''}>보내기</button></li>`;
      }).join('')}</ul>
      <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">닫기</button></div>`);
  },
  'rival-send': el => {
    const u = me(), b = botById(el.dataset.id), k = el.dataset.key;
    closeModal();
    state.friendTab = 'rival';
    friendDone(sendChallenge(u, b.id, k), `${b.nick}님에게 도전장을 보냈어요: ${recordLabel(k)} ${fmtRecord(k, myRecords(u)[k].app)}`);
  },
  'ghost-start': el => {
    const u = me(), st = stageDef(el.dataset.id), vs = el.dataset.vs || null, official = el.dataset.mode === 'official';
    const lock = stageLocked(u, st);
    if (lock) { toast(lock); return; }
    if (u.active || u.stageRun) { toast('진행 중인 운동을 먼저 끝내 주세요'); return; }
    const g = vs ? ghostOf(u, st, vs) : null;
    if (vs && !g) { toast('고스트를 찾을 수 없어요'); return; }
    const conds = g ? g.conds : condsFromPrefs(u, st.world);
    if (official && !condsSupported(st.world, conds)) { toast('이 기기에서는 같은 환경을 맞출 수 없어서 연습만 할 수 있어요'); return; }
    startRun(u, st, { ghost: { vs, official, conds, void: null } });
    if (u.stageRun.pay === 'none') toast(`오늘 고스트 대결 ${RIVAL.ghostPerDay}번을 다 해서 보상 없이 해요`);
    launchRun(u, st);
  },
});
Object.assign(featureChanges, {
  'rival-notify': el => { me().rivals.notify = el.checked; saveDB(); toast(el.checked ? '도전장을 받으면 알려줘요' : '도전장 알림을 껐어요'); },
});
/* 공식 도전 중에 앱을 벗어나면 기록만 무효 (운동은 이어져요) */
document.addEventListener('visibilitychange', () => { if (document.hidden && typeof me === 'function') voidGhost(me(), '앱을 벗어났어요'); });
window.addEventListener('pagehide', () => { if (typeof me === 'function') voidGhost(me(), '앱을 벗어났어요'); });
