/* =========================================================
   트윈핏(Twinfit) 웹 — 치장 보관함 · 방 배치 저장 (71번, 2026-12-13 결정)
   - 방 치장 전부(상점 가구·소품, 보상 소품, 시즌 모빌, 산책 기념품)는 '보관함 ↔ 방'으로 오가요.
   - 새로 얻은 물건(구매·보상·선물)은 늘 보관함으로 가요. 홈 '꾸미기'에서 꺼내 방에 놓아요.
   - 같은 물건을 여러 개 가지면 하나하나 따로 놓아요. 방 칸 수가 정해져 있어요(레벨 + 코인 확장).
   - 손님(25번)·방 반응(52번)·놀아주기 장난감(59번)·3D 방은 방에 놓인 물건만 봐요.
   - 방 모습을 통째로 저장했다가 불러와요(배치 저장: 기본 + 코인 + 월정액 중 추가).
   - 선물(43번)은 보관함에 있는 것만 보내요.
   저장: u.room = { placed: [{ k, x, y }], bought, presets: [{ t, placed }|null], presetBought, seen: { k: 개수 } }
     k: 'item:ball' 가구 · 'mobile:2026-5' 시즌 모빌 · 'raid:tapir' 레이드 소품 · 'tower:trophy' 탑 치장 · 'book' 안내서 · 'souv:leaf' 기념품
     x, y: 방 안 % (왼쪽 위 기준). 가구는 null 이면 원래 자리(slot)에 놓여요.
   이 파일은 weather.js 다음, catlife.js·app.js 앞에 불러와요. 숫자는 catalog.js DECOR [임시].
   ========================================================= */
'use strict';

/* ---------------------------------------------------------
   D1. 치장 종류
   --------------------------------------------------------- */
const DECOR_TABS = [['all', '전체'], ['item', '가구'], ['reward', '보상'], ['mobile', '모빌'], ['souv', '기념품']];
const DECOR_KIND_NAME = { item: '가구·소품', reward: '보상 소품', mobile: '시즌 모빌', souv: '산책 기념품' };
const PRESET_MAX = () => DECOR.presetBase + DECOR.presetCoinPrices.length + DECOR.presetMonthly;

/** 이번 시즌 + 지난 시즌 중 탑 치장(id)을 받은 시즌 수 */
function towerCount(u, id) {
  const s = u.stage;
  if (!s || !s.tower) return 0;
  return [s.tower, ...(s.towerLog || [])].filter(x => x && Array.isArray(x.items) && x.items.includes(id)).length;
}
/** 가진 방 치장 전부: { key, kind(item·reward·mobile·souv), name, emoji, n(가진 개수), item?, hard? } */
function decorDefs(u) {
  const list = [];
  const inv = u.inventory || {}, souv = u.souvenirs || {};
  ITEMS.forEach(it => { if ((inv[it.id] || 0) > 0) list.push({ key: 'item:' + it.id, kind: 'item', name: it.name, emoji: it.emoji, n: inv[it.id], item: it }); });
  if (u.raids && u.raids.props) Object.entries(u.raids.props).forEach(([id, p]) => {
    const b = RAID_BOSSES.find(x => x.id === id);
    if (b) list.push({ key: 'raid:' + id, kind: 'reward', name: b.prop, emoji: b.propEmoji, n: 1, hard: !!(p && p.hard) });
  });
  TOWER.cosmetics.forEach(c => { const n = towerCount(u, c.id); if (n) list.push({ key: 'tower:' + c.id, kind: 'reward', name: c.name, emoji: c.emoji, n }); });
  if (u.guide && u.guide.book) list.push({ key: 'book', kind: 'reward', name: GUIDE_BOOK.name, emoji: GUIDE_BOOK.emoji, n: 1 });
  (u.seasonItems || []).forEach(sid => { const m = seasonItemOf(sid); if (m) list.push({ key: 'mobile:' + sid, kind: 'mobile', name: m.name, emoji: m.emoji, n: 1 }); });
  SOUVENIRS.forEach(s => { if ((souv[s.id] || 0) > 0) list.push({ key: 'souv:' + s.id, kind: 'souv', name: s.name, emoji: s.emoji, n: souv[s.id] }); });
  return list;
}
const decorMap = u => Object.fromEntries(decorDefs(u).map(d => [d.key, d]));
const decorCounts = u => Object.fromEntries(decorDefs(u).map(d => [d.key, d.n]));
/** 냥이 방(2D)에 놓인 가구 그림: 3/4 시점 도트 (web/tools/pixel_room.py → assets/pixel/room/item-*.png, 2026-12-16).
 *  상점·보관함은 예전 그림(itemArt) 그대로, 3D 방은 cat3d가 따로 그려요. 목록에 없는 가구는 예전 그림을 써요 */
const PIXEL_ROOM_ITEMS = ['toy', 'milk', 'ball', 'gold', 'plant', 'frame'];
const hasPixelItem = it => PIXEL_ROOM_ITEMS.includes(it.id);
const roomItemArt = it => hasPixelItem(it) ? `<img class="px-item" src="assets/pixel/room/item-${it.id}.png" alt="">` : itemArt(it);
function decorArt(d) {
  if (d.item) return itemArt(d.item);
  return `<span class="emoji${d.hard ? ' hard' : ''}" aria-hidden="true">${d.emoji}</span>`;
}

/* ---------------------------------------------------------
   D2. 방에 놓인 것 · 보관함에 있는 것
   --------------------------------------------------------- */
