/* =========================================================
   트윈핏 — 협동 보스 레이드 (24번) + 그룹(길드, 50번)
   2026-12-12 결정. 실제 사람끼리는 서버가 필요해서, 웹에서는 봇 친구(파티)와 봇 그룹으로 미리 보여줘요.
   숫자는 catalog.js RAID · RAID_BOSSES · RAID_BOT_GROUPS 에 있어요.

   [확정]
   - 친구 파티(2~4명) 레이드와 그룹(최대 30명, 공개 검색 + 그룹장 승인) 레이드 둘 다. 한 사람은 파티 1개 + 그룹 1개.
   - 보스는 일주일(월~일)에 한 마리, 꿈나라의 재난 4마리를 매주 차례로.
   - 모든 운동이 데미지(운동 1분 = 10), 앱이 센 운동(스테이지·사진 인증)은 ×1.5.
     운동 하나는 두 보스 중 하나에만 들어가요. 운동 결과 창에서 고르고, 기본값은 지난번에 고른 쪽.
   - 보스 체력 = 1인 주간 기준 × 데미지 × 인원. 난이도는 금~일 멤버 투표로 다음 주를 정해요(동점·무투표는 그대로).
   - 하루가 끝날 때 그날 운동 안 한 멤버 1명당 보스 회복(1인 하루치의 50%).
   - 코인(작게): 최소 참여(그 레이드에 30분)를 하면 40%는 똑같이, 60%는 기여 비율로. 1인 평균의 2배까지. 못 잡으면 깎은 비율만큼.
   - 치장: 보스 방 소품 · 누적 칭호(1·5·20·50마리) · 그룹 깃발 장식 · 주간 MVP 배지. 기여 순위표.
   - 주 중간에 들어온 멤버는 다음 주 보스부터. 주 중간에 만든 파티·그룹은 남은 날만큼 체력을 줄여 바로 시작.
   - 그룹: 정해진 문장·스티커만, 금칙어(욕설·혐오·개인정보/광고/도박·사칭), 부그룹장 2명, 그룹장 승계, 신고.

   R1 기본값 · R2 멤버 · R3 보스 계산 · R4 정산 · R5 파티 · R6 그룹 · R7 금칙어·신고 · R8 화면 · R9 체험 계정 · R10 이벤트
   ========================================================= */

/* ---------------------------------------------------------
   R1. 기본값
   --------------------------------------------------------- */
function normalizeRaids(u) {
  u.raids = Object.assign({
    pick: 'party',        // 운동을 넣을 기본 보스 (지난번에 고른 쪽)
    party: null,          // { since, members: [{ id, since }] } — id 'me' 또는 봇 친구 id
    group: null,          // { id, since } — 봇 그룹 id 또는 'mine'
    myGroup: null,        // 내가 만든 그룹 { name, intro, emblem, since, members: [{ id, nick, mins, days, since }], subs: [], seen: {} }
    apps: {},             // 가입 신청 중인 봇 그룹 { 그룹 id: 신청 시각 }
    votes: {},            // { 주: { party: 'hard', group: 'easy' } } 내 투표
    diff: { party: 'normal', group: 'normal' }, // 이번 주 난이도
    week: null,           // 마지막으로 정산을 맞춘 주
    kills: 0, mvps: 0,    // 잡은 보스 수(칭호), MVP 배지 수
    props: {},            // 보스 id → { n, hard } 방 소품
    decor: {},            // 그룹 id → [보스 id] 깃발 장식
    log: [],              // 지난 레이드 결과
    result: null,         // 아직 보여주지 않은 지난주 결과
    sticker: { day: null, n: 0 }, feed: [], // 그룹 응원
    reports: [], reviews: [],               // 신고 · 금칙어 검토 요청
  }, u.raids || {});
}
const RAID_KINDS = { party: '파티', group: '그룹' };
const raidWeekIdx = week => Math.round((parseDay(week) - parseDay('2026-01-05')) / (7 * DAY_MS));
const raidBossOf = week => RAID_BOSSES[((raidWeekIdx(week) % RAID_BOSSES.length) + RAID_BOSSES.length) % RAID_BOSSES.length];
const raidTitle = n => [...RAID.titles].reverse().find(x => n >= x.n) || null;
const raidNextTitle = n => RAID.titles.find(x => n < x.n) || null;
const rgBotById = id => RAID_BOT_GROUPS.find(g => g.id === id);
/** 운동 하나가 보스에게 주는 데미지 */
const raidDmgOf = w => Math.floor(w.sec / 60) * RAID.dmgPerMin * (isProofWorkout(w) ? RAID.proofMult : 1);
const raidCountable = w => !w.test && !w.free;

/* ---------------------------------------------------------
   R2. 멤버 (파티 = 봇 친구, 그룹 = 봇 그룹 멤버 또는 내 그룹 멤버)
   --------------------------------------------------------- */
/** 봇 그룹 멤버 (그룹마다 늘 같아요). 그룹장은 0번 */
function rgBotMembers(g) {
  const rng = seededRng(hashStr('raid-group|' + g.id));
  return Array.from({ length: g.size }, (_, i) => ({
    id: `${g.id}-${i}`, nick: `${RAID_NICKS[Math.floor(rng() * RAID_NICKS.length)]}${i ? Math.floor(rng() * 90 + 10) : '대장'}`,
    mins: Math.round(g.mins * (0.6 + rng() * 0.8)), days: clamp(Math.round(g.days + (rng() - 0.5) * 3), 1, 7), proof: rng() < 0.5, since: 0,
  }));
}
/** 레이드 멤버 목록. me 는 나, 나머지는 데미지를 계산할 봇 { id, mins, days } */
function raidRoster(u, kind) {
  const R = u.raids;
  if (kind === 'party') {
    if (!R.party) return null;
    return { since: R.party.since, members: R.party.members.filter(m => m.id === 'me' || isFriend(u, m.id)).map(m => {
      if (m.id === 'me') return { id: 'me', nick: u.id, me: true, since: m.since, founder: m.founder };
      const b = botById(m.id), X = FRIEND_BOT_RIVAL[b.id] || {};
      return { id: b.id, nick: b.nick, bot: b, proof: !!X.proof, since: m.since, founder: m.founder };
    }) };
  }
  if (!R.group) return null;
  if (R.group.id === 'mine') {
    const G = R.myGroup;
    if (!G) return null;
    return { since: G.since, name: G.name, leader: 'me', members: [{ id: 'me', nick: u.id, me: true, since: G.since, founder: true }, ...G.members.map(m => ({ ...m, bot: m }))] };
  }
  const g = rgBotById(R.group.id);
  if (!g) return null;
  // 내가 들어가면 30명 안에서 한 자리를 차지해요 (봇 멤버 한 명을 빼요)
  const bots = rgBotMembers(g).slice(0, Math.min(g.size, RAID.groupMax - 1)).map(m => ({ ...m, bot: m }));
  return { since: 0, name: g.name, leader: bots[0].id, members: [...bots, { id: 'me', nick: u.id, me: true, since: R.group.since }] };
}
/** 이번 보스에 들어가는 멤버인지: 보스가 시작하기 전에 들어왔거나, 이번 주에 만든 레이드의 처음 멤버 */
function raidCounts(m, weekStart, raidSince) {
  if (m.since < weekStart) return true;
  return raidSince >= weekStart && !!m.founder; // 이번 주에 만든 레이드는 처음 함께 들어온 멤버만
}
/** 그 레이드에서 지금 내가 데미지를 넣을 수 있는지 */
function raidActive(u, kind, week = weekKey()) {
  const ro = raidRoster(u, kind);
  if (!ro) return false;
  const start = parseDay(week), meRow = ro.members.find(m => m.me);
  return !!meRow && raidCounts(meRow, start, ro.since) && ro.since < parseDay(addDays(week, 7));
}
const raidActiveKinds = u => Object.keys(RAID_KINDS).filter(k => raidActive(u, k));

