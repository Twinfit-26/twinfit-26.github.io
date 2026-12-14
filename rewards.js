/* =========================================================
   트윈핏 ③ 기록·보상 (서버_기획.md 6·7절, 15-6) — server.js 의 Server 를 써요
   - 서버 계정이면 운동을 끝낼 때 기록을 서버에 올리고, 서버가 계산한 코인·경험치만 이 기기에 더해요
     (하루 700 상한·넘어온 한도·하루 1,400, 시간 겹침, 기기 시계, 6시간 보류는 서버가 정해요)
   - 인터넷이 없으면 기기에 모아 두었다가(u.srvQueue) 연결되면 올려요 → 서버가 '꿈 바구니'에 담아요
   - 꿈 바구니(니케식): 마지막으로 연결한 때부터 24시간 동안 한 운동만 담겨요. 홈 카드의 [받기]로 받아요
   - ④-1부터 지갑·경험치·레벨 보상은 서버에 있어요(economy.js). 결과를 받으면 바로 화면에 더하고, 곧 서버 값으로 맞춰요
   체험 계정·단위 테스트 페이지는 예전처럼 이 기기에서 계산해요.
   ========================================================= */
'use strict';

const Rewards = {
  status: null,      // reward_status() 마지막 결과 { cap_left, coin_mult, basket: { opened_at, coins, exp, full, … } }
  statusAt: 0,       // 받은 시각 (기기 시계)
  busy: false,       // 대기열 올리는 중
  triedAt: 0,        // 마지막으로 상태를 받으려 한 시각 (홈 카드가 너무 자주 부르지 않게)
  claiming: false,
};

// 이 사용자의 운동 보상을 서버가 계산하나
const srvRewardsOn = u => !!(u && !u.isDemo && typeof serverMode === 'function' && serverMode()
  && UUID_RE.test(u.id) && Server.userId === u.id);

const newClientId = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

/* ---------------------------------------------------------
   운동 올리기
   --------------------------------------------------------- */
/**
 * 운동 한 번을 서버에 올리고 결과를 이 기기 기록(rec)에 적어요.
 * payload: { type, started_at(ISO), sec, kcal, counted_by, stage_id?, cleared?, out_kind?, pay?, auto_stopped? }
 * 돌려줌: { coins, exp, status, note, creditSec, queued } — 지갑·경험치는 여기서 더해요(바로 받은 것만)
 */
async function srvWorkout(u, rec, payload) {
  rec.cid = rec.cid || newClientId();
  rec.srv = 'wait';
  const p = { ...payload, client_id: rec.cid };
  saveDB();
  // 먼저 모아 둔 운동부터 올려요(바구니가 새로 시작되기 전에)
  await srvFlush(u);
  if (navigator.onLine === false || (u.srvQueue && u.srvQueue.length)) return srvQueueAdd(u, rec, p);
  try {
    const r = await Server.submitWorkout({ ...p, device_now: new Date().toISOString() });
    return srvApply(u, rec, r);
  } catch (e) {
    if (isNetErr(e)) return srvQueueAdd(u, rec, p);
    console.error('운동 보상 실패', e);
    rec.srv = 'error';
    saveDB();
    return { coins: 0, exp: 0, status: 'error', note: serverErrText(e), creditSec: 0 };
  }
}

// 인터넷 없이 끝낸 운동: 기기에 모아요 (연결되면 offline 표시로 올려서 바구니에 담겨요)
function srvQueueAdd(u, rec, p) {
  u.srvQueue = u.srvQueue || [];
  if (!u.srvQueue.some(q => q.client_id === p.client_id)) u.srvQueue.push({ ...p, offline: true });
  rec.srv = 'queued';
  saveDB();
  return { coins: 0, exp: 0, status: 'queued', note: null, creditSec: 0, queued: true };
}

// 서버 결과를 이 기기에 적어요. 바로 받은 것(granted·partial)만 지갑·경험치에 더해요
function srvApply(u, rec, r) {
  const paid = r.status === 'granted' || r.status === 'partial';
  rec.srv = r.status;
  rec.coins = paid ? r.coins : 0;
  rec.exp = paid ? r.exp : 0;
  if (r.status === 'basket' || r.status === 'held') { rec.pendCoins = r.coins; rec.pendExp = r.exp; }
  if (r.note) rec.srvNote = r.note;
  // ④-2부터 결과에 서버 지갑이 같이 와요(스테이지 클리어 보상 포함). 레벨 보상도 서버가 줘요. 곧 전체 상태로 맞춰요
  if (r.wallet && typeof econBrief === 'function') { econBrief(u, r); econRefreshSoon(); }
  else if (paid) { u.coins += r.coins; u.exp += r.exp; econRefreshSoon(); }
  if (Rewards.status && typeof r.cap_left === 'number') Rewards.status.cap_left = r.cap_left;
  saveDB();
  return { coins: rec.coins, exp: rec.exp, status: r.status, note: r.note, creditSec: r.credit_sec, pend: r.coins, pendExp: r.exp, clear: r.clear || null };
}