/** 방에 놓인 물건. 봇 친구 방(u.room 없음)은 예전처럼 가진 가구를 모두 놓은 것으로 봐요 */
function placedOf(u) {
  if (u.room) return u.room.placed;
  const inv = u.inventory || {}, pos = u.roomPos || {};
  return ITEMS.filter(it => (inv[it.id] || 0) > 0).map(it => ({ k: 'item:' + it.id, x: pos[it.id] ? pos[it.id].x : null, y: pos[it.id] ? pos[it.id].y : null }));
}
const placedCount = (u, key) => placedOf(u).filter(p => p.k === key).length;
/** 상점 가구(id)가 방에 놓였는지 — 손님·놀아주기·3D 공이 봐요 */
const placedHas = (u, itemId) => placedOf(u).some(p => p.k === 'item:' + itemId);
function storedCount(u, key) {
  const d = decorMap(u)[key];
  return d ? Math.max(0, d.n - placedCount(u, key)) : 0;
}
const roomLevelSlots = u => Math.floor(levelInfo(u.exp || 0).level / DECOR.slotEveryLv);
/** 방에 동시에 놓을 수 있는 물건 수 */
const roomCap = u => DECOR.baseSlots + roomLevelSlots(u) + (u.room ? u.room.bought : 0);
/** 새로 얻었지만 아직 꾸미기에서 못 본 물건 수 */
function decorNew(u) {
  if (!u.room || !u.room.seen) return 0;
  return decorDefs(u).reduce((s, d) => s + Math.max(0, d.n - (u.room.seen[d.key] || 0)), 0);
}
const isNewDecor = (u, d) => !!(u.room && u.room.seen && d.n > (u.room.seen[d.key] || 0));

/** 가진 개수보다 많이 놓인 것(선물로 보냄·가져온 기록 등)은 방에서 빼요 */
function syncDecor(u) {
  if (!u.room) return;
  const m = decorMap(u), cnt = {};
  u.room.placed = u.room.placed.filter(p => { cnt[p.k] = (cnt[p.k] || 0) + 1; return !!m[p.k] && cnt[p.k] <= m[p.k].n; });
}

/* 빈 자리 고르기: 모빌은 천장, 나머지는 바닥·선반·벽 후보 중 다른 물건과 겹치지 않는 곳 (방 안 %) */
const DECOR_SPOTS = {
  mobile: [[46, 1], [28, 1], [64, 1], [12, 1], [80, 1]],
  any: [[40, 74], [58, 76], [24, 78], [72, 64], [10, 64], [34, 40], [52, 40], [70, 40], [16, 22], [58, 20], [80, 22], [36, 20]],
};
function decorSpot(u, key) {
  const spots = DECOR_SPOTS[key.startsWith('mobile:') ? 'mobile' : 'any'];
  const used = placedOf(u).filter(p => p.x != null).map(p => [p.x, p.y]);
  const free = spots.find(([x, y]) => used.every(([a, b]) => Math.hypot(a - x, b - y) > 8)) || spots[used.length % spots.length];
  return { x: free[0], y: free[1] };
}
const clampPos = v => Math.round(Math.min(100, Math.max(0, Number(v) || 0)) * 10) / 10;

/* 3D 방 (2026-12-13): 치장 3D 모델과 2D 자리 상자
   - 모델: assets/3d/decor/<m>.glb + <m>.webp(텍스처, glb 밖 — CSP). scripts/3d/make_decor.sh로 TRELLIS 결과를 다듬어 만들어요.
     s = 방 안 크기(가장 긴 변, 방 단위: 고양이 키 ≈ 1, 밥상 0.16). 모델은 가장 긴 변 1로 만들어 두고 여기 s로 맞춰요(모델을 다시 만들지 않고 크기를 고쳐요).
     mount: stand(바닥·선반·창턱·벽 받침 위에 서요) · hang(벽에 납작하게 걸어요, 바닥에 두면 서요) · ceil(천장 모빌)
   - 자리 상자(decorBox): 2D 방에서 물건 그림이 차지하는 크기(방 안 %). 저장값 x, y는 2D 그림 왼쪽 위라서
     3D는 기준점 = (x + w/2, y + h × fy)를 화면에서 찍어 그 아래 바닥·선반·벽에 놓아요(2D와 3D가 같은 자리에 보여요). */