/* ---------------------------------------------------------
   R3. 보스 계산 (날마다 데미지를 빼고, 끝난 날에는 안 한 멤버만큼 회복)
   --------------------------------------------------------- */
function raidDiffOf(u, kind, week) {
  if (week === weekKey()) return u.raids.diff[kind] || 'normal';
  const l = u.raids.log.find(x => x.week === week && x.kind === kind);
  return (l && l.diff) || u.raids.diff[kind] || 'normal';
}
/** 하루 동안 한 멤버의 운동 { min, dmg } (since 부터 t 까지 마친 것만 — 레이드를 만들기 전 운동은 빼요) */
function raidMemberDay(u, m, kind, day, t, since = 0) {
  const [from, to] = [Math.max(parseDay(day), since), parseDay(addDays(day, 1))];
  if (m.me) {
    let min = 0, dmg = 0, any = false;
    u.workouts.forEach(w => {
      if (w.t < from || w.t >= to || w.t > t || !raidCountable(w)) return;
      any = true;
      if (w.raid === kind) { min += w.sec / 60; dmg += raidDmgOf(w); }
    });
    return { min, dmg, any };
  }
  const b = botDay(m.bot, day);
  if (!b.active || b.at > t || b.at < from) return { min: 0, dmg: 0, any: false };
  return { min: b.min, dmg: Math.round(b.min * RAID.dmgPerMin * (m.proof ? (1 + RAID.proofMult) / 2 : 1)), any: true };
}
/** 그날 휴식일이라 쉬는 멤버인지 (나는 내 휴식일, 봇은 봇의 휴식 요일에 운동을 안 했을 때) */
const raidResting = (u, m, d) => (m.me ? isRestDay(u, d) : m.bot ? botRestDay(m.bot, d) : false);
/** 레이드 한 주의 상태. 레이드에 없으면 null */
function raidState(u, kind, week = weekKey(), t = now()) {
  const ro = raidRoster(u, kind);
  if (!ro) return null;
  const weekStart = parseDay(week), weekEnd = parseDay(addDays(week, 7));
  if (ro.since >= weekEnd) return null;
  const members = ro.members.filter(m => raidCounts(m, weekStart, ro.since));
  if (!members.some(m => m.me)) return { kind, waiting: true, roster: ro, week };
  const startDay = ro.since > weekStart ? dayKey(ro.since) : week;
  const daysLeft = Math.round((weekEnd - parseDay(startDay)) / DAY_MS);
  const frac = daysLeft / 7;
  const diff = raidDiffOf(u, kind, week), D = RAID.diffs[diff];
  const hp = Math.max(1, Math.round(D.perWeek * RAID.dmgPerMin * members.length * frac));
  const heal1 = (D.perWeek / 7) * RAID.dmgPerMin * RAID.healRate;
  const rows = members.map(m => ({ id: m.id, nick: m.nick, me: !!m.me, min: 0, dmg: 0, today: false }));
  let left = hp, killedDay = null, healTotal = 0, lastHeal = null;
  const today = dayKey(t);
  for (let d = startDay; parseDay(d) < weekEnd && d <= today; d = addDays(d, 1)) {
    let dayDmg = 0, absent = 0;
    members.forEach((m, i) => {
      const x = raidMemberDay(u, m, kind, d, t, ro.since);
      rows[i].min += x.min; rows[i].dmg += x.dmg; dayDmg += x.dmg;
      if (d === today) rows[i].today = x.any;
      if (!x.any && !raidResting(u, m, d)) absent++; // 55번: 휴식일인 멤버는 '운동 안 한 멤버'로 세지 않아요
    });
    if (killedDay) continue;
    left -= dayDmg;
    if (left <= 0) { left = 0; killedDay = d; continue; }
    const done = parseDay(addDays(d, 1)) <= t; // 끝난 날만 회복
    if (done && absent) { const h = Math.min(hp - left, Math.round(absent * heal1)); left += h; healTotal += h; lastHeal = { day: d, absent, heal: h }; }
  }
  rows.forEach(r => { r.dmg = Math.round(r.dmg); r.min = Math.floor(r.min); });
  rows.sort((a, b) => b.dmg - a.dmg || (a.me ? -1 : 1));
  const mvp = rows[0] && rows[0].dmg > 0 ? rows[0].id : null;
  return { kind, week, boss: raidBossOf(week), diff, hp, left: Math.round(left), killed: !!killedDay, killedDay, frac, rows, mvp, healTotal, lastHeal, roster: ro, members: members.length };
}
/** 정산 코인 (지금 끝나면 받을 만큼) */
function raidCoins(st, id = 'me') {
  if (!st || st.waiting) return 0;
  const avg = RAID.diffs[st.diff].coins * st.frac, pool = avg * st.members;
  const q = st.rows.filter(r => r.min >= RAID.minMin), me = st.rows.find(r => r.id === id);
  if (!me || me.min < RAID.minMin) return 0;
  const total = st.rows.reduce((a, r) => a + r.dmg, 0);
  const base = (RAID.baseShare * pool) / q.length;
  const contrib = total ? ((1 - RAID.baseShare) * pool * me.dmg) / total : 0;
  const ratio = st.killed ? 1 : clamp((st.hp - st.left) / st.hp, 0, 1);
  return Math.round(Math.min(RAID.capMult * avg, base + contrib) * ratio);
}

/* ---------------------------------------------------------
   R4. 정산 · 투표 · 가입 승인
   --------------------------------------------------------- */
