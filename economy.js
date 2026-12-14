/* =========================================================
   트윈핏 ④-1 재화·가챠 (서버_기획.md 15-7) — server.js 의 Server 를 써요
   서버 계정이면 지갑(코인·구름담요·꿈조각·보호권·사료·간식)·가진 꿈·가구·천장·출석·퀘스트·경험치가 서버에 있어요.
   - 앱을 열 때·운동을 올린 뒤·다시 연결될 때 economy_state() 로 받아서 이 기기 값(u.coins 등)을 덮어써요.
     그래서 화면 코드는 예전처럼 u.coins 를 읽어요. 이 기기에만 있던 코인·꿈은 그때 사라져요(기획 0절: 서버 버전은 초기화)
   - 쓰기(뽑기·교환소·상점·사료·방 칸)와 받기(출석·퀘스트·첫 안내 무료 뽑기)는 버튼 동작을 서버 함수로 바꿔요
     (econWrapActions: 서버 계정일 때만 아래 econActions 가 대신 돌아요)
   - 물·식단·일기는 '적었다는 사실과 시각'만 올려요(경험치·퀘스트 숫자용). 인터넷이 없으면 모아 뒀다가 올려요
   - 결제는 ⑧까지 '시험 구매'(개발용 서버에서 켠 때만)
   - ④-2: 산책(보내기·받기·기념품)·월정액 하루치·광고(시험 지급)·탑 패스도 서버 함수로. 스테이지·탑 클리어 보상은
     운동을 올릴 때 서버가 함께 계산해요(stage.js finishRun → rewards.js srvWorkout 결과의 clear)
   - 친구·레이드·리그 보상은 ⑤에서 서버로 옮겨요. 그 전까지 서버 계정에서는 친구 보상 받기를 막고(NOT_YET),
     레이드·리그 코인은 기기에서만 보여요(다음 동기화 때 사라져요)
   체험 계정·단위 테스트 페이지는 예전처럼 이 기기에서 계산해요.
   ========================================================= */
'use strict';

const Econ = {
  state: null,     // economy_state() 마지막 결과
  at: 0,           // 받은 시각
  synced: false,   // 한 번이라도 받았나 (처음 받을 때는 레벨 업 창을 띄우지 않아요)
  busy: false,     // 버튼 요청 하나씩
  queueBusy: false,
  soon: 0,
};

const srvEconOn = u => srvRewardsOn(u);

/* ---------------------------------------------------------
   서버 값 → 이 기기 값
   --------------------------------------------------------- */
// 모든 재화 함수가 붙여 주는 짧은 상태 { wallet, exp_total, lv_rewarded }
function econBrief(u, r) {
  if (!u || !r) return;
  if (r.wallet) {
    const w = r.wallet, num = v => Number(v) || 0;
    u.coins = num(w.coins);
    u.blanketsFree = num(w.blankets_free);
    u.blanketsPaid = num(w.blankets_paid);   // 환불되면 마이너스일 수 있어요(13절)
    u.blankets = u.blanketsFree + u.blanketsPaid;
    u.shards = num(w.shards);
    u.shields = num(w.shields);
    if (u.care) u.care.food = { ...(u.care.food || {}), feed: num(w.feed), snack: num(w.snack) };
  }
  if (r.exp_total != null) {
    const lv = Math.max(1, Number(r.lv_rewarded) || 1), before = u.lvRewarded || 1;
    u.exp = Number(r.exp_total) || 0;
    // 서버가 레벨 보상을 이미 줬어요. 이 기기에서는 축하 창만 띄워요
    if (Econ.synced && lv > before) {
      for (let L = before + 1; L <= lv; L++) state.levelUps.push({ level: L, reward: LEVEL_REWARD(L), title: TITLES.find(t => t.lv === L) || null });
    }
    u.lvRewarded = lv;
  }
}

