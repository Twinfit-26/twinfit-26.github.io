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
// 저장소를 읽는 중(loadDB → normalizeUser)에는 db 가 아직 없어요. let 은 typeof 로도 못 거르니 try 로 받아요.
// (예전엔 여기서 오류가 나서 저장된 계정을 못 읽고 빈 저장소로 시작했어요: 휴식일 정리에서 dayKey 를 불러서)
function now() { let off = 0; try { off = (db && db.devOffset) || 0; } catch (e) { /* 아직 불러오는 중 */ } return Date.now() + off; }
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
  u.roomPos = u.roomPos || {};
  if (u.tourDone === undefined) u.tourDone = true; // 처음 안내: 새로 가입한 계정만 false 로 시작해요 (newUser) // 9번 방꾸미기: 옮긴 물건 자리 { 물건id: { x, y } } (방 크기 대비 %, 왼쪽 위 기준)
  u.settings = Object.assign({ sfx: 0.6, bgm: 0, notify: false, notifyAt: '19:00', notified: null, bmiMode: 'number', height: null, weeklyGoal: LEAGUE.weeklyGoalDefault, weeklyGoalNext: null, pullShort: false, fxLess: false }, u.settings || {});
  u.league = u.league || { week: null, tier: { hard: 0, normal: 0 }, history: [], result: null };
  // 경험치·레벨 (2026-12-11). 예전 계정은 지난 기록으로 경험치를 채우고, 지난 레벨 보상은 주지 않아요.
  if (u.exp === undefined) { u.exp = backfillExp(u); u.lvRewarded = levelInfo(u.exp).level; }
  u.lvRewarded = u.lvRewarded || 1;
  u.expDay = u.expDay || { day: null };
  normalizeFriends(u); // 33~44번 친구 (봇 친구로 미리 보기)
  normalizeStage(u);   // 45번 스테이지 (stage.js)
  normalizeRivals(u);  // 46~49번 친구 기록 경쟁 (rivals.js)
  normalizeRaids(u);   // 24·50번 협동 레이드·그룹 (raids.js)
  normalizeRest(u);    // 55번 휴식일 (rest.js)
  normalizeGuide(u);   // 기능 해금 · 헬냥이 안내서 (guide.js)
  normalizeCare(u);    // 59·60·52번 돌봄·포만감·친밀도 (care.js)
  normalizeDecor(u);   // 71번 치장 보관함·방 배치 저장 (decor.js) — 스테이지·레이드·안내서 다음에 (보상 소품을 봐요)
}
/* 경험치가 생기기 전의 기록으로 경험치를 계산해요 (운동 시간 + 출석·식단·일기) */
function backfillExp(u) {
  const ex = u.workouts.reduce((s, w) => s + (w.free ? 0 : Math.floor((w.sec / 60) * EXP_PER_MIN)), 0);
  return ex + u.attend.days.length * EXP_ACTIONS.attend.exp + u.meals.length * EXP_ACTIONS.meal.exp + u.diary.length * EXP_ACTIONS.diary.exp;
}

function seedDemoExtra(u) {
  normalizeExtra(u);
  const today = dayKey(), t = now();
  u.demoV = DEMO_VERSION;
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
  // 뽑기 기록 (가진 스킨·배경과 맞춰요)
  u.gachaLog = [
    ['standard', 'gray', false], ['standard', 'white', false], ['standard', 'gray', true], ['standard', 'beach', false],
    ['limited', 'calico', false], ['limited', 'black', false], ['limited', 'white', true], ['limited', 'gray', true],
  ].map(([type, id, dup], i) => {
    const it = anyItem(id);
    return { t: t - (8 - i) * 3600000 * 7, type, id, dup, refund: dup ? (type === 'limited' ? RANKS[it.rank].refund : RANKS[it.rank].shard) : 0, pityHit: false };
  });
  u.skins = ['basic', 'gray', 'white', 'calico', 'black'];
  // 리그: 지난 두 주 기록이 있고, 하드 리그는 실버로 올라간 상태
  const w0 = weekKey();
  u.league = { week: w0, tier: { hard: 1, normal: 1 }, result: null, history: [
    { week: addDays(w0, -7), items: [{ kind: 'hard', tier: 0, rank: 2, move: 1, reward: { coins: 250 }, score: 1180 }, { kind: 'normal', tier: 1, rank: 7, move: 0, reward: { coins: 120 }, score: 62 }] },
    { week: addDays(w0, -14), items: [{ kind: 'hard', tier: 0, rank: 9, move: 0, reward: { coins: 40 }, score: 420 }, { kind: 'normal', tier: 0, rank: 3, move: 1, reward: { coins: 250 }, score: 88 }] },
  ] };
  // 친구 (33~44번 미리 보기): 봇 친구 4명, 이번 주 친구 퀘스트 짝, 진행 중인 대결, 지난 대결 1번
  u.friends.list = ['bori', 'kong', 'mochi', 'haru'];
  u.friends.list.forEach((id, i) => { u.friends.since[id] = t - (20 - i * 4) * DAY_MS; });
  u.friends.quest = { week: w0, with: 'kong', claimed: false };
  u.friends.duel = { with: 'bori', kind: 'hard', start: t - 3 * DAY_MS, end: t + 4 * DAY_MS };
  u.friends.duelLog = [{ with: 'mochi', kind: 'normal', start: t - 12 * DAY_MS, end: t - 5 * DAY_MS, me: 84, them: 71, outcome: 'win', reward: FRIEND.duel.win }];
  u.friends.guestDex = { mochi: t - 2 * DAY_MS };
  seedDemoStage(u); // 45번 스테이지: 실내 1-2까지, 꿈의 탑 3층, 몬스터 4종 (stage.js)
  seedDemoRivals(u); // 46~49번: 받은·보낸 도전장, 지난 도전장 2개, 추월 배지 1개 (rivals.js)
  seedDemoRaids(u);  // 24·50번: 봇 친구 파티 + 봇 그룹, 지난주 결과 (raids.js)
  // 55번 휴식일: 오늘 요일 + 사흘 뒤 요일로 정해 둬서 체험 계정에서 바로 낮잠·휴식 퀘스트를 볼 수 있어요
  const wd0 = new Date(t).getDay();
  u.rest.plan = [{ from: addDays(weekKey(), -28), wd: [wd0, (wd0 + 3) % 7] }];
  u.rest.prompted = true;
  u.exp = backfillExp(u) + 2600; // 체험 계정은 레벨 6쯤에서 시작해요
  u.lvRewarded = levelInfo(u.exp).level;
  // 59·60·52번: 친밀도 '친구'(420점), 포만감 60, 사료 2·간식 1개 (지금부터 계산해요)
  Object.assign(u.care, { full: 60, bond: 420, at: t, shown: bondStageOf(420), food: { feed: 2, snack: 1 } });
  seedDemoDecor(u); // 71번: 방에 공·메달·레이드 소품, 보관함에 메달 1개·화분(새 물건) (decor.js)
}

/* ---------------------------------------------------------
   F3. 재화
   --------------------------------------------------------- */