const raidVoteOpen = (t = now()) => RAID.voteDays.includes(new Date(t).getDay());
/** 다음 주 난이도: 내 표 + 봇 멤버 표. 동점이거나 아무도 안 하면 그대로 */
function raidTally(u, kind, week = weekKey()) {
  const ro = raidRoster(u, kind), cur = raidDiffOf(u, kind, week);
  const count = { easy: 0, normal: 0, hard: 0 };
  if (!ro) return { count, next: cur };
  ro.members.forEach(m => {
    if (m.me) { const v = (u.raids.votes[week] || {})[kind]; if (v) count[v]++; return; }
    const rng = seededRng(hashStr(`vote|${week}|${kind}|${m.id}`));
    if (rng() > 0.6) return; // 봇은 60%만 투표해요
    const mins = (m.bot && m.bot.mins) || 30, x = rng();
    count[mins >= 45 ? (x < 0.6 ? 'hard' : 'normal') : mins <= 25 ? (x < 0.6 ? 'easy' : 'normal') : (x < 0.6 ? 'normal' : x < 0.8 ? 'easy' : 'hard')]++;
  });
  const top = Math.max(...Object.values(count));
  const winners = Object.keys(count).filter(k => count[k] === top);
  return { count, next: top > 0 && winners.length === 1 ? winners[0] : cur };
}
/** 주가 바뀌면 지난주 레이드를 정산하고, 봇 그룹 가입 신청을 처리해요 */
function syncRaids(u) {
  const R = u.raids, cur = weekKey(), t = now();
  // 봇 그룹장이 가입 신청을 승인해요 (미리 보기)
  Object.entries(R.apps).forEach(([gid, at]) => {
    if (R.group) { delete R.apps[gid]; return; }
    if (t - at >= RAID.botApproveMs) { R.group = { id: gid, since: at + RAID.botApproveMs }; delete R.apps[gid]; R.joinedNote = gid; }
  });
  if (R.week === cur) return R;
  if (R.week && cur > R.week) {
    const prev = R.week, end = parseDay(addDays(prev, 7)) - 1, items = [];
    Object.keys(RAID_KINDS).forEach(kind => {
      const st = raidState(u, kind, prev, end);
      const tally = raidTally(u, kind, prev);
      if (st && !st.waiting) {
        const coins = raidCoins(st), mvp = st.mvp === 'me';
        grant(u, { coins });
        if (st.killed) {
          R.kills++;
          const p = R.props[st.boss.id] || { n: 0, hard: false };
          p.n++; if (st.diff === 'hard') p.hard = true;
          R.props[st.boss.id] = p;
          if (kind === 'group' && R.group) (R.decor[R.group.id] = R.decor[R.group.id] || []).push(st.boss.id);
        }
        if (mvp) R.mvps++;
        const item = { week: prev, kind, boss: st.boss.id, diff: st.diff, killed: st.killed, ratio: Math.round(((st.hp - st.left) / st.hp) * 100), coins, mvp, rank: st.rows.findIndex(r => r.me) + 1, members: st.members, next: tally.next };
        items.push(item);
        R.log.unshift(item);
      }
      R.diff[kind] = tally.next;
    });
    if (R.log.length > 30) R.log.length = 30;
    if (items.length) R.result = { week: prev, items };
  }
  R.week = cur;
  return R;
}

/* ---------------------------------------------------------
   R5. 파티 (친구 2~4명)
   --------------------------------------------------------- */
/** 오류가 있으면 문장, 성공하면 null */
function createParty(u, ids) {
  const R = u.raids;
  if (R.party) return '이미 파티가 있어요.';
  ids = [...new Set(ids)].filter(id => isFriend(u, id));
  if (ids.length + 1 < RAID.partyMin) return `친구를 ${RAID.partyMin - 1}명 이상 골라 주세요.`;
  if (ids.length + 1 > RAID.partyMax) return `파티는 나까지 ${RAID.partyMax}명이에요.`;
  const t = now();
  R.party = { since: t, members: [{ id: 'me', since: t, founder: true }, ...ids.map(id => ({ id, since: t, founder: true }))] };
  if (!raidActiveKinds(u).includes(R.pick)) R.pick = 'party';
  return null;
}
function addPartyMember(u, id) {
  const P = u.raids.party;
  if (!P) return '파티가 없어요.';
  if (!isFriend(u, id)) return '친구만 초대할 수 있어요.';
  if (P.members.some(m => m.id === id)) return '이미 파티에 있어요.';
  if (P.members.length >= RAID.partyMax) return `파티는 ${RAID.partyMax}명까지예요.`;
  P.members.push({ id, since: now() });
  return null;
}

/* ---------------------------------------------------------
   R6. 그룹 (최대 30명, 공개 검색 + 승인, 부그룹장 2명, 승계)
   --------------------------------------------------------- */
function applyGroup(u, gid) {
  const R = u.raids, g = rgBotById(gid);
  if (!g) return '없는 그룹이에요.';
  if (R.group) return '그룹은 하나만 들 수 있어요. 지금 그룹을 나온 뒤 신청해 주세요.';
  if (g.size >= RAID.groupMax) return `인원(${RAID.groupMax}명)이 가득 찼어요.`;
  if (R.apps[gid]) return '이미 신청했어요.';
  R.apps[gid] = now();
  return null;
}
function createGroup(u, { name, intro, emblem }) {
  const R = u.raids;
  if (R.group) return '그룹은 하나만 들 수 있어요.';
  const e = checkGroupText(name, 'name') || checkGroupText(intro, 'intro');
  if (e) return e;
  const t = now();
  R.myGroup = { name: name.trim(), intro: intro.trim(), emblem: GROUP_EMBLEMS.includes(emblem) ? emblem : GROUP_EMBLEMS[0], since: t, members: [], subs: [], seen: {} };
  R.group = { id: 'mine', since: t };
  R.apps = {};
  return null;
}
/** 오늘 내 그룹에 가입 신청한 봇 (하루 3명, 날짜 씨앗) */
function groupApplicants(u) {
  const G = u.raids.myGroup;
  if (!G) return [];
  const day = dayKey(), rng = seededRng(hashStr('applicants|' + day + '|' + u.id));
  return Array.from({ length: 3 }, (_, i) => ({
    id: `ap-${day}-${i}`, nick: `${RAID_NICKS[Math.floor(rng() * RAID_NICKS.length)]}${Math.floor(rng() * 90 + 10)}`,
    mins: Math.round(20 + rng() * 40), days: Math.round(2 + rng() * 4), proof: rng() < 0.5,
  })).filter(a => !G.seen[a.id] && !G.members.some(m => m.id === a.id));
}
function approveApplicant(u, id, ok) {
  const G = u.raids.myGroup, a = groupApplicants(u).find(x => x.id === id);
  if (!G || !a) return '신청을 찾을 수 없어요.';
  G.seen[id] = true;
  if (!ok) return null;
  if (G.members.length + 1 >= RAID.groupMax) return `그룹은 ${RAID.groupMax}명까지예요.`;
  G.members.push({ ...a, since: now() });
  return null;
}
function kickMember(u, id) {
  const G = u.raids.myGroup;
  if (!G) return;
  G.members = G.members.filter(m => m.id !== id);
  G.subs = G.subs.filter(x => x !== id);
}
function toggleSub(u, id) {
  const G = u.raids.myGroup;
  if (!G || !G.members.some(m => m.id === id)) return '멤버가 아니에요.';
  if (G.subs.includes(id)) { G.subs = G.subs.filter(x => x !== id); return null; }
  if (G.subs.length >= RAID.subMax) return `부그룹장은 ${RAID.subMax}명까지예요.`;
  G.subs.push(id);
  return null;
}
/** 그룹장이 나가거나 오래 접속하지 않을 때 다음 그룹장: 부그룹장(먼저 임명된 순) → 가장 오래된 멤버 */
function nextLeader(G) {
  const sub = G.subs.find(id => G.members.some(m => m.id === id));
  if (sub) return sub;
  const old = [...G.members].sort((a, b) => a.since - b.since)[0];
  return old ? old.id : null;
}
function leaveGroup(u, successor) {
  const R = u.raids;
  if (!R.group) return null;
  if (R.group.id === 'mine') {
    const G = R.myGroup, who = G.members.find(m => m.id === successor);
    if (G.members.length && !who) return '다음 그룹장을 골라 주세요.';
    R.myGroup = null;
    R.group = null;
    return who ? `${who.nick}님에게 그룹장을 넘기고 나왔어요.` : '그룹을 정리했어요.';
  }
  R.group = null;
  return '그룹에서 나왔어요.';
}