const DECOR_MODEL = {
  'raid:tapir': { m: 'tapir', s: 0.3 }, 'raid:fog': { m: 'lantern', s: 0.26 }, 'raid:whale': { m: 'fishbowl', s: 0.24 }, 'raid:clock': { m: 'clock', s: 0.22 },
  'tower:badge': { m: 'badge', s: 0.22, mount: 'hang' }, 'tower:trophy': { m: 'trophy', s: 0.28 }, book: { m: 'book', s: 0.2 },
  'souv:pebble': { m: 'pebble', s: 0.12 }, 'souv:leaf': { m: 'leaf', s: 0.16 }, 'souv:acorn': { m: 'acorn', s: 0.13 }, 'souv:dandelion': { m: 'dandelion', s: 0.22 },
  'souv:clover': { m: 'clover', s: 0.16 }, 'souv:feather': { m: 'feather', s: 0.2 }, 'souv:shell': { m: 'shell', s: 0.14 }, 'souv:marble': { m: 'marble', s: 0.14 },
  'souv:candy': { m: 'candy', s: 0.22 }, 'souv:meteor': { m: 'meteor', s: 0.15 },
};
const MOBILE_MODELS = ['snowflake', 'blossom', 'rainbow', 'shell', 'maple', 'star']; // SEASON_ITEMS 순서 (모빌 장식 하나, 줄·막대는 코드)
/** 치장 키 → 3D 모델 { m, s, mount } (가구는 null: 지금 그림 판자) */
function decorModel(key) {
  if (key.startsWith('mobile:')) { const m = MOBILE_MODELS[Number(String(key).split('-')[1])]; return m ? { m, s: 0.13, mount: 'ceil' } : null; }
  const d = DECOR_MODEL[key];
  return d ? { mount: 'stand', ...d } : null;
}
const ITEM_BOX_W = { wall: 15, wall2: 13, shelf: 15, sill: 11, 'floor-left': 16, 'floor-right': 14 };
/** 2D 방에서 물건이 차지하는 상자(방 안 %)와 3D 기준점 높이 비율 fy (서는 물건 0.9 = 발밑, 거는 것 0.5, 모빌 0 = 꼭대기) */
function decorBox(key, item) {
  if (item) { const w = ITEM_BOX_W[item.slot] || 14; return { w, h: Math.round(w * 1.48), fy: item.slot.startsWith('floor') ? 0.9 : 0.5 }; }
  const md = decorModel(key);
  return { w: 9, h: 13, fy: !md ? 0.5 : md.mount === 'ceil' ? 0 : md.mount === 'hang' ? 0.5 : 0.9 };
}
const cleanPlaced = p => (p && typeof p.k === 'string' ? { k: p.k, x: p.x == null ? null : clampPos(p.x), y: p.y == null ? null : clampPos(p.y) } : null);

/* ---------------------------------------------------------
   D3. 기본값 · 예전 계정 옮기기
   --------------------------------------------------------- */
function normalizeDecor(u) {
  if (!u.room || typeof u.room !== 'object' || Array.isArray(u.room)) {
    // 예전 계정: 그동안 방에 저절로 보이던 것을 그대로 방에 둬요(칸 수를 넘어도 그대로, 새로 꺼내기만 막아요).
    // 같은 가구 여러 개는 하나만 방에, 나머지는 보관함으로. 레이드 소품·트로피·안내서·모빌도 방에 둬요.
    const placed = [];
    u.room = { placed, bought: 0, presets: [], presetBought: 0, seen: null };
    ITEMS.forEach(it => {
      if ((u.inventory[it.id] || 0) <= 0) return;
      const q = u.roomPos[it.id];
      placed.push({ k: 'item:' + it.id, x: q ? clampPos(q.x) : null, y: q ? clampPos(q.y) : null });
    });
    const season = seasonOf().id, items = u.seasonItems || [];
    const mob = items.includes(season) ? season : items[items.length - 1];
    const keys = [];
    if (mob && seasonItemOf(mob)) keys.push('mobile:' + mob);
    if (towerCount(u, 'trophy')) keys.push('tower:trophy');
    if (u.raids && u.raids.props) Object.keys(u.raids.props).forEach(id => keys.push('raid:' + id));
    if (u.guide && u.guide.book) keys.push('book');
    keys.forEach(k => placed.push({ k, ...decorSpot(u, k) }));
    u.room.seen = decorCounts(u); // 지금 가진 것은 '새 물건'으로 세지 않아요
  }
  const r = u.room = Object.assign({ placed: [], bought: 0, presets: [], presetBought: 0, seen: null }, u.room);
  r.placed = (Array.isArray(r.placed) ? r.placed : []).map(cleanPlaced).filter(Boolean);
  r.bought = Math.min(DECOR.slotCoinMax, Math.max(0, Math.floor(Number(r.bought) || 0)));
  r.presetBought = Math.min(DECOR.presetCoinPrices.length, Math.max(0, Math.floor(Number(r.presetBought) || 0)));
  r.presets = (Array.isArray(r.presets) ? r.presets : []).slice(0, PRESET_MAX())
    .map(p => (p && Array.isArray(p.placed) ? { t: Number(p.t) || 0, placed: p.placed.map(cleanPlaced).filter(Boolean) } : null));
  if (!r.seen || typeof r.seen !== 'object' || Array.isArray(r.seen)) r.seen = {};
  syncDecor(u);
}
/* 체험 계정: 털실 공·금메달 1개·레이드 소품은 방에, 금메달 1개·화분(새 물건)은 보관함에 */
function seedDemoDecor(u) {
  u.room = null;
  normalizeDecor(u);
  u.room.placed = [{ k: 'item:ball', x: null, y: null }, { k: 'item:gold', x: null, y: null }];
  Object.keys((u.raids && u.raids.props) || {}).forEach(id => u.room.placed.push({ k: 'raid:' + id, ...decorSpot(u, 'raid:' + id) }));
  u.room.seen = decorCounts(u);
  delete u.room.seen['item:plant'];
}

/* ---------------------------------------------------------
   D4. 놓기 · 넣기 · 칸 늘리기 · 배치 저장 (오류면 안내 문장, 잘 되면 null)
   --------------------------------------------------------- */