/* 코인 그림: 발바닥 무늬 동전 (UI 개선 2단계 Q5, 2026-12-12). 글자 '냥' 대신 써요. 나중에 이미지로 바꿀 수 있어요 */
const PAW_SVG = '<svg class="paw" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="6.6" cy="9.6" rx="2.1" ry="2.7" transform="rotate(-18 6.6 9.6)"/><ellipse cx="10.4" cy="6.4" rx="2.1" ry="2.7"/><ellipse cx="14.6" cy="6.4" rx="2.1" ry="2.7"/><ellipse cx="18.2" cy="9.6" rx="2.1" ry="2.7" transform="rotate(18 18.2 9.6)"/><path d="M12.4 11.6c-3.1 0-5.6 3.3-5.6 5.5 0 1.6 1.3 2.4 2.7 2.4 1.3 0 1.9-.7 2.9-.7s1.6.7 2.9.7c1.4 0 2.7-.8 2.7-2.4 0-2.2-2.5-5.5-5.6-5.5z"/></svg>';
function curIcon(k) { return `<span class="cur-icon cur-${k}" aria-hidden="true">${k === 'coins' ? PAW_SVG : CURRENCY[k].icon}</span>`; }
function priceTag(k, n) { return `<span class="price-tag">${curIcon(k)}<span class="num">${fmtInt(n)}</span></span>`; }
/* 상단 재화 칩: 하나씩 누르면 그 재화가 무엇인지, 어디서 얻고 어디에 쓰는지 알려줘요 (UI 개선 7-4, 2026-12-12) */
/** 처음 7일 동안(또는 Lv 3까지)은 재화 칩 아래에 이름을 같이 보여줘요 (UI 개선 7-4) */
const walletNamed = u => now() - (u.createdAt || 0) < 7 * DAY_MS || levelInfo(u.exp || 0).level <= 3;
function wallet(u) {
  const named = walletNamed(u);
  return `<div class="wallet${named ? ' named' : ''}" role="group" aria-label="보유 재화">${['coins', 'blankets', 'shards']
    .map(k => `<button type="button" class="w-chip" data-action="cur-info" data-k="${k}" aria-label="${CURRENCY[k].name} ${fmtInt(u[k])}${CURRENCY[k].unit === '코인' ? '' : CURRENCY[k].unit}, 설명 보기">${curIcon(k)}<span class="w-txt"><span class="num">${fmtInt(u[k])}</span>${named ? `<span class="w-name">${CURRENCY[k].name}</span>` : ''}</span></button>`).join('')}</div>`;
}
/** 재화 설명 창의 '가기' 버튼: 코인 → 냥냥 스토어, 구름담요 → 구름담요 상점, 꿈조각 → 교환소(잠겨 있으면 꿈 뽑기) */
function curInfoGo(u, k) {
  if (k === 'coins') return { key: 'shopTab', tab: 'coin', to: 'shop', label: '냥냥 스토어 가기' };
  if (k === 'blankets') return { key: 'shopTab', tab: 'blanket', to: 'shop', label: '구름담요 상점 가기' };
  return isOpen(u, 'exchange') ? { key: 'dreamTab', tab: 'exchange', to: 'dream', label: '교환소 가기' }
    : { key: 'dreamTab', tab: 'gacha', to: 'dream', label: '꿈 뽑기 가기' };
}
function curInfoHTML(u, k) {
  const c = CURRENCY[k], info = CURRENCY_INFO[k], go = curInfoGo(u, k);
  const list = (title, items) => `<div class="ci-col"><b>${title}</b><ul>${items.map(x => `<li>${x}</li>`).join('')}</ul></div>`;
  const locked = k === 'shards' && !isOpen(u, 'exchange') ? `<p class="small muted ci-lock">🔒 교환소는 ${lockText('exchange')}. 그때까지 꿈조각은 모아 둬요.</p>` : '';
  return `<div class="modal-art ci-art">${curIcon(k)}</div>
    <h3>${c.name}</h3>
    <p class="ci-have">지금 <b class="num">${fmtInt(u[k])}</b>${c.unit === '코인' ? '코인' : c.unit} 있어요</p>
    <p class="ci-desc">${info.desc}</p>
    <div class="ci-grid">${list('얻는 곳', info.earn)}${list('쓰는 곳', info.spend)}</div>
    ${locked}
    <div class="modal-actions two">
      <button class="btn btn-ghost" data-action="close-modal">닫기</button>
      <button class="btn btn-primary" data-action="set-tab-nav" data-key="${go.key}" data-tab="${go.tab}" data-to="${go.to}">${go.label}</button>
    </div>`;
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
  if (u.ads.day !== d) { u.ads.day = d; u.ads.n = 0; pruneRest(u); }
  if (isOpen(u, 'league')) syncLeague(u); // 리그가 열리기 전에는 주간 정산을 하지 않아요
  syncFriends(u);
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
/* ---------- 코인 수급 모델 (2026-12-12): 한정 코인 가격을 기준 유저의 3주 수입에 맞춰요 ---------- */
/** 기준 유저(COIN_REF)가 days 일 동안 버는 코인. pass: 시즌 패스(운동 코인 ×1.2 + 꿈의 탑 패스 코인) */
function coinIncomeModel(days = BANNER_DAYS, pass = true, ref = COIN_REF) {
  const w = days / 7, items = [];
  const add = (name, perDay) => items.push({ name, coins: Math.round(perDay * days) });
  const sum = (list, f) => list.reduce((a, x) => a + (f(x) || 0), 0);
  add('운동 (1kcal = 1코인)', ref.exMin * ref.kcalPerMin * (pass ? SEASON_PASS.coinMult : 1));
  add('일일 퀘스트', sum(DAILY_QUESTS, q => q.reward.coins) + DAILY_APP_QUESTS[0].reward.coins);
  add('주간 퀘스트', sum(WEEKLY_QUESTS, q => q.reward.coins) / 7);
  add('광고', AD_REWARD.perDay * AD_REWARD.coins);
  add('출석', (ATTEND.daily.coins * 30 + sum(ATTEND.monthly, m => m.reward.coins) + sum(ATTEND.streak, m => m.reward.coins)) / 30);
  add('오늘의 스테이지', STAGE_REWARD.daily.coins * ref.dailyStages);
  add('고양이 산책', WALK_OPTIONS.find(o => o.min === ref.walkMin).coins);
  add('레벨 보상', ref.levelCoinsPerDay);
  add('주간 리그 (2개)', (Object.keys(LEAGUE_KINDS).length * ref.leagueCoins) / 7);
  add('친구', ref.cheersPerDay * FRIEND.recvCoins + (FRIEND.quest.reward.coins + ref.duelCoins) / 7);
  const base = items.reduce((a, x) => a + x.coins, 0);
  const perBanner = LIMITED_COIN_PRICE.legend + LIMITED_COIN_PRICE.epic;
  const tower = Math.round(pass ? TOWER.passShare * perBanner * (days / BANNER_DAYS) : (TOWER.floorCoins * TOWER.maxFloor * days) / 61);
  items.push({ name: pass ? '꿈의 탑 (패스 포함)' : '꿈의 탑 (무료)', coins: tower });
  return { items, base, tower, total: base + tower, limited: Math.round(perBanner * (days / BANNER_DAYS)) };
}
/** 교환소 꿈조각 가격: 한정은 LIMITED_SHARD_PRICE, 상시는 등급 가격 */
const shardPriceOf = x => (x.limited && LIMITED_SHARD_PRICE[x.rank]) || RANKS[x.rank].shardPrice;
/** 상시 스킨을 다 모은 뒤 상시 뽑기 1회에 나오는 꿈조각 평균 (모두 중복이라고 보고) */
const shardsPerStdPull = () => Object.entries(GACHA.standard.rates).reduce((a, [rank, pct]) => a + (pct / 100) * RANKS[rank].shard, 0);
/** 3주 한정(전설 + 에픽) 가격 목표: 가격 = (1 − 남는 비율) × (탑 빼고 번 코인 + 탑 패스 코인 0.8 × 가격) */
function limitedPriceTarget(ref = COIN_REF) {
  const keep = 1 - ref.leftover;
  return (keep * coinIncomeModel(BANNER_DAYS, true, ref).base) / (1 - keep * TOWER.passShare);
}

/* 등급 능력치는 경험치에도 코인과 같은 %로 붙어요 [확정]. 시즌 패스는 코인에만 붙어요. */
function expMultiplier(u) {
  const sk = equippedSkin(u);
  return sk.rank ? { mult: 1 + RANKS[sk.rank].bonus, parts: [`${sk.name} +${Math.round(RANKS[sk.rank].bonus * 100)}%`] } : { mult: 1, parts: [] };
}
const workoutExp = (u, sec) => Math.floor((sec / 60) * EXP_PER_MIN * expMultiplier(u).mult);

/* ---------------------------------------------------------
   F4-1. 경험치 · 레벨 · 칭호
   --------------------------------------------------------- */
function levelInfo(exp) {
  let level = 1, cur = Math.max(0, Math.floor(exp || 0));
  while (cur >= expToNext(level)) { cur -= expToNext(level); level++; }
  const title = TITLES.filter(t => t.lv <= level).pop();
  return { level, cur, need: expToNext(level), title, next: TITLES.find(t => t.lv > level) };
}
/** 경험치를 주고, 레벨이 오르면 보상을 줘요. 오른 레벨은 state.levelUps 에 쌓였다가 축하 창으로 보여줘요. */
function gainExp(u, n) {
  n = Math.floor(n);
  if (!(n > 0)) return { exp: 0, ups: [] };
  u.exp += n;
  const lv = levelInfo(u.exp).level, ups = [];
  while (u.lvRewarded < lv) {
    u.lvRewarded++;
    const reward = LEVEL_REWARD(u.lvRewarded);
    grant(u, reward);
    ups.push({ level: u.lvRewarded, reward, title: TITLES.find(t => t.lv === u.lvRewarded) || null });
  }
  if (ups.length && typeof state !== 'undefined') state.levelUps.push(...ups);
  return { exp: n, ups };
}
/** 앱 행동 경험치. 하루 한도(EXP_ACTIONS.perDay)를 넘으면 주지 않아요. */
function actionExp(u, kind) {
  // ④-1: 서버 계정의 물·식단·일기는 서버에 올리고 경험치는 서버가 줘요 (economy.js)
  const sx = typeof econActionExp === 'function' ? econActionExp(u, kind) : null;
  if (sx) return sx;
  const a = EXP_ACTIONS[kind], d = dayKey();
  if (a.perDay) {
    if (u.expDay.day !== d) u.expDay = { day: d };
    if ((u.expDay[kind] || 0) >= a.perDay) return { exp: 0, ups: [] };
    u.expDay[kind] = (u.expDay[kind] || 0) + 1;
  }
  return gainExp(u, a.exp);
}
const expNote = r => (r && r.exp ? ` · 경험치 +${r.exp}` : '');
function levelChip(u) {
  const L = levelInfo(u.exp);
  return `<button class="lv-chip" data-nav="me" aria-label="레벨 ${L.level}, ${L.title.name}, 경험치 ${L.cur} / ${L.need}. 내 정보로 가기">
    <span class="lv-badge" aria-hidden="true">${L.title.badge}</span>
    <span class="lv-main"><span class="lv-top"><b class="num">Lv.${L.level}</b><span class="lv-title">${L.title.name}</span><span class="lv-num num">${fmtInt(L.cur)} / ${fmtInt(L.need)}</span></span>
    <span class="lv-bar" aria-hidden="true"><i style="width:${(L.cur / L.need) * 100}%"></i></span></span>
  </button>`;
}
/* 레벨 업 축하 창: 다른 창이 열려 있으면 그 창을 닫은 뒤에 보여줘요 */
function showLevelUps() {
  if (!state.levelUps.length || document.getElementById('modal-root').childElementCount) return;
  const ups = state.levelUps.splice(0);
  const last = ups[ups.length - 1], L = levelInfo(me().exp);
  const titles = ups.filter(x => x.title);
  const opened = me().guide && !me().guide.all ? unlocksBetween(ups[0].level - 1, last.level) : []; // 이번에 열린 기능
  const fx = typeof PFX !== 'undefined' && PFX.ready && !PFX.reduced(); // 도트 연출: 빛 기둥 + 기쁨 헬냥이 + LV UP 글자
  confetti(60);
  Sound.play(fx ? 'lvup' : 'legend');
  openModal(`${fx ? PFX.lvupHead(ups[0].level - 1, last.level) : `<div class="modal-art lv-pop">${L.title.badge}</div>`}
    <h3${fx ? ' class="sr-only"' : ''}>레벨 업! Lv.${last.level}</h3>
    ${titles.length ? `<p>새 칭호 <b>${titles[titles.length - 1].title.badge} ${titles[titles.length - 1].title.name}</b>을(를) 얻었어요!</p>` : '<p>꾸준히 움직인 만큼 헬냥이도 자랐다냥!</p>'}
    <ul class="got-list${fx ? ' pfx-drop' : ''}">${ups.map((x, i) => `<li style="--d:${i}">Lv.${x.level} 보상: ${rewardText(x.reward)}${x.level % DECOR.slotEveryLv === 0 ? ' · 🪑 냥이 방 +1칸' : ''}</li>`).join('')}</ul>
    ${opened.length ? `<div class="unlock-list"><p><b>🔓 새 기능이 열렸다냥!</b></p>${opened.map(x => `<button class="btn btn-secondary btn-sm" data-action="guide-goto" data-view="${x.view}">${x.emoji} ${x.name} 보러 가기</button>`).join('')}</div>` : ''}
    <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">좋아요</button></div>`);
  if (fx) PFX.lvupPlay(ups[0].level - 1, last.level);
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
  u.gachaLog.push({ t: now(), type, id: item.id, dup, refund, pityHit });
  if (u.gachaLog.length > 300) u.gachaLog.splice(0, u.gachaLog.length - 300);
  return { item, dup, refund, cur: g.dup, pityHit };
}

/* ---------------------------------------------------------
   F8. 기록 통계 · 퀘스트
   --------------------------------------------------------- */
function statsIn(u, [from, to]) {
  const inR = t => t >= from && t < to;
  const ws = u.workouts.filter(w => inR(w.t) && !w.free); // free = 보상 없이 한 운동 (퀘스트·리그에 안 들어가요)
  let water = 0;
  Object.entries(u.water).forEach(([k, n]) => { if (inR(parseDay(k))) water += n; });
  const meals = u.meals.filter(m => inR(m.t)).length;
  const diary = u.diary.filter(d => inR(d.t)).length;
  return {
    exMin: ws.reduce((s, w) => s + w.sec, 0) / 60,
    kcal: ws.reduce((s, w) => s + w.kcal, 0),
    exDays: new Set(ws.map(w => dayKey(w.t))).size,
    exInMin: ws.filter(w => EX_PLACE[w.type] === 'in').reduce((s, w) => s + w.sec, 0) / 60,   // 61번 날씨 퀘스트
    exOutMin: ws.filter(w => EX_PLACE[w.type] === 'out').reduce((s, w) => s + w.sec, 0) / 60,
    meals, diary, water, appActions: meals + diary + water,
  };
}
const todayStats = u => statsIn(u, rangeOfDay(dayKey()));
function dailyQuests(u) {
  if (u && restToday(u)) return restQuests(); // 55번: 휴식일에는 가벼운 휴식 퀘스트
  const idx = Math.abs(daysBetween('2026-01-01', dayKey())) % DAILY_APP_QUESTS.length;
  return [...DAILY_QUESTS, weatherQuestFor(u, DAILY_APP_QUESTS[idx])]; // 61번: 날씨에 따라 이 자리가 날씨 퀘스트로 바뀌어요
}
function questRows(u) {
  syncDay(u);
  // ④-1: 서버 계정은 서버가 센 숫자로 보여줘요(받을 때도 서버가 확인해요) (economy.js)
  const sv = typeof econStats === 'function' ? econStats(u) : null;
  const ds = sv ? sv.day : todayStats(u), ws = sv ? sv.week : statsIn(u, rangeOfWeek(weekKey()));
  ds.stretch = restStretched(u) ? 1 : 0; // 휴식 퀘스트 '스트레칭'은 스스로 체크해요
  const row = (q, s, done) => ({ ...q, cur: Math.min(q.goal, Math.floor(s[q.metric])), ok: s[q.metric] >= q.goal, done: done.includes(q.id) });
  return {
    daily: dailyQuests(u).map(q => row(q, ds, u.quests.done)),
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
  // 빠뜨린 날 중 휴식일(55번)은 그냥 넘어가고, 나머지는 보호권으로 막아요
  const missed = gap > 1 ? Array.from({ length: gap - 1 }, (_, i) => addDays(a.last, i + 1)) : [];
  const rested = missed.filter(k => isRestDay(u, k)), bare = missed.filter(k => !isRestDay(u, k));
  if (gap === 1) a.streak++;
  else if (gap > 1 && a.streak > 0 && u.shields >= bare.length) {
    u.shields -= bare.length;
    a.shielded.push(...bare);
    (a.rested = a.rested || []).push(...rested);
    a.streak++;
    if (rested.length) notes.push(`💤 휴식일 ${rested.length}일은 쉬어도 연속 출석이 이어졌어요`);
    if (bare.length) notes.push(`${SHIELD.emoji} 보호권 ${bare.length}개로 연속 출석을 지켰어요`);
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
/** 서버 계정(④-2): 서버가 정한 산책 결과(기념품·코인)를 이 기기 기록에 적어요.
 *  이야기는 서버에 없어서 날짜·장소·기념품으로 골라요(받을 때 창과 다시 받은 일지가 같게) */
function walkEntryFromServer(x) {
  const t = Date.parse(x.t) || now();
  const story = WALK_STORIES[hashStr(`${dayKey(t)}|${x.place}|${x.souvenir}`) % WALK_STORIES.length].replace('{place}', x.place || '');
  return { t, min: Number(x.min) || 0, place: x.place || '', story, souvenir: x.souvenir, coins: Number(x.coins) || 0 };
}
/** 산책 이야기 창 (체험 계정은 finishWalk 결과, 서버 계정은 economy.js 가 서버 결과로 불러요) */
function walkResultModal(w) {
  const sv = SOUVENIRS.find(s => s.id === w.souvenir) || SOUVENIRS[0];
  Sound.play(sv.rank === 'legend' ? 'legend' : 'coin');
  if (RANK_ORDER.indexOf(sv.rank) >= 2) confetti(50);
  openModal(`<div class="modal-art">${sv.emoji}</div>
      <h3>${esc(w.place)} 산책 이야기</h3>
      <p class="story">“${esc(w.story)}”</p>
      <p>기념품 <b>${sv.name}</b> ${rankBadge(sv.rank)}<br>코인 +${w.coins}</p>
      <div class="modal-actions two"><button class="btn btn-ghost" data-action="close-modal">확인</button><button class="btn btn-primary" data-action="modal-nav" data-to="dex">도감 보기</button></div>`);
  if (typeof PFX !== 'undefined') PFX.pop('#modal-root .modal-art', sv.rank, w.coins); // 도트: 기념품 등급 별 + 코인이 지갑으로
}

/* ---------------------------------------------------------
   F11. 손님 (방 물건에 따라 날마다 다른 손님)
   --------------------------------------------------------- */
/** 오늘 돌려보낸 손님인지 (QA 2026-12-12: 놀러 온 손님을 돌려보내고 싶다). k = 'guest'(방 손님) | 'friend'(친구 고양이 손님)
    u.sentHome = { day: 'YYYY-MM-DD', guest: true, friend: true } — 날짜가 바뀌면 다시 놀러 와요 */
const sentHome = (u, k) => !!(u && u.sentHome && u.sentHome.day === dayKey() && u.sentHome[k]);
function sendHome(u, k) {
  if (!u.sentHome || u.sentHome.day !== dayKey()) u.sentHome = { day: dayKey() };
  u.sentHome[k] = true;
}
function guestToday(u) {
  if (sentHome(u, 'guest')) return null;
  const d = dayKey();
  const ok = GUESTS.filter(g => g.needs.every(id => placedHas(u, id))); // 71번: 방에 놓인 물건만 봐요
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
  if (n('snack') >= 2 && n('snack') > n('healthy')) {
    // 6번 식단 → 체형: 간식을 많이 먹은 날은 배가 잠깐 볼록해지고, 운동하면 다시 들어가요
    if (todayStats(u).exMin >= SNACK_WALKOFF_MIN) return { emoji: '😌', name: '개운', msg: '간식 먹은 만큼 움직였더니 배가 쏙 들어갔다냥!', happy: true };
    return { emoji: '😵', name: '배빵빵', msg: `간식을 많이 먹었다냥… 배가 볼록하다냥. ${SNACK_WALKOFF_MIN}분만 같이 움직이자냥!`, sweat: true, full: true };
  }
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
/* 사진은 fileToThumb 가 만든 data:image 주소만 화면에 넣어요.
   백업 파일에 다른 글자(예: x" onerror="…)를 넣어 HTML 을 끼워 넣는 것을 막아요 (2026-12-12 보안 점검) */
const PHOTO_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const safePhoto = src => (typeof src === 'string' && PHOTO_RE.test(src) ? src : '');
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
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(c.destination);
    o.start(at); o.stop(at + dur + 0.05);
  },
  /* 효과음 스타일 (2026-12-16 사용자 확정, 시험 페이지 web/tests/sound.html):
     평소는 8비트 칩튠(사각파, 짧고 또렷), 전설·레벨업·문 열림만 맑은 오르골(사인파+한 옥타브 위 배음, 긴 여운).
     w=파형 gap=음 간격(초) dur=음 길이 vol=기본 볼륨 over=배음 배수 overV=배음 볼륨 비율 */
  STYLE: {
    chip: { w: 'square', gap: 0.07, dur: 0.11, vol: 0.09 },
    box: { w: 'sine', gap: 0.1, dur: 0.45, vol: 0.22, over: 2, overV: 0.35 },
  },
  /* 소리 표: n=음(Hz), s=스타일(없으면 chip), v=볼륨 배수(등급 따라 점점 크게: 노멀 0.8 < 레어 0.9 < 에픽 1 < 전설 1.3, 자주 나는 뒤집기·코인 0.6).
     전체 크기는 설정의 효과음 슬라이더 하나가 함께 줄여요. */
  SFX: {
    coin: { n: [988, 1319] }, stamp: { n: [392, 523, 784] }, pull: { n: [523, 659, 784] },
    legend: { n: [523, 659, 784, 1047, 1319, 1568], s: 'box', v: 1.3 },
    ok: { n: [660, 880], v: 0.8 }, water: { n: [880, 660, 520] }, tick: { n: [1200] },
    // 도트 연출(연출_기획.md): 문 열림·카드 뒤집기·등급·전설 컷인·지갑 코인·레벨업
    door: { n: [262, 330, 392, 523], s: 'box' }, flip: { n: [1047], v: 0.6 },
    'rank-rare': { n: [659, 988], v: 0.9 }, 'rank-epic': { n: [587, 880, 1175] },
    'legend-cut': { n: [392, 523, 659, 784, 1047, 1319, 1568, 2093], s: 'box', v: 1.3 },
    'coin-fly': { n: [1568, 2093], v: 0.6 }, lvup: { n: [523, 659, 784, 1047, 784, 1047], s: 'box' },
  },
  play(kind) {
    const u = me();
    const v = u ? u.settings.sfx : 0.5;
    if (!v || !this.ensure()) return;
    const sd = this.SFX[kind] || { n: [660] }, st = this.STYLE[sd.s || 'chip'], t0 = this.ctx.currentTime;
    sd.n.forEach((f, i) => {
      const at = t0 + i * st.gap, vol = st.vol * (sd.v || 1) * v;
      this.tone(f, at, st.dur, vol, st.w);
      if (st.over) this.tone(f * st.over, at, st.dur * 0.6, vol * st.overV, 'sine');
    });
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

/* 운동 알림: 앱이 열려 있을 때 정한 시각에 알려줘요.
   설치한 앱(PWA)에서는 서비스 워커가 앱이 닫혀 있을 때도 가끔 깨어나 알려줄 수 있어요 (F26). */
async function checkReminder() {
  const u = me();
  if (!u) return;
  syncReminder(u);
  if (!u.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const d = new Date(now()), hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (hm >= u.settings.notifyAt && u.settings.notified !== dayKey() && todayStats(u).exMin < 1) {
    u.settings.notified = dayKey();
    saveDB();
    if (await swNotifiedToday()) return; // 앱이 닫혀 있을 때 이미 알렸어요
    syncReminder(u);
    showNotice('운동할 시간이다냥! 헬냥이가 기다리고 있어요 🐾');
  }
}

/* ---------------------------------------------------------
   F14. 로딩창 (21번, 2026-12-13 3D 리메이크): 2D 헬냥이가 로딩 막대 위를 걷다가 점점 3D 헬냥이로 바뀌어요
   - 처음엔 2D 걷기 그림(ex-walk-sheet)이 막대 앞쪽을 따라 걸어요. 그동안 intro3d.js가 3D 모델을 불러요.
   - 3D가 준비되면 막대 28% 지점부터: 반짝 → 2D 그림이 같은 자리의 '납작한 종이 3D 고양이'로 바뀌고 →
     걸으면서 두께가 생기고 빛을 받기 시작해 → 몸을 돌려 입체가 보여요(막대 68%쯤 끝). 도착하면 앞을 보고 기뻐해요.
   - 3D를 못 쓰면(설정 끔·움직임 줄이기·WebGL2 없음·불러오기 실패·3.5초 넘게 걸림) 2D 그림 그대로 끝까지 걸어요.
   - 로딩창이 떠 있는 동안(loadState.busy)은 홈 3D 방을 켜지 않아요. 닫히면 다시 그려서 홈 3D·시작화면 3D를 켜요.
   --------------------------------------------------------- */
const loadState = { total: 0, done: 0, busy: true };
function runLoader() {
  const el = document.getElementById('loader');
  if (!el) { loadState.busy = false; return; }
  const stage = el.querySelector('.loader-stage'), box3d = el.querySelector('.loader-3d'), sprite = el.querySelector('.loader-sprite');
  const fill = el.querySelector('.loader-bar i'), msg = el.querySelector('p');
  const use3d = typeof view3dOn === 'function' && view3dOn(null);
  const FRAME = 112, CAT = FRAME * 0.94;                     // 걷기 그림 한 칸(정사각형)과 그 안의 고양이 키
  const geo = () => { const w = stage.clientWidth, h = stage.clientHeight; return { w, h, foot: h - 3, x0: FRAME * 0.5, x1: w - FRAME * 0.5 }; };
  const SLOW = /[?&]slowloader\b/.test(location.search) ? 5 : 1;       // 확인용: 주소에 ?slowloader 를 붙이면 5배 느리게
  const DUR = (use3d ? 2400 : 1600) * SLOW, HOLD = 0.3, WAIT3D = 3500 * SLOW;
  let p = 0, last = performance.now(), t0 = last, finished = false, ready3d = false, no3d = !use3d, intro = null;
  let morphFrom = null, endAt = 0, lastX = 0;
  const finish = () => {
    if (finished) return;
    finished = true;
    el.classList.add('done');
    // 흐려지는 동안은 3D 고양이도 같이 보이게 두고, 다 사라진 뒤에 캔버스를 시작화면으로 옮겨요
    setTimeout(() => {
      loadState.busy = false;
      if (intro) intro.unmount();
      el.remove();
      try { render(); } catch (e) { console.error(e); }   // 로딩창 뒤 화면: 홈 3D 방·시작화면 3D를 이제 켜요
    }, 450);
  };
  if (!use3d && typeof PFX !== 'undefined') PFX.loader2d(sprite, el.querySelector('.loader-bar')); // 2D면 도트 고양이·도트 막대
  if (use3d) {
    loadIntro3d().then(m => {
      intro = m;
      return m.mount(box3d, 'walk', { cat: () => CAT, foot: (w, h) => h - 3 });
    }).then(ok => { if (ok && !finished) ready3d = true; }).catch(e => { no3d = true; console.info('로딩창 3D를 쓰지 않아요:', e && e.message); });
  }
  const spark = (x, y) => {
    for (let i = 0; i < 7; i++) {
      const s = document.createElement('i');
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.5, r = 36 + Math.random() * 22;
      s.className = 'loader-spark'; s.textContent = '✦';
      s.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r}px;animation-delay:${i * 30}ms`;
      stage.appendChild(s);
      setTimeout(() => s.remove(), 1100);
    }
  };
  const step = t => {
    if (finished) return;
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    const G = geo();
    const loaded = loadState.total ? loadState.done / loadState.total : 1;
    if (!no3d && !ready3d && t - t0 > WAIT3D) no3d = true;           // 너무 오래 걸리면 2D로 끝까지
    const cap = no3d || ready3d ? 1 : HOLD;                            // 3D를 기다리는 동안은 막대 30%에서 제자리걸음
    p = Math.min(cap, loaded, p + (dt * 1000) / DUR);
    const x = G.x0 + p * (G.x1 - G.x0), v = dt ? Math.abs(x - lastX) / dt : 0;
    lastX = x;
    if (ready3d && morphFrom == null && p >= 0.28) {
      if (p > 0.6) no3d = true;                                         // 거의 다 와서 준비됐으면 변신은 건너뛰어요
      else { morphFrom = p; spark(x, G.foot - CAT * 0.55); if (msg) msg.textContent = '헬냥이가 3D로 변신 중… ✨'; }
    }
    const m = morphFrom == null || no3d ? 0 : Math.min(1, (p - morphFrom) / 0.4);
    // 2D 그림: 막대 앞을 따라 걷고, 변신이 시작되면 스르륵 사라져요
    sprite.style.transform = `translate(${(x - FRAME / 2).toFixed(1)}px, ${(G.foot - FRAME * 0.97).toFixed(1)}px)`;
    sprite.style.opacity = morphFrom == null || no3d ? 1 : Math.max(0, 1 - m / 0.3).toFixed(3);
    sprite.classList.toggle('hold', v < 5 && p < 1);
    box3d.style.opacity = morphFrom == null || no3d ? 0 : 1;
    fill.style.width = (p * 100).toFixed(1) + '%';
    const arrived = p >= 1;
    if (intro && ready3d && !no3d) intro.walk({ x, m, v, end: arrived });
    if (arrived) {
      if (!endAt) { endAt = t; if (msg && m >= 1) msg.textContent = '준비 완료다냥!'; }
      if (t - endAt > (m >= 1 ? 650 : 200) * SLOW) { finish(); return; }     // 3D면 앞을 보고 기뻐하는 걸 잠깐 보여 줘요
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(finish, 8000 * SLOW); // 어떤 경우에도 8초 뒤에는 닫아요
}

/* ---------------------------------------------------------
   F15. 화면 공통 조각
   --------------------------------------------------------- */
function appBar(u) {
  return `<div class="appbar">
    <div class="appbar-left">
      <button class="me-btn" data-nav="me" aria-label="내 정보">${catAvatar(progressOf(u).stage)}</button>
      ${lvChip(u)}
      ${fsButton()}
    </div>
    ${wallet(u)}
  </div>`;
}
/** 상단 바 레벨·경험치 (UI 개선 2026-12-16, 포켓캠프 HUD: 위 왼쪽 레벨, 오른쪽 재화. 스크롤해도 위에 붙어 있어요) */
function lvChip(u) {
  const L = levelInfo(u.exp);
  return `<button type="button" class="lv-chip" data-nav="me" aria-label="레벨 ${L.level}, ${L.title.name}, 경험치 ${L.cur} / ${L.need}. 내 정보로 가기"><b class="num" aria-hidden="true">Lv.${L.level}</b><span class="lv-bar" aria-hidden="true"><i style="width:${Math.min(100, (L.cur / L.need) * 100)}%"></i></span></button>`;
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
/** 프로토타입 안내 한 줄. dev=true 인 개발 메모(임시값·코드 위치)는 설정 › 테스트 도구에서 켰을 때만 보여요 */
const protoNote = (text, dev = false) => (dev && !db.devNotes ? '' : `<p class="proto-note${dev ? ' dev' : ''}">🧪 ${text}</p>`);

/* 냥이 방 (9번 방꾸미기 + 1번 배경 + 25번 손님 + 22번 산책 + 71번 보관함: 방에 놓인 치장만 보여요) */
function roomHTML(u, p, pop, bubble = '') {
  syncDecor(u);
  const dm = decorMap(u);
  const owned = placedOf(u).map(x => dm[x.k]).filter(Boolean);
  const guest = guestToday(u);
  const fguest = friendGuestToday(u); // 42번: 친구 고양이 손님
  const bg = bgById(currentBgId(u));
  const ws = walkState(u);
  const label = `냥이 방(${bg.name}): ${ws === 'out' ? '헬냥이는 산책 중' : STAGES[p.stage].name + ' 고양이' + ((u.rest ? restToday(u) : u.napping) ? ', 낮잠 중' : '')}${owned.length ? ', ' + owned.map(i => i.name).join(', ') : ''}${guest ? ', 손님 ' + guest.name : ''}${fguest ? `, ${fguest.nick}네 ${fguest.cat}` : ''}`;
  const editing = !!state.roomEdit && careable(u); // 71번: 내 방에서만 꾸며요 (친구 방 X)
  const mood = moodOf(u);
  const nap = u.rest ? restToday(u) : !!u.napping; // 55번 휴식일: 하루 종일 낮잠 (봇 친구 방은 napping)
  const mine = careable(u) && !editing; // 59·70번: 내 방에서는 고양이를 누르면 돌봄 버튼이 펼쳐져요
  const catInner = `${catArt(p.stage, { skin: equippedSkin(u), full: mood && mood.full })}${nap ? '<span class="nap-z" aria-hidden="true">💤</span>' : ''}${mine ? careFxHTML() : ''}`;
  const catCls = `cat-slot${pop ? ' pop' : ''}${nap ? ' napping' : ''}${equippedSkin(u).id === 'basic' ? blendCls(ASSETS.cat[p.stage]) : ''}`;
  // 3D 최소판: 3D 칸(.r3d)이 있으면 cat3d가 캔버스를 붙여요. 준비되면(is3d) 2D 방·고양이·물건 그림은 숨기고
  // 고양이 버튼은 3D 고양이를 따라다니는 투명 버튼으로 남아요(키보드·화면 읽기·안내서 그대로).
  // 꾸미기도 3D 그대로: 방 물건마다 3D 물건 위에 투명 손잡이(끌기·화살표·Delete·✕)가 따라다녀요(decorRoomHTML, decor.js D7)
  const use3d = typeof view3dOn === 'function' && view3dOn(u) && state.view === 'home';
  const is3d = use3d && typeof cat3dReady === 'function' && cat3dReady();
  const r = is3d && state.cat3dRect;
  const catPos = r ? ` style="left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%"` : '';
  const cat = ws === 'out'
    ? `<div class="away-sign"><span aria-hidden="true">🐾</span><b>산책 중</b><span class="num" data-live="walk">${fmtLeft(walkEnd(u) - now())}</span></div>`
    : mine
      ? `<button type="button" class="${catCls}${careCatCls(u)}"${catPos} data-action="care-toggle" aria-expanded="${!!state.careOpen}" aria-label="헬냥이 돌보기: 밥·사료·간식·쓰다듬기·놀아주기">${catInner}</button>`
      : `<div class="${catCls}"${catPos}>${catInner}</div>`;
  const wxLabel = careable(u) ? weatherLabel() : '';
  return `<div class="room bg-${bg.id}${editing ? ' editing' : ''}${is3d ? ' is3d' : ''}${careable(u) ? weatherRoomCls() : ''}" ${editing ? 'role="group" aria-label="냥이 방 꾸미기: 물건을 끌어서 옮기고, 보관함으로 끌면 넣어요"' : `role="${mine ? 'group' : 'img'}" aria-label="${esc(label)}${wxLabel ? ', 창밖 ' + esc(wxLabel) : ''}"`} data-room>
      ${use3d ? '<div class="r3d" data-cat3d aria-hidden="true"></div>' : ''}
      <div class="room-scene">
      ${careable(u) ? weatherFxHTML() : ''}
      <div class="window"></div>
      <div class="shelf"></div>
      ${u.rivals ? rivalShelfHTML(u) : ''}
      ${decorRoomHTML(u, editing, is3d)}
      ${cat}
      ${guest && ws !== 'out' ? `<button class="room-guest" data-action="detail" data-kind="guest" data-id="${guest.id}" data-room="1" title="${esc(guest.name)}">${guest.emoji}</button>` : ''}
      ${fguest && ws !== 'out' ? `<button class="room-friend" data-action="friend-open" data-id="${fguest.id}" data-room="1" aria-label="놀러 온 친구 고양이: ${fguest.nick}네 ${fguest.cat}">${catSVG(fguest.stage, { skin: skinById(fguest.skin) })}</button>` : ''}
      ${ws === 'back' ? '<button class="room-gift" data-nav="walk" aria-label="산책 선물 받기">🎁</button>' : ''}
      ${bubble && !state.careOpen && !editing ? `<div class="bubble room-bubble" data-bubble${r ? ` style="${bubblePos(r)}"` : ''}>${bubble}</div>` : ''}
      ${mine && ws !== 'out' && state.careOpen ? `<div class="ring-box"${r ? ` style="${ringPos(r)}"` : ''}>${careRingHTML(u)}</div>` : ''}
      </div>
      ${mine ? careCardHTML(u) : ''}
      ${mine ? roomQuickHTML(u) : ''}
    </div>`;
}
/* 홈 전체화면 (2026-12-16): 방 안 그림은 .room-scene 안에 그려요.
   - 2D: .room-scene이 원래 방 비율(200×165)을 지키고, 뒤에 세로로 긴 도트 배경(bg-<id>-tall.png)이 위로 벽·아래로 마루를 이어 줘요.
   - 3D: .room-scene은 방 전체(inset 0)라 3D 고양이 자리(%)가 그대로 맞아요.
   - 말풍선(.room-bubble)은 고양이 머리 위. 3D면 고양이를 따라다녀요(app.js catmove → bubblePos) */
/** 3D 돌봄 버튼 고리 칸: 고양이 둘레로 (2D는 방 칸 전체 그대로) */
function ringPos(r) {
  const cx = r.x + r.w / 2, w = clamp(r.w * 2.6, 78, 96), h = clamp(r.h * 1.9, 30, 70);
  const left = clamp(cx - w / 2, 2, 98 - w), top = clamp(r.y - r.h * 0.5, 14, 96 - h);
  return `left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;width:${w.toFixed(1)}%;height:${h.toFixed(1)}%`;
}
function bubblePos(r) {
  const x = clamp(r.x + r.w / 2, 31, 69); // 말풍선(최대 폭 58%)이 화면 밖으로 안 나가게
  return `left:${x.toFixed(1)}%;top:${Math.max(16, r.y).toFixed(1)}%`;
}
/* 3D 최소판 (2026-12-13, docs/3D_기획.md 10절): 냥이 방 장면 설명서.
   앱 데이터 → 평범한 객체. cat3d.js는 이것만 보고 그려요(앱 안쪽을 몰라요). 같은 상태면 늘 같은 결과라 단위 테스트로 시험해요.
   - body: 진행률 0% → +1(가장 통통), 100% → −0.3(살짝 날씬). 시작보다 늘면 +1
   - life: 생활 규칙(catlife.js)이 쓰는 앱 데이터 요약 (새로 저장하는 값 없음) */
function body3d(p) {
  if (p.gained) return 1;
  return Math.round(clamp(1 - 1.3 * p.achieved / 100, -0.3, 1) * 1000) / 1000;
}
function room3dSpec(u) {
  const p = progressOf(u), ws = walkState(u), mine = careable(u), t = now(), d = new Date(t);
  const w = mine && typeof weatherNow === 'function' ? weatherNow() : null;
  const wx = w ? { kind: w.kind, tod: wxTod(w), dust: !!wxDusty(w) } : null;
  const nap = u.rest ? restToday(u) : !!u.napping;
  const last = u.workouts.length ? u.workouts[u.workouts.length - 1].t : 0;
  const bc = state.bondChange && state.bondChange.until > Date.now() ? state.bondChange : null;
  return {
    scene: 'room',
    theme: currentBgId(u),
    // 방에 놓인 물건 전부(71번, 같은 물건도 하나하나). i = u.room.placed 순서(꾸미기 손잡이와 짝), pos = 2D 자리(방 안 %, 가구는 null이면 원래 자리),
    // box = 2D 자리 상자(decorBox). 가구: 털실 공은 3D 공, 나머지는 지금 그림을 판자에. 치장(보상 소품·탑·안내서·모빌·기념품): 3D 모델(decorModel)
    items: (() => {
      const dm = decorMap(u);
      return placedOf(u).map((x, i) => {
        const d = dm[x.k];
        if (!d) return null;
        const pos = x.x != null ? { x: x.x, y: x.y } : null, box = decorBox(x.k, d.item);
        if (d.item) { const it = d.item; return { i, k: x.k, kind: 'item', id: it.id, slot: it.slot, pos, box, img: asset(ASSETS.item[it.id]) || null, moves: !!it.moves }; }
        return { i, k: x.k, kind: 'deco', pos, box, model: decorModel(x.k), emoji: d.emoji, hard: !!d.hard };
      }).filter(Boolean);
    })(),
    editing: !!state.roomEdit && mine,
    weather: wx,
    cat: { present: ws !== 'out', body: body3d(p), skin: equippedSkin(u).id, sleep: nap },
    life: {
      hour: d.getHours(), min: d.getMinutes(),
      full: u.care ? Math.round(u.care.full) : 70,
      bond: u.care ? bondStageOf(u.care.bond) : 2,
      mood: u.care ? moodScore(u) : 50,
      exMin: Math.floor(todayStats(u).exMin),
      rest: nap, walk: ws,
      hasBall: placedHas(u, 'ball'),
      greet: state.greetUntil > Date.now(),
      bondUp: bc ? bc.up : null,
      justWorked: last > 0 && t - last < 5 * 60 * 1000,
      wx,
    },
    mine,
  };
}

/* 손님이 처음 오면 도감에 등록해요 (홈을 그린 뒤 호출) */
function noteGuest(u) {
  noteFriendGuest(u);
  const g = guestToday(u);
  if (!g || u.dex[g.id] || walkState(u) === 'out') return;
  u.dex[g.id] = now();
  saveDB();
  toast(`${g.emoji} 새 손님 '${g.name}'이(가) 놀러 왔어요! 도감에 등록했어요`);
}

/* 홈의 '오늘 할 일' (UI 개선 2단계, 2026-12-12)
   한 줄 = 오늘 할 일 하나. 빨간 점은 '지금 받을 보상'이 있을 때만 (출석 도장, 퀘스트 받기, 산책 선물) */
function todayCard(u) {
  const qs = questRows(u);
  const daily = qs.daily;
  const claim = claimableCount(u);
  const ts = todayStats(u);
  const exMin = Math.floor(ts.exMin);
  const water = u.water[dayKey()] || 0;
  const rows = [];
  const row = o => rows.push(o);
  // 출석
  row(attendedToday(u)
    ? { done: true, emoji: '📅', title: '출석 도장', sub: `연속 ${u.attend.streak}일째`, attrs: 'data-nav="quest"' }
    : { emoji: '📅', title: '출석 도장', sub: '도장 찍고 보상 받기', attrs: 'data-action="check-in"', pill: `+${rewardText(ATTEND.daily)}`, dot: true });
  // 운동 (휴식일엔 휴식 퀘스트)
  if (restToday(u)) row({ done: daily.length > 0 && daily.every(r => r.done), emoji: '💤', title: '휴식일', sub: '가벼운 휴식 퀘스트만 해도 충분해요', attrs: 'data-nav="quest"' });
  else row({ done: exMin >= WALK_REQUIRE_MIN, emoji: '🏃', title: `운동 ${WALK_REQUIRE_MIN}분`, sub: `${Math.min(exMin, 999)} / ${WALK_REQUIRE_MIN}분`, bar: [Math.min(exMin, WALK_REQUIRE_MIN), WALK_REQUIRE_MIN], attrs: 'data-nav="exercise"' });
  // 산책 (열렸을 때만)
  if (isOpen(u, 'walk')) {
    const ws = walkState(u);
    const w = {
      ready: { sub: '운동을 채웠어요. 산책 보내 볼까요?', pill: '보내기' },
      out: { sub: `산책 중 · <span class="num" data-live="walk">${fmtLeft(walkEnd(u) - now())}</span> 남음` },
      back: { sub: '선물을 가져왔어요!', pill: '받기', dot: true },
      rested: { sub: '오늘은 다녀왔어요', done: true },
      locked: { sub: `운동 ${WALK_REQUIRE_MIN}분을 채우면 보낼 수 있어요` },
    }[ws];
    row({ emoji: '🐾', title: '산책', attrs: 'data-nav="walk"', ...w });
  }
  // 물
  row({ done: water >= WATER_GOAL, emoji: '💧', title: `물 ${WATER_GOAL}잔`, sub: `${water} / ${WATER_GOAL}잔`, bar: [Math.min(water, WATER_GOAL), WATER_GOAL], attrs: 'data-action="go-card" data-to="record" data-sel=".water-card" data-today="1"' });
  // 퀘스트
  const dDone = daily.filter(r => r.done).length;
  row({ done: daily.length > 0 && dDone === daily.length, emoji: '📜', title: '오늘의 퀘스트', sub: `${dDone} / ${daily.length} 완료`, attrs: 'data-nav="quest"', pill: claim ? `받기 ${claim}` : '', dot: claim > 0 });

  const doneN = rows.filter(r => r.done).length;
  return `<section class="card today-card">
    <div class="card-head"><h3>오늘 할 일</h3><span class="small muted num" aria-label="${rows.length}개 중 ${doneN}개 끝냄">${doneN} / ${rows.length}</span></div>
    <ul class="todo-list">${rows.map(r => `<li><button class="todo${r.done ? ' done' : ''}" ${r.attrs}>
      <span class="td-icon" aria-hidden="true">${r.done ? '✓' : r.emoji}</span>
      <span class="td-main"><b>${r.title}</b><span class="td-sub">${r.sub}</span>${r.bar && !r.done ? progressBar(r.bar[0], r.bar[1], r.title) : ''}</span>
      ${r.pill ? `<span class="td-pill${r.dot ? ' hot' : ''}">${r.pill}</span>` : r.done ? '' : '<span class="td-go" aria-hidden="true">출발 ›</span>'}
      ${r.dot ? '<i class="sc-dot" aria-label="받을 보상 있음"></i>' : ''}
    </button></li>`).join('')}</ul>
  </section>`;
}
/* 냥이 방 바로가기 (UI 개선 2026-12-16, 포켓캠프 HUD)
   - 왼쪽 아래: 🎁 모아 받기 (받을 것이 있을 때만)
   - 오른쪽 아래: 접힌 버튼 하나(▦, 받을 것·새 물건이 있으면 빨간 점) → 누르면 위로 펼쳐져요:
     오늘(할 일·꿈 바구니·진행률 창) · 체중 · 퀘스트 · 일기 · 꾸미기 · 도감
   - 돌봄 버튼이 펼쳐지면 겹치지 않게 숨겨요 */
function roomQuickHTML(u) {
  if (state.careOpen) return '';
  const n = claimAllJobs(u).length, q = claimableCount(u), nw = decorDefs(u).length ? decorNew(u) : 0;
  const open = !!state.quickOpen;
  const b = (attrs, emoji, label, badge) => `<button type="button" class="rq-btn" ${attrs} title="${label}" aria-label="${label}${badge ? `, ${badge}개` : ''}"><b class="rq-label" aria-hidden="true">${label}</b><span aria-hidden="true">${emoji}</span>${badge ? `<i class="rq-badge num" aria-hidden="true">${badge}</i>` : ''}</button>`;
  return `${n ? `<button type="button" class="room-claim" data-action="claim-all" aria-label="받을 보상 ${n}개 모아 받기"><span aria-hidden="true">🎁</span><b>모아 받기</b><i class="rq-badge num" aria-hidden="true">${n}</i></button>` : ''}
    <div class="room-quick${open ? ' open' : ''}" role="group" aria-label="바로가기">
      ${open ? `<div class="rq-list" id="rq-list">
      ${b('data-action="home-today"', '📋', '오늘', 0)}
      ${b('data-action="log-weight"', '⚖️', '체중', 0)}
      ${b('data-nav="quest"', '📜', '퀘스트', q)}
      ${b('data-action="go-card" data-to="record" data-sel=".diary-card" data-today="1"', '📖', '일기', 0)}
      ${decorDefs(u).length ? b('data-action="room-edit"', '🪑', '꾸미기', nw) : ''}
      ${roomDexBtn(u)}
      </div>` : ''}
      <button type="button" class="rq-btn rq-toggle" data-action="quick-toggle" aria-expanded="${open}"${open ? ' aria-controls="rq-list"' : ''} aria-label="${open ? '바로가기 접기' : '바로가기 펼치기'}${!open && (q || nw) ? ', 확인할 것 있음' : ''}"><span aria-hidden="true">${open ? '✕' : '▦'}</span>${!open && (q || nw) ? '<i class="rq-dot" aria-hidden="true"></i>' : ''}</button>
    </div>`;
}
/** 오늘 창: 예전 홈 방 아래 카드(오늘 할 일 · 꿈 바구니 · 목표 진행률)를 한 창에 모아요 */
const todayModalInner = u => `${todayCard(u)}${typeof basketCard === 'function' ? basketCard(u) : ''}${progressCard(u, progressOf(u))}`;
function homeTodayModal(u) {
  openModal(`<h3>오늘</h3><div class="today-modal">${todayModalInner(u)}</div>
    <div class="action-row"><button class="btn btn-secondary" data-action="close-modal">닫기</button></div>`);
}
/** 한 번에 받을 수 있는 것 (출석 도장 · 퀘스트 · 월정액 오늘 몫 · 산책 선물). 각각 원래 버튼 동작을 그대로 불러요(서버 계정도 같은 길) */
function claimAllJobs(u) {
  const jobs = [];
  if (!attendedToday(u)) jobs.push({ act: 'check-in', data: {}, label: '🐾 출석 도장' });
  const q = questRows(u);
  ['daily', 'weekly'].forEach(kind => q[kind].filter(r => r.ok && !r.done).forEach(r => jobs.push({ act: 'claim-quest', data: { kind, id: r.id }, label: `📜 ${r.title}` })));
  if (monthlyClaimable(u)) jobs.push({ act: 'claim-monthly', data: {}, label: '🌙 월정액 오늘 몫' });
  if (isOpen(u, 'walk') && walkDone(u)) jobs.push({ act: 'walk-claim', data: {}, label: '🐾 산책 선물' });
  return jobs;
}
/** 모아 받기: 하나씩 받는 동안 알림·창은 잠깐 끄고, 끝나면 늘어난 재화·경험치를 한 창에 보여줘요 */
async function claimAll() {
  const u0 = me(), jobs = claimAllJobs(u0);
  if (!jobs.length) return;
  const keys = Object.keys(CURRENCY), before = Object.fromEntries(keys.map(k => [k, u0[k] || 0])), exp0 = u0.exp, lv0 = levelInfo(u0.exp).level;
  const o = { toast, openModal, confetti, play: Sound.play };
  toast = () => {}; openModal = () => {}; confetti = () => {}; Sound.play = () => {};
  const done = [];
  try {
    for (const j of jobs) {
      try { await actions[j.act]({ dataset: j.data }); done.push(j.label); } catch (e) { console.warn('모아 받기:', j.act, e); }
    }
  } finally { toast = o.toast; openModal = o.openModal; confetti = o.confetti; Sound.play = o.play; }
  const u = me();
  const gains = keys.map(k => [k, (u[k] || 0) - before[k]]).filter(([, d]) => d > 0).map(([k, d]) => `${CURRENCY[k].icon} ${CURRENCY[k].name} +${fmtInt(d)}`);
  if (u.exp > exp0) gains.push(`경험치 +${fmtInt(u.exp - exp0)}`);
  const lv = levelInfo(u.exp).level;
  saveDB(); render();
  if (typeof PFX !== 'undefined') PFX.gain('coin', 10); else bumpCoin();
  Sound.play('legend'); confetti(30);
  openModal(`<div class="modal-art">🎁</div>
    <h3>모아 받았어요!</h3>
    <ul class="got-list">${done.map(d => `<li>${d}</li>`).join('')}</ul>
    ${gains.length ? `<p class="claim-sum">${gains.join(' · ')}</p>` : ''}
    ${lv > lv0 ? `<p class="small">레벨이 <b>Lv.${lv}</b>(으)로 올랐어요 🎉</p>` : ''}
    ${done.length < jobs.length ? '<p class="small muted">일부는 받지 못했어요. 잠시 뒤 다시 눌러 주세요</p>' : ''}
    <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">좋아요</button></div>`);
}
/* 냥이 방 아래 도감 버튼 (UI 개선 3단계: 홈 바로가기 대신 방에서 들어가요. 산책이 열리면 보여요)
   2026-12-16: 방 옆 세로 바로가기(roomQuickHTML)의 한 칸이 됐어요 */
function roomDexBtn(u) {
  return isOpen(u, 'walk') ? `<button type="button" class="rq-btn room-dex" data-nav="dex" title="도감" aria-label="손님 도감, ${Object.keys(u.dex).length} / ${GUESTS.length}"><b class="rq-label" aria-hidden="true">도감</b><span aria-hidden="true">🗂️</span></button>` : '';
}

/* ---------------------------------------------------------
   F15c. 화면: 함께 탭 (UI 개선 3단계 A안) — 친구·주간 리그·협동 레이드를 한곳에
   - 잠겨 있어도 탭은 늘 보여요(Q6). 다 잠긴 동안엔 흐린 미리보기와 열리는 레벨을 보여줘요.
   --------------------------------------------------------- */
const TOGETHER_PARTS = [
  { id: 'friends', nav: 'friends', emoji: '💌', name: '친구', what: '응원·방 놀러 가기·함께 하기' },
  { id: 'league', nav: 'league', emoji: '🏆', name: '주간 리그', what: '15명이 일주일 운동량으로 겨뤄요' },
  { id: 'raid', nav: 'raid', emoji: '🐳', name: '협동 레이드·그룹', what: '여럿이 운동량을 합쳐 이번 주 보스를 잡아요' },
];
function raidSummary(u) { // 진행 중인 레이드 보스 남은 체력 (가장 많이 남은 쪽)
  if (!isOpen(u, 'raid') || !u.raids) return null;
  syncRaids(u);
  const sts = Object.keys(RAID_KINDS).map(k => raidState(u, k)).filter(s => s && !s.waiting);
  if (!sts.length) return null;
  const s = sts.reduce((a, b) => (b.left / b.hp > a.left / a.hp ? b : a));
  return { boss: raidBossOf(weekKey()), pct: Math.round((s.left / s.hp) * 100), killed: sts.every(x => x.killed) };
}
function viewTogether(u) {
  const head = `${appBar(u)}
  <header class="page-head"><div><h2>함께</h2><p>친구·리그·레이드, 같이 하면 더 힘이 나요</p></div></header>`;
  if (!TOGETHER_PARTS.some(p => isOpen(u, p.id))) return head + togetherPreview(u);
  const inbox = isOpen(u, 'friends') ? friendInboxCount(u) : 0, raid = raidSummary(u);
  const sum = [
    isOpen(u, 'league') ? `<span>${LEAGUE_TIERS[u.league.tier.hard].emoji} 리그 <b>${leagueTileSub(u)}</b></span>` : '',
    raid ? `<span>${raid.boss.emoji} 보스 <b>${raid.killed ? '잡았어요!' : `${raid.pct}% 남음`}</b></span>` : '',
    isOpen(u, 'friends') ? `<span>💌 ${inbox ? `새 소식 <b>${inbox}개</b>` : `친구 <b>${u.friends.list.length}명</b>`}</span>` : '',
  ].filter(Boolean);
  const sub = p => p.id === 'friends' ? (u.friends.list.length ? `친구 ${u.friends.list.length}명 · ${p.what}` : '친구를 찾아 맺어 봐요 · 봇 친구로 미리 해 볼 수 있어요')
    : p.id === 'league' ? `이번 주 ${leagueTileSub(u)} · 월요일에 정산해요`
    : raid ? `이번 주 ${raid.boss.name} ${raid.killed ? '잡았어요!' : `체력 ${raid.pct}% 남음`}` : '파티·그룹을 만들고 함께 잡아요';
  return `${head}
  ${sum.length ? `<section class="card tg-sum">${sum.join('')}</section>` : ''}
  <section class="card tg-card"><ul class="tg-list">${TOGETHER_PARTS.map(p => isOpen(u, p.id)
    ? `<li><button class="tg-row" data-nav="${p.nav}"><span class="tg-emoji" aria-hidden="true">${p.emoji}</span>
        <span class="tg-main"><b>${p.name}</b><span class="tg-sub">${sub(p)}</span></span>
        ${p.id === 'friends' && inbox ? `<i class="hl-count num" aria-label="새 소식 ${inbox}개">${inbox}</i>` : ''}<span class="tg-go" aria-hidden="true">›</span></button></li>`
    : `<li><button class="tg-row locked" data-action="locked" data-id="${p.id}"><span class="tg-emoji" aria-hidden="true">🔒</span>
        <span class="tg-main"><b>${p.name}</b><span class="tg-sub">${lockText(p.id)} · ${p.what}</span></span></button></li>`).join('')}</ul></section>`;
}
/* 다 잠겨 있을 때(Lv 1~3): 흐린 봇 친구 예시 + 열리는 레벨 (Q6 🔒 미리보기) */
function togetherPreview(u) {
  const L = levelInfo(u.exp || 0), lv = UNLOCKS.friends.lv;
  const left = Math.max(0, Array.from({ length: Math.max(0, lv - L.level) }, (_, i) => expToNext(L.level + i)).reduce((a, b) => a + b, 0) - L.cur);
  const fake = [['🐈', '모찌', '오늘 운동 25분 · 응원 2'], ['🐈‍⬛', '보리', '하드 리그 3위'], ['🐱', '두부', '이번 주 보스 41% 남음'], ['😺', '호떡', '응원을 보냈어요']];
  return `<section class="card tg-preview">
    <ul class="tg-fake" aria-hidden="true">${fake.map(([e, n, s]) => `<li><span class="tg-emoji">${e}</span><span class="tg-main"><b>${n}</b><span class="tg-sub">${s}</span></span><span class="tg-heart">💗</span></li>`).join('')}</ul>
    <div class="tg-lock"><span class="tg-lock-ico" aria-hidden="true">🔒</span><b>Lv ${lv}에 친구와 주간 리그가 열려요</b>
      <span class="small muted">지금 Lv ${L.level} · 경험치 <b class="num">${fmtInt(left)}</b> 더 모으면 돼요 (운동 1분 = 경험치 ${EXP_PER_MIN})</span>
      <button class="btn btn-primary" data-nav="exercise">🏃 운동하러 가기</button></div>
  </section>
  <section class="card tg-card"><ul class="tg-list">${TOGETHER_PARTS.map(p => `<li><div class="tg-row locked"><span class="tg-emoji" aria-hidden="true">${p.emoji}</span>
    <span class="tg-main"><b>${p.name}</b><span class="tg-sub">${p.what}</span></span><span class="tg-lv num">Lv ${UNLOCKS[p.id].lv}</span></div></li>`).join('')}</ul></section>`;
}

/* ---------------------------------------------------------
   F16. 화면: 퀘스트 · 출석 (2·3·4·23·27번)
   --------------------------------------------------------- */
function viewQuest(u) {
  const qs = questRows(u);
  return `${subHead('퀘스트 · 출석', '매일 조금씩, 헬냥이와 함께')}
  <section class="card">
    <div class="card-head"><h3>${restToday(u) ? '💤 오늘의 휴식 퀘스트' : '오늘의 퀘스트'}</h3><span class="small muted">자정에 바뀌어요</span></div>
    ${restToday(u) ? '<p class="small muted" style="margin:-4px 0 10px">오늘은 휴식일이라 가벼운 퀘스트가 나와요. 휴식일 일퀘 구름담요는 25개예요.</p>' : ''}
    ${questList(qs.daily, 'daily')}
  </section>
  <section class="card">
    <div class="card-head"><h3>이번 주 퀘스트</h3><span class="small muted">월요일에 바뀌어요</span></div>
    ${questList(qs.weekly, 'weekly')}
  </section>
  ${attendCard(u)}
  ${freeBlanketCard(u)}`;
}
function questList(rows, kind) {
  return `<ul class="quest-list">${rows.map(r => `<li class="${r.done ? 'is-done' : ''}">
    <div class="q-main"><b>${r.title}</b><span class="q-reward">${rewardText(r.reward)}</span>${progressBar(r.cur, r.goal, r.title)}<span class="q-num num">${fmtInt(r.cur)} / ${fmtInt(r.goal)}</span></div>
    ${r.done ? '<span class="q-state">완료 ✓</span>'
      : r.ok ? `<button class="btn btn-primary btn-sm" data-action="claim-quest" data-kind="${kind}" data-id="${r.id}">받기</button>`
      : r.self ? '<button class="btn btn-secondary btn-sm" data-action="rest-stretch">했어요</button>'
      : questGoBtn(r)}
  </li>`).join('')}</ul>`;
}
/** 진행 중인 퀘스트에 '출발!' 버튼 하나 — 누르면 할 수 있는 화면(카드)으로 바로 가요 (포켓캠프 리뷰: '물고기를 잡자 · 출발') */
const QUEST_GO = {
  exMin: { to: 'exercise', say: '운동하러 가자' }, kcal: { to: 'exercise', say: '운동하러 가자' }, exDays: { to: 'exercise', say: '운동하러 가자' },
  exInMin: { to: 'exercise', say: '실내 운동하러 가자' }, exOutMin: { to: 'exercise', say: '밖에 걸으러 가자' },
  water: { to: 'record', sel: '.water-card', say: '물 마시러 가자' }, meals: { to: 'record', sel: '.meal-card', say: '식단 남기러 가자' },
  diary: { to: 'record', sel: '.diary-card', say: '일기 쓰러 가자' }, appActions: { to: 'record', say: '기록하러 가자' },
};
function questGoBtn(r) {
  const g = QUEST_GO[r.metric];
  if (!g) return '<span class="q-state muted">진행 중</span>';
  return `<button class="btn btn-secondary btn-sm q-go" data-action="go-card" data-to="${g.to}"${g.sel ? ` data-sel="${g.sel}"` : ''} data-today="1" aria-label="${g.say} · 출발">출발!</button>`;
}
function attendCard(u) {
  const today = dayKey(), [y, m] = today.split('-').map(Number);
  const first = new Date(y, m - 1, 1), daysIn = new Date(y, m, 0).getDate();
  const monthDays = u.attend.days.filter(d => d.slice(0, 7) === today.slice(0, 7)).length;
  const cells = [];
  for (let i = 0; i < first.getDay(); i++) cells.push('<span class="cal-cell empty"></span>');
  for (let d = 1; d <= daysIn; d++) {
    const k = `${y}-${pad2(m)}-${pad2(d)}`;
    const on = u.attend.days.includes(k), sh = u.attend.shielded.includes(k), rs = !on && !sh && isRestDay(u, k);
    cells.push(`<span class="cal-cell${on ? ' on' : ''}${sh ? ' shield' : ''}${rs ? ' rest' : ''}${k === today ? ' today' : ''}" aria-label="${m}월 ${d}일${on ? ' 출석' : sh ? ' 보호권' : rs ? ' 휴식일' : ''}"><span class="cal-d">${d}</span>${on ? '<i class="stamp" aria-hidden="true">🐾</i>' : sh ? '<i aria-hidden="true">🛡️</i>' : rs ? '<i aria-hidden="true">💤</i>' : ''}</span>`);
  }
  const ms = ATTEND.monthly.map(x => `<span class="ms${monthDays >= x.days ? ' got' : ''}"><b>${x.days}일</b>${rewardText(x.reward)}</span>`).join('');
  return `<section class="card attend-card">
    <div class="card-head"><h3>${m}월 출석부</h3><span class="small muted">연속 <b class="num">${u.attend.streak}</b>일 · 이번 달 <b class="num">${monthDays}</b>일</span></div>
    ${attendedToday(u) ? '' : `<button class="btn btn-primary btn-block" data-action="check-in">출석 도장 찍기 (+${rewardText(ATTEND.daily)})</button>`}
    <details class="attend-more"${state.attendOpen ? ' open' : ''} data-attend-more><summary>출석부 · 누적 보상 보기</summary>
    <div class="cal-week" aria-hidden="true">${'일월화수목금토'.split('').map(c => `<span>${c}</span>`).join('')}</div>
    <div class="calendar">${cells.join('')}</div>
    <div class="milestones" aria-label="이번 달 누적 출석 보상">${ms}</div>
    <p class="small muted attend-info">${SHIELD.emoji} ${SHIELD.name} <b class="num">${u.shields}</b>개 · 출석을 하루 빠뜨려도 보호권이 있으면 연속 출석이 이어져요. 💤 휴식일은 보호권 없이도 이어져요</p>
    </details>
    ${attendedToday(u) ? '<p class="attend-done small">오늘 출석 완료 🐾</p>' : ''}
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
      return `<li><span class="wl-emoji" aria-hidden="true">${sv ? sv.emoji : '🐾'}</span><div><span class="li-sub">${fmtDateTime(w.t)} · ${esc(w.place)}</span><p>${esc(w.story)}</p><span class="li-sub">${sv ? sv.name + ' · ' : ''}코인 +${w.coins}</span></div></li>`;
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
  return `${subHead('도감', '놀러 온 손님, 산책 기념품, 물리친 몬스터')}
  <section class="card">
    <div class="card-head"><h3>손님 도감</h3><span class="small muted num">${seen} / ${GUESTS.length}</span></div>
    <p class="small muted" style="margin:-4px 0 12px">방에 있는 물건에 따라 날마다 다른 손님이 놀러 와요.</p>
    <div class="dex-grid">${GUESTS.map(g => u.dex[g.id]
      ? `<button class="dex-cell" data-action="detail" data-kind="guest" data-id="${g.id}"><span class="dex-art">${g.emoji}</span><b>${g.name}</b></button>`
      : `<div class="dex-cell unknown"><span class="dex-art">?</span><b>???</b><span class="dex-hint">힌트: ${need(g)}</span></div>`).join('')}</div>
  </section>
  ${friendDexHTML(u)}
  ${monsterDexHTML(u)}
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
/* 기록 탭에서 보고 있는 날 (UI 개선 2단계 Q4: 지난날은 보기만, 기록은 오늘만) */
function recDay(u) {
  const today = dayKey(), first = dayKey(u.createdAt || now());
  let k = state.recDay || today;
  if (k > today) k = today;
  if (k < first) k = first;
  return k;
}
function recDayLabel(k) {
  const today = dayKey();
  if (k === today) return '오늘';
  if (k === addDays(today, -1)) return '어제';
  const d = new Date(parseDay(k));
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`;
}
function recDateBar(u, k) {
  const today = dayKey(), first = dayKey(u.createdAt || now());
  return `<div class="date-bar" role="group" aria-label="기록 날짜">
    <button class="icon-btn db-arrow" data-action="rec-day" data-d="-1"${k <= first ? ' disabled' : ''} aria-label="전날 기록 보기">‹</button>
    <div class="db-label"><b>${recDayLabel(k)}</b>${k === today ? '' : '<span class="small muted">지난 기록은 보기만 할 수 있어요</span>'}</div>
    <button class="icon-btn db-arrow" data-action="rec-day" data-d="1"${k >= today ? ' disabled' : ''} aria-label="다음 날 기록 보기">›</button>
    ${k === today ? '' : '<button class="btn btn-ghost btn-sm db-today" data-action="rec-day" data-d="0">오늘로</button>'}
  </div>`;
}
/* 기록 탭 맨 위 체중 카드 (내 정보에서 옮겨 왔어요) */
function weightCard(u) {
  const diff = u.currentWeight - u.startWeight;
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±';
  return `<section class="card weight-card">
    <div class="card-head"><h3>체중</h3><button class="btn btn-secondary btn-sm" data-action="log-weight">⚖️ 오늘 체중 기록</button></div>
    <div class="wc-now">
      <b class="num">${fmtKg(u.currentWeight)}<small>kg</small></b>
      <span class="wc-diff ${diff > 0 ? 'gain' : diff < 0 ? 'lose' : ''}">시작보다 ${sign}${fmtKg(Math.abs(diff))}kg</span>
      <span class="small muted">목표 ${fmtKg(u.targetWeight)}kg</span>
    </div>
    <div class="chart-wrap" data-chart></div>
    ${weightTable(u)}
  </section>`;
}
function viewRecord(u) {
  const k = recDay(u), isToday = k === dayKey();
  const [from, to] = rangeOfDay(k);
  const inDay = x => x.t >= from && x.t < to;
  const meals = u.meals.filter(inDay);
  const eaten = meals.reduce((s, m) => s + (m.kcal || 0), 0);
  const water = u.water[k] || 0;
  const workouts = u.workouts.filter(inDay);
  const weights = u.weightLog.filter(inDay);
  const mood = isToday ? moodOf(u) : null;
  const p = progressOf(u);
  const diaries = (isToday ? u.diary.slice(-5) : u.diary.filter(inDay)).reverse();
  const exMin = Math.floor(workouts.reduce((s, w) => s + w.sec, 0) / 60);
  return `${appBar(u)}
  <header class="page-head"><div><h2>기록</h2><p>먹고 마시고 움직인 것에 따라 헬냥이 기분이 바뀌어요</p></div></header>
  ${weightCard(u)}
  ${recDateBar(u, k)}
  <section class="card record-summary">
    <div class="rs-cat">${catArt(p.stage, { skin: equippedSkin(u), happy: mood && mood.happy, sweat: mood && mood.sweat, full: mood && mood.full })}</div>
    <div class="rs-main">
      ${isToday ? `<span class="mood-chip">${mood ? `${mood.emoji} ${mood.name}` : '😺 평온'}</span>
      <p>${mood ? mood.msg : '오늘 뭐 먹었는지 알려 달라냥!'}</p>` : `<span class="mood-chip">📖 ${recDayLabel(k)}의 기록</span>
      <p>${meals.length || water || workouts.length || diaries.length ? '이날도 열심히 했다냥!' : '이날은 남긴 기록이 없다냥.'}</p>`}
      <span class="small muted">식사 ${meals.length}번${eaten ? ` · 약 ${fmtInt(eaten)}kcal` : ''} · 물 ${water}잔 · 운동 ${exMin}분${!isToday && weights.length ? ` · 체중 ${fmtKg(weights[weights.length - 1].w)}kg` : ''}</span>
    </div>
  </section>
  <section class="card meal-card">
    <div class="card-head"><h3>식단</h3>${isToday ? '<span class="small muted">편한 방법으로 기록해요</span>' : ''}</div>
    ${isToday ? `<div class="meal-quick">${Object.entries(MEAL_TAGS).map(([t, m]) => `<button class="meal-btn tag-${t}" data-action="meal-quick" data-tag="${t}"><span aria-hidden="true">${m.emoji}</span>${m.name}</button>`).join('')}</div>
    <div class="meal-more">
      <button class="btn btn-ghost btn-sm" data-action="meal-search">🔍 음식 검색</button>
      <label class="btn btn-ghost btn-sm" role="button" tabindex="0">📷 사진 기록<input type="file" accept="image/*" hidden data-change="meal-photo"></label>
    </div>` : ''}
    ${meals.length ? `<ul class="list meal-list">${meals.slice().reverse().map(m => `<li>
      ${safePhoto(m.photo) ? `<img class="meal-photo" src="${safePhoto(m.photo)}" alt="식사 사진">` : `<span class="li-icon tag-${m.tag}" aria-hidden="true">${MEAL_TAGS[m.tag].emoji}</span>`}
      <span class="li-main"><span class="li-title">${esc(m.name || MEAL_TAGS[m.tag].name)}</span><span class="li-sub">${fmtDateTime(m.t)} · ${MEAL_TAGS[m.tag].name}${m.kcal ? ` · ${fmtInt(m.kcal)}kcal` : ''}</span></span>
      ${isToday ? `<button class="icon-btn" data-action="meal-del" data-t="${m.t}" aria-label="이 기록 지우기">✕</button>` : ''}
    </li>`).join('')}</ul>` : `<p class="empty">${isToday ? '오늘 식단 기록이 아직 없어요.' : '이날 식단 기록이 없어요.'}</p>`}
  </section>
  <section class="card water-card">
    <div class="card-head"><h3>물 마시기</h3><span class="small muted num">${water} / ${WATER_GOAL}잔</span></div>
    <div class="water-row">
      <div class="water-cat" data-water-cat>${catArt(p.stage, { skin: equippedSkin(u), happy: true })}<span class="bowl" aria-hidden="true">🥣</span></div>
      <div class="cups" aria-label="${isToday ? '오늘' : recDayLabel(k)} 물 ${water}잔">${Array.from({ length: WATER_GOAL }, (_, i) => `<span class="cup${i < water ? ' full' : ''}" aria-hidden="true"></span>`).join('')}</div>
    </div>
    ${isToday ? `<div class="action-row">
      <button class="btn btn-secondary" data-action="water" data-d="1">💧 물 한 잔 마셨어요</button>
      <button class="btn btn-ghost" data-action="water" data-d="-1"${water ? '' : ' disabled'}>한 잔 빼기</button>
    </div>` : ''}
  </section>
  <section class="card">
    <div class="card-head"><h3>운동</h3><span class="small muted">${workouts.length}번 · ${exMin}분</span></div>
    ${workouts.length ? workoutList(workouts.slice().reverse())
      : `<p class="empty">${isToday ? '오늘은 아직 운동 전이에요.' : '이날은 운동 기록이 없어요.'}</p>${isToday ? '<button class="btn btn-ghost btn-block" data-nav="exercise">🏃 운동하러 가기</button>' : ''}`}
  </section>
  <section class="card diary-card">
    <div class="card-head"><h3>일기</h3>${isToday ? '<button class="btn btn-primary btn-sm" data-action="diary-new">✏️ 쓰기</button>' : ''}</div>
    ${diaries.length ? `<ul class="diary-list">${diaries.map(d => `<li>
      <div class="d-head"><span class="li-sub">${fmtDateTime(d.t)}</span><span class="d-stickers">${(d.stickers || []).map(id => (STICKERS.find(s => s.id === id) || {}).emoji || '').join('')}</span></div>
      ${d.text ? `<p>${esc(d.text).replace(/\n/g, '<br>')}</p>` : ''}
      ${d.a ? `<p class="d-qa"><b>Q. ${esc(d.q)}</b><br>${esc(d.a)}</p>` : ''}
    </li>`).join('')}</ul>` : `<p class="empty">${isToday ? '오늘 하루를 짧게 남겨 볼까요?' : '이날 쓴 일기가 없어요.'}</p>`}
  </section>`;
}

/* ---------------------------------------------------------
   F20. 화면: 꿈 (11·12번 가챠, 10·18번 스킨, 1번 배경, 교환소)
   --------------------------------------------------------- */
/* UI 개선 3단계 A안: 꿈 탭 = 꿈 뽑기 · 꾸미기 · 상점 · 교환소 (첫 칸은 꿈 뽑기, Q2). 상점은 재화 칩·'#shop' 주소로도 바로 와요 */
function viewDream(u) {
  const tab = state.dreamTab || 'gacha';
  const body = tab === 'deco' ? decoHTML(u) : tab === 'shop' ? shopHTML(u) : tab === 'exchange' ? (isOpen(u, 'exchange') ? exchangeHTML(u) : lockedCard('exchange')) : freePullCard(u) + gachaHTML(u);
  const sub = tab === 'shop' ? ((state.shopTab || 'coin') === 'coin' ? '산 물건은 보관함에 들어가요 · 홈 \'꾸미기\'에서 방에 놓아요' : '프로토타입이라 실제 결제는 되지 않아요')
    : tab === 'deco' ? '꿈에서 얻은 모습과 방 물건을 골라요' : '운동하고 잠든 헬냥이는 꿈속에서 다른 모습이 돼요';
  return `${appBar(u)}
  <header class="page-head"><div><h2>꿈</h2><p>${sub}</p></div></header>
  ${tab === 'exchange' ? '' : exchangeBanner(u)}
  ${segTabs('dreamTab', [['gacha', '꿈 뽑기'], ['deco', '꾸미기'], ['shop', '상점'], ['exchange', isOpen(u, 'exchange') ? '교환소' : '🔒 교환소']], tab)}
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
      ? `🔒 출시 첫 1주(${fmtLeft(b.paidOnlyUntil - now())} 남음)는 구름담요 뽑기로만 얻어요.<br>🔓 1주가 지나면 <b>교환소에서 코인·꿈조각으로도</b> 얻을 수 있어요 — 급하지 않으면 기다려도 돼요`
      : phase === 'open' ? '🔓 출시 1주가 지나서 교환소에서 코인·꿈조각으로도 얻을 수 있어요' : '곧 공개돼요'}</p>
    <p class="cur-hint">${curIcon('blankets')} <b>구름담요</b>는 한정 꿈을 꾸는 데 써요 · 일일 퀘스트·광고·월정액으로 모여요 <button class="btn-link" data-action="cur-info" data-k="blankets">자세히</button></p>
    <div class="pity"><div class="pity-head"><span>천장</span><b class="num">${pity} / ${G.pity}</b></div>${progressBar(pity, G.pity, '천장 진행도')}<span class="small muted">${G.pity - pity}번 더 뽑으면 한정 스킨 확정 · 다음 한정으로 이월돼요</span></div>
    <div class="pull-row">${pullBtns('limited', G)}</div>
    ${ratesTable('limited')}
  </section>
  <div class="gacha-links">
    <button class="btn btn-ghost btn-sm" data-action="set-tab-nav" data-key="gachaInfoTab" data-tab="log" data-to="gachainfo">📜 뽑기 기록</button>
    <button class="btn btn-ghost btn-sm" data-action="set-tab-nav" data-key="gachaInfoTab" data-tab="odds" data-to="gachainfo">📊 확률 정보</button>
  </div>
  <section class="card banner-card">
    <div class="banner-top"><span class="tag">상시 꿈</span><span class="small muted">코인으로 뽑아요</span></div>
    <h3>매일 밤 꾸는 꿈</h3>
    <p class="small muted" style="margin:4px 0 12px">털색·품종 스킨, 다른 동물 꿈, 테마 배경이 나와요.</p>
    <div class="pull-row">${pullBtns('standard', S)}</div>
    ${ratesTable('standard')}
  </section>
  ${protoNote('가챠 확률·상시 뽑기 가격·중복 환급량은 아직 정하지 않아 임시값이에요 (catalog.js).', true)}`;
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
    <p class="small muted" style="margin:-4px 0 12px">등급이 높은 스킨을 입으면 운동 코인과 경험치가 더 나와요. 지금 ${bonus.parts.length ? bonus.parts.join(' · ') : '보너스 없음'}</p>
    <div class="deco-grid">${visibleSkins.map(skinCell).join('')}</div>
  </section>
  <section class="card">
    <div class="card-head"><h3>배경</h3></div>
    <button class="deco-auto${u.bg === 'auto' ? ' on' : ''}" data-action="equip-bg" data-id="auto">
      ${itemThumb(bgById(seasonBgId()))}<span><b>계절 따라 자동</b><span class="small muted">지금은 ${bgById(seasonBgId()).name}</span></span>${u.bg === 'auto' ? '<span class="eq">사용 중</span>' : ''}</button>
    <div class="deco-grid">${visibleBgs.map(bgCell).join('')}</div>
  </section>
  ${inventoryCard(u)}`;
}
/* 보관함 칸(inventoryCard)은 71번부터 decor.js 에 있어요 */
/** 꿈 탭 위 교환소 상시 배너 (UI 개선 2026-12-16, 포켓캠프 컴플리트의 '상시 카탈로그 직교환'): 무료 재화로 얻는 길을 먼저 보여줘요 */
function exchangeBanner(u) {
  if (!isOpen(u, 'exchange')) return `<p class="ex-banner locked small">🔒 교환소는 ${lockText('exchange')} · 그때까지 꿈조각 ✧${fmtInt(u.shards)}개는 모아 둬요</p>`;
  const can = [...SKINS, ...BACKGROUNDS].filter(x => x.rank && !owns(u, x) && !['unreleased', 'paid-only'].includes(limitedPhase(x)) && u.shards >= shardPriceOf(x)).length;
  return `<button type="button" class="ex-banner" data-action="set-tab" data-key="dreamTab" data-tab="exchange">
    <span class="exb-art" aria-hidden="true">✧</span>
    <span class="exb-main"><b>교환소 · 꿈조각으로 바로 바꾸기</b><span class="small">${can ? `지금 꿈조각 ${fmtInt(u.shards)}개로 <b class="num">${can}</b>개를 바꿀 수 있어요` : `꿈조각 ${fmtInt(u.shards)}개 · 뽑기 중복이 꿈조각이 돼요`}</span></span>
    <span class="exb-go" aria-hidden="true">›</span>
  </button>`;
}
function exchangeHTML(u) {
  const items = [...SKINS, ...BACKGROUNDS].filter(x => x.rank && !owns(u, x));
  const row = x => {
    const phase = limitedPhase(x);
    if (phase === 'unreleased') return '';
    const sp = shardPriceOf(x);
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
   F21. 꿈 탭 › 상점 칸 (코인 스토어, 구름담요, 월정액·시즌 패스)
   UI 개선 3단계: 하단 '상점' 탭은 없어지고 꿈 탭의 칸이 됐어요. 안쪽 칸은 작은 칩 모양(.shop-seg)이에요
   --------------------------------------------------------- */
function shopHTML(u) {
  const tab = state.shopTab || 'coin';
  const body = tab === 'blanket' ? blanketShopHTML(u) : tab === 'pass' ? passShopHTML(u) : coinStoreHTML(u);
  return `<div class="shop-seg">${segTabs('shopTab', [['coin', '냥냥 스토어'], ['blanket', '구름담요'], ['pass', '패스']], tab)}</div>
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
      <li>꿈의 탑 패스 코인 <b>+${fmtInt(towerPassTotal())}</b> · 100층까지 오르면 이번 시즌 한정을 코인으로 살 수 있는 값의 ${Math.round(TOWER.passShare * 100)}% (시즌 중간에 사도 오른 층만큼 받아요)</li>
    </ul>
    ${sp ? '<button class="btn btn-block" disabled>이번 시즌 패스 이용 중 ✓</button>'
      : `<button class="btn btn-primary btn-block" data-action="buy-season">구매하기 · ${fmtWon(SEASON_PASS.price)}</button>`}
  </section>
  ${protoNote('결제 버튼을 누르면 결제한 것으로 처리해요.')}`;
}

/* ---------------------------------------------------------
   F22. 화면: 설정 (16번 설정창, 8번 BMI 표시 방식)
   --------------------------------------------------------- */
/* 도트 연출 설정 (연출_기획.md 4절): 뽑기 연출 짧게 · 연출 줄이기 */
function fxRows(u) {
  const s = u.settings, rm = typeof reducedMotion === 'function' && reducedMotion();
  return `<label class="switch-row" style="margin-top:14px"><span><b>뽑기 연출 짧게</b><span class="small muted">꿈속 문이 열리는 뽑기 연출을 1초로 줄여요.</span></span><input type="checkbox" class="switch" data-change="pull-short"${s.pullShort ? ' checked' : ''}></label>
    <label class="switch-row" style="margin-top:14px"><span><b>연출 줄이기</b><span class="small muted">반짝이·흔들림·화면 전환 효과를 끄고 결과만 보여 줘요. 진동도 꺼져요.</span>${rm ? '<span class="small wx-status">기기의 \'움직임 줄이기\'가 켜져 있어서 지금도 줄여서 보여 줘요.</span>' : ''}</span><input type="checkbox" class="switch" data-change="fx-less"${s.fxLess ? ' checked' : ''}></label>`;
}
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
    <label class="switch-row"><span><b>운동 알림</b><span class="small muted">그날 운동을 안 했으면 정한 시각에 알려줘요. 앱이 열려 있을 때는 정확히, 설치한 앱(크롬)에서는 닫혀 있어도 브라우저가 정한 때에 알려줄 수 있어요</span></span><input type="checkbox" class="switch" data-change="notify"${s.notify ? ' checked' : ''}></label>
    ${s.notify ? `<label class="field" style="margin-top:10px"><span>알림 시각</span><input type="time" value="${esc(s.notifyAt)}" data-change="notify-at"></label>` : ''}
    ${careNotifyRow(u)}
  </section>
  ${accountCard(u)}
  ${restCard(u)}
  ${installCard()}
  ${backupCard(u)}
  <section class="card">
    <div class="card-head"><h3>화면</h3></div>
    <div class="seg seg-3" role="radiogroup" aria-label="화면 밝기">${[['system', '시스템 따라'], ['light', '밝게'], ['dark', '어둡게']].map(([id, label]) =>
      `<button type="button" role="radio" aria-checked="${(db.theme || 'system') === id}" class="${(db.theme || 'system') === id ? 'on' : ''}" data-action="set-theme" data-val="${id}">${label}</button>`).join('')}</div>
    <p class="small muted" style="margin:-8px 0 0">이 브라우저의 모든 계정에 적용돼요.</p>
    ${fullscreenRow()}
    ${weatherRow()}
    ${view3dRow()}
    ${fxRows(u)}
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
  ${guideCard(u)}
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
    <label class="switch-row" style="margin-top:14px"><span><b>개발 메모 보기</b><span class="small muted">임시값·코드 위치처럼 만드는 사람에게만 필요한 메모(🧪)를 화면에 보여줘요</span></span><input type="checkbox" class="switch" data-change="dev-notes"${db.devNotes ? ' checked' : ''}></label>
  </section>`;
}

/* ---------------------------------------------------------
   F23. 모달 조각
   --------------------------------------------------------- */
/** 뽑기 결과 칸의 '바로 입기·바꾸기' 버튼 (포켓캠프 리뷰: 뽑은 옷을 바로 입어 보는 재미). 결과창은 닫지 않아요. */
function pullWearBtn(item) {
  const u = me(), skin = item.cat === 'skin';
  const on = skin ? u.skin === item.id : u.bg === item.id;
  const label = skin ? '입기' : '바꾸기';
  return `<button class="btn pc-wear${on ? ' on' : ''}" data-action="${skin ? 'equip-skin' : 'equip-bg'}" data-id="${item.id}" data-keep="1" data-label="${label}"${on ? ' disabled' : ''}>${on ? '사용 중' : label}</button>`;
}
/** 결과창을 연 채로 장착했을 때 버튼 표시만 바꿔요 */
function markPullWear(el) {
  const act = el.dataset.action;
  document.querySelectorAll(`.pc-wear[data-action="${act}"]`).forEach(b => { b.disabled = false; b.classList.remove('on'); b.textContent = b.dataset.label; });
  document.querySelectorAll(`.pc-wear[data-action="${act}"][data-id="${el.dataset.id}"]`).forEach(b => { b.disabled = true; b.classList.add('on'); b.textContent = '사용 중'; });
}
function pullResultHTML(results, type) {
  const best = results.reduce((a, r) => (RANK_ORDER.indexOf(r.item.rank) > RANK_ORDER.indexOf(a) ? r.item.rank : a), 'normal');
  return `<h3>${best === 'legend' ? '✨ 특별한 꿈을 꿨어요! ✨' : '꿈에서 깼어요'}</h3>
    <div class="pull-grid${results.length === 1 ? ' one' : ''}">${results.map(r => `<div class="pull-cell r-${r.item.rank}">
      ${itemThumb(r.item)}
      ${rankBadge(r.item.rank)}
      <b>${r.item.name}</b>
      <span class="pc-note">${r.dup ? `중복 → ${CURRENCY[r.cur].icon}${r.refund}` : '<span class="new">NEW</span>'}${r.pityHit ? ' · 천장' : ''}</span>
      ${pullWearBtn(r.item)}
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
  if (typeof PFX !== 'undefined') PFX.gain(); else bumpCoin(); // 누른 곳에서 도트 코인이 지갑으로 날아가요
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
  'quick-toggle': () => { state.quickOpen = !state.quickOpen; render(); }, // 홈 오른쪽 아래 바로가기 펼치기·접기
  'home-today': () => { const u = me(); if (u) homeTodayModal(u); },       // 바로가기 '오늘' 창
  'set-tab': el => { state[el.dataset.key] = el.dataset.tab; render(); },
  'claim-all': () => claimAll(),
  'go-card': el => { // 다른 화면으로 가서 그 화면의 카드 하나로 스크롤해요 (내 정보 메뉴)
    const sel = el.dataset.sel;
    if (el.dataset.today) state.recDay = null; // 퀘스트 '출발!'은 오늘 기록으로 가요
    go(el.dataset.to);
    setTimeout(() => { const t = sel && document.querySelector(sel); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80);
  },
  'rec-day': el => { const u = me(), d = Number(el.dataset.d); state.recDay = d ? addDays(recDay(u), d) : null; render(); },
  'set-tab-nav': el => { state[el.dataset.key] = el.dataset.tab; closeModal(); go(el.dataset.to); },
  'cur-info': el => { const u = me(); if (u && CURRENCY[el.dataset.k]) openModal(curInfoHTML(u, el.dataset.k)); },
  'guest-send-home': el => { // QA 2026-12-12: 놀러 온 손님 돌려보내기 (오늘만, 도감 기록은 그대로)
    const u = me(), k = el.dataset.k === 'friend' ? 'friend' : 'guest';
    const g = k === 'guest' ? guestToday(u) : friendGuestToday(u);
    if (!g) return closeModal();
    sendHome(u, k);
    saveDB(); closeModal(); render();
    toast(`👋 ${k === 'guest' ? g.name : `${g.nick}네 ${g.cat}`}가 집으로 돌아갔어요. 내일 또 놀러 올지도 몰라요`);
  },

  'check-in': () => {
    const u = me();
    const r = checkIn(u);
    if (!r) return;
    const xp = actionExp(u, 'attend');
    if (xp.exp) r.got.push(`경험치 +${xp.exp}`);
    saveDB(); render(); bumpCoin();
    Sound.play('stamp');
    confetti(26);
    const pfxOn = typeof PFX !== 'undefined' && PFX.ready && !PFX.reduced();
    openModal(`${pfxOn ? '<div class="modal-art pfx-stamp" role="img" aria-label="발바닥 도장"><i></i></div>' : '<div class="modal-art stamp-pop">🐾</div>'}
      <h3>출석 도장 쾅!</h3>
      <p>연속 <b>${r.streak}</b>일 · 이번 달 <b>${r.monthCount}</b>일째</p>
      ${r.notes.map(n => `<p class="small">${n}</p>`).join('')}
      <ul class="got-list">${r.got.map(g => `<li>${g}</li>`).join('')}</ul>
      <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">좋아요</button></div>`);
    if (pfxOn) PFX.stampPlay();
  },

  'claim-quest': el => {
    const u = me();
    const rows = questRows(u)[el.dataset.kind];
    const r = rows.find(x => x.id === el.dataset.id);
    if (!r || !r.ok || r.done) return;
    (el.dataset.kind === 'daily' ? u.quests.done : u.quests.wdone).push(r.id);
    grant(u, r.reward);
    const xp = actionExp(u, el.dataset.kind === 'daily' ? 'daily' : 'weekly');
    afterGain(`퀘스트 완료! ${rewardText(r.reward)}${expNote(xp)}`);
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
      afterGain(`시즌 패스 시작! ${se.item.name}이(가) 보관함에 들어왔어요. 홈 '꾸미기'에서 방에 달아 주세요`, 'ok');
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
    // 도트 연출(pixel-fx.js): 꿈속 문 열기 → 결과 창. 결과는 위에서 이미 저장했어요(중간에 넘겨도 안전)
    if (typeof PFX !== 'undefined' && PFX.ready) {
      PFX.dream({ results, type, onDone: () => {
        openModal(pullResultHTML(results, type));
        if (legend) { confetti(90); Sound.play('legend'); }
        render();
      } });
      return;
    }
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
    const price = cur === 'coins' ? LIMITED_COIN_PRICE[item.rank] : shardPriceOf(item);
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
      const inRoom = kind === 'guest' && el.dataset.room && guestToday(u) && guestToday(u).id === id;
      return openModal(`<div class="modal-art">${x.emoji}</div><h3>${x.name}</h3><p>${x.story}</p><p class="small muted">${sub}</p>
        ${inRoom ? `<div class="modal-actions two"><button class="btn btn-ghost" data-action="guest-send-home" data-k="guest">👋 집으로 돌려보내기</button><button class="btn btn-primary" data-action="close-modal">더 놀다 가</button></div>`
        : '<div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">닫기</button></div>'}`);
    }
    const item = kind === 'skin' ? skinById(id) : bgById(id);
    const own = owns(u, item);
    const on = kind === 'skin' ? u.skin === id : u.bg === id;
    const phase = limitedPhase(item);
    const how = own ? '' : item.limited
      ? (phase === 'paid-only' ? '한정 꿈(구름담요)에서만 나와요. 출시 1주 뒤 교환소에 열려요.' : '한정 꿈 또는 교환소에서 얻을 수 있어요.')
      : '상시 꿈에서 뽑거나 교환소에서 꿈조각으로 바꿀 수 있어요.';
    const effect = kind === 'skin' && item.rank ? `<p class="small"><b>능력치</b>: 장착하면 운동 코인·경험치 +${Math.round(RANKS[item.rank].bonus * 100)}%</p>` : '';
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
    if (el.dataset.keep) markPullWear(el); else closeModal(); saveDB(); render(); Sound.play('ok');
    toast(`${s.name}(으)로 갈아입었어요`);
  },
  'equip-bg': el => {
    const u = me(), id = el.dataset.id;
    if (id !== 'auto' && !owns(u, bgById(id))) return;
    u.bg = id;
    if (el.dataset.keep) markPullWear(el); else closeModal(); saveDB(); render(); Sound.play('ok');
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
    saveDB(); render(); bumpCoin();
    walkResultModal(w);
  },

  'meal-quick': el => {
    const u = me(), tag = el.dataset.tag;
    u.meals.push({ t: now(), kind: 'quick', tag, name: MEAL_TAGS[tag].name });
    const xp = actionExp(u, 'meal');
    saveDB(); render(); Sound.play('ok');
    toast(`${MEAL_TAGS[tag].emoji} ${MEAL_TAGS[tag].name}을(를) 기록했어요${expNote(xp)}`);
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
    const xp = actionExp(u, 'meal');
    closeModal(); saveDB(); render(); Sound.play('ok');
    toast(`${f.name} (${f.kcal}kcal)을 기록했어요${expNote(xp)}`);
  },
  'meal-photo-save': el => {
    const u = me();
    if (!state.pendingPhoto) return closeModal();
    const name = (document.querySelector('[data-photo-name]') || {}).value || '';
    u.meals.push({ t: now(), kind: 'photo', tag: el.dataset.tag, name: name.trim().slice(0, 30) || '사진 기록', photo: state.pendingPhoto });
    state.pendingPhoto = null;
    prunePhotos(u);
    const xp = actionExp(u, 'meal');
    closeModal(); saveDB(); render(); Sound.play('ok');
    toast(`사진으로 식단을 기록했어요 📷${expNote(xp)}`);
  },
  'meal-del': el => {
    const u = me(), t = Number(el.dataset.t);
    confirmModal({ art: '🗑️', title: '이 식단 기록을 지울까요?', text: '지운 기록은 되돌릴 수 없어요.', ok: '지우기', okClass: 'btn-danger', cancel: '그만두기',
      onOk: () => {
        const m = u.meals.find(x => x.t === t);
        if (m && m.cid && typeof econActionUndo === 'function') econActionUndo(u, m.cid); // ④-1: 서버 숫자에서도 빼요
        careUnmeal(u, t); u.meals = u.meals.filter(x => x.t !== t); saveDB(); render();
      } }); // 59번: 지운 끼니만큼 포만감을 되돌려요
  },
  water: el => {
    const u = me(), d = Number(el.dataset.d), k = dayKey();
    const before = u.water[k] || 0;
    u.water[k] = Math.max(0, before + d);
    const xp = d > 0 ? actionExp(u, 'water') : null;
    if (d < 0 && before > 0 && typeof econWaterUndo === 'function') econWaterUndo(u); // ④-1: 서버 숫자에서도 빼요
    saveDB(); render();
    if (d > 0) {
      Sound.play('water');
      const c = document.querySelector('[data-water-cat]');
      if (c) { c.classList.remove('drinking'); void c.offsetWidth; c.classList.add('drinking'); }
      toast((u.water[k] === WATER_GOAL ? `💧 오늘 물 ${WATER_GOAL}잔 달성! 헬냥이도 꿀꺽꿀꺽` : '💧 헬냥이도 같이 물을 마셨어요') + expNote(xp));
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
    const exp = workoutExp(u, sec);
    u.workouts.push({ t: now(), type: ex.id, sec, kcal: round1(kcal), coins, exp, test: true });
    u.coins += coins;
    gainExp(u, exp);
    afterGain(`테스트용으로 ${ex.name} 30분을 기록했어요 (+${coins}코인 · 경험치 +${exp})`);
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
  'dev-notes': el => { db.devNotes = el.checked; saveDB(); render(); },
  sfx: el => { const u = me(); u.settings.sfx = Number(el.value); saveDB(); render(); Sound.play('tick'); },
  bgm: el => { const u = me(); u.settings.bgm = Number(el.value); saveDB(); render(); Sound.syncBgm(); },
  notify: async el => {
    const u = me();
    if (el.checked && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch (e) { /* 무시 */ }
    }
    u.settings.notify = el.checked;
    saveDB(); render(); syncReminder(u);
    if (el.checked && (!('Notification' in window) || Notification.permission !== 'granted')) toast('브라우저 알림이 꺼져 있어서 앱 안에서만 알려 드려요');
    else if (el.checked) registerPeriodicReminder();
  },
  'notify-at': el => { const u = me(); u.settings.notifyAt = el.value || '19:00'; u.settings.notified = null; saveDB(); syncReminder(u); },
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
    const xp = actionExp(u, 'diary');
    closeModal(); saveDB(); render(); Sound.play('ok');
    toast(`일기를 저장했어요 📔${expNote(xp)}`);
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

/* ---------------------------------------------------------
   F25. 방꾸미기 (9번) → 71번 치장 보관함·방 배치 저장으로 넓혔어요: decor.js (꾸미기 도구·끌기·보관함 시트)
   --------------------------------------------------------- */

/* ---------------------------------------------------------
   F26. PWA: 홈 화면 설치 · 오프라인 · 앱이 닫혀 있을 때 알림
   sw.js 가 파일을 저장해 둬서 인터넷이 없어도 열려요. http(s) 주소에서만 동작해요 (file:// 은 안 돼요).
   --------------------------------------------------------- */
const pwa = { prompt: null, reg: null, sent: '' };
/** 안드로이드 앱(Capacitor)으로 열렸는지. 앱은 window.Capacitor 를 스스로 넣어 줘요. */
const isNativeApp = () => !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
const isStandalone = () => isNativeApp() || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  // 안드로이드 앱은 파일이 이미 앱 안에 있어요. 서비스 워커 캐시가 앱을 업데이트해도 예전 파일을 보여 줄 수 있어서 쓰지 않아요.
  if (isNativeApp()) return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    pwa.reg = reg;
    const u = me();
    if (u) { pwa.sent = ''; syncReminder(u); if (u.settings.notify) registerPeriodicReminder(); }
  }).catch(() => { /* 서비스 워커를 못 쓰면 그냥 웹으로 동작해요 */ });
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); // 브라우저 기본 배너 대신 설정 화면의 '설치' 버튼으로 띄워요
  pwa.prompt = e;
  if (state.view === 'settings') render();
});
window.addEventListener('appinstalled', () => { pwa.prompt = null; toast('홈 화면에 트윈핏을 설치했어요 🐾'); if (state.view === 'settings') render(); });
function installCard() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let body;
  if (isStandalone()) body = '<p class="small pass-status" style="margin:0">설치한 앱으로 쓰고 있어요 ✓</p>';
  else if (pwa.prompt) body = '<button class="btn btn-primary btn-block" data-action="install-app">📲 홈 화면에 설치하기</button>';
  else if (ios) body = '<p class="small muted" style="margin:0">Safari 아래쪽 <b>공유 버튼</b> → <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요.</p>';
  else body = '<p class="small muted" style="margin:0">브라우저 메뉴(⋮)에서 <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 눌러요. 이미 설치했거나 브라우저가 지원하지 않으면 버튼이 보이지 않아요.</p>';
  return `<section class="card">
    <div class="card-head"><h3>앱으로 설치</h3></div>
    <p class="small muted" style="margin:-4px 0 12px">휴대폰 홈 화면에 아이콘을 두고 앱처럼 열어요. 한 번 열고 나면 인터넷이 없어도 열려요.</p>
    ${body}
  </section>`;
}
featureActions['install-app'] = async () => {
  if (!pwa.prompt) return;
  pwa.prompt.prompt();
  try { await pwa.prompt.userChoice; } catch (e) { /* 무시 */ }
  pwa.prompt = null;
  render();
};
/* 서비스 워커는 localStorage 를 못 읽어서, 알림에 필요한 값만 보내 둬요 */
function syncReminder(u) {
  const sw = navigator.serviceWorker && (navigator.serviceWorker.controller || (pwa.reg && pwa.reg.active));
  if (!sw) return;
  const last = u.workouts.length ? u.workouts[u.workouts.length - 1] : null;
  const reminder = { notify: !!u.settings.notify, notifyAt: u.settings.notifyAt, exercisedDay: last ? dayKey(last.t) : null, notifiedDay: u.settings.notified };
  const key = JSON.stringify(reminder);
  if (key === pwa.sent) return;
  pwa.sent = key;
  sw.postMessage({ type: 'reminder', reminder });
}
async function swNotifiedToday() {
  try {
    const hit = await (await caches.open('twinfit-meta')).match('./__reminder.json');
    return !!hit && (await hit.json()).notifiedDay === dayKey(Date.now());
  } catch (e) { return false; }
}
async function registerPeriodicReminder() {
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!('periodicSync' in reg)) return false;
    const st = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (st.state !== 'granted') return false; // 크롬은 설치한 앱에서만 허락해요
    await reg.periodicSync.register('twinfit-reminder', { minInterval: 60 * 60 * 1000 });
    return true;
  } catch (e) { return false; }
}
/* 휴대폰 크롬은 페이지에서 new Notification() 을 막아서, 서비스 워커로 알림을 띄워요 */
function showNotice(body) {
  const opts = { body, icon: 'assets/icon-192.png', tag: 'twinfit-reminder' };
  const fallback = () => { try { new Notification('트윈핏', opts); } catch (e) { /* 일부 브라우저는 페이지에서 알림을 막아요 */ } };
  if (pwa.reg && pwa.reg.showNotification) pwa.reg.showNotification('트윈핏', opts).catch(fallback);
  else fallback();
}

/* ---------------------------------------------------------
   F27. 데이터 내보내기 · 가져오기 (JSON 백업 파일)
   브라우저 데이터를 지우면 기록이 사라지니까, 파일로 받아 두고 다른 기기에서도 되살릴 수 있어요.
   파일에는 비밀번호 해시가 들어 있어요. 백업 파일만 있으면 계정을 되살릴 수 있으니 잘 보관해야 해요.
   --------------------------------------------------------- */
const BACKUP_KIND = 'twinfit-user-backup';
const BACKUP_VERSION = 1;
function backupPayload(u) {
  return { kind: BACKUP_KIND, version: BACKUP_VERSION, app: '트윈핏 Twinfit', exportedAt: new Date().toISOString(), user: u };
}
/* 백업 파일은 밖에서 들어온 것이라 그대로 믿지 않아요 (2026-12-12 보안 점검)
   누가 고친 백업 파일을 받아서 가져오면, 그 안의 글자가 화면 HTML 에 그대로 들어가 스크립트가 돌 수 있었어요.
   - __proto__·constructor·prototype 키는 버려요 (객체의 프로토타입을 바꾸지 못하게)
   - 사진 칸(photo·proof)은 data:image 주소만 남겨요
   - 자유롭게 쓴 글(일기·식사 이름·그룹 이름과 소개·산책 이야기)은 화면에 그릴 때 esc() 로 막으니 길이만 줄여요
   - 그 밖의 글자에서는 HTML 을 만들 수 있는 < > " ' ` 를 지워요 (아이디·카탈로그 id 에는 원래 없는 글자예요)
   - 숫자 칸은 숫자로 맞추고, 카탈로그에 없는 식사 태그·스킨·배경은 버려요 (화면이 오류로 멈추지 않게) */
const BACKUP_MAX_BYTES = 20 * 1024 * 1024; // 사진 40장을 넣어도 2MB 안팎이에요
const IMPORT_BAD_KEYS = ['__proto__', 'constructor', 'prototype'];
const IMPORT_FREE_TEXT = ['diary.*.text', 'diary.*.a', 'diary.*.q', 'meals.*.name', 'walkLog.*.story', 'raids.myGroup.name', 'raids.myGroup.intro', 'friends.invitedBy'];
const IMPORT_TEXT_MAX = 2000;
const HTML_CHARS = /[<>"'`]/g;
const HTML_CHAR = /[<>"'`]/;
function cleanImported(v, path = '', depth = 0) {
  if (depth > 24) return undefined;
  if (Array.isArray(v)) {
    const p = path ? path + '.*' : '*';
    return v.map(x => cleanImported(x, p, depth + 1)).filter(x => x !== undefined);
  }
  if (v && typeof v === 'object') {
    const out = {};
    Object.keys(v).forEach(k => {
      if (IMPORT_BAD_KEYS.includes(k) || HTML_CHAR.test(k)) return;
      const x = k === 'photo' || k === 'proof' ? (safePhoto(v[k]) || undefined) : cleanImported(v[k], path ? `${path}.${k}` : k, depth + 1);
      if (x !== undefined) out[k] = x;
    });
    return out;
  }
  if (typeof v === 'string') return (IMPORT_FREE_TEXT.includes(path) ? v : v.replace(HTML_CHARS, '')).slice(0, IMPORT_TEXT_MAX);
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean' || v === null) return v;
  return undefined;
}
const IMPORT_ARRAYS = ['weightLog', 'workouts', 'skins', 'bgs', 'gachaLog', 'meals', 'diary', 'seasonItems', 'walkLog'];
const IMPORT_OBJECTS = ['care', 'inventory', 'water', 'attend', 'quests', 'ads', 'seasonPass', 'purchases', 'souvenirs', 'dex', 'roomPos', 'settings', 'league', 'expDay', 'friends', 'stage', 'rivals', 'raids', 'rest', 'guide', 'room'];
const IMPORT_COUNTERS = ['coins', 'blankets', 'shards', 'shields', 'pity', 'exp', 'lvRewarded', 'spentKRW'];
/** 값의 종류가 틀린 칸은 지워서 normalizeUser 가 기본값으로 채우게 하고, 숫자·카탈로그 값을 맞춰요 */
function fixImportedTypes(u) {
  IMPORT_ARRAYS.forEach(k => { if (u[k] !== undefined && !Array.isArray(u[k])) delete u[k]; });
  IMPORT_OBJECTS.forEach(k => { if (u[k] !== undefined && (!u[k] || typeof u[k] !== 'object' || Array.isArray(u[k]))) delete u[k]; });
  IMPORT_COUNTERS.forEach(k => { if (u[k] !== undefined) u[k] = Math.max(0, Number(u[k]) || 0); });
  if (u.walk !== undefined && (u.walk === null || typeof u.walk !== 'object' || !Number.isFinite(u.walk.startedAt))) u.walk = null;
  if (u.inventory) Object.keys(u.inventory).forEach(k => { u.inventory[k] = Math.max(0, Math.floor(Number(u.inventory[k]) || 0)); });
  if (u.workouts) {
    u.workouts = u.workouts.filter(w => w && typeof w === 'object' && Number.isFinite(w.t) && Number.isFinite(w.sec) && w.sec >= 0);
    u.workouts.forEach(w => { ['kcal', 'coins', 'exp'].forEach(k => { if (w[k] !== undefined) w[k] = Number(w[k]) || 0; }); if (typeof w.type !== 'string') w.type = 'walk'; });
  }
  if (u.meals) u.meals = u.meals.filter(m => m && Number.isFinite(m.t) && MEAL_TAGS[m.tag]);
  if (u.diary) u.diary = u.diary.filter(d => d && Number.isFinite(d.t));
  if (u.walkLog) u.walkLog = u.walkLog.filter(w => w && Number.isFinite(w.t));
  if (u.skins) { u.skins = u.skins.filter(id => skinById(id)); if (!u.skins.includes('basic')) u.skins.unshift('basic'); }
  if (u.skin !== undefined && !skinById(u.skin)) u.skin = 'basic';
  if (u.bgs) u.bgs = u.bgs.filter(id => bgById(id));
  if (u.bg !== undefined && u.bg !== 'auto' && !bgById(u.bg)) u.bg = 'auto';
  if (u.raids && u.raids.myGroup && !GROUP_EMBLEMS.includes(u.raids.myGroup.emblem)) u.raids.myGroup.emblem = GROUP_EMBLEMS[0];
  const s = u.settings;
  if (s) {
    ['sfx', 'bgm'].forEach(k => { if (s[k] !== undefined) s[k] = clamp(Number(s[k]) || 0, 0, 1); });
    if (s.notifyAt !== undefined && !/^\d{2}:\d{2}$/.test(s.notifyAt)) s.notifyAt = '19:00';
    if (s.height != null && !(Number.isFinite(s.height) && s.height >= 100 && s.height <= 250)) s.height = null;
    if (s.bmiMode !== undefined && !['shape', 'progress', 'number'].includes(s.bmiMode)) s.bmiMode = 'number';
  }
}
/** 백업 파일 글자를 읽어서 사용자 데이터를 돌려줘요. 잘못된 파일이면 이유를 담은 Error 를 던져요. */
function parseBackup(text) {
  if (typeof text !== 'string' || text.length > BACKUP_MAX_BYTES) throw new Error('백업 파일이 너무 커요. 트윈핏에서 내보낸 파일인지 확인해 주세요.');
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('백업 파일을 읽지 못했어요. 트윈핏에서 내보낸 .json 파일인지 확인해 주세요.'); }
  if (!data || data.kind !== BACKUP_KIND || !data.user || typeof data.user !== 'object' || Array.isArray(data.user)) throw new Error('트윈핏 백업 파일이 아니에요.');
  if (data.version > BACKUP_VERSION) throw new Error('더 새 버전의 트윈핏에서 만든 파일이에요. 앱을 새로 고친 뒤 다시 해 주세요.');
  // 아이디는 거르기 전에 확인해요. 글자를 지워서 받아 주면 아이디가 바뀌어서 예전 비밀번호 해시(아이디가 들어가요)가 안 맞아요
  if (!validId(data.user.id)) throw new Error('백업 파일의 아이디가 올바르지 않아요.');
  const u = cleanImported(data.user);
  if (![u.startWeight, u.targetWeight, u.currentWeight].every(validWeight)) throw new Error('백업 파일의 체중 값이 올바르지 않아요.');
  if (!Array.isArray(u.weightLog) || !Array.isArray(u.workouts)) throw new Error('백업 파일의 기록이 망가져 있어요.');
  fixImportedTypes(u);
  u.weightLog = u.weightLog.filter(d => d && Number.isFinite(d.t) && validWeight(d.w));
  if (!u.weightLog.length) u.weightLog = [{ t: Date.now(), w: u.currentWeight }];
  if (u.pwHash != null && !validPwHash(u.pwHash)) delete u.pwHash;
  u.active = null; // 진행 중이던 운동은 되살리지 않아요
  u.stageRun = null; // 진행 중이던 스테이지도요
  normalizeUser(u);
  const exportedAt = typeof data.exportedAt === 'string' && Number.isFinite(Date.parse(data.exportedAt)) ? data.exportedAt : null;
  return { user: u, exportedAt };
}
/** 파일 칸에서 고른 백업 파일을 읽어요. 너무 큰 파일은 읽기 전에 거절해요 */
async function readBackupFile(file) {
  if (file.size > BACKUP_MAX_BYTES) throw new Error('백업 파일이 너무 커요. 트윈핏에서 내보낸 파일인지 확인해 주세요.');
  return parseBackup(await readFileText(file));
}
function backupCard(u) {
  const last = u.lastBackup ? fmtDateLong(u.lastBackup) : null;
  const old = !u.lastBackup || now() - u.lastBackup > 14 * DAY_MS;
  return `<section class="card backup-card">
    <div class="card-head"><h3>기록 백업</h3>${last ? `<span class="small muted">마지막 백업 ${last}</span>` : ''}</div>
    <p class="small muted" style="margin:-4px 0 12px">${serverMode() ? '체중·운동 같은 기록은 아직 이 브라우저에만 저장돼요(서버로 옮기는 건 다음 단계예요). 브라우저 데이터를 지우면 사라지니 가끔 파일로 받아 두세요. 다른 기기에서는 같은 계정으로 들어간 뒤 여기 \'가져오기\'로 옮길 수 있어요.' : '기록은 이 브라우저에만 저장돼요. 브라우저 데이터를 지우면 사라지니 가끔 파일로 받아 두세요. 다른 기기에서는 로그인 화면의 \'백업 파일로 계정 되살리기\'로 옮길 수 있어요.'}</p>
    ${old ? `<p class="small backup-warn">${last ? '백업한 지 2주가 지났어요.' : '아직 백업한 적이 없어요.'}</p>` : ''}
    <div class="action-row even">
      <button class="btn btn-secondary" data-action="export-data">📤 내보내기</button>
      <label class="btn btn-ghost" role="button" tabindex="0">📥 가져오기<input type="file" accept="application/json,.json" hidden data-change="import-file"></label>
    </div>
    <p class="small muted" style="margin:10px 0 0">${serverMode() ? '백업 파일에는 체중 같은 건강 기록이 들어 있어요. 다른 사람에게 보내지 마세요.' : '백업 파일에는 비밀번호 확인용 값이 들어 있어요. 다른 사람에게 보내지 마세요.'}</p>
  </section>`;
}
/** 파일 내려받기. 안드로이드 앱의 웹 화면(WebView)은 내려받기를 못 해서, 파일을 만든 뒤 공유 창으로 넘겨요.
 *  돌려주는 값: 'download'(브라우저 내려받기) · 'shared'(앱 공유 창을 띄움). 공유 창을 그냥 닫으면 Error 를 던져요. */
async function downloadJSON(obj, name) {
  if (isNativeApp()) {
    const cap = window.Capacitor;
    const { uri } = await cap.nativePromise('Filesystem', 'writeFile', { path: name, data: JSON.stringify(obj), directory: 'CACHE', encoding: 'utf8' });
    await cap.nativePromise('Share', 'share', { title: '트윈핏 기록 백업', files: [uri], dialogTitle: '백업 파일을 저장하거나 보낼 곳을 고르세요' });
    return 'shared';
  }
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return 'download';
}
const readFileText = file => (file.text ? file.text() : new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsText(file); }));
Object.assign(featureActions, {
  'export-data': async () => {
    const u = me();
    let how;
    try { how = await downloadJSON(backupPayload(u), `twinfit-backup-${u.id}-${dayKey().replace(/-/g, '')}.json`); }
    catch (e) { toast('백업 파일을 저장하지 않았어요'); return; } // 앱 공유 창을 닫았거나 파일을 못 만들었어요
    u.lastBackup = now();
    saveDB();
    render();
    toast(how === 'shared' ? '백업 파일을 넘겼어요. 드라이브나 내 파일에 저장해 두세요 📤' : '백업 파일을 내려받았어요 📤');
  },
});
Object.assign(featureChanges, {
  /* 설정: 지금 계정에 백업 파일 내용을 덮어써요 (아이디·비밀번호는 지금 것을 그대로 둬요) */
  'import-file': async el => {
    const file = el.files && el.files[0];
    el.value = '';
    if (!file) return;
    const cur = me();
    if (cur.isDemo) { toast('체험 계정에는 가져올 수 없어요. 회원가입한 뒤 가져와 주세요.'); return; }
    let b;
    try { b = await readBackupFile(file); } catch (e) { toast(e.message); return; }
    confirmModal({
      art: '📥', title: '백업 파일로 바꿀까요?',
      text: `<b>${esc(nameOf(cur))}</b> 계정의 지금 기록을 백업 파일(${esc(nameOf(b.user))}, ${b.exportedAt ? fmtDateLong(Date.parse(b.exportedAt)) : '날짜 모름'})의 기록으로 바꿔요. 지금 기록은 사라지고 되돌릴 수 없어요. ${cur.acct ? '계정(닉네임·친구 코드)은 그대로예요.' : '아이디와 비밀번호는 그대로예요.'}`,
      ok: '바꾸기', okClass: 'btn-danger', cancel: '그만두기',
      onOk: () => {
        if (me() !== cur) return; // 그사이 다른 탭에서 로그아웃했거나 계정이 바뀌었어요
        const u = Object.assign(b.user, { id: cur.id, pwHash: cur.pwHash, nick: cur.nick, acct: cur.acct });
        if (!u.nick) delete u.nick;
        if (!u.acct) delete u.acct;
        delete u.isDemo;
        db.users[cur.id] = u;
        state.lastStage = null;
        saveDB(); render();
        toast('백업 파일의 기록을 가져왔어요 📥');
      },
    });
  },
  /* 로그인 화면: 이 브라우저에 없는 계정을 백업 파일로 되살려요 */
  'restore-file': async el => {
    const file = el.files && el.files[0];
    el.value = '';
    if (!file) return;
    let b;
    try { b = await readBackupFile(file); } catch (e) { toast(e.message); return; }
    const id = b.user.id;
    if (b.user.isDemo || id.toLowerCase() === DEMO_ID) { toast('체험 계정 백업은 되살릴 수 없어요.'); return; }
    // 비밀번호 확인값이 없으면 되살린 뒤 아무도 로그인할 수 없어요
    if (!validPwHash(b.user.pwHash)) { toast('백업 파일의 비밀번호 정보가 올바르지 않아요. 트윈핏에서 내보낸 파일인지 확인해 주세요.'); return; }
    if (userById(id)) { toast(`'${id}' 계정이 이미 있어요. 로그인한 뒤 설정 → 기록 백업에서 가져와 주세요.`); return; }
    confirmModal({
      art: '📂', title: `'${esc(id)}' 계정을 되살릴까요?`,
      text: `${b.exportedAt ? fmtDateLong(Date.parse(b.exportedAt)) + '에 ' : ''}백업한 기록으로 이 브라우저에 계정을 만들어요. 다음부터는 백업할 때 쓰던 비밀번호로 로그인해요.`,
      ok: '되살리기', cancel: '그만두기',
      onOk: () => {
        if (userById(id)) { toast(`'${id}' 계정이 이미 있어요.`); return; } // 그사이 다른 탭에서 같은 아이디가 생겼어요
        db.users[id] = b.user;
        db.session = id;
        state.lastStage = null;
        saveDB();
        toast(`${id}님의 기록을 되살렸어요. 다시 만나서 반가워요!`);
        go('home');
      },
    });
  },
});

/* F28. 처음 쓰는 사람 안내는 guide.js 로 옮겼어요 (기능 해금 · 헬냥이 안내서, 2026-12-12) */

/* ---------------------------------------------------------
   F29. 뽑기 기록 · 확률 정보 (#gachainfo)
   한국은 확률형 아이템의 확률 공개가 법적 의무라서, 모든 뽑기의 등급·아이템별 확률과
   천장·중복 환급 규칙을 한 화면에 모아 보여줘요. 뽑기 기록은 최근 300개까지 남아요.
   --------------------------------------------------------- */
function viewGachaInfo(u) {
  const tab = state.gachaInfoTab || 'log';
  return `${subHead('뽑기 기록 · 확률', '', 'dream')}
  ${segTabs('gachaInfoTab', [['log', '뽑기 기록'], ['odds', '확률 정보']], tab)}
  ${tab === 'odds' ? oddsHTML() : gachaLogHTML(u)}`;
}
function gachaLogHTML(u) {
  const filter = state.gachaLogFilter || 'all';
  const all = u.gachaLog.slice().reverse();
  const list = all.filter(x => filter === 'all' || x.type === filter);
  const shown = list.slice(0, state.gachaLogMore ? 300 : 50);
  const count = type => u.gachaLog.filter(x => x.type === type).length;
  const legends = u.gachaLog.filter(x => (anyItem(x.id) || {}).rank === 'legend').length;
  const chip = (id, label) => `<button class="chip${filter === id ? ' on' : ''}" data-action="gacha-filter" data-f="${id}" aria-pressed="${filter === id}">${label}</button>`;
  return `<section class="card">
    <div class="cur-grid">
      <div class="cur-tile"><span>한정 꿈</span><b class="num">${count('limited')}회</b></div>
      <div class="cur-tile"><span>상시 꿈</span><b class="num">${count('standard')}회</b></div>
      <div class="cur-tile"><span>전설</span><b class="num">${legends}번</b></div>
      <div class="cur-tile"><span>천장</span><b class="num">${u.pity} / ${GACHA.limited.pity}</b></div>
    </div>
  </section>
  <section class="card">
    <div class="card-head"><h3>최근 기록</h3><span class="small muted">최근 300개까지 남아요</span></div>
    <div class="chips">${chip('all', '전체')}${chip('limited', '한정 꿈')}${chip('standard', '상시 꿈')}</div>
    ${shown.length ? `<ul class="list glog">${shown.map(x => {
      const it = anyItem(x.id);
      if (!it) return '';
      const cur = x.type === 'limited' ? 'blankets' : 'shards';
      return `<li class="r-${it.rank}">
        <span class="glog-thumb">${itemThumb(it)}</span>
        <span class="li-main"><span class="li-title">${it.name} ${rankBadge(it.rank)}</span><span class="li-sub">${fmtDateTime(x.t)} · ${GACHA[x.type].name}${x.pityHit ? ' · 천장' : ''}</span></span>
        <span class="glog-note">${x.dup ? `중복${x.refund ? ` → ${CURRENCY[cur].icon}${x.refund}` : ''}` : '<span class="new">NEW</span>'}</span>
      </li>`;
    }).join('')}</ul>` : '<p class="empty">아직 뽑기 기록이 없어요.</p>'}
    ${list.length > shown.length ? '<button class="btn btn-ghost btn-block btn-sm" data-action="gacha-more">더 보기</button>' : ''}
  </section>`;
}
function oddsHTML() {
  const b = bannerAt();
  const section = type => {
    const g = GACHA[type];
    const rows = RANK_ORDER.filter(k => g.rates[k]).reverse().map(k => {
      let items;
      if (type === 'limited' && k === 'legend') items = [[skinById(b.skin), g.rates.legend]];
      else if (type === 'limited' && k === 'epic') {
        const pool = standardPool('epic');
        items = [[bgById(b.bg), g.rates.epic * g.featuredBgShare], ...pool.map(x => [x, (g.rates.epic * (1 - g.featuredBgShare)) / pool.length])];
      } else {
        const pool = standardPool(k);
        items = pool.map(x => [x, g.rates[k] / pool.length]);
      }
      return `<tr class="odds-rank"><th colspan="2">${rankBadge(k)} ${RANKS[k].name} <span class="num">${g.rates[k]}%</span></th></tr>`
        + items.map(([x, p]) => `<tr><td>${x.name}${x.limited ? ' <span class="small muted">(한정)</span>' : ''} <span class="small muted">${x.cat === 'skin' ? '스킨' : '배경'}</span></td><td class="num">${p.toFixed(3)}%</td></tr>`).join('');
    }).join('');
    return `<section class="card">
      <div class="card-head"><h3>${g.name}</h3><span class="small muted">1회 ${priceTag(g.currency, g.cost)}</span></div>
      ${type === 'limited' ? `<p class="small muted" style="margin:-4px 0 8px">지금 픽업: ${b.title} (${fmtMD(dayKey(b.start))} ~ ${fmtMD(dayKey(b.end - 1))})</p>` : ''}
      <table class="data-table odds-table"><tbody>${rows}</tbody></table>
      <ul class="odds-rules">
        ${type === 'limited'
          ? `<li>${g.pity}번째 뽑기까지 한정 스킨이 나오지 않으면 ${g.pity}번째에 확정으로 나와요 (천장).</li>
             <li>뽑은 횟수는 다음 한정 꿈으로 이월되고, 한정 스킨이 나오면 0으로 돌아가요.</li>
             <li>이미 가진 것이 나오면 구름담요로 돌려줘요: ${RANK_ORDER.map(k => `${RANKS[k].name} ${RANKS[k].refund}개`).join(' · ')}</li>
             <li>한정 스킨·배경은 출시 첫 ${LIMITED_PAID_ONLY_DAYS}일 동안 이 뽑기로만 얻을 수 있고, 그 뒤에는 교환소에서도 얻을 수 있어요.</li>`
          : `<li>이미 가진 것이 나오면 꿈조각으로 돌려줘요: ${RANK_ORDER.filter(k => g.rates[k]).map(k => `${RANKS[k].name} ${RANKS[k].shard}개`).join(' · ')}</li>
             <li>한정 스킨·배경은 나오지 않아요.</li>`}
      </ul>
    </section>`;
  };
  return `${section('limited')}${section('standard')}
  ${protoNote('확률은 뽑기 1회 기준이고, 소수점 넷째 자리에서 반올림했어요.')}
  ${protoNote('실제 출시 전에는 서버에서 뽑기를 처리하고 같은 표를 공개해요.', true)}`;
}
Object.assign(featureActions, {
  'gacha-filter': el => { state.gachaLogFilter = el.dataset.f; state.gachaLogMore = false; render(); },
  'gacha-more': () => { state.gachaLogMore = true; render(); },
});

/* ---------------------------------------------------------
   F30. 가상 주간 리그 (#league): 봇과 겨루는 하드 리그 · 노말 리그
   봇 기록은 '주 + 리그 + 티어'로 정해진 씨앗으로 만들어서, 새로 고쳐도 같은 상대가 나와요.
   봇은 한 주 동안 시간이 갈수록 기록이 올라가요. 주가 바뀌면 지난주 순위로 승급·강등하고 코인을 줘요.
   --------------------------------------------------------- */
function seededRng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function leagueBots(week, kind, tier) {
  const rng = seededRng(hashStr(`${week}|${kind}|${tier}`));
  const names = BOT_NAMES.slice();
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const base = LEAGUE.botBase[kind][tier];
  return names.slice(0, LEAGUE.size - 1).map(name => {
    const lazy = rng() < 0.12; // 가끔 거의 쉬는 봇도 있어요
    return { name, total: base * (lazy ? rng() * 0.25 : 0.3 + rng() * 1.3), pace: 0.6 + rng() * 0.9 };
  });
}
const weekFraction = (week, t = now()) => clamp((t - parseDay(week)) / (7 * DAY_MS), 0, 1);
function myLeagueScore(u, kind, week) {
  const s = statsIn(u, rangeOfWeek(week));
  return kind === 'hard' ? Math.round(s.kcal) : Math.round((s.exMin / (u.settings.weeklyGoal || LEAGUE.weeklyGoalDefault)) * 100);
}
/** 순위표: [{ name, score, me }] 높은 순. f = 그 주가 얼마나 지났는지(0~1) */
function leagueTable(u, kind, week = u.league.week, tier = u.league.tier[kind], f = weekFraction(week)) {
  const rows = leagueBots(week, kind, tier).map(b => ({ name: b.name, score: Math.round(b.total * Math.pow(f, b.pace)), me: false }));
  rows.push({ name: nameOf(u), score: myLeagueScore(u, kind, week), me: true });
  // 점수가 같으면 나를 위에 둬요
  return rows.sort((a, b) => b.score - a.score || (b.me ? 1 : 0) - (a.me ? 1 : 0));
}
const leagueReward = rank => ({ coins: LEAGUE.rewards.find(r => rank <= r.upTo).coins });
function leagueMove(rank, tier) {
  if (rank <= LEAGUE.promote && tier < LEAGUE_TIERS.length - 1) return 1;
  if (rank > LEAGUE.size - LEAGUE.demote && tier > 0) return -1;
  return 0;
}
/** 주가 바뀌었으면 지난주를 마감해요 (순위 → 승급·강등 → 코인). 여러 주를 건너뛰었으면 마지막으로 참가한 주만 마감해요. */
function syncLeague(u) {
  const cur = weekKey(), L = u.league;
  if (L.week === cur) return;
  if (L.week && cur > L.week) { // 테스트 도구로 날짜를 되돌렸을 때는 마감하지 않고 이번 주로 맞춰요
    const items = Object.keys(LEAGUE_KINDS).map(kind => {
      const tier = L.tier[kind];
      const rank = leagueTable(u, kind, L.week, tier, 1).findIndex(r => r.me) + 1;
      const move = leagueMove(rank, tier);
      const reward = leagueReward(rank);
      grant(u, reward);
      L.tier[kind] = tier + move;
      return { kind, tier, rank, move, reward, score: myLeagueScore(u, kind, L.week) };
    });
    L.history.unshift({ week: L.week, items });
    if (L.history.length > 12) L.history.length = 12;
    L.result = { week: L.week, items };
  }
  L.week = cur;
  if (u.settings.weeklyGoalNext) { u.settings.weeklyGoal = u.settings.weeklyGoalNext; u.settings.weeklyGoalNext = null; }
  if (typeof saveDB === 'function') saveDB();
}
function leagueTileSub(u) {
  const rank = leagueTable(u, 'hard').findIndex(r => r.me) + 1;
  return `하드 ${rank}위`;
}
/* 지난주 결과 창 (홈에서 한 번 보여줘요) */
function showLeagueResult() {
  const u = me();
  if (!u || !u.league.result || state.view !== 'home' || tour.i >= 0 || document.getElementById('modal-root').childElementCount) return;
  const r = u.league.result;
  u.league.result = null;
  saveDB();
  const line = x => {
    const T = LEAGUE_TIERS, k = LEAGUE_KINDS[x.kind];
    const mv = x.move > 0 ? `<b class="up">승급!</b> ${T[x.tier].name} → ${T[x.tier + 1].emoji} ${T[x.tier + 1].name}`
      : x.move < 0 ? `<b class="down">강등</b> ${T[x.tier].name} → ${T[x.tier - 1].emoji} ${T[x.tier - 1].name}` : `${T[x.tier].emoji} ${T[x.tier].name} 유지`;
    return `<li><b>${k.name}</b> ${x.rank}위 · ${fmtInt(x.score)}${k.unit}<br>${mv} · 코인 +${x.reward.coins}</li>`;
  };
  if (r.items.some(x => x.move > 0)) confetti(50);
  bumpCoin();
  openModal(`<div class="modal-art">🏆</div>
    <h3>지난주 리그 결과</h3>
    <p class="small muted">${fmtMD(r.week)} 주</p>
    <ul class="got-list league-result">${r.items.map(line).join('')}</ul>
    <div class="modal-actions two"><button class="btn btn-ghost" data-action="close-modal">확인</button><button class="btn btn-primary" data-action="modal-nav" data-to="league">이번 주 리그</button></div>`);
}
function viewLeague(u) {
  const kind = state.leagueTab || 'hard', K = LEAGUE_KINDS[kind];
  const wk = u.league.week, end = parseDay(addDays(wk, 7));
  const summary = Object.keys(LEAGUE_KINDS).map(k => {
    const tbl = leagueTable(u, k), rank = tbl.findIndex(r => r.me) + 1, T = LEAGUE_TIERS[u.league.tier[k]];
    const zone = leagueMove(rank, u.league.tier[k]);
    return `<button class="lg-sum${k === kind ? ' on' : ''}" data-action="set-tab" data-key="leagueTab" data-tab="${k}">
      <span class="small muted">${LEAGUE_KINDS[k].name}</span>
      <span class="lg-tier">${T.emoji} ${T.name}</span>
      <b class="num">${rank}위 <small>/ ${tbl.length}</small></b>
      <span class="small ${zone > 0 ? 'up' : zone < 0 ? 'down' : 'muted'}">${zone > 0 ? '승급권' : zone < 0 ? '강등권' : '유지권'} · ${fmtInt(tbl[rank - 1].score)}${LEAGUE_KINDS[k].unit}</span>
    </button>`;
  }).join('');
  const tier = u.league.tier[kind], tbl = leagueTable(u, kind);
  const rows = tbl.map((r, i) => {
    const rank = i + 1, mv = leagueMove(rank, tier);
    return `<li class="${r.me ? 'me' : ''}${mv > 0 ? ' z-up' : mv < 0 ? ' z-down' : ''}">
      <span class="lg-rank num">${rank}</span><span class="lg-name">${r.me ? `${esc(r.name)} (나)` : r.name}</span><b class="num">${fmtInt(r.score)}<small>${K.unit}</small></b>
    </li>`;
  }).join('');
  const goal = u.settings.weeklyGoal, next = u.settings.weeklyGoalNext;
  return `${subHead('주간 리그', '두 리그의 기록을 함께 비교해 봐요', 'together')}
  <div class="lg-sums">${summary}</div>
  <section class="card">
    <div class="card-head"><h3>${K.name} · ${LEAGUE_TIERS[tier].emoji} ${LEAGUE_TIERS[tier].name}</h3><span class="small muted">${fmtLeft(end - now())} 남음</span></div>
    <p class="small muted" style="margin:-4px 0 10px">${K.desc}. 위 ${LEAGUE.promote}명은 승급, 아래 ${LEAGUE.demote}명은 강등돼요.</p>
    <ol class="lg-list">${rows}</ol>
    <p class="small muted lg-reward">순위 보상: ${LEAGUE.rewards.map((r, i) => `${i ? LEAGUE.rewards[i - 1].upTo + 1 + '~' : ''}${r.upTo}위 코인 ${r.coins}`).join(' · ')}</p>
  </section>
  ${kind === 'normal' ? `<section class="card">
    <div class="card-head"><h3>내 주간 운동 목표</h3><b class="num">${goal}분</b></div>
    <form data-form="league-goal" class="height-form" novalidate>
      <label class="field"><span>새 목표 (분, 다음 주부터)</span><div class="input-unit min"><input name="g" type="number" inputmode="numeric" min="30" max="1200" step="10" value="${next || goal}"></div></label>
      <p class="form-error" hidden></p>
      <button class="btn btn-secondary btn-sm" type="submit">저장</button>
    </form>
    ${next ? `<p class="small muted" style="margin:8px 0 0">다음 주부터 ${next}분으로 바뀌어요.</p>` : ''}
  </section>` : ''}
  ${u.league.history.length ? `<section class="card">
    <div class="card-head"><h3>지난 리그</h3></div>
    <ul class="list lg-hist">${u.league.history.slice(0, 6).map(h => `<li><span class="li-main"><span class="li-title">${fmtMD(h.week)} 주</span>
      <span class="li-sub">${h.items.map(x => `${LEAGUE_KINDS[x.kind].name} ${LEAGUE_TIERS[x.tier].emoji} ${x.rank}위${x.move > 0 ? ' ↑' : x.move < 0 ? ' ↓' : ''}`).join(' · ')}</span></span></li>`).join('')}</ul>
  </section>` : ''}
  ${protoNote('지금은 봇과 겨루는 연습 리그예요.')}
  ${protoNote('친구·그룹과 겨루는 진짜 리그는 서버가 생기면 붙여요. 티어·보상은 임시값이에요.', true)}`;
}
featureForms['league-goal'] = f => {
  const u = me(), g = Math.round(Number(f.elements.g.value));
  if (!Number.isFinite(g) || g < 30 || g > 1200) return showError(f, '목표는 30~1200분 사이로 정해 주세요.');
  u.settings.weeklyGoalNext = g === u.settings.weeklyGoal ? null : g;
  saveDB(); render();
  toast(u.settings.weeklyGoalNext ? `다음 주부터 주간 목표가 ${g}분이 돼요` : '목표를 그대로 둘게요');
};

/* ---------------------------------------------------------
   F31. 다크 모드: db.theme = 'system' | 'light' | 'dark' (기기 설정이라 계정마다가 아니라 브라우저 전체에 적용)
   --------------------------------------------------------- */
const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const pref = db.theme || 'system';
  const dark = pref === 'dark' || (pref === 'system' && darkQuery && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? '#1F1916' : '#FFF6EC';
}
if (darkQuery) {
  const onChange = () => { if ((db.theme || 'system') === 'system') applyTheme(); };
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', onChange); else darkQuery.addListener(onChange);
}
featureActions['set-theme'] = el => {
  db.theme = el.dataset.val;
  saveDB(); applyTheme(); render();
  toast({ system: '기기 설정에 맞춰 화면 밝기가 바뀌어요', light: '밝은 화면으로 바꿨어요', dark: '어두운 화면으로 바꿨어요' }[db.theme]);
};

/* ---------------------------------------------------------
   F31b. 전체화면 모드: db.fullscreen (기기 설정이라 브라우저 전체에 적용, 2026-12-12)
   - 휴대폰 브라우저의 주소창·상태바를 숨겨 화면을 넓게 써요 (Fullscreen API).
   - 브라우저 규칙상 화면을 눌러야만 켤 수 있어요. 켜 둔 채 앱을 다시 열면 첫 터치 때 다시 켜요.
   - 쓰는 도중 뒤로 가기 등으로 빠져나가면, 그 접속 동안은 다시 켜지 않아요(사용자와 싸우지 않게).
   - 아이폰 Safari처럼 지원하지 않는 브라우저에서는 홈 화면에 추가하는 방법을 안내해요.
   - 홈 화면에 설치한 앱(standalone/fullscreen)으로 열었으면 이미 주소창이 없어서 상단 버튼을 숨겨요.
   --------------------------------------------------------- */
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
function fsSupported() {
  const d = document.documentElement;
  return !!(d.requestFullscreen || d.webkitRequestFullscreen) && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
}
/** 설치한 앱으로 열려 있어 주소창이 없는지 (전체화면 API로 켠 것과 구분해요) */
const inAppWindow = () => isStandalone() || (window.matchMedia('(display-mode: fullscreen)').matches && !fsEl());
/** 상단 바에 전체화면 버튼을 보여 줄지 */
const showFsButton = () => fsSupported() && !inAppWindow();
function enterFullscreen() {
  const d = document.documentElement;
  const req = d.requestFullscreen || d.webkitRequestFullscreen;
  if (!req) return Promise.reject(new Error('unsupported'));
  try {
    const p = req.call(d, { navigationUI: 'hide' });
    // 앱 안 미리보기 창처럼 대답 없이 멈추는 브라우저가 있어서, 2초 안에 안 켜지면 실패로 봐요
    const wait = new Promise((ok, no) => setTimeout(() => (fsEl() ? ok() : no(new Error('timeout'))), 2000));
    return Promise.race([p && p.then ? p : wait, wait]).then(() => {
      // 안드로이드는 전체화면일 때만 세로 고정이 돼요. 안 되면 그냥 둬요
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => {});
    });
  } catch (e) { return Promise.reject(e); }
}
function exitFullscreen() {
  const ex = document.exitFullscreen || document.webkitExitFullscreen;
  if (!ex || !fsEl()) return;
  try { const p = ex.call(document); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 무시 */ }
}
const FS_ICON = {
  on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
};
function fsButton() {
  if (!showFsButton()) return '';
  const on = !!fsEl();
  return `<button class="fs-btn" data-action="toggle-fullscreen" aria-pressed="${on}" aria-label="${on ? '전체화면 끄기' : '전체화면으로 보기'}">${on ? FS_ICON.off : FS_ICON.on}</button>`;
}
/** 설정 › 화면 카드 안의 전체화면 줄 */
function fullscreenRow() {
  let body;
  if (inAppWindow()) body = '<p class="small pass-status" style="margin:0">설치한 앱으로 열어서 이미 주소창 없이 넓게 보고 있어요 ✓</p>';
  else if (fsSupported()) body = `<label class="switch-row"><span><b>전체화면으로 보기</b><span class="small muted">주소창과 상태바를 숨겨 화면을 넓게 써요. 켜 두면 다음에 앱을 열 때 첫 터치에 다시 전체화면이 돼요. 내 얼굴 옆 버튼이나 뒤로 가기로도 끌 수 있어요</span></span><input type="checkbox" class="switch" data-change="fullscreen"${db.fullscreen ? ' checked' : ''}></label>`;
  else body = '<p class="small muted" style="margin:0"><b>전체화면</b> · 이 브라우저는 전체화면을 지원하지 않아요. 아이폰은 Safari 아래쪽 <b>공유 버튼</b> → <b>홈 화면에 추가</b>로 설치해서 열면 주소창 없이 넓게 볼 수 있어요.</p>';
  return `<div class="fs-row">${body}</div>`;
}
function setFullscreen(on) {
  if (!on) { db.fullscreen = false; saveDB(); exitFullscreen(); return; }
  if (!fsSupported()) { toast('이 브라우저는 전체화면을 지원하지 않아요. 홈 화면에 추가해서 열어 보세요'); return; }
  enterFullscreen().then(() => {
    db.fullscreen = true; saveDB();
    toast('전체화면으로 바꿨어요. 끄려면 내 얼굴 옆 버튼이나 뒤로 가기를 눌러요');
  }).catch(() => { toast('지금은 전체화면을 켤 수 없어요'); syncFullscreenUI(); });
}
featureActions['toggle-fullscreen'] = () => setFullscreen(!fsEl());
featureChanges.fullscreen = el => setFullscreen(el.checked);
/** 화면 전체를 다시 그리지 않고 버튼·스위치 모양만 맞춰요 */
function syncFullscreenUI() {
  const on = !!fsEl();
  document.documentElement.classList.toggle('is-fullscreen', on);
  document.querySelectorAll('[data-action="toggle-fullscreen"]').forEach(b => {
    b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', on ? '전체화면 끄기' : '전체화면으로 보기');
    b.innerHTML = on ? FS_ICON.off : FS_ICON.on;
  });
  const sw = document.querySelector('[data-change="fullscreen"]');
  if (sw) sw.checked = !!db.fullscreen;
}
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, syncFullscreenUI));
/** 켜 둔 채 앱을 다시 열면, 첫 터치 때 전체화면을 다시 켜요 (접속마다 한 번만) */
function armFullscreenRestore() {
  if (!db.fullscreen || !fsSupported() || fsEl() || inAppWindow()) return;
  const once = e => {
    document.removeEventListener('click', once, true);
    const own = e.target.closest && e.target.closest('[data-action="toggle-fullscreen"], [data-change="fullscreen"], label');
    if (own && (own.tagName !== 'LABEL' || own.querySelector('[data-change="fullscreen"]'))) return; // 전체화면 버튼·스위치는 직접 처리해요
    if (db.fullscreen && !fsEl()) enterFullscreen().catch(() => {});
  };
  document.addEventListener('click', once, true);
}