/* ---------------------------------------------------------
   R7. 금칙어 · 신고
   --------------------------------------------------------- */
/** 금칙어 검사용으로 바꾸기: 소문자, 공백·특수문자 빼기, 예외 단어 지우기 */
function normText(s) {
  let x = String(s || '').toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
  BANNED_EXCEPT.forEach(w => { x = x.split(w).join(''); });
  return x;
}
/** 쓸 수 없으면 안내 문장, 괜찮으면 null. kind: name | intro | nick */
function checkGroupText(s, kind = 'name') {
  const raw = String(s || '').trim();
  if (kind === 'name' && (raw.length < RAID.nameLen[0] || raw.length > RAID.nameLen[1])) return `그룹 이름은 ${RAID.nameLen[0]}~${RAID.nameLen[1]}자로 써 주세요.`;
  if (kind === 'intro' && raw.length > RAID.introMax) return `소개는 ${RAID.introMax}자까지 쓸 수 있어요.`;
  const pii = /(\d[\s.\-]*){9,}/.test(raw) || /(https?:|www\.|\.(com|net|kr|io|me|ly|gg|xyz)\b)/i.test(raw) || /\S+@\S+\.\S+/.test(raw) || /@[a-z0-9_.]{3,}/i.test(raw);
  const n = normText(raw);
  const hit = pii || Object.values(BANNED_WORDS).some(list => list.some(w => n.includes(normText(w))));
  return hit ? '쓸 수 없는 표현이 있어요.' : null;
}
function requestReview(u, text) {
  u.raids.reviews.push({ t: now(), text: String(text).slice(0, 60), until: now() + RAID.reviewDays * DAY_MS });
}
function reportTarget(u, target, what) {
  const R = u.raids;
  if (R.reports.some(r => r.target === target && r.what === what)) return '이미 신고했어요. 운영자가 확인하고 있어요.';
  R.reports.push({ t: now(), target, what });
  return null;
}
/** 그룹 응원 (정해진 문장만, 하루 한도) */
function sendSticker(u, idx) {
  const R = u.raids, d = dayKey();
  if (!R.group) return '그룹에 들어가야 응원할 수 있어요.';
  if (!RAID_PHRASES[idx]) return '없는 문장이에요.';
  if (R.sticker.day !== d) R.sticker = { day: d, n: 0 };
  if (R.sticker.n >= RAID.stickerPerDay) return `응원은 하루 ${RAID.stickerPerDay}번까지예요.`;
  R.sticker.n++;
  R.feed.unshift({ t: now(), from: 'me', text: RAID_PHRASES[idx], group: R.group.id });
  if (R.feed.length > 30) R.feed.length = 30;
  return null;
}
/** 봇 멤버가 오늘 보낸 응원 (날짜 씨앗, 지금 시각까지) */
function botFeed(u, ro) {
  const day = dayKey(), rng = seededRng(hashStr('feed|' + day + '|' + (u.raids.group && u.raids.group.id)));
  const bots = ro.members.filter(m => !m.me);
  if (!bots.length) return [];
  return Array.from({ length: 4 }, () => ({ t: parseDay(day) + (7 + rng() * 15) * 3600000, from: bots[Math.floor(rng() * bots.length)].nick, text: RAID_PHRASES[Math.floor(rng() * RAID_PHRASES.length)] }))
    .filter(x => x.t <= now());
}

/* ---------------------------------------------------------
   운동 결과 창 연결: 운동 하나를 파티·그룹 보스 중 하나에 넣어요
   --------------------------------------------------------- */
/** 새 운동에 기본 보스를 정해요 (app.js stop-ex, stage.js finishRun 에서 불러요) */
function raidAssign(u, w) {
  if (!u.raids || !w || !raidCountable(w)) return;
  syncRaids(u);
  const kinds = raidActiveKinds(u);
  if (!kinds.length) return;
  w.raid = kinds.includes(u.raids.pick) ? u.raids.pick : kinds[0];
}
function raidPickHTML(u, t) {
  if (!u.raids) return '';
  const w = u.workouts.find(x => x.t === t);
  if (!w || !w.raid) return '';
  const kinds = raidActiveKinds(u), dmg = Math.round(raidDmgOf(w));
  const boss = raidBossOf(weekKey(w.t));
  const btn = k => `<button class="chip${w.raid === k ? ' on' : ''}" data-action="raid-assign" data-t="${t}" data-kind="${k}" aria-pressed="${w.raid === k}">${RAID_KINDS[k]} 보스</button>`;
  return `<div class="raid-pick" id="raid-pick">
    <p>${boss.emoji} 협동 레이드: <b>${RAID_KINDS[w.raid]} 보스</b>에게 데미지 <b class="num">${fmtInt(dmg)}</b>${isProofWorkout(w) ? ' (앱이 센 운동 ×' + RAID.proofMult + ')' : ''}</p>
    ${kinds.length > 1 ? `<div class="chips">${kinds.map(btn).join('')}</div><p class="small muted">운동 하나는 한 보스에만 들어가요. 다음에도 고른 쪽이 기본이에요.</p>` : ''}
  </div>`;
}

/* ---------------------------------------------------------
   R8. 화면
   --------------------------------------------------------- */