function econApply(u, st) {
  if (!u || !st || !st.ok) return;
  econBrief(u, st);
  const own = st.owned || [];
  u.skins = ['basic', ...own.filter(o => o.kind === 'skin').map(o => o.id)];
  u.bgs = own.filter(o => o.kind === 'bg').map(o => o.id);
  u.inventory = {};
  own.filter(o => o.kind === 'furniture').forEach(o => { u.inventory[o.id] = Number(o.n) || 0; });
  u.seasonItems = own.filter(o => o.kind === 'season').map(o => o.id);
  if (st.profile) { u.skin = st.profile.skin || 'basic'; u.bg = st.profile.bg || 'auto'; }
  u.pity = (st.pity && Number(st.pity.limited)) || 0;
  if (u.room && st.room) { u.room.bought = Number(st.room.room_bought) || 0; u.room.presetBought = Number(st.room.preset_bought) || 0; }
  const a = st.attend || {};
  u.attend = { ...u.attend, days: a.days || [], streak: Number(a.streak) || 0, last: a.last || null, shielded: a.shielded || [], rested: a.rested || [] };
  const q = st.quests || {};
  Object.assign(u.quests, { day: dayKey(), done: q.daily || [], week: weekKey(), wdone: q.weekly || [] });
  const p = st.passes || {};
  u.monthly = p.monthly_until ? { until: p.monthly_until, claimed: (u.monthly && u.monthly.claimed) || [] } : null;
  u.seasonPass = {};
  (p.seasons || []).forEach(s => { u.seasonPass[s] = true; });
  u.purchases = { ...(st.purchases || {}) };
  if (u.guide) u.guide.freePull = st.free_pull ? (u.guide.freePull || now()) : null;
  u.gachaLog = (st.gacha_log || []).map(g => ({ t: Date.parse(g.t), type: g.type, id: g.id, dup: !!g.dup, refund: Number(g.refund) || 0, pityHit: !!g.pity_hit, ...(g.free ? { free: true } : {}) }));
  econApplyMore(u, st);
  if (typeof syncDecor === 'function') syncDecor(u); // 가진 것보다 많이 놓인 가구는 방에서 빼요
  Econ.state = st;
  Econ.at = Date.now();
  Econ.synced = true;
}

// ④-2: 산책·기념품·스테이지 클리어·오늘의 스테이지·탑·광고 횟수·월정액 받은 날
function econApplyMore(u, st) {
  const own = st.owned || [];
  u.souvenirs = {};
  own.filter(o => o.kind === 'souvenir').forEach(o => { u.souvenirs[o.id] = Number(o.n) || 0; });
  if ('walk' in st) {
    const w = st.walk;
    u.walk = w ? { startedAt: Date.parse(w.started_at) + econClockShift(st), min: Number(w.minutes) || 30, sid: w.id } : null;
    u.walkDay = st.walked_today ? dayKey() : null;
    u.walkLog = (st.walk_log || []).map(walkEntryFromServer);
  }
  if (u.stage && st.stages) {
    u.stage.cleared = {};
    Object.entries(st.stages).forEach(([id, c]) => { u.stage.cleared[id] = { t: Date.parse(c.t) || now(), n: Number(c.n) || 1 }; });
    syncStageDay(u).done = [...(st.stage_day || [])];
    const T = syncTowerSeason(u), tw = st.tower;
    if (tw && tw.season === T.season) {
      T.in = Number(tw.in) || 0; T.out = Number(tw.out) || 0;
      T.rewarded = Number(tw.rewarded) || 0; T.passRewarded = Number(tw.pass_rewarded) || 0;
    }
  }
  if (u.ads && st.ads_today != null) { syncDay(u); u.ads.n = Number(st.ads_today) || 0; }
  if (u.monthly && st.monthly_claimed) u.monthly.claimed = [...st.monthly_claimed];
}
// 서버 시각 − 기기 시각 (산책 끝나는 때를 기기 시계로 보여 줄 때)
const econClockShift = st => (st && st.now ? Date.now() - Date.parse(st.now) : 0);

async function econRefresh(rerender = true) {
  const u = me();
  if (!srvEconOn(u) || navigator.onLine === false) return null;
  try {
    await econFlushActions(u);
    const st = await Server.economyState();
    if (me() !== u) return null;
    econApply(u, st);
    saveDB();
    if (rerender) render();
    return st;
  } catch (e) {
    if (!isNetErr(e)) console.warn('재화 상태를 받지 못했어요', e);
    return null;
  }
}
// 여러 곳에서 연달아 부르면 한 번만 받아요
function econRefreshSoon(ms = 400) {
  clearTimeout(Econ.soon);
  Econ.soon = setTimeout(() => econRefresh(), ms);
}