/* ---------------------------------------------------------
   F32. 친구 (#friends, #visit): 33~44번을 봇 친구로 미리 보기
   진짜 친구는 서버가 필요해서, 지금은 catalog.js 의 FRIEND_BOTS 와 친구를 맺어요.
   봇의 하루 운동·응원·선물은 '봇 + 날짜' 씨앗으로 정해서, 새로 고쳐도 같은 결과가 나와요.
   --------------------------------------------------------- */
const botById = id => FRIEND_BOTS.find(b => b.id === id);
const friendBots = u => u.friends.list.map(botById).filter(Boolean);
const isFriend = (u, id) => u.friends.list.includes(id);
// 친구 코드 겸 초대 코드 (33·44번). 봇은 'bot:' 을 붙여서 사람 아이디와 겹치지 않게 해요.
const inviteCode = id => 'TF' + (hashStr('invite:' + id) % 60466176).toString(36).toUpperCase().padStart(5, '0');
const botCode = b => inviteCode('bot:' + b.id);

function normalizeFriends(u) {
  u.friends = Object.assign({
    list: [], since: {}, blocked: [], privacy: 'friends',
    day: null, sent: {}, got: {},                // 오늘 보낸 것·받은 것 (날이 바뀌면 비워요)
    quest: null, duel: null, duelLog: [], duelResult: null, giftLog: [],
    guestDex: {}, invitedBy: null, invited: 0,
    fav: [],                                     // ⭐ 즐겨찾기한 친구 (QA 2026-12-12: 친구를 나열만 하지 말고 나눠 보기)
  }, u.friends || {});
}
/** 날이 바뀌면 하루 횟수를, 주가 바뀌면 친구 퀘스트를 새로 시작하고, 끝난 대결을 마감해요 */
function syncFriends(u) {
  const F = u.friends, d = dayKey();
  if (F.day !== d) { F.day = d; F.sent = { pet: [], cheer: [], nudge: [], visit: [], gift: [] }; F.got = { cheers: 0, gifts: [] }; }
  if (F.quest && F.quest.week !== weekKey()) F.quest = null;
  settleDuel(u);
  return F;
}