function raidEntryCard(u) {
  syncRaids(u);
  const sts = Object.keys(RAID_KINDS).map(k => raidState(u, k)).filter(s => s && !s.waiting);
  const boss = raidBossOf(weekKey());
  return `<section class="card raid-entry">
    <div class="se-head"><span class="se-emoji" aria-hidden="true">${boss.emoji}</span><div><h3>협동 레이드</h3><p class="small muted">친구·그룹과 운동량을 합쳐 이번 주 보스 '${boss.name}'${eulReul(boss.name).slice(boss.name.length)} 잡아요</p></div></div>
    ${sts.map(s => `<div class="raid-mini"><span>${RAID_KINDS[s.kind]}</span>${progressBar(s.left, s.hp, `${RAID_KINDS[s.kind]} 보스 남은 체력`)}<span class="num">${s.killed ? '잡았어요!' : `${Math.round((s.left / s.hp) * 100)}%`}</span></div>`).join('')}
    <button class="btn btn-secondary btn-block" data-nav="raid">${sts.length ? '레이드 보기' : '파티·그룹 만들고 함께 잡기'}</button>
  </section>`;
}
function viewRaid(u) {
  const R = syncRaids(u);
  if (R.result) setTimeout(showRaidResult, 300);
  if (R.joinedNote) { const g = rgBotById(R.joinedNote); R.joinedNote = null; saveDB(); if (g) setTimeout(() => toast(`${g.emblem} '${g.name}' 그룹장이 가입을 승인했어요! 다음 주 보스부터 함께해요`), 200); }
  const tab = state.raidTab || 'party';
  const title = raidTitle(R.kills), next = raidNextTitle(R.kills);
  const props = Object.entries(R.props);
  return `${subHead('협동 레이드', '여럿이 운동량을 합쳐 꿈나라의 재난을 막아요', 'exercise')}
  <section class="card raid-title">
    <div class="rt-row"><span class="rt-badge">${title ? '🛡️' : '🌱'}</span><div><b>${title ? title.name : '아직 칭호가 없어요'}</b><span class="small muted">잡은 보스 ${R.kills}마리${next ? ` · 다음 칭호 '${next.name}'까지 ${next.n - R.kills}마리` : ''}${R.mvps ? ` · 👑 MVP ${R.mvps}번` : ''}</span></div></div>
    ${props.length ? `<div class="rt-props">${props.map(([id, p]) => { const b = RAID_BOSSES.find(x => x.id === id); return b ? `<span class="rt-prop${p.hard ? ' hard' : ''}" title="${b.prop}${p.hard ? ' (어려움)' : ''}">${b.propEmoji}<small>×${p.n}</small></span>` : ''; }).join('')}</div><p class="small muted">보스 방 소품은 냥이 방에 놓여요.</p>` : ''}
  </section>
  ${segTabs('raidTab', [['party', `🤝 친구 파티`], ['group', `🏰 그룹`], ['log', '지난 레이드']], tab)}
  ${tab === 'group' ? raidGroupHTML(u) : tab === 'log' ? raidLogHTML(u) : raidPartyHTML(u)}
  ${protoNote('지금은 봇 친구·봇 그룹과 함께하는 미리 보기예요.')}
  ${protoNote('실제 파티·그룹은 서버가 생기면 만들 수 있어요. 숫자는 임시값이에요.', true)}`;
}
function raidBossCard(u, st) {
  const D = RAID.diffs[st.diff], b = st.boss, end = parseDay(addDays(st.week, 7));
  const pct = Math.round((st.left / st.hp) * 100);
  const me = st.rows.find(r => r.me), coins = raidCoins(st);
  const tally = raidVoteOpen() ? raidTally(u, st.kind) : null, myVote = (u.raids.votes[weekKey()] || {})[st.kind];
  return `<div class="raid-boss${st.killed ? ' dead' : ''}">
    <div class="rb-head"><span class="rb-emoji" aria-hidden="true">${b.emoji}</span><div><b>${b.name}</b><span class="small muted">${D.emoji} ${D.name} · 멤버 ${st.members}명 · ${st.killed ? `${fmtMD(st.killedDay)}에 잡았어요!` : `남은 시간 ${fmtLeft(end - now())}`}</span></div></div>
    <details class="rb-story"><summary>보스 이야기</summary><p>${b.story}</p></details>
    <div class="rb-hp">${progressBar(st.left, st.hp, '보스 남은 체력')}<span class="num">${fmtInt(st.left)} / ${fmtInt(st.hp)} (${pct}%)</span></div>
    ${st.frac < 1 ? `<p class="small muted">이번 주 중간에 시작해서 남은 ${Math.round(st.frac * 7)}일만큼 체력을 줄였어요.</p>` : ''}
    ${st.lastHeal ? `<p class="small rb-heal">💤 ${fmtMD(st.lastHeal.day)}에 운동 안 한 멤버 ${st.lastHeal.absent}명 → 보스가 ${fmtInt(st.lastHeal.heal)} 회복했어요</p>` : ''}
    <p class="small">내 기여 <b class="num">${fmtInt(me ? me.dmg : 0)}</b> (${me ? me.min : 0}분) · ${me && me.min >= RAID.minMin ? `지금 끝나면 코인 약 <b class="num">${fmtInt(coins)}</b>` : `이 레이드에 ${RAID.minMin}분 넣으면 코인을 받아요`}</p>
    ${raidRankHTML(st)}
    ${tally ? `<div class="rb-vote"><p class="opt-title">다음 주 난이도 투표 <span class="small muted">(금~일, 동점이면 그대로)</span></p><div class="chips">${Object.entries(RAID.diffs).map(([k, x]) => `<button class="chip${myVote === k ? ' on' : ''}" data-action="raid-vote" data-kind="${st.kind}" data-diff="${k}" aria-pressed="${myVote === k}">${x.emoji} ${x.name} <small>${tally.count[k]}표</small></button>`).join('')}</div></div>` : `<p class="small muted">다음 주 난이도 투표는 금~일에 열려요.</p>`}
  </div>`;
}
function raidRankHTML(st) {
  const top = st.rows.slice(0, 10), meIdx = st.rows.findIndex(r => r.me);
  const row = (r, i) => `<tr class="${r.me ? 'me' : ''}"><td class="num">${i + 1}</td><td>${r.id === st.mvp ? '👑 ' : ''}${esc(r.nick)}${r.me ? ' (나)' : ''}${r.today ? ' <span class="rk-today" title="오늘 운동함">✔</span>' : ''}</td><td class="num">${fmtInt(r.min)}분</td><td class="num">${fmtInt(r.dmg)}</td></tr>`;
  return `<table class="raid-rank"><thead><tr><th>#</th><th>멤버</th><th>운동</th><th>데미지</th></tr></thead><tbody>
    ${top.map(row).join('')}${meIdx >= 10 ? `<tr class="gap"><td colspan="4">…</td></tr>${row(st.rows[meIdx], meIdx)}` : ''}
  </tbody></table>`;
}
function raidPartyHTML(u) {
  const st = raidState(u, 'party');
  if (!st) {
    const bots = u.friends.list.map(botById).filter(Boolean);
    return `<section class="card"><div class="card-head"><h3>친구 파티 만들기</h3><span class="small muted">나까지 ${RAID.partyMin}~${RAID.partyMax}명</span></div>
      ${bots.length ? `<form data-form="raid-party" class="raid-party-form"><div class="raid-pickers">${bots.map(b => `<label class="raid-picker"><input type="checkbox" name="f" value="${b.id}"> ${botAvatar(b)}<span>${b.nick}</span></label>`).join('')}</div>
        <button class="btn btn-primary btn-block" type="submit">파티 만들기</button></form>
        <p class="small muted">이번 주 중간에 만들면 남은 날만큼 체력을 줄여 바로 시작해요.</p>` : '<p class="empty">먼저 친구를 맺어 주세요.</p>'}
    </section>`;
  }
  const P = u.raids.party;
  const addable = u.friends.list.filter(id => !P.members.some(m => m.id === id));
  return `<section class="card">
    <div class="card-head"><h3>🤝 우리 파티</h3><span class="small muted">${P.members.length}/${RAID.partyMax}명</span></div>
    ${st.waiting ? '<p class="small">다음 주 보스부터 함께해요.</p>' : raidBossCard(u, st)}
    <div class="raid-acts">
      ${P.members.length < RAID.partyMax && addable.length ? `<div class="chips">${addable.map(id => `<button class="chip" data-action="raid-party-add" data-id="${id}">+ ${botById(id).nick}</button>`).join('')}</div><p class="small muted">새로 들어온 친구는 다음 주 보스부터 함께해요.</p>` : ''}
      <button class="btn btn-ghost btn-sm" data-action="raid-party-leave">파티 해산하기</button>
    </div>
  </section>`;
}
function raidGroupHTML(u) {
  const R = u.raids;
  if (!R.group) return raidGroupSearchHTML(u);
  const st = raidState(u, 'group'), ro = st.roster, mine = R.group.id === 'mine';
  const g = mine ? R.myGroup : rgBotById(R.group.id);
  const decor = R.decor[R.group.id] || [];
  const feed = [...R.feed.filter(x => x.group === R.group.id && x.t >= parseDay(dayKey())), ...botFeed(u, ro)].sort((a, b) => b.t - a.t).slice(0, 8);
  const used = R.sticker.day === dayKey() ? R.sticker.n : 0;
  return `<section class="card">
    <div class="rg-head"><span class="rg-emblem" aria-hidden="true">${g.emblem}</span><div><h3>${esc(g.name)}</h3><span class="small muted">${esc(g.intro || '')}</span><span class="small">멤버 ${ro.members.length}/${RAID.groupMax}명 · ${mine ? '내가 그룹장' : `그룹장 ${esc(ro.members[0].nick)}`}</span></div></div>
    ${decor.length ? `<div class="rg-decor" aria-label="깃발 장식">🚩 ${decor.map(id => RAID_BOSSES.find(b => b.id === id).emoji).join(' ')}</div>` : ''}
    ${st.waiting ? '<p class="small">들어온 주에는 지켜보고, 다음 주 보스부터 함께해요.</p>' : raidBossCard(u, st)}
  </section>
  <section class="card">
    <div class="card-head"><h3>응원</h3><span class="small muted">정해진 문장만 · 오늘 ${used}/${RAID.stickerPerDay}</span></div>
    <div class="chips">${RAID_PHRASES.map((p, i) => `<button class="chip" data-action="raid-sticker" data-i="${i}">${p}</button>`).join('')}</div>
    ${feed.length ? `<ul class="rg-feed">${feed.map(x => `<li><b>${x.from === 'me' ? '나' : esc(x.from)}</b> ${esc(x.text)} <span class="small muted">${fmtTime(x.t)}</span></li>`).join('')}</ul>` : '<p class="small muted">오늘 응원이 아직 없어요.</p>'}
  </section>
  ${mine ? raidManageHTML(u) : `<section class="card raid-acts">
    <button class="btn btn-ghost btn-sm" data-action="raid-report" data-target="${R.group.id}" data-what="그룹 이름·소개">🚨 그룹 신고</button>
    <button class="btn btn-ghost btn-sm" data-action="raid-group-leave">그룹 나가기</button>
  </section>`}`;
}
const fmtTime = t => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
function raidGroupSearchHTML(u) {
  const R = u.raids, q = (state.raidQuery || '').trim();
  const list = RAID_BOT_GROUPS.filter(g => !q || g.name.includes(q) || g.intro.includes(q));
  return `<section class="card">
    <div class="card-head"><h3>그룹 찾기</h3><span class="small muted">공개 검색 · 그룹장 승인</span></div>
    <form data-form="raid-search" class="row-form"><input name="q" placeholder="그룹 이름 검색" value="${esc(q)}" aria-label="그룹 이름 검색"><button class="btn btn-secondary btn-sm" type="submit">검색</button></form>
    <ul class="list">${list.map(g => {
      const full = g.size >= RAID.groupMax, wait = R.apps[g.id];
      return `<li><span class="li-icon" aria-hidden="true">${g.emblem}</span><span class="li-main"><span class="li-title">${esc(g.name)}</span><span class="li-sub">${esc(g.intro)} · ${g.size}/${RAID.groupMax}명</span></span>
        ${full ? '<span class="small muted">가득 참</span>' : wait ? `<button class="btn btn-ghost btn-sm" data-action="raid-apply-cancel" data-id="${g.id}">신청 취소</button>` : `<button class="btn btn-primary btn-sm" data-action="raid-apply" data-id="${g.id}">가입 신청</button>`}</li>`;
    }).join('') || '<li class="empty">찾는 그룹이 없어요.</li>'}</ul>
    ${Object.keys(R.apps).length ? '<p class="small muted">그룹장이 승인하면 들어가요 (미리 보기: 1분 뒤 승인).</p>' : ''}
  </section>
  <section class="card">
    <div class="card-head"><h3>그룹 만들기</h3><span class="small muted">최대 ${RAID.groupMax}명</span></div>
    <form data-form="raid-create" class="raid-create">
      <label>이름 <input name="name" maxlength="${RAID.nameLen[1]}" placeholder="${RAID.nameLen[0]}~${RAID.nameLen[1]}자" required></label>
      <label>소개 <input name="intro" maxlength="${RAID.introMax}" placeholder="${RAID.introMax}자까지"></label>
      <div class="chips" role="radiogroup" aria-label="엠블럼">${GROUP_EMBLEMS.map((e, i) => `<label class="chip emb"><input type="radio" name="emblem" value="${e}"${i ? '' : ' checked'}> ${e}</label>`).join('')}</div>
      <button class="btn btn-primary btn-block" type="submit">만들기</button>
    </form>
    <p class="small muted">욕설·혐오 표현, 전화번호·링크·이메일, 광고·도박, 운영자·공식인 척하는 이름은 쓸 수 없어요.</p>
  </section>`;
}
function raidManageHTML(u) {
  const G = u.raids.myGroup, aps = groupApplicants(u);
  return `<section class="card">
    <div class="card-head"><h3>가입 신청</h3><span class="small muted">${aps.length}명</span></div>
    ${aps.length ? `<ul class="list">${aps.map(a => `<li><span class="li-icon">🐱</span><span class="li-main"><span class="li-title">${esc(a.nick)}</span><span class="li-sub">평균 ${a.mins}분 · 주 ${a.days}일</span></span>
      <span class="rv-acts"><button class="btn btn-primary btn-sm" data-action="raid-approve" data-id="${a.id}" data-ok="1">승인</button><button class="btn btn-ghost btn-sm" data-action="raid-approve" data-id="${a.id}" data-ok="">거절</button></span></li>`).join('')}</ul>` : '<p class="small muted">오늘 들어온 신청이 없어요.</p>'}
  </section>
  <section class="card">
    <div class="card-head"><h3>멤버 관리</h3><span class="small muted">부그룹장 ${G.subs.length}/${RAID.subMax}</span></div>
    ${G.members.length ? `<ul class="list">${G.members.map(m => `<li><span class="li-icon">${G.subs.includes(m.id) ? '⭐' : '🐱'}</span><span class="li-main"><span class="li-title">${esc(m.nick)}${G.subs.includes(m.id) ? ' (부그룹장)' : ''}</span><span class="li-sub">평균 ${m.mins}분 · 주 ${m.days}일</span></span>
      <span class="rv-acts"><button class="btn btn-ghost btn-sm" data-action="raid-sub" data-id="${m.id}">${G.subs.includes(m.id) ? '부그룹장 해제' : '부그룹장'}</button><button class="btn btn-ghost btn-sm" data-action="raid-kick" data-id="${m.id}">내보내기</button></span></li>`).join('')}</ul>` : '<p class="small muted">아직 멤버가 없어요.</p>'}
    <p class="small muted">그룹장이 ${RAID.leaderAwayDays}일 동안 접속하지 않으면 부그룹장(먼저 임명된 순) → 가장 오래된 멤버에게 자동으로 넘어가요.</p>
    <button class="btn btn-ghost btn-sm" data-action="raid-group-leave">그룹 나가기</button>
  </section>`;
}
function raidLogHTML(u) {
  const L = u.raids.log;
  return `<section class="card"><div class="card-head"><h3>지난 레이드</h3></div>
    ${L.length ? `<ul class="list">${L.map(x => { const b = RAID_BOSSES.find(y => y.id === x.boss); return `<li><span class="li-icon">${b.emoji}</span><span class="li-main"><span class="li-title">${fmtMD(x.week)} 주 · ${RAID_KINDS[x.kind]} · ${b.name}</span><span class="li-sub">${RAID.diffs[x.diff].name} · ${x.killed ? '잡았어요' : `${x.ratio}% 깎음`} · ${x.rank}위/${x.members}명${x.mvp ? ' · 👑 MVP' : ''} · 코인 +${fmtInt(x.coins)}</span></span></li>`; }).join('')}</ul>` : '<p class="empty">아직 끝난 레이드가 없어요.</p>'}
  </section>`;
}
/** 지난주 결과 창 */
function showRaidResult() {
  const u = me();
  if (!u || !u.raids || !u.raids.result || document.getElementById('modal-root').childElementCount) return;
  const r = u.raids.result;
  u.raids.result = null;
  saveDB();
  const killed = r.items.some(x => x.killed);
  if (killed) confetti(50);
  bumpCoin();
  const title = raidTitle(u.raids.kills);
  openModal(`<div class="modal-art">${killed ? '🏆' : '🌙'}</div>
    <h3>지난주 레이드 결과</h3>
    <p class="small muted">${fmtMD(r.week)} 주</p>
    <ul class="got-list">${r.items.map(x => { const b = RAID_BOSSES.find(y => y.id === x.boss); return `<li><b>${RAID_KINDS[x.kind]}</b> ${b.emoji} ${b.name} ${x.killed ? `잡았어요! · ${b.propEmoji} ${b.prop}` : `${x.ratio}% 깎았어요`}<br>${x.rank}위${x.mvp ? ' · 👑 MVP 배지' : ''} · 코인 +${fmtInt(x.coins)} · 다음 주 ${RAID.diffs[x.next].name}</li>`; }).join('')}</ul>
    ${title ? `<p class="small">칭호: 🛡️ ${title.name}</p>` : ''}
    <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">확인</button></div>`);
}
/** 냥이 방에 놓는 보스 소품 */
function raidPropsHTML(u) {
  const ps = Object.entries(u.raids.props).map(([id, p]) => ({ b: RAID_BOSSES.find(x => x.id === id), p })).filter(x => x.b);
  return ps.length ? `<div class="room-raid" aria-label="레이드 소품: ${ps.map(x => x.b.prop).join(', ')}">${ps.map(x => `<span class="${x.p.hard ? 'hard' : ''}" title="${x.b.prop}">${x.b.propEmoji}</span>`).join('')}</div>` : '';
}