// 퀘스트 화면용 숫자: 서버가 센 값 (오늘 받은 상태일 때만)
function econStats(u) {
  if (!srvEconOn(u)) return null;
  const st = Econ.state;
  if (!st || !st.quests || st.day !== dayKey()) return null;
  return { day: { ...st.quests.stats_day }, week: { ...st.quests.stats_week } };
}

/* ---------------------------------------------------------
   물·식단·일기: 적었다는 사실과 시각만 올려요 (features.js actionExp 가 불러요)
   --------------------------------------------------------- */
function econActionExp(u, kind) {
  if (!srvEconOn(u) || !['meal', 'water', 'diary'].includes(kind)) return null;
  // 안내 문구용 예상 경험치 (실제로 주는 건 서버예요. 이 기기 경험치는 서버 값으로 덮어써요)
  const a = EXP_ACTIONS[kind], d = dayKey();
  if (u.expDay.day !== d) u.expDay = { day: d };
  let exp = 0;
  if (!a.perDay || (u.expDay[kind] || 0) < a.perDay) { u.expDay[kind] = (u.expDay[kind] || 0) + 1; exp = a.exp; }
  const cid = newClientId();
  const rec = kind === 'meal' ? u.meals[u.meals.length - 1] : kind === 'diary' ? u.diary[u.diary.length - 1] : null;
  if (rec) rec.cid = cid;
  if (kind === 'water') {
    u.waterCids = u.waterCids || {};
    Object.keys(u.waterCids).forEach(k => { if (k < addDays(d, -3)) delete u.waterCids[k]; });
    (u.waterCids[d] = u.waterCids[d] || []).push(cid);
  }
  u.srvActQueue = u.srvActQueue || [];
  u.srvActQueue.push({ client_id: cid, kind, at: new Date().toISOString() });
  setTimeout(() => econFlushActions(u).then(n => { if (n && me() === u) { saveDB(); render(); } }), 0);
  return { exp, ups: [] };
}

async function econFlushActions(u) {
  if (!srvEconOn(u) || !u.srvActQueue || !u.srvActQueue.length || Econ.queueBusy || navigator.onLine === false) return 0;
  Econ.queueBusy = true;
  let n = 0;
  try {
    while (u.srvActQueue.length) {
      const q = u.srvActQueue[0];
      const p = { client_id: q.client_id, kind: q.kind };
      if (Date.now() - Date.parse(q.at) > 60000) p.at = q.at; // 인터넷이 없을 때 적은 것만 그때 시각으로
      let r = null;
      try { r = await Server.actionLog(p); }
      catch (e) {
        if (isNetErr(e)) break;
        console.error('기록을 올리지 못했어요', e);
      }
      u.srvActQueue.shift();
      n++;
      if (r) econBrief(u, r);
    }
  } finally { Econ.queueBusy = false; }
  if (n) saveDB();
  return n;
}

// 지운 기록은 퀘스트 숫자에서 빼요 (이미 받은 경험치는 그대로)
function econActionUndo(u, cid) {
  if (!srvEconOn(u) || !cid) return;
  const i = (u.srvActQueue || []).findIndex(q => q.client_id === cid);
  if (i >= 0) { u.srvActQueue.splice(i, 1); return; }
  Server.actionRemove(cid).then(() => econRefreshSoon()).catch(e => console.warn('기록 지우기를 서버에 알리지 못했어요', e));
}
function econWaterUndo(u) {
  const l = u.waterCids && u.waterCids[dayKey()];
  if (l && l.length) econActionUndo(u, l.pop());
}

/* ---------------------------------------------------------
   버튼 동작 (서버 계정일 때만)
   --------------------------------------------------------- */