function placeDecor(u, key, pos) {
  if (storedCount(u, key) <= 0) return '보관함에 남은 게 없어요.';
  const cap = roomCap(u);
  if (u.room.placed.length >= cap) return `방이 꽉 찼어요 (${cap}칸). 다른 물건을 보관함에 넣거나 칸을 늘려 주세요.`;
  let q = pos ? { x: clampPos(pos.x), y: clampPos(pos.y) } : null;
  if (!q) q = key.startsWith('item:') && !placedCount(u, key) ? { x: null, y: null } : decorSpot(u, key); // 가구 첫 하나는 원래 자리
  u.room.placed.push({ k: key, x: q.x, y: q.y });
  return null;
}
function storeDecor(u, i) {
  if (!u.room.placed[i]) return '방에 없는 물건이에요.';
  u.room.placed.splice(i, 1);
  return null;
}
const slotBuyPrice = u => (u.room.bought < DECOR.slotCoinMax ? DECOR.slotCoinPrice(u.room.bought) : null);
function buyRoomSlot(u) {
  const p = slotBuyPrice(u);
  if (p === null) return '코인으로는 더 늘릴 수 없어요.';
  if (u.coins < p) return '코인이 부족해요.';
  u.coins -= p;
  u.room.bought++;
  return null;
}
/** 배치 저장 칸 i 상태: open(쓸 수 있음) · buy(다음에 코인으로 열 칸) · later(그다음 코인 칸) · monthly(월정액 중에만) */
function presetState(u, i) {
  if (i < DECOR.presetBase) return 'open';
  const c = i - DECOR.presetBase;
  if (c < DECOR.presetCoinPrices.length) return c < u.room.presetBought ? 'open' : c === u.room.presetBought ? 'buy' : 'later';
  return monthlyActive(u) ? 'open' : 'monthly';
}
const presetBuyPrice = u => (u.room.presetBought < DECOR.presetCoinPrices.length ? DECOR.presetCoinPrices[u.room.presetBought] : null);
function buyPresetSlot(u) {
  const p = presetBuyPrice(u);
  if (p === null) return '코인으로는 더 열 수 없어요.';
  if (u.coins < p) return '코인이 부족해요.';
  u.coins -= p;
  u.room.presetBought++;
  return null;
}
function savePreset(u, i) {
  if (presetState(u, i) !== 'open') return '아직 쓸 수 없는 칸이에요.';
  u.room.presets[i] = { t: now(), placed: u.room.placed.map(p => ({ ...p })) };
  return null;
}
/** 불러오기: 지금 방 물건은 모두 보관함으로 → 저장한 대로 놓아요. 없어진 물건·칸이 모자란 것은 건너뛰어요 */
function loadPreset(u, i) {
  if (presetState(u, i) !== 'open') return '아직 쓸 수 없는 칸이에요.';
  const pr = u.room.presets[i];
  if (!pr) return '비어 있는 칸이에요.';
  u.room.placed = [];
  let missing = 0, full = 0;
  pr.placed.forEach(p => {
    if (storedCount(u, p.k) <= 0) { missing++; return; }
    if (u.room.placed.length >= roomCap(u)) { full++; return; }
    u.room.placed.push({ ...p });
  });
  return { n: u.room.placed.length, missing, full };
}

/* ---------------------------------------------------------
   D5. 화면: 냥이 방에 놓인 물건 · 홈 꾸미기 도구 · 보관함 시트 · 꿈 › 꾸미기 보관함 칸
   --------------------------------------------------------- */