/* ---------------------------------------------------------
   R9. 체험 계정: 봇 친구 파티(지난주부터) + 봇 그룹 '달빛 산책단'(2주 전부터), 지난주 결과 1개
   --------------------------------------------------------- */
function seedDemoRaids(u) {
  normalizeRaids(u);
  const R = u.raids, t = now(), w0 = weekKey(), prev = addDays(w0, -7);
  const lastWeek = parseDay(prev) + DAY_MS;
  R.party = { since: lastWeek, members: ['me', 'bori', 'kong'].map(id => ({ id, since: lastWeek, founder: true })) };
  R.group = { id: 'g-moon', since: lastWeek - 7 * DAY_MS };
  R.diff = { party: 'hard', group: 'normal' }; // 투표로 올린 난이도 — 체험 계정에서 아직 다 못 잡은 보스를 보여줘요
  R.week = w0;
  R.kills = 1; R.props = { [raidBossOf(prev).id]: { n: 1, hard: false } };
  R.decor = { 'g-moon': [raidBossOf(prev).id] };
  R.log = [
    { week: prev, kind: 'group', boss: raidBossOf(prev).id, diff: 'easy', killed: true, ratio: 100, coins: 132, mvp: false, rank: 6, members: 19, next: 'normal' },
    { week: prev, kind: 'party', boss: raidBossOf(prev).id, diff: 'normal', killed: false, ratio: 82, coins: 109, mvp: false, rank: 2, members: 3, next: 'hard' },
  ];
  // 이번 주 운동을 파티·그룹에 번갈아 넣어 둬요
  let i = 0;
  u.workouts.filter(w => w.t >= parseDay(w0) && raidCountable(w)).forEach(w => { w.raid = i++ % 2 ? 'group' : 'party'; });
  R.pick = 'party';
  R.feed = [];
}