const ECON_ERR = {
  debt: '환불로 유료 구름담요가 마이너스예요. 다시 채우면 한정 꿈을 꿀 수 있어요.',
  no_banner: '지금 열린 한정 꿈이 없어요.',
  claimed: '이미 받았어요.',
  already: '오늘은 이미 출석했어요.',
  not_done: '아직 다 하지 못했어요. 서버에 올라간 기록으로 세요.',
  mixed: '오늘은 다른 종류의 퀘스트를 이미 받았어요.',
  wx_done: '오늘은 날씨 퀘스트와 기록 퀘스트 중 하나만 받아요.',
  rest_day: '오늘은 휴식일이라 휴식 퀘스트만 받아요.',
  not_rest: '오늘은 휴식일이 아니에요.',
  not_today: '오늘의 퀘스트가 아니에요.',
  owned: '이미 가지고 있어요.',
  not_open: '아직 교환소에 열리지 않았어요.',
  no_price: '이 재화로는 바꿀 수 없어요.',
  max: '더 늘릴 수 없어요.',
  none: '가진 게 없어요.',
  not_owned: '가지고 있지 않아요.',
  off: '시험 구매가 꺼져 있어요. (개발용 서버에서만 켜요)',
  unknown: '알 수 없는 상품이에요.',
  limit: '오늘은 더 기록할 수 없어요.',
  need_exercise: `서버에 올라간 오늘 운동이 ${WALK_REQUIRE_MIN}분이 안 돼요. 운동을 더 하고 보내 주세요.`,
  walking: '헬냥이가 이미 산책 중이에요.',
  walked: '오늘은 이미 산책을 다녀왔어요. 내일 또 가요!',
  no_walk: '받을 산책이 없어요.',
  not_back: '아직 산책 중이에요. 조금만 기다려 주세요.',
  no_pass: '이용 중인 패스가 없어요.',
  ads_off: '광고는 아직 준비 중이에요. (개발용 서버에서만 시험으로 받아요)',
  too_soon: '광고를 끝까지 봐야 받을 수 있어요.',
  expired: '광고 시간이 지났어요. 다시 봐 주세요.',
};
function econFail(u, r) {
  econBrief(u, r);
  saveDB(); render();
  if (r.error === 'not_enough') return needMore(r.currency || 'coins');
  toast(ECON_ERR[r.error] || '지금은 할 수 없어요.');
}
function econOffline() {
  if (navigator.onLine !== false) return false;
  toast('인터넷에 연결해야 할 수 있어요. 운동·기록은 계속 할 수 있어요.');
  return true;
}
// 요청 하나씩: 같은 버튼을 빨리 두 번 눌러도 한 번만 보내요
async function econCall(fn) {
  if (Econ.busy) return null;
  Econ.busy = true;
  try { return await fn(); }
  catch (e) { toast(serverErrText(e)); return null; }
  finally { Econ.busy = false; }
}
const econItem = x => (x.kind === 'skin' ? skinById(x.id) : bgById(x.id));
const econRestDays = u => Array.from({ length: 14 }, (_, i) => addDays(dayKey(), -(i + 1))).filter(k => isRestDay(u, k));
const NOT_YET = '서버 계정은 친구 단계(⑤)에서 서버로 받아요. 지금은 받을 수 없어요.';