/* 3D 꾸미기 손잡이 자리: cat3d가 알려 준 물건 화면 상자(캔버스 안 %). 작은 물건도 잡기 쉽게 최소 크기를 줘요 */
function handleRect(r) {
  const w = Math.max(r.w, 10), h = Math.max(r.h, 13);
  return { x: +(r.x + r.w / 2 - w / 2).toFixed(1), y: +(r.y + r.h / 2 - h / 2).toFixed(1), w: +w.toFixed(1), h: +h.toFixed(1) };
}
const handleStyle = r => { const q = handleRect(r); return `left:${q.x}%;top:${q.y}%;width:${q.w}%;height:${q.h}%;right:auto;bottom:auto`; };
/** cat3d 'itemrects' → 손잡이 옮기기 (다시 그리지 않고 바로) */
function placeHandles(rects) {
  state.decoRects = rects;
  document.querySelectorAll('.room.is3d.editing [data-drag]').forEach(el => {
    const r = rects[Number(el.dataset.drag)];
    if (r) el.style.cssText = handleStyle(r);
  });
}
/** 방에 놓인 물건. 3D(is3d)면 그림은 3D가 그려서 2D 그림은 안 그려요. 꾸미는 중이면 3D 물건 위에 투명 손잡이만 */
function decorRoomHTML(u, editing, is3d) {
  if (is3d && !editing) return '';
  const m = decorMap(u), rects = (is3d && state.decoRects) || [];
  return placedOf(u).map((p, i) => {
    const d = m[p.k];
    if (!d) return '';
    const pos = is3d && rects[i] ? ` style="${handleStyle(rects[i])}"` : p.x != null ? ` style="left:${p.x}%;top:${p.y}%;right:auto;bottom:auto"` : '';
    const it = d.item;
    const cls = it ? `room-item slot-${it.slot}${!editing && it.moves ? ' moves' : ''}${hasPixelItem(it) ? '' : blendCls(ASSETS.item[it.id])}` : `room-deco deco-${d.kind}${d.hard ? ' hard' : ''}`;
    const inner = it ? roomItemArt(it) : `<span class="emoji" aria-hidden="true">${d.emoji}</span>`;
    return editing
      ? `<div class="${cls}" data-drag="${i}" tabindex="0" role="button" aria-label="${esc(d.name)}. 끌거나 화살표 키로 옮기고, Delete 키로 보관함에 넣어요"${pos}>${inner}<button type="button" class="deco-x" data-action="deco-store" data-i="${i}" aria-label="${esc(d.name)} 보관함에 넣기">✕</button></div>`
      : `<div class="${cls}"${pos} title="${esc(d.name)}">${inner}</div>`;
  }).join('');
}
/** 방 아래 도구 줄 (홈). 꾸미는 중이면 보관함 시트까지 */
function roomEditBar(u) {
  const defs = decorDefs(u);
  // 2026-12-16: 꾸미기·도감 버튼은 방 옆 세로 바로가기(features.js roomQuickHTML)로 옮겼어요. 여기엔 칸 수만 남겨요
  if (!defs.length) return `<p class="room-empty">상점에서 산 물건은 보관함에 들어가요. '꾸미기'로 냥이 방에 놓으면 손님이 놀러 와요</p>`;
  const n = placedOf(u).length, cap = roomCap(u);
  if (!state.roomEdit) {
    const nw = decorNew(u);
    return `<div class="room-tools"><span class="room-cap small muted num">방 ${n}/${cap}칸${nw ? ` · 새 물건 ${nw}개 (방 옆 🪑 꾸미기)` : ''}</span></div>`;
  }
  return `<div class="room-tools editing"><span class="small muted">끌어서 옮기고, ✕를 누르거나 아래 보관함으로 끌면 넣어요</span>
    <button class="btn btn-ghost btn-sm" data-action="deco-store-all"${n ? '' : ' disabled'}>모두 넣기</button>
    <button class="btn btn-primary btn-sm" data-action="room-done">다 됐어요</button></div>
    ${decoSheetHTML(u)}`;
}
function decoSheetHTML(u) {
  const tab = state.decoTab || 'all', cap = roomCap(u), n = u.room.placed.length;
  const all = decorDefs(u).map(d => ({ ...d, left: d.n - placedCount(u, d.key) })).filter(d => d.left > 0);
  const list = all.filter(d => tab === 'all' || d.kind === tab);
  const price = slotBuyPrice(u), pPrice = presetBuyPrice(u);
  const cell = d => `<button type="button" class="ds-cell${isNewDecor(u, d) ? ' is-new' : ''}" data-action="deco-place" data-k="${esc(d.key)}" aria-label="${esc(d.name)} 방에 놓기, 보관함에 ${d.left}개${isNewDecor(u, d) ? ', 새 물건' : ''}">
      <span class="ds-art">${decorArt(d)}</span><b>${d.name}</b><span class="ds-n num">×${d.left}</span>${isNewDecor(u, d) ? '<i class="ds-new" aria-hidden="true">NEW</i>' : ''}</button>`;
  const slot = i => {
    const st = presetState(u, i), pr = u.room.presets[i];
    if (st === 'open') return `<button type="button" class="ds-slot${pr ? ' full' : ''}" data-action="deco-preset" data-i="${i}" aria-label="배치 ${i + 1}: ${pr ? `물건 ${pr.placed.length}개 저장됨` : '비어 있음'}"><b class="num">${i + 1}</b><small>${pr ? `${pr.placed.length}개` : '비어 있음'}</small></button>`;
    if (st === 'buy') return `<button type="button" class="ds-slot locked" data-action="deco-preset-buy" aria-label="배치 저장 칸 열기 ${fmtInt(pPrice)}코인">🔒<small class="num">${fmtInt(pPrice)}</small></button>`;
    if (st === 'monthly') return `<button type="button" class="ds-slot locked monthly" data-action="deco-preset-monthly" data-i="${i}" aria-label="배치 ${i + 1}: 월정액 중에 열려요${pr ? ', 저장한 배치는 남아 있어요' : ''}">🔒<small>월정액</small></button>`;
    return '';
  };
  return `<section class="deco-sheet" data-deco-sheet aria-label="보관함">
    <div class="ds-head"><b>📦 보관함</b><span class="ds-cap num${n >= cap ? ' full' : ''}">방 ${n} / ${cap}칸</span>
      ${price !== null ? `<button type="button" class="btn btn-ghost btn-sm" data-action="deco-slot-buy">＋1칸 ${priceTag('coins', price)}</button>` : ''}</div>
    <p class="ds-sub small muted">칸 = 기본 ${DECOR.baseSlots} + 레벨 ${roomLevelSlots(u)}(${DECOR.slotEveryLv}레벨마다 1칸) + 코인 ${u.room.bought}. 손님·놀아주기는 방에 놓인 물건만 봐요</p>
    <div class="ds-tabs" role="tablist" aria-label="보관함 종류">${DECOR_TABS.map(([id, label]) => {
      const c = id === 'all' ? all.length : all.filter(d => d.kind === id).length;
      return `<button type="button" role="tab" class="ds-chip${tab === id ? ' on' : ''}" aria-selected="${tab === id}" data-action="set-tab" data-key="decoTab" data-tab="${id}">${label}<span class="num">${c}</span></button>`;
    }).join('')}</div>
    <div class="ds-strip" role="list">${list.map(cell).join('') || `<p class="empty">${all.length ? '이 칸엔 보관함에 남은 물건이 없어요' : '보관함이 비었어요. 상점·보상·산책에서 얻은 물건이 여기 들어와요'}</p>`}</div>
    <div class="ds-presets"><span class="ds-ptitle"><b>배치 저장</b><small class="muted">방 모습을 통째로</small></span>
      <div class="ds-slots">${Array.from({ length: PRESET_MAX() }, (_, i) => slot(i)).join('')}</div></div>
  </section>`;
}
/** 꿈 › 꾸미기 맨 아래 보관함 칸 (가진 것: 방·보관 개수, 아직 없는 상점 가구는 흐리게) */
function inventoryCard(u) {
  const defs = decorDefs(u), m = Object.fromEntries(defs.map(d => [d.key, d])), nw = decorNew(u);
  const cells = [...defs, ...ITEMS.filter(it => !m['item:' + it.id]).map(it => ({ key: 'item:' + it.id, name: it.name, item: it, n: 0 }))];
  return `<section class="card inventory-card">
    <div class="card-head"><h3>보관함${nw ? ` <span class="new-dot num" aria-hidden="true">${nw}</span><span class="sr-only">, 새 물건 ${nw}개</span>` : ''}</h3><span class="small muted num">방 ${placedOf(u).length} / ${roomCap(u)}칸</span></div>
    <p class="small muted" style="margin:-4px 0 12px">새로 얻은 방 물건(상점·보상·선물·산책)은 모두 보관함에 들어와요. 홈의 '꾸미기'에서 꺼내 방에 놓아요.</p>
    <div class="inv-grid">
      ${cells.map(d => {
        const pc = d.n ? placedCount(u, d.key) : 0;
        return `<div class="inv${d.n ? '' : ' none'}"><div class="inv-art">${decorArt(d)}</div><div class="inv-name">${d.name}</div><div class="inv-count">${d.n ? `방 ${pc} · 보관 ${d.n - pc}` : '없음'}</div></div>`;
      }).join('')}
    </div>
    <button class="btn btn-secondary btn-block" style="margin-top:12px" data-action="deco-open">🪑 홈에서 꺼내 놓기</button>
  </section>`;
}