/* ---------------------------------------------------------
   R10. 이벤트
   --------------------------------------------------------- */
const raidDone = msg => { if (msg) { toast(msg); return; } saveDB(); render(); };
Object.assign(featureActions, {
  'raid-assign': el => {
    const u = me(), w = u.workouts.find(x => x.t === Number(el.dataset.t)), k = el.dataset.kind;
    if (!w || !raidActive(u, k)) return;
    w.raid = k; u.raids.pick = k;
    saveDB();
    const box = document.getElementById('raid-pick');
    if (box) box.outerHTML = raidPickHTML(u, w.t);
    toast(`${RAID_KINDS[k]} 보스에 넣었어요`);
  },
  'raid-party-add': el => raidDone(addPartyMember(me(), el.dataset.id)),
  'raid-party-leave': () => confirmModal({
    art: '🤝', title: '파티를 해산할까요?', text: '이번 주 보스 진행과 코인이 사라져요. 지난 기록은 남아요.', ok: '해산하기', okClass: 'btn-danger', cancel: '그만두기',
    onOk: () => { const u = me(); u.raids.party = null; if (u.raids.pick === 'party') u.raids.pick = 'group'; saveDB(); render(); toast('파티를 해산했어요.'); },
  }),
  'raid-apply': el => { const e = applyGroup(me(), el.dataset.id); if (e) { toast(e); return; } saveDB(); render(); toast('가입 신청을 보냈어요. 그룹장이 승인하면 들어가요'); setTimeout(() => { const u = me(); if (u && state.view === 'raid') render(); }, RAID.botApproveMs + 500); },
  'raid-apply-cancel': el => { delete me().raids.apps[el.dataset.id]; saveDB(); render(); },
  'raid-group-leave': () => {
    const u = me(), R = u.raids;
    if (R.group && R.group.id === 'mine' && R.myGroup.members.length) {
      const G = R.myGroup, def = nextLeader(G);
      openModal(`<h3>그룹장을 넘기고 나가요</h3><p class="small muted">다음 그룹장을 골라 주세요. 기본은 부그룹장(먼저 임명된 순) → 가장 오래된 멤버예요.</p>
        <div class="opt-list">${G.members.map(m => `<button class="opt${m.id === def ? ' on' : ''}" data-action="raid-leave-to" data-id="${m.id}"><b>${esc(m.nick)}${G.subs.includes(m.id) ? ' (부그룹장)' : ''}</b><span>평균 ${m.mins}분 · 주 ${m.days}일</span></button>`).join('')}</div>
        <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">그만두기</button></div>`);
      return;
    }
    confirmModal({ art: '🏰', title: '그룹에서 나갈까요?', text: '이번 주 그룹 보스 진행과 코인이 사라져요.', ok: '나가기', okClass: 'btn-danger', cancel: '그만두기',
      onOk: () => { const m = leaveGroup(me(), null); if (me().raids.pick === 'group') me().raids.pick = 'party'; saveDB(); render(); toast(m); } });
  },
  'raid-leave-to': el => { const u = me(), m = leaveGroup(u, el.dataset.id); if (u.raids.pick === 'group') u.raids.pick = 'party'; closeModal(); saveDB(); render(); toast(m); },
  'raid-approve': el => raidDone(approveApplicant(me(), el.dataset.id, !!el.dataset.ok)),
  'raid-kick': el => confirmModal({ art: '🚪', title: '내보낼까요?', text: '내보낸 멤버는 이번 주 보스에서도 빠져요.', ok: '내보내기', okClass: 'btn-danger', cancel: '그만두기',
    onOk: () => { kickMember(me(), el.dataset.id); saveDB(); render(); } }),
  'raid-sub': el => raidDone(toggleSub(me(), el.dataset.id)),
  'raid-vote': el => {
    const u = me(), k = el.dataset.kind, w = weekKey();
    if (!raidVoteOpen()) { toast('투표는 금~일에 할 수 있어요'); return; }
    u.raids.votes[w] = Object.assign({}, u.raids.votes[w], { [k]: el.dataset.diff });
    saveDB(); render(); toast(`다음 주 ${RAID_KINDS[k]} 보스 난이도: ${RAID.diffs[el.dataset.diff].name}에 투표했어요`);
  },
  'raid-sticker': el => { const e = sendSticker(me(), Number(el.dataset.i)); if (e) { toast(e); return; } saveDB(); render(); },
  'raid-report': el => {
    const e = reportTarget(me(), el.dataset.target, el.dataset.what);
    if (e) { toast(e); return; }
    saveDB();
    toast(`신고했어요. 운영자가 확인해요 (서로 다른 ${RAID.hideReports}명이 신고하면 검색에서 잠시 숨겨요)`);
  },
  'raid-review': el => {
    requestReview(me(), state.raidBlocked || '');
    state.raidBlocked = null;
    saveDB(); closeModal();
    toast(`검토를 요청했어요. ${RAID.reviewDays}일 안에 알려드려요`);
  },
});
Object.assign(featureForms, {
  'raid-party': f => {
    const ids = [...f.querySelectorAll('input[name="f"]:checked')].map(x => x.value);
    const e = createParty(me(), ids);
    if (e) { toast(e); return; }
    saveDB(); render(); toast('파티를 만들었어요! 이번 주 보스부터 함께 잡아요');
  },
  'raid-search': f => { state.raidQuery = f.elements.q.value; render(); },
  'raid-create': f => {
    const name = f.elements.name.value, intro = f.elements.intro.value, emblem = (f.querySelector('input[name="emblem"]:checked') || {}).value;
    const e = createGroup(me(), { name, intro, emblem });
    if (e === '쓸 수 없는 표현이 있어요.') {
      state.raidBlocked = `${name} / ${intro}`;
      openModal(`<div class="modal-art">🙅</div><h3>쓸 수 없는 표현이 있어요</h3>
        <p class="small">욕설·혐오 표현, 전화번호·링크·이메일, 광고·도박, 운영자·공식인 척하는 말은 쓸 수 없어요.</p>
        <p class="small muted">잘못 걸렸다고 생각하면 운영자 검토를 요청할 수 있어요. 승인되면 쓸 수 있고, 검토는 ${RAID.reviewDays}일 안에 끝나요.</p>
        <div class="modal-actions two"><button class="btn btn-ghost" data-action="close-modal">고쳐 쓰기</button><button class="btn btn-primary" data-action="raid-review">검토 요청하기</button></div>`);
      return;
    }
    if (e) { toast(e); return; }
    saveDB(); render(); toast('그룹을 만들었어요! 가입 신청을 승인해서 멤버를 모아 보세요');
  },
});