/* 봇 친구의 하루 운동: 7~21시 사이에 운동을 마쳐요 */
function botDay(bot, day) {
  const rng = seededRng(hashStr(`${bot.id}|${day}`));
  const active = rng() < bot.days / 7;
  const ex = EXERCISES[Math.floor(rng() * EXERCISES.length)];
  const min = Math.round(bot.mins * (0.6 + rng() * 0.8));
  const at = parseDay(day) + (7 + rng() * 14) * 3600000;
  return { active, ex, min, kcal: active ? Math.round(kcalOf(ex, min * 60)) : 0, at };
}
const botDoneToday = (bot, t = now()) => { const b = botDay(bot, dayKey(t)); return b.active && b.at <= t ? b : null; };
/** [from, to) 사이에 t 까지 마친 봇의 운동 합계 */
function botStatsIn(bot, [from, to], t = now()) {
  let min = 0, kcal = 0;
  for (let d = dayKey(from); parseDay(d) < to; d = addDays(d, 1)) {
    const b = botDay(bot, d);
    if (b.active && b.at >= from && b.at < to && b.at <= t) { min += b.min; kcal += b.kcal; }
  }
  return { min, kcal };
}
const chance = (key, p) => seededRng(hashStr(key))() < p;

/* ---------- 33·34번: 친구 맺기 · 끊기 · 차단 · 신고 ---------- */
/** 오류가 있으면 문장을, 성공하면 null 을 돌려줘요 */
function addFriend(u, id) {
  const F = u.friends;
  if (!botById(id)) return '없는 친구예요.';
  if (F.blocked.includes(id)) return '차단한 친구예요. 차단을 풀면 친구를 맺을 수 있어요.';
  if (F.list.includes(id)) return '이미 친구예요.';
  if (F.list.length >= FRIEND.max) return `친구는 ${FRIEND.max}명까지 맺을 수 있어요.`;
  F.list.push(id);
  F.since[id] = now();
  return null;
}
function removeFriend(u, id) {
  const F = u.friends;
  F.list = F.list.filter(x => x !== id);
  delete F.since[id];
  F.fav = (F.fav || []).filter(x => x !== id);
  if (F.quest && F.quest.with === id && !F.quest.claimed) F.quest = null; // 짝이 없어지면 이번 주 퀘스트도 없어져요
  if (F.duel && F.duel.with === id) F.duel = null;                      // 진행 중인 대결은 보상 없이 끝나요
  if (u.rivals) { delete u.rivals.inbox[id]; delete u.rivals.out[id]; } // 진행 중인 도전장도 없어져요 (46번)
}
function blockFriend(u, id) {
  removeFriend(u, id);
  if (!u.friends.blocked.includes(id)) u.friends.blocked.push(id);
}