/* ---------------------------------------------------------
   D6. 버튼
   --------------------------------------------------------- */
const decoDone = (err, msg) => { if (err) { toast(err); return; } saveDB(); render(); if (msg) toast(msg); };
/** 시트에서 끌어 놓은 직후 따라오는 click 은 무시해요 */
const sheetDrag = { el: null, k: null, x0: 0, y0: 0, ghost: null, dropped: 0 };
function presetModal(u, i) {
  const pr = u.room.presets[i], m = decorMap(u);
  openModal(`<div class="modal-art">🪑</div><h3>배치 ${i + 1}</h3>
    ${pr ? `<p class="small muted">${fmtMD(dayKey(pr.t))}에 저장 · 물건 ${pr.placed.length}개</p>
      <p class="ds-preview" aria-label="저장한 물건">${pr.placed.map(p => (m[p.k] ? m[p.k].emoji : '❔')).join(' ') || '빈 방'}</p>
      <p class="small">불러오면 지금 방 물건은 모두 보관함에 들어가고, 저장한 대로 놓여요. 그사이 없어진 물건은 빼고 놓아요.</p>`
      : '<p class="small">지금 방 모습을 이 칸에 저장해 둘까요? 나중에 한 번에 불러올 수 있어요.</p>'}
    <div class="modal-actions two">
      ${pr ? `<button class="btn btn-ghost" data-action="deco-preset-save" data-i="${i}">지금 배치로 덮어쓰기</button><button class="btn btn-primary" data-action="deco-preset-load" data-i="${i}">불러오기</button>`
        : `<button class="btn btn-ghost" data-action="close-modal">닫기</button><button class="btn btn-primary" data-action="deco-preset-save" data-i="${i}">저장하기</button>`}
    </div>`);
}
Object.assign(featureActions, {
  'room-edit': () => {
    state.roomEdit = true; state.careOpen = false; state.quickOpen = false; render();
    const first = document.querySelector('[data-drag]') || document.querySelector('.ds-cell');
    if (first) first.focus();
  },
  'room-done': () => {
    const u = me();
    state.roomEdit = false;
    u.room.seen = decorCounts(u); // 꾸미기에서 본 물건은 더 이상 '새 물건'이 아니에요
    saveDB(); render(); toast('냥이 방을 저장했어요 🪑');
  },
  'deco-open': () => { closeModal(); state.roomEdit = true; state.careOpen = false; go('home'); },
  'deco-place': el => {
    if (Date.now() - sheetDrag.dropped < 500) return;
    const u = me();
    decoDone(placeDecor(u, el.dataset.k), null);
  },
  'deco-store': el => { const u = me(); decoDone(storeDecor(u, Number(el.dataset.i)), null); },
  'deco-store-all': () => {
    const u = me();
    confirmModal({ art: '📦', title: '방 물건을 모두 넣을까요?', text: `방에 놓인 ${u.room.placed.length}개를 모두 보관함에 넣어요. 손님과 놀아주기는 방에 놓인 물건만 봐요.`, ok: '모두 넣기',
      onOk: () => { u.room.placed = []; decoDone(null, '모두 보관함에 넣었어요 📦'); } });
  },
  'deco-slot-buy': () => {
    const u = me(), p = slotBuyPrice(u);
    if (p === null) return;
    if (u.coins < p) { toast('코인이 부족해요.'); return; }
    confirmModal({ art: '🪑', title: '방 칸을 하나 늘릴까요?', text: `${fmtInt(p)}코인을 써서 방에 놓을 수 있는 물건을 ${roomCap(u)}칸 → ${roomCap(u) + 1}칸으로 늘려요. 코인으로 ${DECOR.slotCoinMax - u.room.bought}칸 더 늘릴 수 있어요.`, ok: '늘리기',
      onOk: () => { const err = buyRoomSlot(u); if (!err) bumpCoin(); decoDone(err, `방이 ${roomCap(u)}칸이 됐어요!`); } });
  },
  'deco-preset': el => presetModal(me(), Number(el.dataset.i)),
  'deco-preset-save': el => { const u = me(), i = Number(el.dataset.i); closeModal(); decoDone(savePreset(u, i), `배치 ${i + 1}에 저장했어요`); },
  'deco-preset-load': el => {
    const u = me(), i = Number(el.dataset.i);
    closeModal();
    const r = loadPreset(u, i);
    if (typeof r === 'string') { toast(r); return; }
    const skip = [r.missing ? `없어진 물건 ${r.missing}개` : '', r.full ? `칸이 모자란 ${r.full}개` : ''].filter(Boolean).join('·');
    decoDone(null, `배치 ${i + 1}을(를) 불러왔어요${skip ? ` (${skip}는 빼고 놓았어요)` : ''}`);
  },
  'deco-preset-buy': () => {
    const u = me(), p = presetBuyPrice(u);
    if (p === null) return;
    if (u.coins < p) { toast('코인이 부족해요.'); return; }
    confirmModal({ art: '🔓', title: '배치 저장 칸을 열까요?', text: `${fmtInt(p)}코인을 써서 배치 저장 칸을 하나 더 열어요.`, ok: '열기',
      onOk: () => { const err = buyPresetSlot(u); if (!err) bumpCoin(); decoDone(err, '배치 저장 칸을 열었어요'); } });
  },
  'deco-preset-monthly': el => {
    const u = me(), pr = u.room.presets[Number(el.dataset.i)];
    toast(`월정액 중에는 배치 저장 칸이 ${DECOR.presetMonthly}개 더 생겨요${pr ? '. 저장해 둔 배치는 남아 있어요' : ''}`);
  },
});