// 모아 둔 운동 올리기. 인터넷이 끊기면 멈추고 다음에 이어서 해요
async function srvFlush(u) {
  if (!srvRewardsOn(u) || !u.srvQueue || !u.srvQueue.length || Rewards.busy || navigator.onLine === false) return 0;
  Rewards.busy = true;
  let n = 0;
  try {
    while (u.srvQueue.length) {
      const p = u.srvQueue[0];
      let r;
      try { r = await Server.submitWorkout({ ...p, device_now: new Date().toISOString() }); }
      catch (e) {
        if (isNetErr(e)) break;
        console.error('모아 둔 운동을 올리지 못했어요', e);
        r = null;
      }
      u.srvQueue.shift();
      const rec = u.workouts.find(w => w.cid === p.client_id);
      if (r && rec) srvApply(u, rec, r);
      else if (rec) rec.srv = 'error';
      n++;
      saveDB();
    }
  } finally { Rewards.busy = false; }
  return n;
}

/* ---------------------------------------------------------
   홈: 오늘 남은 운동 보상 · 꿈 바구니
   --------------------------------------------------------- */
async function srvRefresh(rerender = true) {
  const u = me();
  if (!srvRewardsOn(u) || navigator.onLine === false) return null;
  Rewards.triedAt = Date.now();
  try {
    const sent = await srvFlush(u);
    Rewards.status = await Server.rewardStatus();
    Rewards.statusAt = Date.now();
    if (rerender && (sent || state.view === 'home')) render();
    return Rewards.status;
  } catch (e) {
    if (!isNetErr(e)) console.warn('보상 상태를 받지 못했어요', e);
    return null;
  }
}

// 바구니가 찬 시간 (인터넷이 없어도 마지막으로 받은 시작 시각으로 계산해요)
function basketHours(b) {
  if (!b || !b.opened_at) return 0;
  const shift = Rewards.status && Rewards.status.basket && Rewards.status.basket.now
    ? Date.parse(Rewards.status.basket.now) - Rewards.statusAt : 0;   // 서버 시각과 기기 시각 차이
  return Math.max(0, Math.min(24, Math.floor((Date.now() + shift - Date.parse(b.opened_at)) / 3600000)));
}

function basketCard(u) {
  if (!srvRewardsOn(u)) return '';
  const s = Rewards.status, b = s && s.basket, queued = (u.srvQueue || []).length;
  if (!s && Date.now() - Rewards.triedAt > 30000) setTimeout(() => srvRefresh(), 0); // 아직 못 받았으면 받아 와요
  if (!s && !queued) return '';
  const hours = basketHours(b), coins = b ? b.coins : 0, exp = b ? b.exp : 0;
  const has = coins > 0 || exp > 0;
  const offline = navigator.onLine === false;
  const line = queued
    ? `인터넷 없이 한 운동 ${queued}개를 연결되면 올려서 바구니에 담아요`
    : has ? `담긴 보상: 코인 <b class="num">${fmtInt(coins)}</b> · 경험치 <b class="num">${fmtInt(exp)}</b>`
      : hours >= 24 ? '바구니가 가득 찼어요. 받아야 다시 담겨요' : '인터넷 없이 운동하면 여기에 보상이 담겨요';
  return `
  <section class="card basket-card${has ? ' has' : ''}" aria-label="꿈 바구니">
    <div class="basket-row">
      <span class="basket-ico" aria-hidden="true">☁</span>
      <div class="basket-main">
        <div class="basket-head"><b>꿈 바구니</b> <span class="num muted">${hours}/24시간</span></div>
        <div class="bar thin" role="progressbar" aria-label="꿈 바구니 찬 시간" aria-valuemin="0" aria-valuemax="24" aria-valuenow="${hours}"><div class="bar-fill" style="width:${(hours / 24) * 100}%"></div></div>
        <p class="small muted basket-line">${line}</p>
      </div>
      ${has ? `<button class="btn btn-primary btn-sm" data-action="basket-claim"${offline || Rewards.claiming ? ' disabled' : ''}>받기</button>` : ''}
    </div>
    ${s ? `<p class="small muted basket-cap">오늘 더 받을 수 있는 운동 코인 <b class="num">${fmtInt(s.cap_left)}</b>${s.held ? ` · 확인 중인 보상 ${s.held}개` : ''}</p>` : ''}
  </section>`;
}

const rewardActions = {
  'basket-claim': async () => {
    const u = me();
    if (!srvRewardsOn(u) || Rewards.claiming) return;
    if (navigator.onLine === false) { toast('인터넷에 연결되면 받을 수 있어요.'); return; }
    Rewards.claiming = true;
    render();
    try {
      await srvFlush(u);
      const r = await Server.basketClaim();
      if (r.coins > 0) u.coins += r.coins;
      u.exp += r.exp || 0;
      u.workouts.forEach(w => { if (w.srv === 'basket') { w.srv = 'granted'; w.coins = w.pendCoins || 0; w.exp = w.pendExp || 0; delete w.pendCoins; delete w.pendExp; } });
      Rewards.claiming = false;
      await srvRefresh(false);
      await econRefresh(false);
      afterGain(r.coins > 0 || r.exp > 0 ? `꿈 바구니를 받았어요 ☁ 코인 +${fmtInt(r.coins)} · 경험치 +${fmtInt(r.exp)}` : '바구니가 비어 있어요. 다시 0시간부터 담겨요');
      if (r.coins > 0) confetti(40);
    } catch (e) {
      Rewards.claiming = false;
      render();
      toast(serverErrText(e));
    }
  },
};