/* ---------- 36·38번: 쓰다듬기 · 응원 · 깨우기 ---------- */
const sentCount = F => F.sent.pet.length + F.sent.cheer.length;
function sendLove(u, id, kind) { // kind: 'pet' | 'cheer'
  const F = syncFriends(u);
  if (!isFriend(u, id)) return '친구에게만 보낼 수 있어요.';
  if (F.sent[kind].includes(id)) return kind === 'pet' ? '오늘은 이미 쓰다듬었어요.' : '오늘은 이미 응원했어요.';
  if (sentCount(F) >= FRIEND.sendPerDay) return `쓰다듬기·응원은 하루 ${FRIEND.sendPerDay}번까지 보낼 수 있어요.`;
  F.sent[kind].push(id);
  return null;
}
function nudgeFriend(u, id) {
  const F = syncFriends(u), bot = botById(id);
  if (!isFriend(u, id)) return '친구만 깨울 수 있어요.';
  if (botDoneToday(bot)) return '오늘은 이미 운동했어요.';
  if (botRestDay(bot, dayKey())) return '오늘은 휴식일이라 낮잠 중이에요. 깨우지 말아 주세요 💤';
  if (F.sent.nudge.includes(id)) return '오늘은 이미 깨웠어요.';
  if (F.sent.nudge.length >= FRIEND.nudgePerDay) return `깨우기는 하루 ${FRIEND.nudgePerDay}번까지 할 수 있어요.`;
  F.sent.nudge.push(id);
  return null;
}
/** 봇 친구가 오늘 나에게 보낸 쓰다듬기·응원 */
const cheersToday = u => friendBots(u).filter(b => chance(`cheer|${b.id}|${u.id}|${dayKey()}`, FRIEND.botCheerChance));
const cheersClaimable = u => Math.max(0, Math.min(cheersToday(u).length, FRIEND.recvMaxPerDay) - syncFriends(u).got.cheers);
function claimCheers(u) {
  const n = cheersClaimable(u);
  if (!n) return null;
  const reward = { coins: n * FRIEND.recvCoins }; // [확정] 코인만
  u.friends.got.cheers += n;
  grant(u, reward);
  return reward;
}