const econActions = {
  'check-in': async () => {
    const u = me();
    if (attendedToday(u) || econOffline()) return;
    const r = await econCall(() => Server.checkIn({ rest_days: econRestDays(u) }));
    if (!r) return;
    if (!r.ok) { if (r.error === 'already') await econRefresh(false); return econFail(u, r); }
    econBrief(u, r);
    const today = dayKey();
    if (!u.attend.days.includes(today)) u.attend.days.push(today);
    u.attend.streak = r.streak;
    u.attend.last = today;
    const notes = [], got = [];
    if (r.rested) notes.push(`💤 휴식일 ${r.rested}일은 쉬어도 연속 출석이 이어졌어요`);
    if (r.shields_used) notes.push(`${SHIELD.emoji} 보호권 ${r.shields_used}개로 연속 출석을 지켰어요`);
    if (r.broke) notes.push(`연속 출석이 ${r.prev_streak}일에서 끊겼어요. 다시 시작해요!`);
    (r.got || []).forEach(g => got.push(g.kind === 'month' ? `이번 달 ${g.days}일 출석: ${rewardText(g.reward)}`
      : g.kind === 'streak' ? `${r.streak}일 연속 출석: ${rewardText(g.reward)}` : rewardText(g.reward)));
    if (r.exp) got.push(`경험치 +${r.exp}`);
    saveDB(); render(); bumpCoin();
    Sound.play('stamp');
    confetti(26);
    openModal(`<div class="modal-art stamp-pop">🐾</div>
      <h3>출석 도장 쾅!</h3>
      <p>연속 <b>${r.streak}</b>일 · 이번 달 <b>${r.month_count}</b>일째</p>
      ${notes.map(n => `<p class="small">${n}</p>`).join('')}
      <ul class="got-list">${got.map(g => `<li>${g}</li>`).join('')}</ul>
      <div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">좋아요</button></div>`);
    econRefreshSoon();
  },

  'claim-quest': async el => {
    const u = me(), kind = el.dataset.kind, id = el.dataset.id;
    const row = questRows(u)[kind].find(x => x.id === id);
    if (!row || !row.ok || row.done || econOffline()) return;
    const r = await econCall(() => Server.questClaim({ kind, id, rest: !!restToday(u), stretch: !!restStretched(u) }));
    if (!r) return;
    if (!r.ok) { await econRefresh(false); return econFail(u, r); }
    econBrief(u, r);
    (kind === 'daily' ? u.quests.done : u.quests.wdone).push(id);
    afterGain(`퀘스트 완료! ${rewardText(r.reward)}${r.exp ? ` · 경험치 +${r.exp}` : ''}`);
  },

  pull: async el => {
    const u = me(), type = el.dataset.type, n = Number(el.dataset.n), g = GACHA[type];
    if (econOffline()) return;
    if (u[g.currency] < g.cost * n) return needMore(g.currency);
    const r = await econCall(() => Server.gachaPull({ kind: type, n, request_id: newClientId() }));
    if (!r) return;
    if (!r.ok) return econFail(u, r);
    econBrief(u, r);
    const results = r.results.map(x => ({ item: econItem(x), dup: !!x.dup, refund: Number(x.refund) || 0, cur: type === 'limited' ? 'blankets' : 'shards', pityHit: !!x.pity_hit }))
      .filter(x => x.item);
    results.forEach(x => {
      if (!x.dup) addOwned(u, x.item);
      u.gachaLog.push({ t: now(), type, id: x.item.id, dup: x.dup, refund: x.refund, pityHit: x.pityHit });
    });
    if (type === 'limited') u.pity = Number(r.pity) || 0;
    saveDB();
    const legend = results.some(x => x.item.rank === 'legend');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Sound.play('pull');
    openModal(`<div class="capsule-machine${legend ? ' gold' : ''}" aria-label="꿈을 꾸는 중"><span class="capsule"></span><span class="zzz">Z z z</span></div><h3>헬냥이가 꿈을 꾸는 중…</h3><p class="small muted">${type === 'limited' ? '구름담요를 덮고 잠들었어요' : '스르륵 잠들었어요'}</p>`);
    setTimeout(() => {
      if (!document.querySelector('.capsule-machine')) return;
      openModal(pullResultHTML(results, type));
      if (legend) { confetti(90); Sound.play('legend'); }
      render();
    }, reduce ? 50 : 1300);
    econRefreshSoon(1500);
  },

  'guide-free-pull': async () => {
    const u = me();
    if (!u.guide || u.guide.freePull || econOffline()) return;
    const r = await econCall(() => Server.guideFreePull());
    if (!r) return;
    if (!r.ok) { await econRefresh(false); return econFail(u, r); }
    econBrief(u, r);
    u.guide.freePull = now();
    const x = r.results && r.results[0], item = x && econItem(x);
    if (!item) { saveDB(); render(); return; }
    addOwned(u, item);
    u.gachaLog.push({ t: now(), type: 'standard', id: item.id, dup: false, refund: 0, pityHit: false, free: true });
    saveDB();
    Sound.play('pull');
    openModal(pullResultHTML([{ item, dup: false, refund: 0, cur: 'shards', pityHit: false }], 'standard'));
    econRefreshSoon();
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
      onOk: async () => {
        if (econOffline()) return;
        const r = await econCall(() => Server.exchange({ item_kind: item.cat, item_id: item.id, currency: cur }));
        if (!r) return;
        if (!r.ok) return econFail(u, r);
        econBrief(u, r);
        addOwned(u, item);
        afterGain(`${item.name}을(를) 얻었어요!`, 'ok');
      },
    });
  },

  buy: el => {
    const u = me(), it = itemById(el.dataset.item);
    if (!it) return;
    if (u.coins < it.price) { toast('코인이 부족해요.'); return; }
    confirmModal({
      art: itemArt(it), title: `${eulReul(it.name)} 살까요?`,
      text: `${fmtInt(it.price)}코인을 써요. 사고 나면 ${fmtInt(u.coins - it.price)}코인이 남아요.`,
      ok: '구매하기', cancel: '그만두기',
      onOk: async () => {
        if (econOffline()) return;
        const r = await econCall(() => Server.shopBuy({ item_kind: 'furniture', item_id: it.id, n: 1, request_id: newClientId() }));
        if (!r) return;
        if (!r.ok) return econFail(u, r);
        econBrief(u, r);
        u.inventory[it.id] = (u.inventory[it.id] || 0) + 1;
        saveDB(); render(); bumpCoin(); confetti(24);
        toast(`${eulReul(it.name)} 샀어요! 보관함에 넣어 뒀어요 📦 홈 '꾸미기'에서 방에 놓아요`);
      },
    });
  },

  'buy-shield': () => {
    const u = me();
    if (u.coins < SHIELD.price) { toast('코인이 부족해요.'); return; }
    confirmModal({
      art: SHIELD.emoji, title: `${SHIELD.name}을 살까요?`,
      text: `${fmtInt(SHIELD.price)}코인을 써요. 출석을 빠뜨린 날이 있으면 다음 출석 때 자동으로 써서 연속 출석을 지켜줘요.`,
      ok: '구매하기', cancel: '그만두기',
      onOk: async () => {
        if (econOffline()) return;
        const r = await econCall(() => Server.shopBuy({ item_kind: 'shield', n: 1, request_id: newClientId() }));
        if (!r) return;
        if (!r.ok) return econFail(u, r);
        econBrief(u, r);
        saveDB(); render(); bumpCoin(); Sound.play('ok');
        toast(`${SHIELD.emoji} ${SHIELD.name}을 샀어요`);
      },
    });
  },

  'care-buy': async el => {
    const u = me(), k = el.dataset.food, f = CARE.foods[k], n = Math.max(1, Number(el.dataset.n) || 1);
    if (!u || !f || econOffline()) return;
    if (u.coins < f.price * n) return needMore('coins');
    const r = await econCall(() => Server.shopBuy({ item_kind: k, n, request_id: newClientId() }));
    if (!r) return;
    if (!r.ok) return econFail(u, r);
    econBrief(u, r);
    closeModal(); saveDB(); render(); bumpCoin(); Sound.play('coin');
    toast(`${f.emoji} ${f.name} ${n}개를 샀어요. 고양이를 누르면 줄 수 있어요`);
  },

  // 사료·간식 주기: 서버에서 하나 빼고, 포만감·친밀도는 예전처럼 이 기기에서 (care.js)
  'care-give': async (el, e, orig) => {
    const u = me(), k = el.dataset.food;
    if (!u || !CARE.foods[k]) return;
    if (!(u.care.food[k] > 0)) return orig(el, e); // 없으면 사는 창
    if (econOffline()) return;
    const r = await econCall(() => Server.careUse(k));
    if (!r) return;
    if (!r.ok) return econFail(u, r);
    orig(el, e);          // 이 기기에서 하나 빼고 포만감을 올려요
    econBrief(u, r);      // 서버 개수로 맞춰요
    saveDB();
  },

  'deco-slot-buy': () => {
    const u = me(), p = slotBuyPrice(u);
    if (p === null) return;
    if (u.coins < p) { toast('코인이 부족해요.'); return; }
    confirmModal({ art: '🪑', title: '방 칸을 하나 늘릴까요?', text: `${fmtInt(p)}코인을 써서 방에 놓을 수 있는 물건을 ${roomCap(u)}칸 → ${roomCap(u) + 1}칸으로 늘려요. 코인으로 ${DECOR.slotCoinMax - u.room.bought}칸 더 늘릴 수 있어요.`, ok: '늘리기',
      onOk: async () => {
        if (econOffline()) return;
        const r = await econCall(() => Server.shopBuy({ item_kind: 'room_slot', request_id: newClientId() }));
        if (!r) return;
        if (!r.ok) return econFail(u, r);
        econBrief(u, r);
        if (r.room) u.room.bought = Number(r.room.room_bought) || u.room.bought;
        bumpCoin();
        decoDone(null, `방이 ${roomCap(u)}칸이 됐어요!`);
      } });
  },

  'deco-preset-buy': () => {
    const u = me(), p = presetBuyPrice(u);
    if (p === null) return;
    if (u.coins < p) { toast('코인이 부족해요.'); return; }
    confirmModal({ art: '🔓', title: '배치 저장 칸을 열까요?', text: `${fmtInt(p)}코인을 써서 배치 저장 칸을 하나 더 열어요.`, ok: '열기',
      onOk: async () => {
        if (econOffline()) return;
        const r = await econCall(() => Server.shopBuy({ item_kind: 'preset_slot', request_id: newClientId() }));
        if (!r) return;
        if (!r.ok) return econFail(u, r);
        econBrief(u, r);
        if (r.room) u.room.presetBought = Number(r.room.preset_bought) || u.room.presetBought;
        bumpCoin();
        decoDone(null, '배치 저장 칸을 열었어요');
      } });
  },

  // 입기: 서버에 적은 뒤 예전 동작 (③ 운동 배수가 서버의 스킨을 봐요)
  'equip-skin': async (el, e, orig) => {
    if (econOffline()) return;
    const r = await econCall(() => Server.equip('skin', el.dataset.id));
    if (!r) return;
    if (!r.ok) return econFail(me(), r);
    orig(el, e);
  },
  'equip-bg': async (el, e, orig) => {
    if (econOffline()) return;
    const r = await econCall(() => Server.equip('bg', el.dataset.id));
    if (!r) return;
    if (!r.ok) return econFail(me(), r);
    orig(el, e);
  },

  // 결제: ⑧까지 개발용 서버의 시험 구매로만
  'buy-bundle': el => {
    const bd = BLANKET_BUNDLES.find(b => b.id === el.dataset.id);
    if (!bd || !econTestOn()) return;
    const first = !me().purchases[bd.id];
    fakePay(`구름담요 ${fmtInt(bd.amount)}개`, bd.price, `구름담요 ${fmtInt(bd.amount * (first ? 2 : 1))}개를 받아요${first ? ' (첫 구매 2배)' : ''}. 유료 구름담요로 들어가요.`,
      () => econBuy(bd.id, r => `구름담요 ${fmtInt(r.amount)}개를 받았어요 ☁${r.first_double ? ' (첫 구매 2배)' : ''}`));
  },
  'buy-monthly': () => {
    if (!econTestOn()) return;
    fakePay('월정액', MONTHLY_PASS.price, `${MONTHLY_PASS.days}일 동안 매일 구름담요 ${MONTHLY_PASS.daily}개를 받아요.`,
      () => econBuy('monthly', r => `월정액을 시작했어요 (${r.monthly_until}까지). 오늘 보상도 받아 가세요!`));
  },
  'buy-season': () => {
    if (!econTestOn()) return;
    const se = seasonOf();
    fakePay('시즌 패스', SEASON_PASS.price, `${se.label} 동안 운동 코인 ×${SEASON_PASS.coinMult}, ${se.item.emoji} ${se.item.name}을(를) 받아요.`,
      () => econBuy('season', () => { confetti(40); return `시즌 패스 시작! ${se.item.name}이(가) 보관함에 들어왔어요. 홈 '꾸미기'에서 방에 달아 주세요`; }));
  },

  // ④-2 산책: 보낼 때(오늘 서버 운동 20분·하루 1번)와 받을 때(끝났나·기념품 뽑기) 모두 서버
  'walk-start': async el => {
    const u = me(), opt = WALK_OPTIONS.find(o => o.min === Number(el.dataset.min));
    if (!opt || u.walk || econOffline()) return;
    const r = await econCall(() => Server.walkStart(opt.min));
    if (!r) return;
    if (!r.ok) { await econRefresh(false); return econFail(u, r); }
    econBrief(u, r);
    u.walk = { startedAt: Date.parse(r.walk.started_at) + econClockShift(r), min: Number(r.walk.minutes), sid: r.walk.id };
    u.walkDay = dayKey();
    saveDB(); render(); Sound.play('ok');
    toast(`헬냥이가 ${opt.place}(으)로 산책을 나갔어요 🐾`);
  },
  'walk-claim': async () => {
    const u = me();
    if (!u.walk || econOffline()) return;
    const r = await econCall(() => Server.walkClaim());
    if (!r) return;
    if (!r.ok) { await econRefresh(false); return econFail(u, r); }
    econBrief(u, r);
    const w = walkEntryFromServer({ t: new Date().toISOString(), min: r.minutes, place: r.place, souvenir: r.souvenir, coins: r.coins });
    u.souvenirs[r.souvenir] = (u.souvenirs[r.souvenir] || 0) + 1;
    u.walkLog.push(w);
    u.walk = null;
    saveDB(); render(); bumpCoin();
    walkResultModal(w);
    econRefreshSoon(); // 산책 일지를 서버 기록(받은 시각)으로 맞춰요
  },

  // ④-2 월정액 하루치
  'claim-monthly': async () => {
    const u = me();
    if (!monthlyClaimable(u) || econOffline()) return;
    const r = await econCall(() => Server.monthlyClaim());
    if (!r) return;
    if (!r.ok) { await econRefresh(false); return econFail(u, r); }
    econBrief(u, r);
    u.monthly.claimed.push(dayKey());
    afterGain(`월정액 보상: 구름담요 ${fmtInt(r.blankets)}개`);
  },

  // ④-2 광고: 서버가 1회용 광고 번호를 주고, 광고가 끝나면 그 번호로 받아요(⑧ 전까지 개발용 시험 지급)
  'watch-ad': async (el, e, orig) => {
    const u = me();
    if (econOffline()) return;
    const r = await econCall(() => Server.adStart());
    if (!r) return;
    if (!r.ok) {
      if (r.error === 'limit') { u.ads.n = AD_REWARD.perDay; saveDB(); render(); return toast('오늘 광고는 다 봤어요. 내일 또 만나요!'); }
      return econFail(u, r);
    }
    econBrief(u, r);
    Econ.adId = r.ad_id;
    u.ads.n = Math.max(0, AD_REWARD.perDay - (Number(r.left) || 0));
    orig(el, e);     // 광고 창·카운트다운은 예전 그대로
  },
  'ad-reward': async () => {
    const u = me(), id = Econ.adId;
    if (!id) return closeModal();
    const r = await econCall(() => Server.adClaim(id));
    if (!r) return;
    closeModal();
    if (!r.ok) { if (r.error !== 'too_soon') Econ.adId = null; await econRefresh(false); return econFail(u, r); }
    Econ.adId = null;
    econBrief(u, r);
    u.ads.n = Math.max(0, AD_REWARD.perDay - (Number(r.left) || 0));
    afterGain(`광고 보상: ${rewardText(r.reward)}`);
  },

  // ④-2 탑 패스: 시즌 중간에 패스를 샀을 때 이미 오른 층의 패스 코인
  'tower-pass-claim': async () => {
    const u = me();
    if (!towerPassPending(u) || econOffline()) return;
    const r = await econCall(() => Server.towerPassClaim());
    if (!r) return;
    if (!r.ok) { await econRefresh(false); return econFail(u, r); }
    econBrief(u, r);
    const T = syncTowerSeason(u);
    T.passRewarded = T.rewarded;
    afterGain(`시즌 패스 탑 코인 ${fmtInt(r.coins)}을(를) 받았어요`);
  },

  // ⑤에서 서버로 옮길 보상: 서버 계정에서는 아직 막아요(기기에서 주면 다음 동기화 때 사라져서)
  'friend-cheers-claim': () => toast(NOT_YET),
  'friend-quest-claim': () => toast(NOT_YET),
  'friend-gift-claim': () => toast(NOT_YET),
};

function econTestOn() {
  if (Econ.state && Econ.state.test_grants) return true;
  toast('결제는 아직 준비 중이에요. (⑧ 결제 단계에서 붙여요)');
  return false;
}
async function econBuy(productId, msg) {
  const u = me();
  if (econOffline()) return;
  const r = await econCall(() => Server.testPurchase({ product_id: productId, request_id: newClientId() }));
  if (!r) return;
  if (!r.ok) return econFail(u, r);
  econBrief(u, r);
  await econRefresh(false);
  afterGain(msg(r), 'ok');
}

/** app.js 가 모든 버튼 동작을 모은 뒤 불러요: 서버 계정일 때만 econActions 가 대신 돌아요 */
function econWrapActions(map) {
  Object.keys(econActions).forEach(k => {
    const orig = map[k];
    map[k] = (el, e) => (srvEconOn(me()) ? econActions[k](el, e, orig || (() => {})) : orig && orig(el, e));
  });
}

window.addEventListener('online', () => { econRefreshSoon(800); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - Econ.at > 60000) econRefreshSoon(800);
});