/** 결과 창의 코인·경험치 칸. 바구니·확인 중이면 담긴 양을, 올리기 전이면 '연결 뒤'를 보여줘요 */
function srvRewardCells(res, coins, exp) {
  const cell = (label, v, cls) => `<div class="stat ${cls}"><span>${label}</span><b class="num">${v}</b></div>`;
  if (res && res.status === 'queued') return cell('받을 코인', '연결 뒤', 'hl') + cell('경험치', '연결 뒤', 'xp');
  if (res && (res.status === 'basket' || res.status === 'held')) {
    const lbl = res.status === 'basket' ? '바구니에 담음' : '확인 중';
    return cell(`코인 (${lbl})`, `+${fmtInt(res.pend || 0)}`, 'hl') + cell('경험치', `+${fmtInt(res.pendExp || 0)}`, 'xp');
  }
  const bonus = res && coins > 0 && Rewards.status && Rewards.status.coin_mult > 1
    ? `<p class="small bonus-note" style="grid-column:1/-1">✨ 서버 코인 보너스 ×${Number(Rewards.status.coin_mult).toFixed(2)}</p>` : '';
  return cell('받은 코인', `+${fmtInt(coins)}`, 'hl') + cell('경험치', `+${fmtInt(exp)}`, 'xp') + bonus;
}

/** 결과 창에 붙이는 서버 보상 안내 한 줄 */
function srvResultNote(res, sec) {
  if (!res) return '';
  const msg = {
    queued: '📡 인터넷에 연결되지 않아 기기에 모아 뒀어요. 연결되면 <b>꿈 바구니</b>에 담겨요(마지막 연결부터 24시간까지).',
    basket: '☁ 꿈 바구니에 담았어요. 홈에서 <b>받기</b>를 눌러 받아요.',
    held: '🔎 오늘 운동이 6시간을 넘어서 보상을 확인하고 있어요. 확인되면 받아요.',
    error: `⚠ 보상을 계산하지 못했어요. ${res.note || ''}`,
  }[res.status];
  if (msg) return `<p class="small srv-note">${msg}</p>`;
  const why = {
    cap: res.status === 'capped' ? '오늘 받을 수 있는 운동 보상을 다 받았어요. 기록은 남아요.' : '오늘 받을 수 있는 운동 보상이 남은 만큼만 받았어요.',
    manual_cap: '손으로 넣은 운동은 하루 90코인까지 받아요.',
    overlap: '다른 운동과 시간이 겹쳐서 보상은 한 번만 받아요.',
    future: '휴대폰 시계가 맞지 않아 보상을 받지 못했어요. 시계를 자동으로 맞춰 주세요.',
    clock: '휴대폰 시계가 서버 시각과 많이 달라서 보상을 받지 못했어요. 시계를 자동으로 맞춰 주세요.',
    late: '너무 늦게 올라온 운동이라 기록만 남겼어요.',
    basket_full: '꿈 바구니가 가득 찬 뒤에 한 운동이라 기록만 남겼어요.',
    no_pay: '보상 없이 한 판이에요.',
    type: '서버가 모르는 운동이라 기록만 남겼어요.',
  }[res.note];
  const part = !res.note && res.creditSec && res.creditSec < sec ? '다른 운동과 겹친 시간은 빼고 계산했어요.' : '';
  return why || part ? `<p class="small srv-note">ℹ ${why || part}</p>` : '';
}

/* ---------------------------------------------------------
   기기 번호 (7절 ③ 한 기기 여러 계정): 기기마다 무작위 번호를 만들어 해시만 보내요
   --------------------------------------------------------- */
async function srvDevice() {
  const u = me();
  if (!srvRewardsOn(u) || sessionStorage.getItem('twinfit.devsent') === u.id) return;
  try {
    let id = localStorage.getItem('twinfit.device');
    if (!id) { id = newClientId(); localStorage.setItem('twinfit.device', id); }
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('twinfit-device:' + id));
    await Server.registerDevice(Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join(''));
    sessionStorage.setItem('twinfit.devsent', u.id);
  } catch (e) { /* 다음에 다시 보내요 */ }
}

// 서버 확인이 끝나면·인터넷이 다시 연결되면·앱으로 돌아오면 모아 둔 운동을 올리고 바구니를 새로 받아요
async function srvRewardsBoot() {
  await srvRefresh(false);
  await econRefresh(); // ④-1: 서버 지갑·가진 것·출석·퀘스트로 이 기기 값을 맞춰요
  srvDevice();
}
window.addEventListener('online', () => { srvRefresh(); });
window.addEventListener('offline', () => { if (state.view === 'home') render(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - Rewards.statusAt > 60000) srvRefresh();
});