/* ---------- 43번: 선물 (기념품·가구·치장템까지, 재화·스킨은 안 돼요) ---------- */
const seasonItemOf = sid => SEASON_ITEMS[Number(String(sid).split('-')[1])];
function giftables(u) {
  return [
    ...SOUVENIRS.map(s => ({ kind: 'souvenir', id: s.id, name: s.name, emoji: s.emoji, n: storedCount(u, 'souv:' + s.id) })),
    ...ITEMS.map(i => ({ kind: 'item', id: i.id, name: i.name, emoji: i.emoji, n: storedCount(u, 'item:' + i.id) })),
    ...u.seasonItems.filter(seasonItemOf).map(sid => ({ kind: 'season', id: sid, name: seasonItemOf(sid).name, emoji: seasonItemOf(sid).emoji, n: storedCount(u, 'mobile:' + sid) })),
  ].filter(g => g.n > 0); // 71번: 보관함에 있는 것만 (방에 놓인 건 먼저 보관함에 넣어요)
}
function giftInfo(kind, id) {
  if (kind === 'souvenir') { const s = SOUVENIRS.find(x => x.id === id); return s && { name: s.name, emoji: s.emoji }; }
  if (kind === 'item') { const i = itemById(id); return i && { name: i.name, emoji: i.emoji }; }
  if (kind === 'season') { const s = seasonItemOf(id); return s && { name: s.name, emoji: s.emoji }; }
  return null; // 재화·스킨 같은 다른 종류는 선물할 수 없어요
}
function sendGift(u, id, kind, gid) {
  const F = syncFriends(u);
  if (!isFriend(u, id)) return '친구에게만 선물할 수 있어요.';
  if (!giftables(u).some(g => g.kind === kind && g.id === gid)) return '선물할 수 없는 물건이에요.';
  if (F.sent.gift.includes(id)) return '이 친구에게는 오늘 이미 선물했어요.';
  if (F.sent.gift.length >= FRIEND.giftPerDay) return `선물은 하루 ${FRIEND.giftPerDay}번까지 보낼 수 있어요.`;
  if (kind === 'souvenir') { if (--u.souvenirs[gid] <= 0) delete u.souvenirs[gid]; }
  else if (kind === 'item') { if (--u.inventory[gid] <= 0) delete u.inventory[gid]; }
  else u.seasonItems = u.seasonItems.filter(x => x !== gid);
  F.sent.gift.push(id);
  F.giftLog.unshift({ t: now(), dir: 'out', who: id, kind, id: gid });
  if (F.giftLog.length > 30) F.giftLog.length = 30;
  return null;
}
/** 봇 친구가 오늘 보낸 선물 (흔한 기념품이나 가구) */
function giftsToday(u) {
  const pool = [...SOUVENIRS.filter(s => s.rank === 'normal' || s.rank === 'rare').map(s => ['souvenir', s.id]), ...ITEMS.filter(i => i.slot).map(i => ['item', i.id])];
  return friendBots(u).map(b => {
    const rng = seededRng(hashStr(`gift|${b.id}|${u.id}|${dayKey()}`));
    if (rng() >= FRIEND.botGiftChance) return null;
    const [kind, id] = pool[Math.floor(rng() * pool.length)];
    return { from: b.id, kind, id };
  }).filter(Boolean);
}
const giftsClaimable = u => giftsToday(u).filter(g => !syncFriends(u).got.gifts.includes(g.from));
function claimGift(u, from) {
  const g = giftsClaimable(u).find(x => x.from === from);
  if (!g) return null;
  if (g.kind === 'souvenir') u.souvenirs[g.id] = (u.souvenirs[g.id] || 0) + 1;
  else u.inventory[g.id] = (u.inventory[g.id] || 0) + 1;
  u.friends.got.gifts.push(from);
  u.friends.giftLog.unshift({ t: now(), dir: 'in', who: from, kind: g.kind, id: g.id });
  if (u.friends.giftLog.length > 30) u.friends.giftLog.length = 30;
  return g;
}
const friendInboxCount = u => (cheersClaimable(u) > 0 ? 1 : 0) + giftsClaimable(u).length + (isOpen(u, 'rival') ? rivalInboxCount(u) : 0);