/* ---------------------------------------------------------
   D7. 끌기: 방 물건 옮기기(보관함 시트로 끌면 넣기) · 시트에서 방으로 끌어 놓기 · 키보드
   --------------------------------------------------------- */
const roomDrag = { el: null, i: -1, dx: 0, dy: 0, moved: false, three: false, q: null };
/* 3D 꾸미기: 저장값(2D 그림 왼쪽 위 %) ↔ 3D 기준점(화면 %, decorBox). 손가락 = 기준점이라 끌면 3D 물건이 그 아래 바닥·선반·벽으로 따라와요 */
const anchorOfPos = (b, q) => ({ x: q.x + b.w / 2, y: q.y + b.h * b.fy });
const posOfAnchor = (b, a) => ({
  x: Math.round(Math.min(100 - b.w, Math.max(0, a.x - b.w / 2)) * 10) / 10,
  y: Math.round(Math.min(100 - b.h, Math.max(0, a.y - b.h * b.fy)) * 10) / 10,
});
const boxOfKey = (u, k) => { const d = decorMap(u)[k]; return decorBox(k, d && d.item); };
/** 모빌은 천장에 매달려서 좌우로만 옮겨요(2D에서도 천장에 그대로) */
const lockMobile = (k, q, y0) => (k.startsWith('mobile:') ? { x: q.x, y: y0 != null ? y0 : DECOR_SPOTS.mobile[0][1] } : q);
const is3dEdit = () => !!document.querySelector('.room.is3d.editing');
const roomPct = e => { const r = document.querySelector('.room.editing[data-room] .room-scene').getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }; };
/** 3D: 손가락 자리(화면 %)를 저장 기준(기준 카메라 %)으로 바꿔요. 홈 전체화면은 카메라가 세로 화면·냥이 따라가기라 화면 %와 저장 %가 달라요 (cat3d.js toRef) */
const roomPct3 = e => { const p = roomPct(e); return window.cat3d && window.cat3d.toRef ? window.cat3d.toRef(p) : p; };
/** 3D: 방 물건 i의 지금 자리(저장값). 가구가 원래 자리(null)면 3D가 그린 자리에서 거꾸로 셈 */
function pos3d(u, i) {
  const p = u.room.placed[i];
  if (p.x != null) return { x: p.x, y: p.y };
  const a = window.cat3d && window.cat3d.anchorOf && window.cat3d.anchorOf(i);
  return a ? posOfAnchor(boxOfKey(u, p.k), a) : { x: 40, y: 60 };
}
function roomPosFromPointer(e, el, dx, dy) {
  const room = document.querySelector('.room.editing[data-room] .room-scene').getBoundingClientRect();
  const w = (el.offsetWidth / room.width) * 100, h = (el.offsetHeight / room.height) * 100;
  return {
    x: Math.round(Math.min(100 - w, Math.max(0, ((e.clientX - room.left - dx) / room.width) * 100)) * 10) / 10,
    y: Math.round(Math.min(100 - h, Math.max(0, ((e.clientY - room.top - dy) / room.height) * 100)) * 10) / 10,
  };
}
function placeEl(el, q) { el.style.left = q.x + '%'; el.style.top = q.y + '%'; el.style.right = 'auto'; el.style.bottom = 'auto'; }
const overEl = (e, sel) => { const n = document.querySelector(sel); if (!n) return false; const r = n.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
document.addEventListener('pointerdown', e => {
  if (!e.target.closest) return;
  if (e.target.closest('.deco-x')) return;
  const el = e.target.closest('.room.editing [data-drag]');
  if (el) {
    e.preventDefault();
    const r = el.getBoundingClientRect(), i = Number(el.dataset.drag), u = me();
    Object.assign(roomDrag, { el, i, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, three: false, q: null });
    if (is3dEdit() && u && u.room.placed[i]) { // 3D: 잡은 곳과 기준점 사이를 기억해요 (잡자마자 튀지 않게)
      const ptr = roomPct3(e), a = anchorOfPos(boxOfKey(u, u.room.placed[i].k), pos3d(u, i));
      Object.assign(roomDrag, { three: true, dx: ptr.x - a.x, dy: ptr.y - a.y });
    }
    el.classList.add('dragging');
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    return;
  }
  const cell = e.target.closest('.deco-sheet [data-k]');
  if (cell) Object.assign(sheetDrag, { el: cell, k: cell.dataset.k, x0: e.clientX, y0: e.clientY, ghost: null });
});
document.addEventListener('pointermove', e => {
  if (roomDrag.el) {
    roomDrag.moved = true;
    if (roomDrag.three) {
      const u = me(), p = u && u.room.placed[roomDrag.i];
      if (p) {
        const ptr = roomPct3(e);
        roomDrag.q = lockMobile(p.k, posOfAnchor(boxOfKey(u, p.k), { x: ptr.x - roomDrag.dx, y: ptr.y - roomDrag.dy }), p.y);
        if (window.cat3d) window.cat3d.moveItem(roomDrag.i, roomDrag.q); // 3D 물건이 따라오고, 손잡이는 itemrects로 따라와요
      }
    } else placeEl(roomDrag.el, roomPosFromPointer(e, roomDrag.el, roomDrag.dx, roomDrag.dy));
    document.querySelector('.deco-sheet')?.classList.toggle('drop-in', overEl(e, '.deco-sheet'));
    return;
  }
  if (!sheetDrag.el) return;
  if (!sheetDrag.ghost) {
    if (Math.hypot(e.clientX - sheetDrag.x0, e.clientY - sheetDrag.y0) < 8) return;
    const g = document.createElement('div');
    g.className = 'deco-ghost';
    g.innerHTML = sheetDrag.el.querySelector('.ds-art').innerHTML;
    document.body.appendChild(g);
    sheetDrag.ghost = g;
  }
  sheetDrag.ghost.style.left = e.clientX + 'px';
  sheetDrag.ghost.style.top = e.clientY + 'px';
  document.querySelector('.room.editing')?.classList.toggle('drop-in', overEl(e, '.room.editing'));
});
function endRoomDrag(e) {
  if (roomDrag.el) {
    const u = me(), el = roomDrag.el, i = roomDrag.i;
    roomDrag.el = null;
    el.classList.remove('dragging');
    document.querySelector('.deco-sheet')?.classList.remove('drop-in');
    if (!u || !roomDrag.moved || !u.room.placed[i]) return;
    if (e.type === 'pointerup' && overEl(e, '.deco-sheet')) { storeDecor(u, i); saveDB(); render(); toast('보관함에 넣었어요 📦'); return; }
    if (roomDrag.three) { if (roomDrag.q) Object.assign(u.room.placed[i], roomDrag.q); }
    else Object.assign(u.room.placed[i], roomPosFromPointer(e, el, roomDrag.dx, roomDrag.dy));
    saveDB();
    return;
  }
  if (!sheetDrag.el) return;
  const { ghost, k } = sheetDrag;
  sheetDrag.el = null;
  if (!ghost) return; // 끌지 않았으면 click(deco-place)이 처리해요
  ghost.remove();
  sheetDrag.ghost = null;
  sheetDrag.dropped = Date.now();
  document.querySelector('.room.editing')?.classList.remove('drop-in');
  const u = me();
  if (!u || e.type !== 'pointerup' || !overEl(e, '.room.editing')) return;
  const ptr = is3dEdit() ? roomPct3(e) : roomPct(e);
  // 3D: 손가락 조금 아래(끄는 그림의 발밑)가 기준점 · 2D: 그림 가운데가 손가락
  const pos = is3dEdit() ? lockMobile(k, posOfAnchor(boxOfKey(u, k), { x: ptr.x, y: ptr.y + 4 }))
    : { x: Math.min(90, Math.max(0, ptr.x - 6)), y: Math.min(90, Math.max(0, ptr.y - 6)) };
  decoDone(placeDecor(u, k, pos), null);
}
document.addEventListener('pointerup', endRoomDrag);
document.addEventListener('pointercancel', endRoomDrag);
document.addEventListener('keydown', e => {
  const el = e.target.closest && e.target.closest('.room.editing [data-drag]');
  if (!el) return;
  const u = me(), i = Number(el.dataset.drag);
  if (!u || !u.room.placed[i]) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); decoDone(storeDecor(u, i), '보관함에 넣었어요 📦'); return; }
  const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
  if (!step) return;
  e.preventDefault();
  if (is3dEdit()) { // 3D: 저장값을 2%씩 옮기고 3D 물건을 바로 옮겨요(손잡이는 itemrects로 따라와요)
    const p = u.room.placed[i], b = boxOfKey(u, p.k), c = pos3d(u, i);
    const q = lockMobile(p.k, posOfAnchor(b, anchorOfPos(b, { x: c.x + step[0], y: c.y + step[1] })), p.y);
    Object.assign(p, q);
    if (window.cat3d) window.cat3d.moveItem(i, q);
    saveDB();
    return;
  }
  const roomR = el.closest('.room-scene').getBoundingClientRect(), r = el.getBoundingClientRect();
  const w = (r.width / roomR.width) * 100, h = (r.height / roomR.height) * 100;
  const cur = { x: ((r.left - roomR.left) / roomR.width) * 100, y: ((r.top - roomR.top) / roomR.height) * 100 };
  const q = { x: Math.round(Math.min(100 - w, Math.max(0, cur.x + step[0])) * 10) / 10, y: Math.round(Math.min(100 - h, Math.max(0, cur.y + step[1])) * 10) / 10 };
  placeEl(el, q);
  Object.assign(u.room.placed[i], q);
  saveDB();
});