/* ---------- 39번: 친구 퀘스트 (둘이 합쳐 한 주 목표) ---------- */
function setQuestPartner(u, id) {
  const F = syncFriends(u);
  if (!isFriend(u, id)) return '친구와만 짝이 될 수 있어요.';
  if (F.quest) return '이번 주 짝은 이미 정했어요.';
  F.quest = { week: weekKey(), with: id, claimed: false };
  return null;
}
function questProgress(u) {
  const Q = syncFriends(u).quest;
  if (!Q) return null;
  const range = rangeOfWeek(Q.week), bot = botById(Q.with);
  const mine = Math.floor(statsIn(u, range).exMin), theirs = bot ? botStatsIn(bot, range).min : 0;
  return { mine, theirs, total: mine + theirs, goal: FRIEND.quest.goalMin, done: mine + theirs >= FRIEND.quest.goalMin, claimed: Q.claimed };
}
function claimQuest(u) {
  const q = questProgress(u);
  if (!q || !q.done || q.claimed) return null;
  u.friends.quest.claimed = true;
  grant(u, FRIEND.quest.reward); // [확정] 코인만
  return FRIEND.quest.reward;
}

/* ---------- 40번: 1:1 친구 대결 (7일, 하드·노말) ---------- */
function startDuel(u, id, kind) {
  const F = syncFriends(u);
  if (!isFriend(u, id)) return '친구와만 대결할 수 있어요.';
  if (F.duel) return '진행 중인 대결이 끝나야 새로 신청할 수 있어요.';
  if (!LEAGUE_KINDS[kind]) return '대결 방식을 골라 주세요.';
  const t = now();
  F.duel = { with: id, kind, start: t, end: t + FRIEND.duel.days * DAY_MS };
  return null;
}
function duelScores(u, D, t = now()) {
  const bot = botById(D.with), upto = Math.min(t, D.end);
  const mine = statsIn(u, [D.start, upto]), theirs = botStatsIn(bot, [D.start, D.end], upto);
  if (D.kind === 'hard') return { me: Math.round(mine.kcal), them: theirs.kcal };
  return { me: Math.round((mine.exMin / (u.settings.weeklyGoal || LEAGUE.weeklyGoalDefault)) * 100), them: Math.round((theirs.min / bot.goal) * 100) };
}
function settleDuel(u) {
  const F = u.friends, D = F.duel;
  if (!D || now() < D.end) return null;
  const s = duelScores(u, D, D.end);
  const outcome = s.me > s.them ? 'win' : s.me < s.them ? 'lose' : 'draw';
  const reward = FRIEND.duel[outcome]; // 코인만
  grant(u, reward);
  const entry = { with: D.with, kind: D.kind, start: D.start, end: D.end, me: s.me, them: s.them, outcome, reward };
  F.duelLog.unshift(entry);
  if (F.duelLog.length > 10) F.duelLog.length = 10;
  F.duel = null;
  F.duelResult = entry;
  return entry;
}

/* ---------- 41번: 친구 순위표 ---------- */
function friendRanking(u, kind, week = weekKey()) {
  const range = rangeOfWeek(week);
  const rows = friendBots(u).map(b => {
    const s = botStatsIn(b, range);
    return { id: b.id, name: b.nick, score: kind === 'hard' ? s.kcal : Math.round((s.min / b.goal) * 100), me: false };
  });
  rows.push({ id: u.id, name: nameOf(u), score: myLeagueScore(u, kind, week), me: true });
  return rows.sort((a, b) => b.score - a.score || (b.me ? 1 : 0) - (a.me ? 1 : 0));
}

/* ---------- 42번: 친구 고양이가 손님으로 놀러 와요 ---------- */
function friendGuestToday(u) {
  if (!u.friends) return null; // 친구 방 구경(봇 방)에는 친구 손님이 없어요
  if (sentHome(u, 'friend')) return null;
  const list = friendBots(u);
  if (!list.length || !chance(`fguest|${u.id}|${dayKey()}`, FRIEND.guestChance)) return null;
  return list[hashStr(`${dayKey()}|fguest|${u.id}`) % list.length];
}

/* ---------- 37번: 친구 소식 (어제·오늘) ---------- */
function friendFeed(u, t = now()) {
  const out = [], days = [addDays(dayKey(t), -1), dayKey(t)];
  friendBots(u).forEach(b => days.forEach(d => {
    const x = botDay(b, d);
    if (x.active && x.at <= t) {
      const line = FRIEND_FEED[hashStr(b.id + d) % FRIEND_FEED.length];
      out.push({ t: x.at, who: b.id, emoji: x.ex.emoji, text: line.replace('{nick}', b.nick).replace('{cat}', b.cat).replace('{ex}', x.ex.name).replace('{min}', x.min) });
    }
    const rng = seededRng(hashStr(`visit|${b.id}|${u.id}|${d}`));
    if (rng() < FRIEND.botVisitChance) {
      const at = parseDay(d) + (9 + rng() * 12) * 3600000;
      if (at <= t) out.push({ t: at, who: b.id, emoji: '🐾', text: `${b.nick}님이 내 방에 놀러 와서 발자국을 남겼어요.` });
    }
  }));
  return out.sort((a, b) => b.t - a.t).slice(0, 12);
}

/* ---------- 44번: 친구 초대 (초대한 사람·가입한 사람 둘 다 구름담요) ---------- */
function redeemInvite(u, raw) {
  const F = u.friends, code = String(raw || '').trim().toUpperCase();
  if (F.invitedBy) return { err: '초대 코드는 계정마다 한 번만 입력할 수 있어요.' };
  if (!code) return { err: '초대 코드를 적어 주세요.' };
  if (code === inviteCode(u.id)) return { err: '내 코드는 입력할 수 없어요.' };
  const person = Object.values(db.users).find(x => x.id !== u.id && inviteCode(x.id) === code);
  const bot = FRIEND_BOTS.find(b => botCode(b) === code);
  if (!person && !bot) return { err: '없는 초대 코드예요. 다시 확인해 주세요.' };
  grant(u, FRIEND.invite);
  if (person) { normalizeFriends(person); grant(person, FRIEND.invite); person.friends.invited += 1; F.invitedBy = person.id; }
  else { F.invitedBy = 'bot:' + bot.id; if (!F.blocked.includes(bot.id)) addFriend(u, bot.id); }
  return { reward: FRIEND.invite, name: person ? person.id : bot.nick, person: !!person };
}

/* ---------- 화면 조각 ---------- */
const botAvatar = b => `<span class="fr-ava" aria-hidden="true">${catSVG(b.stage, { crop: true, skin: skinById(b.skin) })}</span>`;
function botRoomUser(b) { // roomHTML 에 넘기는 봇의 방 (손님·기분은 roomHTML 이 알아서 그려요)
  return {
    id: 'bot:' + b.id, inventory: Object.fromEntries(b.items.map(i => [i, 1])), roomPos: {},
    seasonItems: b.mobile ? [seasonOf().id] : [], bg: b.bg, skin: b.skin,
    walk: null, walkDay: dayKey(), meals: [], water: {}, workouts: [],
    napping: !botDoneToday(b) && botRestDay(b, dayKey()), // 55번: 휴식일인 친구 고양이는 낮잠 중
  };
}
function friendStatus(b) {
  const d = botDoneToday(b);
  return d ? `오늘 ${d.ex.name} 완료` : botRestDay(b, dayKey()) ? '오늘은 휴식일 · 낮잠 중 💤' : '오늘은 아직 쉬는 중';
}

function viewFriends(u) {
  const F = syncFriends(u), tab = state.friendTab || 'list';
  if (F.duelResult) setTimeout(showDuelResult, 300);
  const rivalOpen = isOpen(u, 'rival');
  const body = tab === 'together' ? friendsTogetherHTML(u) : tab === 'rival' ? (rivalOpen ? friendsRivalHTML(u) : lockedCard('rival')) : tab === 'add' ? friendsAddHTML(u) : friendsListHTML(u);
  const due = rivalOpen ? Object.keys(syncRivals(u).inbox).length : 0;
  return `${subHead('친구', '같이 운동하면 헬냥이도 신나요', 'together')}
  ${tab === 'add' ? '<button class="btn btn-ghost btn-sm fr-back" data-action="set-tab" data-key="friendTab" data-tab="list">‹ 친구 목록으로</button>'
    : segTabs('friendTab', [['list', `친구 ${F.list.length}`], ['together', '함께 하기'], ['rival', rivalOpen ? `기록 경쟁${due ? ` ${due}` : ''}` : '🔒 기록 경쟁']], tab)}
  ${body}
  ${protoNote('지금은 봇 친구와 함께하는 미리 보기예요.')}
  ${protoNote('진짜 친구는 서버가 생기면 맺을 수 있어요. 횟수·보상 숫자는 임시값이에요.', true)}`;
}
function friendsListHTML(u) {
  const F = u.friends, bots = friendBots(u);
  const cheerBots = cheersToday(u), claim = cheersClaimable(u), gifts = giftsClaimable(u);
  const inbox = `<section class="card">
    <div class="card-head"><h3>받은 마음</h3><span class="small muted">오늘 받은 것만 받을 수 있어요</span></div>
    ${!cheerBots.length && !gifts.length ? '<p class="empty">오늘은 아직 받은 게 없어요.</p>' : `<ul class="list">
      ${cheerBots.length ? `<li><span class="li-icon" aria-hidden="true">💌</span><span class="li-main"><span class="li-title">쓰다듬기·응원 ${cheerBots.length}개</span>
        <span class="li-sub">${cheerBots.map(b => b.nick).join(', ')} · 1개에 코인 ${FRIEND.recvCoins} (하루 ${FRIEND.recvMaxPerDay}개까지)</span></span>
        ${claim ? `<button class="btn btn-primary btn-sm" data-action="friend-cheers-claim">코인 ${claim * FRIEND.recvCoins} 받기</button>` : '<span class="small muted">받았어요</span>'}</li>` : ''}
      ${gifts.map(g => { const b = botById(g.from), it = giftInfo(g.kind, g.id); return `<li><span class="li-icon" aria-hidden="true">${it.emoji}</span>
        <span class="li-main"><span class="li-title">${b.nick}님의 선물</span><span class="li-sub">${it.name}</span></span>
        <button class="btn btn-primary btn-sm" data-action="friend-gift-claim" data-id="${g.from}">받기</button></li>`; }).join('')}
    </ul>`}
  </section>`;
  const fav = F.fav || [];
  const row = b => {
    const marks = [F.sent.pet.includes(b.id) && '🐾', F.sent.cheer.includes(b.id) && '💪', F.sent.nudge.includes(b.id) && '⏰', F.sent.gift.includes(b.id) && '🎁', F.sent.visit.includes(b.id) && '🏠'].filter(Boolean).join('');
    return `<li><button class="fr-row" data-action="friend-open" data-id="${b.id}">${botAvatar(b)}
      <span class="li-main"><span class="li-title">${b.nick}</span><span class="li-sub">${b.cat} · ${friendStatus(b)}</span></span>
      ${marks ? `<span class="fr-marks" title="오늘 한 일">${marks}</span>` : ''}</button>
      <button class="fr-star${fav.includes(b.id) ? ' on' : ''}" data-action="friend-fav" data-id="${b.id}" aria-pressed="${fav.includes(b.id)}" aria-label="${b.nick} 즐겨찾기${fav.includes(b.id) ? ' 풀기' : ''}">${fav.includes(b.id) ? '★' : '☆'}</button></li>`;
  };
  // 친구를 '⭐ 즐겨찾기 / 모든 친구'로 나눠 보여 줘요. 즐겨찾기가 없으면 머리말 없이 한 목록이에요
  const favBots = bots.filter(b => fav.includes(b.id)), restBots = bots.filter(b => !fav.includes(b.id));
  const list = bots.length ? (favBots.length
      ? `<p class="fr-group">⭐ 즐겨찾기 <span class="num">${favBots.length}</span></p><ul class="list fr-list">${favBots.map(row).join('')}</ul>
         ${restBots.length ? `<p class="fr-group">모든 친구 <span class="num">${restBots.length}</span></p><ul class="list fr-list">${restBots.map(row).join('')}</ul>` : ''}`
      : `<ul class="list fr-list">${bots.map(row).join('')}</ul><p class="small muted fr-favtip">☆를 누르면 자주 노는 친구를 맨 위에 모아 둘 수 있어요</p>`)
    : `<p class="empty">아직 친구가 없어요.</p><button class="btn btn-secondary btn-block" data-action="set-tab" data-key="friendTab" data-tab="add">친구 찾으러 가기</button>`;
  const feed = friendFeed(u);
  // QA 2026-12-12: 다른 앱처럼 친구 목록을 맨 위에, 친구 찾기·초대는 목록 머리의 '친구 추가' 버튼으로
  return `<section class="card">
    <div class="card-head"><h3>내 친구 <span class="small muted num">${F.list.length} / ${FRIEND.max}</span></h3>
      <button class="btn btn-secondary btn-sm" data-action="set-tab" data-key="friendTab" data-tab="add">＋ 친구 추가</button></div>
    ${list}
    <p class="small muted fr-left">오늘 남은 횟수: 쓰다듬기·응원 ${FRIEND.sendPerDay - sentCount(F)} · 깨우기 ${FRIEND.nudgePerDay - F.sent.nudge.length} · 선물 ${FRIEND.giftPerDay - F.sent.gift.length}</p>
  </section>
  ${inbox}
  <section class="card">
    <div class="card-head"><h3>친구 소식</h3><span class="small muted">어제·오늘</span></div>
    ${feed.length ? `<ul class="walk-log">${feed.map(x => `<li><span class="wl-emoji" aria-hidden="true">${x.emoji}</span><div><span class="li-sub">${fmtDateTime(x.t)}</span><p>${x.text}</p></div></li>`).join('')}</ul>`
      : '<p class="empty">친구를 맺으면 친구 고양이 소식이 여기에 나와요.</p>'}
  </section>`;
}
function friendsTogetherHTML(u) {
  const F = u.friends, bots = friendBots(u);
  const pickRow = action => bots.length
    ? `<div class="chips fr-chips">${bots.map(b => `<button class="chip" data-action="${action}" data-id="${b.id}">${b.nick}</button>`).join('')}</div>`
    : '<p class="small muted">먼저 친구를 맺어 주세요.</p>';
  const q = questProgress(u);
  const quest = `<section class="card">
    <div class="card-head"><h3>친구 퀘스트</h3><span class="small muted">${fmtLeft(parseDay(addDays(weekKey(), 7)) - now())} 남음</span></div>
    <p class="small muted" style="margin:-4px 0 10px">친구 한 명과 짝이 돼서 이번 주에 둘이 합쳐 ${FRIEND.quest.goalMin}분 운동하면 둘 다 코인 ${FRIEND.quest.reward.coins}개를 받아요.</p>
    ${q ? `<p class="fr-pair"><b>${esc(nameOf(u))}</b> ${q.mine}분 + <b>${botById(F.quest.with).nick}</b> ${q.theirs}분 = <b class="num">${q.total} / ${q.goal}분</b></p>
      ${progressBar(Math.min(q.total, q.goal), q.goal, '친구 퀘스트 진행도')}
      ${q.claimed ? '<p class="small muted" style="margin:10px 0 0">이번 주 보상을 받았어요. 다음 주에 새 짝을 골라요.</p>'
        : `<button class="btn btn-primary btn-block" style="margin-top:12px" data-action="friend-quest-claim"${q.done ? '' : ' disabled'}>${q.done ? `코인 ${FRIEND.quest.reward.coins} 받기` : '함께 조금 더!'}</button>`}`
      : `<p class="small"><b>이번 주 짝 고르기</b> (한 주 동안 바꿀 수 없어요)</p>${pickRow('friend-quest-pick')}`}
  </section>`;
  let duel;
  if (F.duel) {
    const D = F.duel, b = botById(D.with), s = duelScores(u, D), unit = LEAGUE_KINDS[D.kind].unit;
    const lead = s.me > s.them ? '앞서고 있어요!' : s.me < s.them ? '조금만 더 힘내요!' : '막상막하예요';
    duel = `<div class="fr-duel">
        <div><span class="small muted">나</span><b class="num">${fmtInt(s.me)}<small>${unit}</small></b></div>
        <span class="fr-vs">VS</span>
        <div><span class="small muted">${b.nick}</span><b class="num">${fmtInt(s.them)}<small>${unit}</small></b></div>
      </div>
      <p class="small muted" style="text-align:center;margin:8px 0 0">${LEAGUE_KINDS[D.kind].name} 방식 · ${lead} · ${fmtLeft(D.end - now())} 남음</p>`;
  } else {
    duel = `<p class="small muted" style="margin:-4px 0 10px">친구와 ${FRIEND.duel.days}일 동안 겨뤄요. 이기면 코인 ${FRIEND.duel.win.coins}, 비기면 ${FRIEND.duel.draw.coins}, 져도 ${FRIEND.duel.lose.coins}개를 받아요.</p>
      <p class="small"><b>대결 신청할 친구</b></p>${pickRow('friend-duel')}`;
  }
  const log = F.duelLog.slice(0, 3).map(x => `<li><span class="li-main"><span class="li-title">${(botById(x.with) || { nick: '친구' }).nick} · ${LEAGUE_KINDS[x.kind].name}</span>
    <span class="li-sub">${fmtMD(dayKey(x.start))}부터 · ${fmtInt(x.me)} : ${fmtInt(x.them)}${LEAGUE_KINDS[x.kind].unit}</span></span>
    <span class="li-right">${{ win: '승리', draw: '무승부', lose: '패배' }[x.outcome]} +${x.reward.coins}</span></li>`).join('');
  const kind = state.friendRankTab || 'hard', K = LEAGUE_KINDS[kind], rank = friendRanking(u, kind);
  return `${quest}
  <section class="card">
    <div class="card-head"><h3>1:1 친구 대결</h3></div>
    ${duel}
    ${log ? `<ul class="list" style="margin-top:12px">${log}</ul>` : ''}
  </section>
  <section class="card">
    <div class="card-head"><h3>친구 순위표</h3><span class="small muted">이번 주</span></div>
    ${segTabs('friendRankTab', [['hard', '운동량'], ['normal', '목표 달성률']], kind)}
    <ol class="lg-list">${rank.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span class="lg-rank num">${i + 1}</span><span class="lg-name">${r.me ? `${esc(r.name)} (나)` : r.name}</span><b class="num">${fmtInt(r.score)}<small>${K.unit}</small></b></li>`).join('')}</ol>
    <p class="small muted lg-reward">공개 리그와 따로, 친구끼리만 보는 순위예요. 보상은 없어요.</p>
  </section>`;
}
function friendsAddHTML(u) {
  const F = u.friends, q = (state.friendQuery || '').trim();
  const found = q ? FRIEND_BOTS.filter(b => b.nick.includes(q) || b.cat.includes(q) || botCode(b) === q.toUpperCase()) : [];
  const row = b => {
    const right = F.blocked.includes(b.id) ? '<span class="small muted">차단함</span>'
      : isFriend(u, b.id) ? '<span class="small muted">친구</span>'
      : `<button class="btn btn-secondary btn-sm" data-action="friend-add" data-id="${b.id}">친구 맺기</button>`;
    return `<li>${botAvatar(b)}<span class="li-main"><span class="li-title">${b.nick}</span><span class="li-sub">${b.cat} · 코드 ${botCode(b)}</span></span>${right}</li>`;
  };
  const recommend = FRIEND_BOTS.filter(b => !isFriend(u, b.id) && !F.blocked.includes(b.id));
  const P = [['all', '전체 공개'], ['friends', '친구만'], ['me', '나만 보기']];
  return `<section class="card">
    <div class="card-head"><h3>내 코드</h3></div>
    <div class="fr-code"><b class="num">${inviteCode(u.id)}</b><button class="btn btn-ghost btn-sm" data-action="friend-copy-code">복사</button></div>
    <p class="small muted" style="margin:8px 0 0">친구 코드이자 초대 코드예요. QR 코드는 앱(APK) 단계에서 붙여요.</p>
  </section>
  <section class="card">
    <div class="card-head"><h3>친구 찾기</h3></div>
    <form data-form="friend-find" class="height-form" novalidate>
      <label class="field"><span>닉네임 또는 친구 코드</span><input name="q" type="search" value="${esc(q)}" placeholder="예: 보리집사" autocomplete="off"></label>
      <button class="btn btn-secondary btn-sm" type="submit">찾기</button>
    </form>
    ${q ? (found.length ? `<ul class="list fr-list">${found.map(row).join('')}</ul>` : '<p class="empty">찾는 친구가 없어요.</p>') : ''}
    ${recommend.length ? `<p class="small" style="margin:14px 0 4px"><b>추천 친구</b></p><ul class="list fr-list">${recommend.map(row).join('')}</ul>` : ''}
  </section>
  <section class="card">
    <div class="card-head"><h3>초대 코드 입력</h3><span class="small muted">초대한 친구 ${F.invited}명</span></div>
    <p class="small muted" style="margin:-4px 0 10px">친구에게 받은 초대 코드를 넣으면 초대한 사람과 나 모두 구름담요 ${FRIEND.invite.blankets}개를 받아요. 계정마다 한 번만 넣을 수 있어요.</p>
    ${F.invitedBy ? `<p class="small">이미 입력했어요 (${F.invitedBy.startsWith('bot:') ? (botById(F.invitedBy.slice(4)) || { nick: '친구' }).nick : esc(F.invitedBy)}님의 초대).</p>`
      : `<form data-form="friend-invite" class="height-form" novalidate>
        <label class="field"><span>초대 코드</span><input name="code" type="text" autocomplete="off" autocapitalize="characters" placeholder="TF로 시작하는 7자리"></label>
        <p class="form-error" hidden></p>
        <button class="btn btn-primary btn-sm" type="submit">받기</button>
      </form>`}
  </section>
  <section class="card">
    <div class="card-head"><h3>공개 범위</h3></div>
    <p class="small" style="margin:0 0 6px"><b>운동 기록</b>을 보여줄 사람</p>
    <div class="chips">${P.map(([v, l]) => `<button class="chip${F.privacy === v ? ' on' : ''}" data-action="friend-privacy" data-val="${v}">${l}</button>`).join('')}</div>
    <ul class="list">${['BMI', '식단', '체중'].map(x => `<li><span class="li-main"><span class="li-title">${x}</span></span><span class="small muted">🔒 항상 비공개</span></li>`).join('')}</ul>
    <p class="small muted" style="margin:8px 0 0">BMI·식단·체중은 누구에게도 보여주지 않아요. 미리 보기에서는 공개 범위가 저장만 돼요.</p>
  </section>
  ${F.blocked.length ? `<section class="card">
    <div class="card-head"><h3>차단 목록</h3></div>
    <ul class="list">${F.blocked.map(botById).filter(Boolean).map(b => `<li>${botAvatar(b)}<span class="li-main"><span class="li-title">${b.nick}</span></span>
      <button class="btn btn-ghost btn-sm" data-action="friend-unblock" data-id="${b.id}">차단 풀기</button></li>`).join('')}</ul>
  </section>` : ''}`;
}
/* 친구 방 구경 (35번) */
function viewVisit(u) {
  const b = botById(state.visitId);
  if (!b || !isFriend(u, b.id)) { state.friendTab = 'list'; return viewFriends(u); }
  const F = syncFriends(u), skin = skinById(b.skin), left = F.sent.visit.includes(b.id);
  return `${subHead(`${b.nick}님의 방`, `${b.cat}의 방이에요`, 'friends')}
  <section class="card room-card">
    <div class="bubble">${b.hi}</div>
    ${roomHTML(botRoomUser(b), { stage: b.stage }, false)}
  </section>
  <section class="card">
    <ul class="list">
      <li><span class="li-icon" aria-hidden="true">🐈</span><span class="li-main"><span class="li-title">${skin.name} ${rankBadge(skin.rank)}${skin.limited ? ' <span class="tag tag-limited">한정</span>' : ''}</span>
        <span class="li-sub">${b.cat}가 입은 스킨</span></span><button class="btn btn-ghost btn-sm" data-action="detail" data-kind="skin" data-id="${skin.id}">보기</button></li>
      <li><span class="li-icon" aria-hidden="true">🏠</span><span class="li-main"><span class="li-title">${bgById(b.bg).name}</span><span class="li-sub">${friendStatus(b)}</span></span></li>
    </ul>
    <button class="btn btn-primary btn-block" style="margin-top:12px" data-action="friend-footprint" data-id="${b.id}"${left ? ' disabled' : ''}>${left ? '오늘 발자국을 남겼어요 🐾' : '발자국 남기기 🐾'}</button>
  </section>`;
}
function openFriend(id, opt = {}) {
  const u = me(), b = botById(id);
  if (!b) return;
  const F = syncFriends(u), friend = isFriend(u, id), done = botDoneToday(b), resting = !done && botRestDay(b, dayKey());
  const wk = botStatsIn(b, rangeOfWeek(weekKey()));
  const btn = (action, label, off, cls = 'btn-secondary btn-sm') => `<button class="btn ${cls}" data-action="${action}" data-id="${id}"${off ? ' disabled' : ''}>${label}</button>`;
  const full = sentCount(F) >= FRIEND.sendPerDay;
  openModal(`<div class="modal-preview">${catSVG(b.stage, { skin: skinById(b.skin), label: b.cat })}</div>
    <h3>${b.nick}</h3>
    <p class="small muted">${b.cat} · ${skinById(b.skin).name} · ${friend ? `${fmtDateLong(F.since[id] || now())}부터 친구` : '아직 친구가 아니에요'}</p>
    <p class="small">${done ? `오늘 ${done.ex.emoji} ${done.ex.name}을(를) 마쳤어요.` : resting ? '오늘은 휴식일이라 낮잠 중이에요 💤' : '오늘은 아직 운동하지 않았어요.'} 이번 주 ${wk.min}분</p>
    ${friend ? `<div class="fr-actions">
      ${btn('friend-visit', '🏠 방 구경')}
      ${btn('friend-pet', F.sent.pet.includes(id) ? '🐾 쓰다듬음' : '🐾 쓰다듬기', F.sent.pet.includes(id) || full)}
      ${btn('friend-cheer', F.sent.cheer.includes(id) ? '💪 응원함' : '💪 응원하기', F.sent.cheer.includes(id) || full)}
      ${btn('friend-nudge', F.sent.nudge.includes(id) ? '⏰ 깨웠어요' : resting ? '💤 낮잠 중' : '⏰ 깨우기', !!done || resting || F.sent.nudge.includes(id) || F.sent.nudge.length >= FRIEND.nudgePerDay)}
      ${btn('friend-gift', F.sent.gift.includes(id) ? '🎁 선물함' : '🎁 선물하기', F.sent.gift.includes(id) || F.sent.gift.length >= FRIEND.giftPerDay)}
      ${btn('friend-quest-pick', '🤝 퀘스트 짝', !!F.quest)}
      ${btn('friend-duel', '⚔️ 대결 신청', !!F.duel)}
      ${btn('rival-send-pick', isOpen(u, 'rival') ? '📜 도전장' : `🔒 도전장 (${lockText('rival')})`, !!u.rivals.out[id] || !isOpen(u, 'rival'))}
    </div>
    ${opt.room && friendGuestToday(u) && friendGuestToday(u).id === id ? `<p class="fr-sendhome"><button class="btn btn-ghost btn-sm" data-action="guest-send-home" data-k="friend">👋 ${b.cat} 집으로 돌려보내기 <span class="small muted">(오늘만)</span></button></p>` : ''}
    <p class="fr-danger small"><button class="link-btn" data-action="friend-remove" data-id="${id}">친구 끊기</button> · <button class="link-btn" data-action="friend-block" data-id="${id}">차단</button> · <button class="link-btn" data-action="friend-report" data-id="${id}">신고</button></p>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">닫기</button></div>`
    : `<div class="modal-actions two"><button class="btn btn-ghost" data-action="close-modal">닫기</button>${F.blocked.includes(id) ? '<button class="btn" disabled>차단함</button>' : btn('friend-add', '친구 맺기', false, 'btn-primary')}</div>`}`);
}
function showDuelResult() {
  const u = me();
  if (!u || !u.friends.duelResult || state.view !== 'friends' || document.getElementById('modal-root').childElementCount) return;
  const r = u.friends.duelResult, b = botById(r.with) || { nick: '친구' }, unit = LEAGUE_KINDS[r.kind].unit;
  u.friends.duelResult = null;
  saveDB();
  if (r.outcome === 'win') confetti(40);
  bumpCoin();
  openModal(`<div class="modal-art">${{ win: '🏆', draw: '🤝', lose: '💪' }[r.outcome]}</div>
    <h3>${b.nick}님과의 대결 ${{ win: '승리!', draw: '무승부', lose: '아쉽게 졌어요' }[r.outcome]}</h3>
    <p class="num">${fmtInt(r.me)}${unit} : ${fmtInt(r.them)}${unit}</p>
    <p class="small muted">코인 +${r.reward.coins}</p>
    <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">확인</button></div>`);
}
/* 친구 고양이 손님이 처음 오면 도감에 적어요 (홈을 그린 뒤 noteGuest 에서 불러요) */
function noteFriendGuest(u) {
  if (isOpen(u, 'rival')) { syncRivals(u); flushRivalNotes(u); } // 46·47번: 받은 도전장·결과 알림 (Lv5 에 열려요)
  const b = friendGuestToday(u);
  if (!b || u.friends.guestDex[b.id] || walkState(u) === 'out') return;
  u.friends.guestDex[b.id] = now();
  saveDB();
  toast(`${b.nick}네 ${b.cat}가 꿈길을 따라 놀러 왔어요! 도감에 적었어요`);
}

/* ---------- 버튼 · 폼 ---------- */
function friendDone(err, okMsg, sound = 'ok') {
  if (err) { toast(err); return false; }
  saveDB(); render();
  if (okMsg) { toast(okMsg); Sound.play(sound); }
  return true;
}
Object.assign(featureActions, {
  'friend-open': el => openFriend(el.dataset.id, { room: !!el.dataset.room }),
  'friend-add': el => {
    const u = me(), b = botById(el.dataset.id);
    closeModal();
    friendDone(addFriend(u, b.id), `${b.nick}님과 친구가 됐어요!`);
  },
  'friend-fav': el => { // ⭐ 즐겨찾기 켜고 끄기
    const u = me(), F = u.friends, id = el.dataset.id;
    if (!isFriend(u, id)) return;
    F.fav = F.fav || [];
    const on = !F.fav.includes(id);
    F.fav = on ? [...F.fav, id] : F.fav.filter(x => x !== id);
    friendDone(null, on ? `⭐ ${botById(id).nick}님을 즐겨찾기에 넣었어요` : '즐겨찾기에서 뺐어요');
  },
  'friend-remove': el => {
    const u = me(), b = botById(el.dataset.id);
    confirmModal({ art: '👋', title: '친구를 끊을까요?', text: `${b.nick}님과 친구를 끊어요. 함께 하던 친구 퀘스트와 대결도 끝나요.`, ok: '친구 끊기', okClass: 'btn-danger',
      onOk: () => { removeFriend(u, b.id); friendDone(null, '친구를 끊었어요'); } });
  },
  'friend-block': el => {
    const u = me(), b = botById(el.dataset.id);
    confirmModal({ art: '🚫', title: '차단할까요?', text: `${b.nick}님을 차단하면 친구가 끊기고, 다시 친구를 맺을 수 없어요. '찾기·초대'에서 차단을 풀 수 있어요.`, ok: '차단', okClass: 'btn-danger',
      onOk: () => { blockFriend(u, b.id); friendDone(null, '차단했어요'); } });
  },
  'friend-report': el => {
    const u = me(), b = botById(el.dataset.id);
    confirmModal({ art: '🚨', title: '신고할까요?', text: `${b.nick}님을 신고하고 차단해요. (미리 보기라 실제로 신고가 접수되지는 않아요)`, ok: '신고하고 차단', okClass: 'btn-danger',
      onOk: () => { blockFriend(u, b.id); friendDone(null, '신고하고 차단했어요'); } });
  },
  'friend-unblock': el => {
    const u = me();
    u.friends.blocked = u.friends.blocked.filter(x => x !== el.dataset.id);
    friendDone(null, '차단을 풀었어요');
  },
  'friend-pet': el => {
    const u = me(), b = botById(el.dataset.id);
    if (friendDone(sendLove(u, b.id, 'pet'), `${b.cat}를 쓰다듬었어요. 골골송이 들려요 🎵`)) openFriend(b.id);
  },
  'friend-cheer': el => {
    const u = me(), b = botById(el.dataset.id);
    if (friendDone(sendLove(u, b.id, 'cheer'), `${b.nick}님에게 응원을 보냈어요 💪`)) openFriend(b.id);
  },
  'friend-nudge': el => {
    const u = me(), b = botById(el.dataset.id);
    if (friendDone(nudgeFriend(u, b.id), `${b.cat}를 톡 깨웠어요 ⏰`)) openFriend(b.id);
  },
  'friend-visit': el => { closeModal(); state.visitId = el.dataset.id; go('visit'); },
  'friend-footprint': el => {
    const u = me(), F = syncFriends(u), id = el.dataset.id;
    if (!isFriend(u, id) || F.sent.visit.includes(id)) return;
    F.sent.visit.push(id);
    friendDone(null, `${botById(id).nick}님의 방에 발자국을 남겼어요 🐾`);
  },
  'friend-gift': el => {
    const u = me(), b = botById(el.dataset.id), list = giftables(u);
    openModal(`<div class="modal-art">🎁</div><h3>${b.nick}님에게 선물하기</h3>
      <p class="small muted">보관함에 있는 산책 기념품, 가구, 치장템을 보낼 수 있어요. 방에 놓인 물건은 홈 '꾸미기'에서 먼저 보관함에 넣어 주세요. 재화와 스킨은 보낼 수 없어요.</p>
      ${list.length ? `<ul class="list fr-gifts">${list.map(g => `<li><span class="li-icon" aria-hidden="true">${g.emoji}</span>
        <span class="li-main"><span class="li-title">${g.name}</span><span class="li-sub">${{ souvenir: '산책 기념품', item: '가구', season: '시즌 치장템' }[g.kind]} · ${g.n}개</span></span>
        <button class="btn btn-secondary btn-sm" data-action="friend-gift-send" data-id="${b.id}" data-kind="${g.kind}" data-gid="${g.id}">보내기</button></li>`).join('')}</ul>`
        : '<p class="empty">보관함에 보낼 수 있는 물건이 없어요. 방에 놓인 물건은 홈 \'꾸미기\'에서 보관함에 넣으면 보낼 수 있어요.</p>'}
      <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">닫기</button></div>`);
  },
  'friend-gift-send': el => {
    const u = me(), b = botById(el.dataset.id), { kind, gid } = el.dataset, it = giftInfo(kind, gid);
    if (!it) return;
    confirmModal({ art: it.emoji, title: `${it.name}을(를) 보낼까요?`, text: `${b.nick}님에게 보내면 내 보관함에서 하나 없어져요.`, ok: '보내기',
      onOk: () => friendDone(sendGift(u, b.id, kind, gid), `${b.nick}님에게 ${it.name}을(를) 보냈어요 🎁`) });
  },
  'friend-gift-claim': el => {
    const u = me(), g = claimGift(u, el.dataset.id);
    if (!g) return;
    friendDone(null, `${botById(g.from).nick}님의 선물 ${giftInfo(g.kind, g.id).name}을(를) 받았어요!`);
  },
  'friend-cheers-claim': () => {
    const u = me(), r = claimCheers(u);
    if (!r) return;
    bumpCoin();
    friendDone(null, `받은 마음을 코인 ${r.coins}개로 바꿨어요`, 'coin');
  },
  'friend-quest-pick': el => {
    const u = me(), b = botById(el.dataset.id);
    confirmModal({ art: '🤝', title: `${b.nick}님과 짝이 될까요?`, text: `이번 주에 둘이 합쳐 ${FRIEND.quest.goalMin}분 운동하면 코인 ${FRIEND.quest.reward.coins}개를 받아요. 이번 주에는 짝을 바꿀 수 없어요.`, ok: '짝 하기',
      onOk: () => { state.friendTab = 'together'; friendDone(setQuestPartner(u, b.id), `${b.nick}님과 이번 주 짝이 됐어요!`); } });
  },
  'friend-quest-claim': () => {
    const u = me(), r = claimQuest(u);
    if (!r) return;
    bumpCoin(); confetti(30);
    friendDone(null, `친구 퀘스트 완료! 코인 ${r.coins}개를 받았어요`, 'coin');
  },
  'friend-duel': el => {
    const b = botById(el.dataset.id);
    openModal(`<div class="modal-art">⚔️</div><h3>${b.nick}님에게 대결 신청</h3>
      <p class="small muted">${FRIEND.duel.days}일 동안 겨룰 방식을 골라요.</p>
      <div class="fr-kinds">${Object.entries(LEAGUE_KINDS).map(([k, K]) => `<button class="btn btn-secondary" data-action="friend-duel-start" data-id="${b.id}" data-kind="${k}"><b>${K.name}</b><span class="small">${K.desc}</span></button>`).join('')}</div>
      <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">닫기</button></div>`);
  },
  'friend-duel-start': el => {
    const u = me(), b = botById(el.dataset.id);
    closeModal();
    state.friendTab = 'together';
    friendDone(startDuel(u, b.id, el.dataset.kind), `${b.nick}님과 ${FRIEND.duel.days}일 대결을 시작해요!`);
  },
  'friend-privacy': el => {
    me().friends.privacy = el.dataset.val;
    friendDone(null, '공개 범위를 바꿨어요');
  },
  'friend-copy-code': () => {
    const code = inviteCode(me().id);
    if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => toast(`${code} 복사했어요`), () => toast(`내 코드: ${code}`));
    else toast(`내 코드: ${code}`);
  },
});
featureForms['friend-find'] = f => { state.friendQuery = f.elements.q.value.trim(); render(); };
featureForms['friend-invite'] = f => {
  const u = me(), r = redeemInvite(u, f.elements.code.value);
  if (r.err) return showError(f, r.err);
  saveDB(); render(); confetti(30); Sound.play('ok');
  toast(`${r.name}님의 초대! 구름담요 ${r.reward.blankets}개를 받았어요${r.person ? ` (${r.name}님도 받았어요)` : ''}`);
};

/* 도감: 놀러 온 친구 고양이 (42번) */
function friendDexHTML(u) {
  const seen = Object.keys(u.friends.guestDex).map(botById).filter(Boolean);
  return `<section class="card">
    <div class="card-head"><h3>놀러 온 친구 고양이</h3><span class="small muted num">${seen.length}</span></div>
    <p class="small muted" style="margin:-4px 0 12px">친구 고양이가 꿈길을 따라 내 방에 놀러 오면 여기에 적혀요.</p>
    ${seen.length ? `<div class="dex-grid">${seen.map(b => `<button class="dex-cell" data-action="friend-open" data-id="${b.id}"><span class="dex-art fr-dex">${catSVG(b.stage, { crop: true, skin: skinById(b.skin) })}</span><b>${b.nick}네 ${b.cat}</b><span class="dex-hint">${fmtMD(dayKey(u.friends.guestDex[b.id]))}</span></button>`).join('')}</div>`
      : '<p class="empty">아직 놀러 온 친구 고양이가 없어요.</p>'}
  </section>`;
}

/* 접었다 펴는 칸의 상태를 다시 그려도 그대로 두기 (출석부 · 체중 표) */
document.addEventListener('toggle', e => {
  const d = e.target;
  if (!(d instanceof HTMLDetailsElement)) return;
  if (d.matches('[data-attend-more]')) state.attendOpen = d.open;
  else if (d.matches('[data-weight-table]')) state.weightOpen = d.open;
}, true);

/* 도트 연출 설정 바꾸기 (fxRows 짝) — featureChanges 가 만들어진 뒤라 맨 아래에 둬요 */
Object.assign(featureChanges, {
  'pull-short': el => { const u = me(); u.settings.pullShort = el.checked; saveDB(); render(); },
  'fx-less': el => { const u = me(); u.settings.fxLess = el.checked; saveDB(); render(); if (!el.checked && typeof PFX !== 'undefined') PFX.rain(16); },
});
