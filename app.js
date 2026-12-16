/* =========================================================
   트윈핏(Twinfit) 웹 — 앱 로직
   원작: 대기소 12분반 2팀 「헬냥이」 (2021, Python 콘솔판)
   - 앱 이름은 트윈핏, '헬냥이'는 첫 번째 캐릭터(고양이) 이름이에요.
   - 저장 키·해시 접두어의 'hellnyang'은 기존 기록과 비밀번호를 지키려고 그대로 둬요.
   - 서버 없이 동작하는 정적 웹앱입니다.
   - 모든 데이터는 이 브라우저의 localStorage에만 저장됩니다.
   ========================================================= */
'use strict';

/* ---------------------------------------------------------
   1. 설정값 (원작의 규칙을 그대로 옮겼어요)
   --------------------------------------------------------- */
// 테스트 페이지(web/tests/)는 진짜 기록을 건드리지 않게 다른 키를 써요
const STORAGE_KEY = window.TWINFIT_STORAGE_KEY || 'hellnyang.v1';
const KCAL_PER_KG = 7700;            // 지방 1kg ≈ 7,700kcal
const MAX_WORKOUT_SEC = 3 * 60 * 60; // 한 번에 최대 3시간까지 인정
const DEMO_ID = 'demo';

// 원작 Exercise 모듈의 운동 4종 (시간당 소모 칼로리)
const EXERCISES = [
  { id: 'walk',    name: '실외 걷기',     kcalPerHour: 216, emoji: '🚶' },
  { id: 'pilates', name: '필라테스',      kcalPerHour: 400, emoji: '🧘' },
  { id: 'hike',    name: '하이킹',        kcalPerHour: 600, emoji: '🥾' },
  { id: 'cycle',   name: '실내 사이클링', kcalPerHour: 500, emoji: '🚴' },
];

// 원작 BuyList: Toy 300, Milk 200, Ball 100, Gold 50
const ITEMS = [
  // moves: 냥이 방에서 혼자 움직여요. 스스로 움직일 수 있는 물건·생물에만 붙여요(태엽 쥐 O, 공·메달·액자 X).
  { id: 'toy',  en: 'Toy',  name: '장난감 쥐',   price: 300, emoji: '🐭', slot: 'shelf',       desc: '태엽을 감으면 선반 위를 종종종 돌아다녀요', moves: true },
  { id: 'milk', en: 'Milk', name: '고양이 우유', price: 200, emoji: '🥛', slot: 'floor-right', desc: '운동 끝나고 마시는 시원한 한 잔' },
  { id: 'ball', en: 'Ball', name: '털실 공',     price: 100, emoji: '🧶', slot: 'floor-left',  desc: '굴리고 쫓고, 냥이의 첫 운동기구' },
  { id: 'gold', en: 'Gold', name: '금메달',      price: 50,  emoji: '🥇', slot: 'wall',        desc: '열심히 한 냥이에게 주는 메달' },
  // 9번 방꾸미기로 추가한 가구 [임시 가격]. 손님 도감(25번)에 놀러 올 손님과 이어져요.
  { id: 'plant', en: 'Plant', name: '초록 화분', price: 120, emoji: '🪴', slot: 'sill',        desc: '창가에 두면 참새가 쉬어 가요' },
  { id: 'frame', en: 'Frame', name: '그림 액자', price: 250, emoji: '🖼️', slot: 'wall2',       desc: '헬냥이가 그린(?) 자화상' },
];

// 원작 Cat 모듈의 6단계 (남은 비율 ≤0, ≤10, ≤30, ≤60, ≤90, >90)
const STAGES = [
  { name: '목표 달성냥', msg: '해냈다냥! 세상에서 제일 멋진 헬냥이다냥' },
  { name: '날씬냥',      msg: '목표가 코앞이다냥! 조금만 더 힘내자냥' },
  { name: '탄탄냥',      msg: '몸이 가벼워지는 게 느껴진다냥' },
  { name: '말랑냥',      msg: '절반쯤 왔다냥. 오늘도 같이 뛰자냥' },
  { name: '통통냥',      msg: '조금씩 줄고 있다냥. 포기하지 말라냥' },
  { name: '빵빵냥',      msg: '이제 시작이다냥! 운동하러 가자냥' },
];

// 직접 만든 이미지(Gemini 등)를 assets 폴더에 넣으면 자동으로 그 이미지를 씁니다.
// 확장자는 아래 순서대로 찾아요. 파일이 없으면 코드로 그린 고양이와 이모지를 대신 보여줘요.
// 정리 도구(web/tools/prepare_images.py)가 .webp를 만들기 때문에 .webp를 가장 먼저 찾아요.
// 새 이미지를 넣었다면 정리 도구를 한 번 실행해야 예전 .webp 대신 새 그림이 나와요.
const ASSET_EXTS = ['webp', 'png', 'jpg', 'jpeg'];
const ASSETS = {
  cat: [0, 1, 2, 3, 4, 5].map(n => `assets/cat-${n}`),
  // 2026-12-16 도트: web/tools/pixel_exercise.py 가 만든 입체 도트 고양이. 예전 그림은 'assets/ex-walk' 처럼 pixel/ex/ 를 빼면 돼요.
  exercise: { walk: 'assets/pixel/ex/ex-walk', pilates: 'assets/pixel/ex/ex-pilates', hike: 'assets/pixel/ex/ex-hike', cycle: 'assets/pixel/ex/ex-cycle' },
  item: { toy: 'assets/item-toy', milk: 'assets/item-milk', ball: 'assets/item-ball', gold: 'assets/item-gold', plant: 'assets/item-plant', frame: 'assets/item-frame' },
  // 운동 중 화면의 동작 시트: 프레임이 가로 한 줄로 이어진 그림 (prepare_images.py의 SHEETS가 만들어요).
  // 있으면 그림 한 장을 흔드는 대신 프레임을 넘겨 실제로 움직여요. 없으면 위 exercise 그림을 써요.
  motion: { walk: 'assets/pixel/ex/ex-walk-sheet', pilates: 'assets/pixel/ex/ex-pilates-sheet', hike: 'assets/pixel/ex/ex-hike-sheet', cycle: 'assets/pixel/ex/ex-cycle-sheet' },
  // 로그인 화면 로고: 새 그림체 로고(2026-12-13, assets/원본/logo.png → prepare_images.py).
  // 예전 48칸 픽셀아트로 되돌리려면 'assets/pixel/logo-pixel-48-1x'로 바꾸면 돼요(경로에 pixel이 있으면 도트 그대로 키워요).
  logo: 'assets/logo',
};

const CAT_COLORS = {
  body: '#FFC48A', belly: '#FFF1DE', line: '#5B3A29', stripe: '#E8955A',
  ear: '#FFB3BD', nose: '#F2899B', blush: '#FF8FA3',
};

/* ---------------------------------------------------------
   2. 저장소
   --------------------------------------------------------- */
let db = loadDB();

function loadDB() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && data.users && typeof data.users === 'object' && !Array.isArray(data.users)) {
        // 계정 하나가 망가져도 다른 계정까지 지워지지 않게 하나씩 고쳐요 (예전에는 하나만 망가져도 전부 새로 시작해서 다음 저장 때 모두 사라졌어요)
        Object.keys(data.users).forEach(id => {
          try { normalizeUser(data.users[id]); } catch (e) { console.error(`'${id}' 계정 기록을 고치지 못했어요`, e); }
        });
        if (data.session && !Object.prototype.hasOwnProperty.call(data.users, data.session)) data.session = null;
        return data;
      }
    }
  } catch (e) { console.error('저장소를 읽지 못했어요', e); }
  // 읽지 못한 기록은 지우기 전에 다른 키에 남겨 둬요 (나중에 되살릴 수 있게)
  if (raw) { try { localStorage.setItem(STORAGE_KEY + '.broken', raw); } catch (e) { /* 저장소가 가득 찼어요 */ } }
  return { users: {}, session: null };
}
function saveDB() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); }
  catch (e) { toast('브라우저 저장소에 저장하지 못했어요.'); }
}
function normalizeUser(u) {
  u.inventory = u.inventory || {};
  u.weightLog = u.weightLog || [];
  u.workouts = u.workouts || [];
  u.coins = u.coins || 0;
  if (u.active === undefined) u.active = null;
  normalizeExtra(u); // features.js: 재화·스킨·퀘스트·기록 등 새 칸
}
/* 아이디로 계정 찾기. db.users 는 보통 객체라서 'constructor'·'toString' 같은 이름이면
   Object 의 기본 속성이 잡혀요. 그래서 진짜로 저장한 계정(자기 속성)만 돌려줘요 (2026-12-12 보안 점검) */
const userById = id => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(db.users, id) ? db.users[id] : null);
const me = () => (db.session && userById(db.session)) || null;
// 아이디 규칙: 회원가입·백업 되살리기가 같은 규칙을 써요. __proto__ 같은 이름은 저장소를 망가뜨려서 막아요.
const ID_RE = /^[A-Za-z0-9_가-힣]{2,20}$/;
const RESERVED_IDS = ['__proto__', 'constructor', 'prototype'];
const validId = id => typeof id === 'string' && ID_RE.test(id) && !RESERVED_IDS.includes(id);

function newUser(id, pwHash, start, target) {
  const t = now();
  const u = {
    id, pwHash, createdAt: t,
    startWeight: start, targetWeight: target, currentWeight: start,
    coins: 0, inventory: {},
    weightLog: [{ t, w: start }],
    workouts: [], active: null,
    guide: { all: false, done: {}, skipped: {}, freePull: null, titles: [], book: false }, // 새 계정: 레벨로 기능이 열려요 (guide.js)
  };
  normalizeExtra(u);
  u.tourDone = false; // 새로 가입하면 첫 안내를 꼭 끝까지 해요 (guide.js). 체험 계정은 makeDemoUser 에서 끝낸 것으로
  return u;
}

const DEMO_VERSION = 11; // 체험 계정 내용이 바뀌면 올려요. 예전 체험 계정은 새로 만들어요 (로그인된 채여도 시작할 때 바꿔요).
function makeDemoUser() {
  const day = 86400000, t = now();
  const weights = [80, 79.2, 78.6, 77.5, 76.9, 75.8, 74.9, 73.6, 72.5, 71.2];
  const u = newUser(DEMO_ID, null, 80, 60);
  u.isDemo = true;
  u.tourDone = true;
  u.guide.done.first = t; // 체험 계정은 첫 안내를 끝낸 상태로 (기능 안내는 그 화면에 처음 들어갈 때 떠요)
  u.guide.titles = [GUIDE_TITLES[0].name];
  u.weightLog = weights.map((w, i) => ({ t: t - (weights.length - 1 - i) * 3 * day, w }));
  u.createdAt = u.weightLog[0].t;
  u.currentWeight = weights[weights.length - 1];
  u.coins = 1350;
  u.inventory = { ball: 1, gold: 2 };
  u.workouts = [
    { t: t - 3 * day, type: 'walk',    sec: 2400, kcal: 144, coins: 144 },
    { t: t - 2 * day, type: 'hike',    sec: 3600, kcal: 600, coins: 600 },
    { t: t - day,     type: 'pilates', sec: 1800, kcal: 200, coins: 200 },
  ];
  seedDemoExtra(u);
  return u;
}

/* 비밀번호 해시 (브라우저 안에서만 쓰는 것이라 진짜 서버 보안은 아니에요)
   - 새 형식(2026-12-12): 'pbkdf2$반복횟수$소금$해시'. 계정마다 다른 소금(salt)을 넣고 20만 번 반복해서,
     백업 파일이 새어 나가도 짧은 비밀번호를 금방 알아내지 못하게 해요.
   - 예전 형식(SHA-256 한 번, 또는 crypto.subtle 이 없을 때의 'x…')도 그대로 로그인돼요.
     예전 형식으로 로그인에 성공하면 새 형식으로 바꿔 저장해요 (forms.login). */
const PW_ITER = 200000;
const PW_ITER_MAX = 1000000; // 백업 파일에 터무니없이 큰 반복 횟수를 넣어 앱을 멈추게 하는 것을 막아요
const PW_HASH_RE = /^(?:[0-9a-f]{64}|x[0-9a-f]{1,8}|pbkdf2\$\d{4,7}\$[0-9a-f]{32}\$[0-9a-f]{64})$/;
const validPwHash = h => typeof h === 'string' && PW_HASH_RE.test(h);
const hasSubtle = () => !!(window.crypto && crypto.subtle);
const toHex = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
async function pbkdf2Hex(pw, salt, iter) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}
function djb2Pw(id, pw) {
  const text = `hellnyang:${id}:${pw}`;
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return 'x' + (h >>> 0).toString(16);
}
async function legacyHashPw(id, pw) {
  if (!hasSubtle()) return djb2Pw(id, pw);
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`hellnyang:${id}:${pw}`)));
}
async function hashPw(id, pw) {
  if (!hasSubtle()) return djb2Pw(id, pw); // http://192.168… 처럼 안전하지 않은 주소에서는 crypto.subtle 이 없어요
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PW_ITER}$${toHex(salt)}$${await pbkdf2Hex(pw, salt, PW_ITER)}`;
}
async function verifyPw(stored, id, pw) {
  if (!validPwHash(stored)) return false;
  if (stored[0] === 'x') return djb2Pw(id, pw) === stored;
  if (!stored.startsWith('pbkdf2$')) return hasSubtle() && (await legacyHashPw(id, pw)) === stored;
  const [, iterText, saltHex, want] = stored.split('$');
  const iter = Number(iterText);
  if (!hasSubtle() || iter < 1000 || iter > PW_ITER_MAX) return false;
  const salt = new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16)));
  return (await pbkdf2Hex(pw, salt, iter)) === want;
}
const needsRehash = stored => hasSubtle() && !String(stored).startsWith('pbkdf2$');

/* ---------------------------------------------------------
   3. 계산 도우미
   --------------------------------------------------------- */
const exById = id => EXERCISES.find(e => e.id === id) || STAGE_EXERCISES.find(e => e.id === id) || EXERCISES[0]; // 스테이지 기록도 찾아요 (catalog.js)
const itemById = id => ITEMS.find(i => i.id === id);
const round1 = n => Math.round(n * 10) / 10;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const validWeight = w => Number.isFinite(w) && w >= 20 && w <= 300;
const kcalOf = (ex, sec) => (sec / 3600) * ex.kcalPerHour; // 원작 버그 수정: 초 → 시간으로 환산
// 운동 시간: 시작 시각부터 지금(일시정지 중이면 멈춘 시각)까지에서 쉰 시간을 빼요
const elapsed = u => {
  const a = u.active;
  if (!a) return 0;
  const ref = a.pausedAt || Date.now();
  return Math.max(0, Math.floor((ref - a.startedAt - (a.pausedMs || 0)) / 1000));
};

// 원작 Cat()의 MyProgress 공식을 그대로 사용: 남은 비율(%)
function progressOf(u) {
  const span = u.startWeight - u.targetWeight;
  const remain = span > 0 ? ((u.currentWeight - u.targetWeight) / span) * 100 : 0;
  const stage = remain <= 0 ? 0 : remain <= 10 ? 1 : remain <= 30 ? 2 : remain <= 60 ? 3 : remain <= 90 ? 4 : 5;
  return {
    remain, stage,
    achieved: clamp(100 - remain, 0, 100),
    leftKg: Math.max(0, u.currentWeight - u.targetWeight),
    gained: u.currentWeight > u.startWeight,
  };
}

/* ---------------------------------------------------------
   4. 표시 형식
   --------------------------------------------------------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtKg = w => round1(w).toFixed(1);
const fmtInt = n => Math.floor(n).toLocaleString('ko-KR');
const pad2 = n => String(n).padStart(2, '0');
function fmtClock(sec) {
  return `${pad2(Math.floor(sec / 3600))}:${pad2(Math.floor((sec % 3600) / 60))}:${pad2(sec % 60)}`;
}
function fmtDuration(sec) {
  sec = Math.round(sec);
  if (sec < 60) return `${sec}초`;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h === 0) return s ? `${m}분 ${s}초` : `${m}분`;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}
function fmtDate(t) { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; }
function fmtDateLong(t) { const d = new Date(t); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; }
function fmtDateTime(t) { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
// 받침에 따라 '을/를'
function eulReul(word) {
  const code = word.charCodeAt(word.length - 1) - 0xAC00;
  if (code < 0 || code > 11171) return word + '을(를)';
  return word + (code % 28 ? '을' : '를');
}

/* ---------------------------------------------------------
   5. 그림: 직접 넣은 이미지가 있으면 사용, 없으면 SVG/이모지
   --------------------------------------------------------- */
const assetURL = new Map();    // 이름 → 실제로 불러온 파일 경로
const assetAlpha = new Set();  // 배경이 투명한 이미지 (흰 배경 지우기 처리가 필요 없음)
const asset = base => assetURL.get(base) || null;
function probeAssets() {
  const all = [...ASSETS.cat, ...Object.values(ASSETS.exercise), ...Object.values(ASSETS.item), ...Object.values(ASSETS.motion), ASSETS.logo];
  loadState.total = all.length; // 로딩창 진행률 (features.js)
  all.forEach(base => tryLoadAsset(base, 0));
}
function tryLoadAsset(base, i) {
  if (i >= ASSET_EXTS.length) { loadState.done++; return; }
  const url = `${base}.${ASSET_EXTS[i]}`;
  const img = new Image();
  img.onload = () => {
    assetURL.set(base, url);
    if (hasTransparentCorner(img)) assetAlpha.add(base);
    loadState.done++;
    scheduleRerender();
  };
  img.onerror = () => tryLoadAsset(base, i + 1);
  img.src = url;
}
function hasTransparentCorner(img) {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 4, 4);
    return g.getImageData(0, 0, 1, 1).data[3] < 250;
  } catch (e) { return false; } // file://에서는 검사할 수 없어서 흰 배경으로 간주
}
// 흰 배경 이미지일 때만 배경과 섞는(multiply) 클래스를 붙여요
const blendCls = base => (assetURL.has(base) && !assetAlpha.has(base) ? ' has-img' : '');
let rerenderQueued = false;
function scheduleRerender() {
  if (rerenderQueued) return;
  rerenderQueued = true;
  setTimeout(() => {
    rerenderQueued = false;
    const typing = document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
    const modalOpen = document.getElementById('modal-root').childElementCount > 0;
    if (!typing && !modalOpen) render();
  }, 120);
}

// 기본 스킨일 때만 직접 넣은 이미지를 써요. 다른 스킨은 코드로 그린 그림이에요.
function catArt(stage, opts = {}) {
  const skin = opts.skin || (me() ? equippedSkin(me()) : null);
  // 2D 도트 고양이(pixel-cat.js): 기본 스킨이고 시트가 준비됐으면 동작하는 도트 그림을 써요 (방에서는 돌아다녀요)
  if ((!skin || skin.id === 'basic') && typeof PCat !== 'undefined' && PCat.ready(stage)) return PCat.html(stage, opts);
  const src = (!skin || skin.id === 'basic') ? asset(ASSETS.cat[stage]) : null;
  // opts.full: 간식을 많이 먹은 날 배가 볼록 (그림 이미지는 옆으로 살짝 늘려요)
  return src ? `<img src="${src}"${opts.full ? ' class="full-belly"' : ''} alt="${STAGES[stage].name} 고양이${opts.full ? ' (배가 볼록)' : ''}">` : catSVG(stage, { ...opts, skin });
}
// 동그란 프로필: 이미지가 있으면 얼굴 쪽을 확대해서 보여줘요
function catAvatar(stage) {
  const skin = me() ? equippedSkin(me()) : null;
  if ((!skin || skin.id === 'basic') && typeof PCat !== 'undefined' && PCat.ready(stage)) return PCat.avatar(stage);
  const src = (!skin || skin.id === 'basic') ? asset(ASSETS.cat[stage]) : null;
  return src ? `<img class="avatar-img" src="${src}" alt="">` : catSVG(stage, { crop: true, skin });
}
function exArt(ex) {
  const src = asset(ASSETS.exercise[ex.id]);
  return src ? `<img src="${src}" alt="">` : `<span aria-hidden="true">${ex.emoji}</span>`;
}
function itemArt(it) {
  const src = asset(ASSETS.item[it.id]);
  return src ? `<img src="${src}" alt="">` : `<span class="emoji" aria-hidden="true">${it.emoji}</span>`;
}

let svgSeq = 0;
/** 원작 아스키 고양이(A____A, ・ㅅ・, っ ｃ, U￣￣U)를 SVG로 옮긴 그림. 단계가 오를수록 배가 빵빵해져요.
 *  opts.skin 이 있으면 그 스킨의 색·귀·꼬리로 그려요 (catalog.js 의 SKINS). */
function catSVG(stage, opts = {}) {
  const skin = opts.skin || null;
  const C = { ...CAT_COLORS, ...((skin && skin.pal) || {}) };
  const earType = (skin && skin.ears) || 'cat';
  const tailType = (skin && skin.tail) || 'cat';
  const stripes = !(skin && skin.stripes === false);
  const id = 'cat' + (++svgSeq);
  const cx = 140, T = 66, B = 278;
  const full = opts.full ? 1 : 0; // 간식을 많이 먹은 날: 배가 잠깐 볼록해져요 (6번)
  const W = [86, 86, 104, 126, 150, 176][stage] + full * 16;
  const bulge = [0, 0, 3, 7, 12, 18][stage] + full * 10;
  const L = cx - W / 2, R = cx + W / 2;
  const r = 36, rb = 24 + stage * 3;
  const body = `M${L + r} ${T}H${R - r}Q${R} ${T} ${R} ${T + r}C${R + bulge} ${T + r + 50} ${R + bulge} ${B - rb - 40} ${R} ${B - rb}Q${R} ${B} ${R - rb} ${B}H${L + rb}Q${L} ${B} ${L} ${B - rb}C${L - bulge} ${B - rb - 40} ${L - bulge} ${T + r + 50} ${L} ${T + r}Q${L} ${T} ${L + r} ${T}Z`;

  // 귀 (A____A). 스킨에 따라 여우·강아지·토끼·동그란 귀로 바뀌어요
  const ew = Math.min(1, W / 116);
  const earFill = C.earFill || C.body;
  const pts = a => a.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
  const ear = s => {
    const edge = s < 0 ? L : R;
    const shape = earType === 'fox' ? [[2, 32], [12, -44], [48, 2]] : [[6, 30], [14, -26], [50, 4]];
    const P = shape.map(([dx, dy]) => [edge - s * dx * ew, T + dy]);
    const c = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
    const I = P.map(([x, y]) => [c[0] + (x - c[0]) * 0.52, c[1] + (y - c[1]) * 0.52 + 3]);
    return `<polygon points="${pts(P)}" fill="${earFill}" stroke="${C.line}" stroke-width="4" stroke-linejoin="round"/><polygon points="${pts(I)}" fill="${C.ear}"/>`;
  };
  const earsBack = [-1, 1].map(s => {
    if (earType === 'rabbit') {
      const x = cx + s * 24, y = T - 30;
      return `<g transform="rotate(${s * 9} ${x} ${y + 34})"><ellipse cx="${x}" cy="${y}" rx="14" ry="40" fill="${earFill}" stroke="${C.line}" stroke-width="4"/><ellipse cx="${x}" cy="${y + 4}" rx="6.5" ry="29" fill="${C.ear}"/></g>`;
    }
    if (earType === 'round') {
      const r = 17 * ((skin && skin.earSize) || 1), x = (s < 0 ? L : R) - s * (r * 0.9), y = T + 4;
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="${earFill}" stroke="${C.line}" stroke-width="4"/><circle cx="${x}" cy="${y + 2}" r="${r * 0.5}" fill="${C.ear}"/>`;
    }
    if (earType === 'dog' || earType === 'none') return '';
    return ear(s);
  }).join('');
  // 강아지 귀는 몸 위에 겹쳐서 늘어뜨려요
  const earsFront = earType !== 'dog' ? '' : [-1, 1].map(s => {
    const x = (s < 0 ? L : R) + s * 2, y = T + 34;
    return `<ellipse cx="${x}" cy="${y}" rx="15" ry="31" transform="rotate(${s * -16} ${x} ${y - 24})" fill="${C.ear}" stroke="${C.line}" stroke-width="4"/>`;
  }).join('');

  // 꼬리
  const tail = `M${R - 8} ${B - 34}C${R + 30 + bulge} ${B - 30} ${R + 40 + bulge} ${B - 86} ${R + 16 + bulge} ${B - 108}`;
  let tailSVG;
  if (tailType === 'short' || tailType === 'puff') {
    const r = tailType === 'puff' ? 17 : 13;
    tailSVG = `<circle cx="${R + 4 + bulge * 0.6}" cy="${B - 30}" r="${r}" fill="${tailType === 'puff' ? '#fff' : C.body}" stroke="${C.line}" stroke-width="4"/>`;
  } else if (tailType === 'bushy') {
    tailSVG = `<path d="${tail}" fill="none" stroke="${C.line}" stroke-width="30" stroke-linecap="round"/><path d="${tail}" fill="none" stroke="${C.body}" stroke-width="22" stroke-linecap="round"/>`
      + `<circle cx="${R + 16 + bulge}" cy="${B - 106}" r="10" fill="${C.belly}"/>`;
  } else {
    tailSVG = `<path d="${tail}" fill="none" stroke="${C.line}" stroke-width="17" stroke-linecap="round"/><path d="${tail}" fill="none" stroke="${C.body}" stroke-width="10" stroke-linecap="round"/>`;
  }

  // 얼굴 (・ㅅ・)
  const ex = 15 + stage * 2.5, ey = T + 46;
  const happy = stage === 0 || opts.happy;
  const eyePatch = C.eyePatch ? [-1, 1].map(s => `<ellipse cx="${cx + s * ex}" cy="${ey + 1}" rx="10" ry="12.5" transform="rotate(${s * -22} ${cx + s * ex} ${ey + 1})" fill="${C.eyePatch}"/>`).join('') : '';
  const eyeInk = C.eyePatch ? '#fff' : C.line;
  const eyes = [-1, 1].map(s => happy
    ? `<path d="M${cx + s * ex - 6} ${ey + 1}Q${cx + s * ex} ${ey - 7} ${cx + s * ex + 6} ${ey + 1}" fill="none" stroke="${eyeInk}" stroke-width="3.2" stroke-linecap="round"/>`
    : `${C.eyePatch ? `<circle cx="${cx + s * ex}" cy="${ey}" r="6.8" fill="#fff"/>` : ''}<circle cx="${cx + s * ex}" cy="${ey}" r="5.6" fill="${C.line}"/><circle cx="${cx + s * ex - 1.7}" cy="${ey - 2}" r="1.8" fill="#fff"/>`).join('');
  const patches = C.patch
    ? `<ellipse cx="${L + W * 0.22}" cy="${T + 30}" rx="${W * 0.3}" ry="34" fill="${C.patch}"/><ellipse cx="${R - W * 0.12}" cy="${B - 64}" rx="${W * 0.24}" ry="30" fill="${C.patch2 || C.patch}"/>` : '';
  const blush = [-1, 1].map(s => `<ellipse cx="${cx + s * (ex + 13)}" cy="${ey + 13}" rx="8" ry="5" fill="${C.blush}" opacity=".45"/>`).join('');
  const whiskers = [-1, 1].map(s => {
    const x = cx + s * (ex + 20);
    return `<path d="M${x} ${ey + 6}l${s * 20} -4M${x} ${ey + 12}l${s * 20} 2" stroke="${C.line}" stroke-width="2" stroke-linecap="round" opacity=".5"/>`;
  }).join('');
  const nose = `<path d="M${cx - 4.5} ${ey + 7}h9l-4.5 5z" fill="${C.nose}" stroke="${C.nose}" stroke-width="2" stroke-linejoin="round"/>`;
  const mouth = `<path d="M${cx - 9} ${ey + 14}q4.5 6 9 -1q4.5 7 9 1" fill="none" stroke="${C.line}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;

  // 앞발 (っ ｃ) 과 뒷발 (U￣￣U)
  const py = T + 98, px = W * 0.2 + 2;
  const pawFill = C.paw || C.body, pawInk = C.paw ? 'rgba(255,255,255,.5)' : C.line;
  const paws = [-1, 1].map(s => `<ellipse cx="${cx + s * px}" cy="${py}" rx="12.5" ry="10" fill="${pawFill}" stroke="${C.line}" stroke-width="3.5"/><path d="M${cx + s * px - 3} ${py + 3}v4.5M${cx + s * px + 3} ${py + 3}v4.5" stroke="${pawInk}" stroke-width="2" stroke-linecap="round"/>`).join('');
  const fx = W * 0.25;
  const feet = [-1, 1].map(s => `<ellipse cx="${cx + s * fx}" cy="${B - 1}" rx="15" ry="9" fill="${pawFill}" stroke="${C.line}" stroke-width="3.5"/><path d="M${cx + s * fx - 4} ${B - 5}v5M${cx + s * fx + 4} ${B - 5}v5" stroke="${pawInk}" stroke-width="2" stroke-linecap="round"/>`).join('');

  // 소품
  const band = (stage === 0 || opts.band)
    ? `<rect x="${L - 30}" y="${T + 20}" width="${W + 60}" height="11" fill="#FF6B6B"/><rect x="${L - 30}" y="${T + 24.5}" width="${W + 60}" height="2" fill="#fff" opacity=".75"/>` : '';
  const star = (x, y, s) => `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="#FFC93C"/>`;
  const sparkles = stage === 0 ? star(L - 26, T + 8, 10) + star(R + 30, T + 34, 8) + star(L - 18, T + 124, 6) + star(R + 22, T + 150, 6) : '';
  const drop = (x, y) => `<path d="M${x} ${y}c5 8 7 12 7 15a7 7 0 0 1-14 0c0-3 2-7 7-15z" fill="#A8DEFF" stroke="#4AA8DA" stroke-width="1.5"/>`;
  const sweat = opts.sweat ? drop(R + 12, T + 6) + drop(L - 16, T + 34) : stage === 5 ? drop(R + 14, T + 16) : '';
  const crumbs = full ? `<g fill="#C98A4B"><circle cx="${cx + 16}" cy="${T + 74}" r="2.6"/><circle cx="${cx - 13}" cy="${T + 77}" r="2"/><circle cx="${cx + 5}" cy="${T + 82}" r="1.8"/></g>` : '';
  let dumbbell = '';
  if (opts.dumbbell) {
    const bx1 = cx - px - 36, bx2 = cx + px + 36;
    dumbbell = `<rect x="${bx1}" y="${py - 3.5}" width="${bx2 - bx1}" height="7" rx="3.5" fill="#A7AFBA" stroke="${C.line}" stroke-width="2.5"/>`
      + [bx1, bx2 - 14].map(x => `<rect x="${x}" y="${py - 18}" width="14" height="36" rx="5" fill="#4B5563" stroke="${C.line}" stroke-width="2.5"/>`).join('');
  }

  const vb = opts.crop ? `${cx - 60} ${T - 34} 120 120` : '0 0 280 300';
  const label = opts.label || `${STAGES[stage].name} 고양이`;
  return `<svg class="cat-svg" viewBox="${vb}" role="img" aria-label="${esc(label)}">
    <defs><clipPath id="${id}-clip"><path d="${body}"/></clipPath></defs>
    <ellipse cx="${cx}" cy="${B + 6}" rx="${W * 0.58 + bulge}" ry="8" fill="rgba(91,58,41,.13)"/>
    ${tailSVG}
    ${earsBack}
    <path d="${body}" fill="${C.body}"/>
    <g clip-path="url(#${id}-clip)">
      ${patches}
      <ellipse cx="${cx}" cy="${B - 74}" rx="${W * 0.31 + bulge * 0.6}" ry="${60 + stage * 3}" fill="${C.belly}"/>
      ${stripes ? `<path d="M${cx - 10} ${T + 6}v10M${cx} ${T + 4}v14M${cx + 10} ${T + 6}v10" stroke="${C.stripe}" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M${L - bulge - 2} ${T + 128}h${16 + bulge}M${L - bulge - 2} ${T + 144}h${11 + bulge}M${R + bulge + 2} ${T + 128}h${-16 - bulge}M${R + bulge + 2} ${T + 144}h${-11 - bulge}" stroke="${C.stripe}" stroke-width="4.5" stroke-linecap="round"/>` : ''}
      ${band}
    </g>
    <path d="${body}" fill="none" stroke="${C.line}" stroke-width="4" stroke-linejoin="round"/>
    ${earsFront}
    ${eyePatch}${eyes}${blush}${whiskers}${nose}${mouth}
    ${dumbbell}${paws}${feet}
    ${sparkles}${sweat}${crumbs}
  </svg>`;
}

const ICON = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/></svg>',
  exercise: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>',
  store: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.3 12H6.3L5 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg>',
  me: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.4-3.7 4.3-5.4 7.5-5.4s6.1 1.7 7.5 5.4"/></svg>',
  record: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h9l3 3V20.5H6z"/><path d="M9 10h6M9 13.5h6M9 17h3.5"/></svg>',
  dream: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"/><path d="M16 4.5h3l-3 3.5h3"/></svg>',
};
ICON.shop = ICON.store;
ICON.together = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.9-3.2 3.2-4.8 6-4.8s5.1 1.6 6 4.8"/><path d="M15.2 5.6a3.2 3.2 0 0 1 0 5.8"/><path d="M17.2 14.9c1.9.6 3.2 2.1 3.8 4.6"/></svg>';
const coinIcon = () => `<span class="coin-icon" aria-hidden="true">${PAW_SVG}</span>`; // 발바닥 동전 (features.js PAW_SVG)

/* ---------------------------------------------------------
   6. 화면 전환
   --------------------------------------------------------- */
const state = { view: 'auth', prevView: null, authTab: 'login', lastStage: null, dreamTab: 'gacha', shopTab: 'coin', pendingPhoto: null, levelUps: [], careOpen: false, careSay: null, careFx: null, bondChange: null, greetUntil: 0, greetFx: false };
let tickTimer = null;
// 하단 탭 5개 + 탭이 없는 하위 화면 (UI 개선 3단계 A안: 상점은 꿈 탭 안 칸으로, 친구·리그·레이드는 함께 탭으로)
const TABS = [['home', '홈'], ['exercise', '운동'], ['record', '기록'], ['together', '함께'], ['dream', '꿈']];
const SUB_VIEWS = { me: 'home', quest: 'home', walk: 'home', dex: 'home', settings: 'home', gachainfo: 'dream', league: 'together', friends: 'together', visit: 'together', raid: 'together', stage: 'exercise', stagerun: 'exercise' };
const VIEWS = [...TABS.map(t => t[0]), ...Object.keys(SUB_VIEWS)];
const VIEW_FN = {
  home: viewHome, exercise: viewExercise, record: viewRecord, together: viewTogether, dream: viewDream,
  me: viewMe, quest: viewQuest, walk: viewWalk, dex: viewDex, settings: viewSettings, gachainfo: viewGachaInfo, league: viewLeague, friends: viewFriends, visit: viewVisit,
  stage: viewStage, stagerun: viewStageRun, // stage.js
  raid: viewRaid, // raids.js
};

function route() {
  let hash = location.hash.replace('#', '');
  if (hash === 'store' || hash === 'shop') { // 예전 주소 · 상점 바로가기: 상점은 이제 꿈 탭의 '상점' 칸이에요
    state.dreamTab = 'shop';
    hash = 'dream';
    history.replaceState(null, '', '#dream');
  }
  state.view = me() ? (VIEWS.includes(hash) ? hash : 'home') : 'auth';
  const lock = me() && viewLocked(me(), state.view); // 아직 안 열린 기능 화면이면 홈으로 (guide.js)
  if (lock) { toast(`🔒 ${UNLOCKS[lock].name}은(는) ${lockText(lock)}`); state.view = 'home'; history.replaceState(null, '', '#home'); }
  if (state.view !== 'home') state.roomEdit = false;
  if (state.view !== 'record') state.recDay = null; // 기록 탭은 다시 들어오면 오늘부터 보여줘요
  render();
}
function go(view) {
  if (location.hash === '#' + view) route();
  else location.hash = view;
}
window.addEventListener('hashchange', route);

/* 화면 그리기. 기록이 망가져서 화면 하나가 오류를 내도 앱 전체가 하얗게 멈추지 않게,
   오류가 나면 '문제가 생겼어요' 칸을 대신 보여주고 백업·로그아웃을 할 수 있게 해요 (2026-12-12) */
function render() {
  clearInterval(tickTimer);
  tickTimer = null;
  try { renderView(); }
  catch (err) { renderCrash(err); }
}
function renderCrash(err) {
  console.error('화면을 그리지 못했어요', err);
  const u = me();
  const el = document.getElementById('view');
  el.innerHTML = `<section class="card crash-card" role="alert">
      <div class="modal-art" aria-hidden="true">🙀</div>
      <h3>화면을 그리다 문제가 생겼어요</h3>
      <p class="small muted">기록 일부가 망가졌을 수 있어요. 홈으로 가 보거나, 혹시 모르니 기록을 백업해 두세요.</p>
      <div class="action-row even">
        ${u && state.view !== 'home' ? '<button class="btn btn-primary" data-nav="home">홈으로</button>' : ''}
        ${u ? '<button class="btn btn-secondary" data-action="export-data">📤 기록 백업</button><button class="btn btn-ghost" data-action="logout">로그아웃</button>' : '<button class="btn btn-primary" data-action="reload-app">다시 열기</button>'}
      </div>
    </section>`;
  el.classList.toggle('no-tabbar', !u);
  document.body.classList.remove('home-full', 'home-editing');
  state.prevView = null;
  try { renderTabbar(u); } catch (e) { document.getElementById('tabbar').hidden = true; }
}
function renderView() {
  const u = me();
  if (!u) state.view = 'auth';
  if (u) syncDay(u);
  stageOnRender(); // 스테이지 전투 화면을 떠나면 진행 중인 세트를 끝내요 (stage.js)
  const el = document.getElementById('view');
  const html = !u ? viewAuth() : (VIEW_FN[state.view] || viewHome)(u);
  // 같은 화면을 다시 그릴 때는 바뀐 곳만 고쳐요 (QA 2026-12-12: 누를 때마다 깜빡여요).
  // 통째로 바꾸면 그림을 다시 읽고 숨쉬기 같은 움직임이 처음부터 다시 돌아서 깜빡여 보였어요.
  if (state.prevView === state.view && el.firstChild) patchHTML(el, html);
  else el.innerHTML = html;
  el.classList.toggle('no-tabbar', !u);
  const full = !!u && el.querySelector('.home-stage') !== null;
  document.body.classList.toggle('home-full', full); // 홈 전체화면 냥이 방 (home-full.css)
  document.body.classList.toggle('home-editing', full && !!state.roomEdit);
  if (state.prevView !== state.view) {
    el.style.animation = 'none'; void el.offsetHeight; el.style.animation = '';
    if (state.prevView && typeof PFX !== 'undefined') PFX.dissolve(el); // 도트 픽셀 디졸브(연출 줄이기면 안 해요)
    window.scrollTo(0, 0);
    state.prevView = state.view;
  }
  renderTabbar(u);
  afterRender(u);
  const tm = u && document.querySelector('#modal-root .today-modal'); // 홈 '오늘' 창: 창 안에서 받기·출석을 누르면 내용도 새로 (features.js homeTodayModal)
  if (tm) tm.innerHTML = todayModalInner(u);
  if (state.levelUps.length) setTimeout(showLevelUps, 350);
  else if (u && u.league.result && state.view === 'home') setTimeout(showLeagueResult, 600);
  else if (u && u.raids && state.view === 'home' && syncRaids(u).result) setTimeout(showRaidResult, 600);
  if (u) guideAfterRender(u); // 진행 중인 안내를 다시 그리거나, 처음 들어온 화면의 안내를 시작해요 (guide.js)
}

/* 바뀐 곳만 고치기 (작은 DOM 맞추기)
   - 새 HTML 을 만들어 두고, 지금 화면과 같은 자리의 같은 태그는 그대로 두고 속성·글자만 맞춰요.
   - 태그가 다르거나 id·data-key 가 다르면 그 칸만 새것으로 바꿔요.
   - 입력칸 값·체크·선택도 새 HTML 대로 맞춰요 (통째로 바꾸던 예전 동작과 같게). */
function patchHTML(el, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  patchChildren(el, tpl.content);
}
function patchChildren(from, to) {
  let a = from.firstChild, b = to.firstChild;
  while (b) {
    const nextB = b.nextSibling;
    if (!a) { from.appendChild(b); b = nextB; continue; }
    const nextA = a.nextSibling;
    if (sameNode(a, b)) patchNode(a, b);
    else from.replaceChild(b, a);
    a = nextA; b = nextB;
  }
  while (a) { const n = a.nextSibling; from.removeChild(a); a = n; }
}
function sameNode(a, b) {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType !== 1) return true;
  if (a.tagName !== b.tagName) return false;
  if (a.tagName === 'CANVAS' || a.tagName === 'IFRAME') return false; // 안에 그린 것은 맞출 수 없어요
  return a.id === b.id && a.getAttribute('data-key') === b.getAttribute('data-key');
}
function patchNode(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  // 속성 맞추기
  for (let i = a.attributes.length - 1; i >= 0; i--) {
    const at = a.attributes[i];
    if (!b.hasAttributeNS(at.namespaceURI, at.localName)) a.removeAttributeNS(at.namespaceURI, at.localName);
  }
  for (const at of b.attributes) {
    if (a.getAttributeNS(at.namespaceURI, at.localName) !== at.value) a.setAttributeNS(at.namespaceURI, at.name, at.value);
  }
  const tag = a.tagName;
  if (tag === 'TEXTAREA') { if (a.value !== b.value) a.value = b.value; return; }
  if (a.hasAttribute('data-cat3d') || a.hasAttribute('data-intro3d')) return; // 3D 칸: 안의 캔버스는 cat3d·intro3d가 붙인 거라 그대로 둬요
  patchChildren(a, b);
  if (tag === 'INPUT') {
    if (a.type !== 'file' && a.value !== b.value) a.value = b.value;
    if (a.checked !== b.checked) a.checked = b.checked;
  } else if (tag === 'OPTION') {
    if (a.selected !== b.selected) a.selected = b.selected;
  } else if (tag === 'SELECT') {
    if (a.selectedIndex !== b.selectedIndex) a.selectedIndex = b.selectedIndex;
  } else if (tag === 'DETAILS') {
    if (a.open !== b.open) a.open = b.open;
  }
}

function renderTabbar(u) {
  const bar = document.getElementById('tabbar');
  if (!u) { bar.hidden = true; return; }
  bar.hidden = false;
  const cur = SUB_VIEWS[state.view] || state.view;
  // 빨간 점 규칙 (UI 개선 2단계): '지금 받을 보상'이 있을 때만 — 출석 도장, 퀘스트·월정액 받기, 산책 선물. 친구 소식은 숫자 배지로 따로 보여줘요
  const claim = claimableCount(u) > 0 || !attendedToday(u) || walkState(u) === 'back';
  const inbox = isOpen(u, 'friends') ? friendInboxCount(u) : 0; // 함께 탭: 친구 새 소식은 초록 숫자
  // 포켓캠프식 초록 바 (2026-12-16): 가운데 '홈'(냥이 방)이 위로 솟은 원형 버튼. 순서 운동·기록·홈·함께·꿈 (TABS는 그대로)
  bar.classList.add('ui-chrome'); // ui-hide 세션이 이 클래스로 숨겨요
  const order = ['exercise', 'record', 'home', 'together', 'dream'];
  const tabs = order.map(v => TABS.find(t => t[0] === v)).filter(Boolean);
  bar.innerHTML = tabs.map(([v, label]) => {
    const on = cur === v;
    const center = v === 'home';
    const live = v === 'exercise' && (u.active || u.stageRun) ? '<i class="dot-live" aria-label="운동 중"></i>'
      : v === 'home' && claim ? '<i class="dot-new" aria-label="받을 보상 있음"></i>'
      : v === 'together' && inbox ? `<i class="tab-count num" aria-label="새 소식 ${inbox}개">${inbox}</i>` : '';
    const icon = center ? `<span class="tab-orb" aria-hidden="true">${ICON[v]}</span>` : ICON[v];
    return `<button class="tab${center ? ' tab-center' : ''}${on ? ' on' : ''}" data-nav="${v}"${state.view === v ? ' aria-current="page"' : ''}>${icon}<span>${label}</span>${live}</button>`;
  }).join('');
}

function afterRender(u) {
  syncIntro3d(u);
  if (!u) return;
  const walking = u.walk && !walkDone(u);
  if ((u.active && (state.view === 'home' || state.view === 'exercise')) || (walking && (state.view === 'home' || state.view === 'walk'))) {
    tickTimer = setInterval(updateLive, 250);
  }
  if (state.view === 'record') drawChart(u);
  if (state.view === 'home') { noteGuest(u); careAfterHome(u); } // 59·52번: 단계 변화·배고픔 경고, 61번: 날씨 새로 받기
  sync3d(u);
}

/* ---------------------------------------------------------
   3D 최소판 (2026-12-13): 홈 냥이 방을 실시간 3D로 (cat3d.js · catlife.js, docs/3D_기획.md 10절)
   - 홈을 지금처럼 2D로 먼저 그리고, 3D가 준비되면(ready) 바꿔요. 안 되면 언제든 2D 그대로예요.
   - 2D로 두는 경우: 설정에서 끔(db.view3d === false) · 움직임 줄이기(자동일 때) · 느렸던 기기(db.view3dSlow)
     · WebGL2 없음 · 이번 실행에서 실패·끊김(state.no3d) · 3D가 없는 스킨
   --------------------------------------------------------- */
let webgl2Cache = null;
function webgl2Ok() {
  if (webgl2Cache === null) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      webgl2Cache = !!gl;
      if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    } catch (e) { webgl2Cache = false; }
  }
  return webgl2Cache;
}
const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
/* 이 기기에서 3D를 쓸지 (u가 있으면 스킨도 봐요) */
function view3dOn(u) {
  if (state.no3d || db.view3d === false) return false;
  if (db.view3d !== true && (reducedMotion() || db.view3dSlow)) return false;
  if (!webgl2Ok()) return false;
  if (u && equippedSkin(u).id !== 'basic' && !equippedSkin(u).model3d) return false;   // 3D 모델이 없는 스킨은 2D
  return true;
}
const cat3dReady = () => !!(window.cat3d && window.cat3d.state === 'ready');
let cat3dLoad = null;
function loadCat3d() {
  if (!cat3dLoad) {
    // 배포 때 index.html의 app.js?v=<커밋>을 같이 붙여요(예전 cat3d.js를 받지 않게)
    const me3 = document.querySelector('script[src*="app.js"]');
    const v = me3 && (me3.getAttribute('src').match(/[?&]v=([^&]+)/) || [])[1];
    cat3dLoad = import(`./cat3d.js${v ? '?v=' + v : ''}`).then(m => {
      const c = m.default;
      c.on('ready', () => render());
      c.on('catmove', r => {
        state.cat3dRect = r;
        const b = document.querySelector('.room.is3d .cat-slot');
        if (b) Object.assign(b.style, { left: r.x + '%', top: r.y + '%', width: r.w + '%', height: r.h + '%' });
        const bb = document.querySelector('.room.is3d .room-bubble');           // 말풍선은 고양이 머리 위를 따라가요
        if (bb) bb.setAttribute('style', bubblePos(r));
        const rb = document.querySelector('.room.is3d .ring-box');               // 돌봄 버튼 고리도 고양이 둘레로
        if (rb) rb.setAttribute('style', ringPos(r));
      });
      c.on('itemrects', rects => placeHandles(rects)); // 꾸미는 중: 3D 물건 위 투명 손잡이 (decor.js)
      c.on('fallback', ({ reason }) => stop3d(reason));
      return c;
    });
  }
  return cat3dLoad;
}
/* 3D를 그만두고 2D로 (이번 실행 동안). 느려서면 다음부터도 2D */
function stop3d(reason) {
  state.no3d = true;
  if (reason === 'slow') { db.view3dSlow = true; saveDB(); toast('기기가 버거워해서 냥이 방을 가벼운 그림으로 보여 줘요. 설정에서 다시 켤 수 있어요'); }
  if (window.cat3d) window.cat3d.dispose();
  render();
}
/* 그린 뒤: 3D 칸이 있으면 붙이고(같은 칸이면 바뀐 것만), 없으면 떼요. 돌봄 버튼·반응도 3D로 전해요 */
function sync3d(u) {
  const el = document.querySelector('[data-cat3d]');
  if (!el || !view3dOn(u)) { if (window.cat3d) window.cat3d.unmount(); return; }
  if (loadState.busy) return; // 로딩창이 떠 있는 동안은 켜지 않아요(로딩창 3D와 겹치지 않게). 닫히면 다시 그려요
  loadCat3d().then(c => {
    if (!el.isConnected || state.no3d) return;
    const first = c.state !== 'ready';
    const p = c.mount(el, room3dSpec(u)).catch(e => { console.info('3D를 쓰지 않아요:', e && e.message); stop3d('load-failed'); });
    if (first) setTimeout(() => { if (c.state === 'loading' && !state.no3d) stop3d('timeout'); }, 8000); // 8초 안에 못 뜨면 이번엔 2D
    p.then(() => {
      if (c.state !== 'ready') return;
      // 돌봄 반응을 먼저: 행동을 고르면 메뉴가 닫히며 혼자 돌아다니기가 켜지는데, 반응이 끝난 뒤에 돌아다녀요
      const fx = state.careFx;
      if (fx && fx.until > Date.now() && state.cat3dFx !== fx) { state.cat3dFx = fx; const r = c.react(fx.kind); if (typeof uiHold === 'function') uiHold(r); } // 숨긴 UI는 3D 반응이 끝나면 보여요(ui-hide.js)
      c.setAuto(!state.careOpen);           // 돌봄 버튼이 열리면 가운데로 와서 사용자를 봐요
    });
  }).catch(e => { console.info('3D를 불러오지 못했어요:', e && e.message); stop3d('load-failed'); });
}
/* 로딩창·시작화면 3D 헬냥이 (intro3d.js, 2026-12-13)
   - 로딩창: features.js runLoader가 불러요. 시작화면(로그인): .hero-cat 안 .hero-3d[data-intro3d]에 붙여 아령 운동을 해요.
   - 홈 3D와 같은 조건(view3dOn)으로 켜요. 로그인하면 정리(dispose)해서 홈 3D 방(cat3d)만 남겨요.
   - 준비되기 전·실패하면 지금 로고 그림이 그대로 보여요. */
let intro3dLoad = null;
function loadIntro3d() {
  if (!intro3dLoad) {
    const me3 = document.querySelector('script[src*="app.js"]');
    const v = me3 && (me3.getAttribute('src').match(/[?&]v=([^&]+)/) || [])[1];
    intro3dLoad = import(`./intro3d.js${v ? '?v=' + v : ''}`).then(m => {
      const c = m.default;
      c.on('fallback', ({ reason }) => {
        state.noIntro3d = true;
        if (reason === 'slow') { db.view3dSlow = true; saveDB(); }
        c.dispose();
        document.querySelectorAll('.hero-cat.is-3d').forEach(e => e.classList.remove('is-3d'));
      });
      return c;
    });
  }
  return intro3dLoad;
}
const heroIs3d = () => !!(window.intro3d && window.intro3d.state === 'ready' && window.intro3d.mode === 'gym');
function syncIntro3d(u) {
  if (loadState.busy) return;               // 로딩창이 3D를 쓰는 중이에요. 닫힐 때 다시 그려요
  const el = document.querySelector('[data-intro3d]');
  if (u || !el || state.noIntro3d || !view3dOn(null)) {
    if (window.intro3d) window.intro3d.dispose();   // 로그인하면 정리해요(아무것도 없으면 그냥 지나가요)
    return;
  }
  loadIntro3d().then(c => {
    if (!el.isConnected || state.noIntro3d) return;
    if (c.mode === 'gym' && el.contains(document.querySelector('.intro3d-canvas'))) { el.parentNode.classList.add('is-3d'); return; }
    const t = setTimeout(() => { if (c.state === 'loading') { state.noIntro3d = true; c.dispose(); } }, 8000);
    return c.mount(el, 'gym', { cat: (w, h) => h * 0.74, foot: (w, h) => h * 0.94 }).then(ok => {
      clearTimeout(t);
      if (ok && el.isConnected) el.parentNode.classList.add('is-3d');
    });
  }).catch(e => { state.noIntro3d = true; console.info('시작화면 3D를 쓰지 않아요:', e && e.message); });
}

/* 설정 › 화면 › '3D 고양이' 스위치 (기기마다 저장: db.view3d) */
function view3dRow() {
  const u = me(), sup = webgl2Ok(), on = sup && view3dOn(null);
  const why = !sup ? '이 기기는 3D를 지원하지 않아요.'
    : db.view3d !== true && db.view3dSlow ? '기기가 버거워해서 지금은 가벼운 그림으로 보여 주고 있어요.'
    : db.view3d == null && reducedMotion() ? '기기의 \'움직임 줄이기\'가 켜져 있어서 꺼 뒀어요.'
    : on && u && equippedSkin(u).id !== 'basic' ? '지금 입은 스킨은 아직 3D가 없어서 그림으로 보여 줘요.' : '';
  return `<label class="switch-row" style="margin-top:14px"><span><b>3D 고양이</b><span class="small muted">고양이와 방을 입체로 보여 줘요. 헬냥이가 방을 돌아다니며 밥 먹고·자고·놀아요. 끄면 가벼운 그림으로 바뀌어요. 이 기기에만 적용돼요.</span>${why ? `<span class="small wx-status">${why}</span>` : ''}</span><input type="checkbox" class="switch" data-change="view3d"${on ? ' checked' : ''}${sup ? '' : ' disabled'}></label>`;
}
featureChanges.view3d = el => {
  db.view3d = el.checked;
  if (el.checked) { db.view3dSlow = false; state.no3d = false; }
  else if (window.cat3d) window.cat3d.dispose();
  saveDB(); render();
  toast(el.checked ? '🐾 냥이 방을 3D로 보여 줘요' : '냥이 방을 가벼운 그림으로 보여 줘요');
};

function updateLive() {
  const u = me();
  if (!u) return;
  if (u.walk && walkDone(u)) {
    // 산책이 막 끝났으면 한 번만 다시 그려요
    if (state.walkShown !== u.walk.startedAt) {
      state.walkShown = u.walk.startedAt;
      if (!document.getElementById('modal-root').childElementCount) { render(); return; }
    }
  } else if (u.walk) {
    document.querySelectorAll('[data-live="walk"]').forEach(n => { n.textContent = fmtLeft(walkEnd(u) - now()); });
  }
  if (!u.active) return;
  const ex = exById(u.active.type);
  const sec = elapsed(u);
  const kcal = kcalOf(ex, Math.min(sec, MAX_WORKOUT_SEC));
  document.querySelectorAll('[data-live="clock"]').forEach(n => { n.textContent = fmtClock(sec); });
  const k = document.querySelector('[data-live="kcal"]');
  if (k) k.textContent = kcal.toFixed(1);
  const c = document.querySelector('[data-live="coins"]');
  if (c) c.textContent = fmtInt(kcal * coinMultiplier(u).mult);
  const x = document.querySelector('[data-live="exp"]');
  if (x) x.textContent = fmtInt(workoutExp(u, Math.min(sec, MAX_WORKOUT_SEC)));
}

/* ---------------------------------------------------------
   7. 화면: 로그인 / 회원가입
   --------------------------------------------------------- */
/* 안드로이드 앱(APK) 내려받기 칸 (2026-12-12)
   - 공개 레포 Twinfit-26/twinfit-26.github.io 의 '최신 릴리스'에 올린 파일로 연결해요.
     새 APK를 올릴 때 파일 이름을 그대로 두면 주소를 안 바꿔도 돼요. 버전·용량 글자만 고쳐요.
   - 카드: 앱 아이콘 + '안드로이드 앱 베타' + 'APK · 용량 · 버전' + 'Android용 다운로드' 버튼.
   - 앱 안(isNativeApp)에서는 칸을 숨겨요. 아이폰에서는 버튼 대신 홈 화면 추가 안내를 보여요.
   - 버튼 아래 '설치가 막히면?'은 접어 둔 도움말이에요(QA 2026-12-12: 삼성 자동 차단에 막힘). */
const ANDROID_APK = {
  url: 'https://github.com/Twinfit-26/twinfit-26.github.io/releases/latest/download/twinfit-android.apk',
  version: '0.1.0-beta.7',
  size: '9.6 MB',
};
function androidAppCard() {
  if (typeof isNativeApp === 'function' && isNativeApp()) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const action = ios
    ? '<p class="small muted aa-ios">아이폰 앱은 아직 없어요. Safari 아래쪽 <b>공유 버튼</b> → <b>홈 화면에 추가</b>로 앱처럼 쓸 수 있어요.</p>'
    : `<a class="btn btn-secondary btn-block" href="${ANDROID_APK.url}" rel="noopener">📥 Android용 다운로드</a>`;
  return `<section class="card auth-app" aria-label="안드로이드 앱">
      <div class="aa-head">
        <img src="assets/icon-192.png" alt="" width="44" height="44">
        <div><h3>안드로이드 앱 <span class="aa-beta">베타</span></h3><p class="small muted">APK · ${ANDROID_APK.size} · v${ANDROID_APK.version}</p></div>
      </div>
      ${action}
      ${ios ? '' : `<details class="aa-help"><summary>설치가 막히면?</summary>
        <ol class="small">
          <li>받은 파일을 열 때 <b>'출처를 알 수 없는 앱 설치'</b>를 허용하라고 하면 허용해요.</li>
          <li>삼성 휴대폰에서 '설치가 차단됨'이 뜨면 <b>설정 › 보안 및 개인정보 보호 › 자동 차단</b>을 잠시 끄고 설치한 뒤 다시 켜요.</li>
          <li>'Play 프로텍트' 경고가 뜨면 '그래도 설치'를 눌러요. 테스트용 베타라 스토어 검사를 거치지 않았어요.</li>
          <li>이미 깔려 있으면 그 위에 업데이트돼요. 기록은 그대로예요.</li>
        </ol></details>`}
    </section>`;
}
function viewAuthHero() {
  const pixelLogo = ASSETS.logo.includes('pixel');
  const hero = asset(ASSETS.logo)
    ? `<img${pixelLogo ? ' class="pixel"' : ''} src="${asset(ASSETS.logo)}" alt="트윈핏 로고">`
    : catSVG(0, { dumbbell: true, label: '덤벨을 든 헬냥이' });
  return `<div class="auth-hero">
      <div class="hero-cat${asset(ASSETS.logo) ? (pixelLogo ? ' is-pixel' : ' is-logo') : ''}${heroIs3d() ? ' is-3d' : ''}">${hero}<div class="hero-3d" data-intro3d></div></div>
      <h1 class="brand"><span class="star" aria-hidden="true">✦</span>트윈핏<span class="star" aria-hidden="true">✦</span></h1>
      <p class="brand-en" lang="en">Twinfit</p>
      <p class="tagline">나를 닮아 가는 운동 친구</p>
    </div>`;
}
function viewAuth() {
  if (serverMode()) return viewServerAuth(); // 서버 계정(②-1, account.js): 게스트·구글로 시작
  const isLogin = state.authTab === 'login';
  const loginForm = `
    <form data-form="login" novalidate>
      <label class="field"><span>아이디</span><input name="uid" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
      <label class="field"><span>비밀번호</span><input name="pw" type="password" autocomplete="current-password"></label>
      <p class="form-error" hidden></p>
      <button class="btn btn-primary btn-block btn-lg" type="submit">로그인</button>
    </form>`;
  const registerForm = `
    <form data-form="register" novalidate>
      <label class="field"><span>아이디</span><input name="uid" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="영문·숫자·한글 2~20자"></label>
      <div class="field-row">
        <label class="field"><span>비밀번호</span><input name="pw" type="password" autocomplete="new-password" placeholder="4자 이상"></label>
        <label class="field"><span>비밀번호 확인</span><input name="pw2" type="password" autocomplete="new-password"></label>
      </div>
      <div class="field-row">
        <label class="field"><span>현재 몸무게</span><div class="input-unit"><input name="start" type="number" inputmode="decimal" step="0.1" min="20" max="300" placeholder="70"></div></label>
        <label class="field"><span>목표 몸무게</span><div class="input-unit"><input name="target" type="number" inputmode="decimal" step="0.1" min="20" max="300" placeholder="60"></div></label>
      </div>
      <p class="form-error" hidden></p>
      <button class="btn btn-primary btn-block btn-lg" type="submit">가입하고 시작하기</button>
    </form>`;
  return `
  <section class="auth">
    ${viewAuthHero()}
    <div class="card">
      <div class="seg" role="tablist">
        <button type="button" role="tab" aria-selected="${isLogin}" class="${isLogin ? 'on' : ''}" data-action="auth-tab" data-tab="login">로그인</button>
        <button type="button" role="tab" aria-selected="${!isLogin}" class="${!isLogin ? 'on' : ''}" data-action="auth-tab" data-tab="register">회원가입</button>
      </div>
      ${isLogin ? loginForm : registerForm}
    </div>
    <div class="auth-extra">
      <button class="btn btn-ghost" data-action="demo">🐾 체험 계정으로 둘러보기</button>
      <label class="btn btn-text" role="button" tabindex="0">📂 백업 파일로 계정 되살리기<input type="file" accept="application/json,.json" hidden data-change="restore-file"></label>
    </div>
    ${androidAppCard()}
  </section>`;
}

/* ---------------------------------------------------------
   8. 화면: 홈 (냥이 방 + 진행률)
   --------------------------------------------------------- */
function viewHome(u) {
  const p = progressOf(u);
  const st = STAGES[p.stage];
  const pop = state.lastStage !== null && state.lastStage !== p.stage;
  state.lastStage = p.stage;
  const mood = moodOf(u);
  const ws = walkState(u);
  careBeforeHome(u); // 59·60·52번: 포만감·친밀도를 지금까지 계산하고, 단계 변화·첫 인사를 정해요
  const bubble = homeBubble(u, ws, mood, st); // 말풍선 순서: 돌봄 반응 > 단계 변화 > 배고픔 > 산책 > 휴식일 > 첫 인사 > 평소 (care.js)

  // 홈 전체화면 (2026-12-16, 포켓캠프식): 화면 전체가 냥이 방이고, 버튼은 방 위에 떠 있어요 (body.home-full, style.css '홈 전체화면')
  // - 위: 상단 바(프로필·레벨·재화) · 이름표(체형 이름·기분) · 운동 중 알약 · 왼쪽 돌봄 카드
  // - 방 안: 고양이 머리 위 말풍선 · 왼쪽 아래 모아 받기 · 오른쪽 아래 접힌 바로가기(오늘·체중·퀘스트·일기·꾸미기·도감)
  // - 예전 방 아래 카드(오늘 할 일·꿈 바구니·진행률)는 바로가기 '오늘' 창으로 옮겼어요 (features.js homeTodayModal)
  return `<div class="home-stage">
    ${roomHTML(u, p, pop, bubble)}
    <div class="home-hud">
      ${appBar(u)}
      <div class="hud-row">
        <p class="hud-name"><b class="stage-name">${st.name}</b>${mood ? `<span class="mood-chip" title="오늘 식단·물에 따른 기분">${mood.emoji} ${mood.name}</span>` : ''}</p>
        ${u.active ? activeBanner(u) : ''}
        ${u.stageRun ? stageBanner(u) : ''}
      </div>
    </div>
    <div class="home-edit${state.roomEdit && careable(u) ? ' on' : ''}">${roomEditBar(u) /* 71번 꾸미기 도구·보관함 시트 (decor.js) */}</div>
  </div>`;
}

/* 8번 BMI: 설정에서 고른 방식으로 보여줘요 (체형으로만 / 진행률만 / 숫자) */
function progressCard(u, p) {
  const mode = u.settings.bmiMode;
  if (mode === 'shape') {
    return `<section class="card gentle-card"><p>숫자 대신 <b>헬냥이의 모습</b>으로 변화를 보여드려요.<br><span class="small muted">설정에서 표시 방식을 바꿀 수 있어요.</span></p></section>`;
  }
  const bar = `
    <div class="progress-head"><span>목표까지 진행률</span><b class="num">${p.achieved.toFixed(1)}%</b></div>
    <div class="bar" role="progressbar" aria-label="목표까지 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.achieved.toFixed(1)}">
      <div class="bar-fill" style="width:${p.achieved}%"></div>
      ${[10, 40, 70, 90].map(m => `<i class="bar-mark" style="left:${m}%"></i>`).join('')}
    </div>
    <div class="bar-labels"><span style="left:0">시작</span><span style="left:100%">목표</span></div>`;
  if (mode === 'progress') {
    return `<section class="card">${bar}<p class="left-kg">${p.stage === 0 ? '🎉 목표를 달성했어요!' : '한 걸음씩 가까워지고 있어요'}</p></section>`;
  }
  const bmi = bmiOf(u);
  return `<section class="card progress-card">${bar}
    <p class="left-kg">${p.stage === 0 ? '🎉 목표 체중을 달성했어요!' : `목표까지 <b class="num">${fmtKg(p.leftKg)}kg</b> 남았어요`}</p>
    <details class="pc-more"><summary>시작·현재·목표 체중 보기</summary>
    <div class="stat-row">
      <div class="stat"><span>시작</span><b class="num">${fmtKg(u.startWeight)}<small>kg</small></b></div>
      <div class="stat hl"><span>현재</span><b class="num">${fmtKg(u.currentWeight)}<small>kg</small></b></div>
      <div class="stat"><span>목표</span><b class="num">${fmtKg(u.targetWeight)}<small>kg</small></b></div>
    </div>
    ${bmi ? `<p class="bmi-line">BMI <b class="num">${bmi.toFixed(1)}</b> <span class="muted">· 참고용 숫자예요. 몸은 숫자보다 많은 걸 말해요</span></p>` : ''}
    </details>
    ${p.gained ? '<p class="small muted" style="text-align:center;margin:6px 0 0">시작 체중보다 조금 늘었어요. 천천히 다시 해 보자냥</p>' : ''}
  </section>`;
}

function activeBanner(u) {
  const ex = exById(u.active.type);
  return `<button class="active-banner" data-nav="exercise">
    <span><i class="pulse${u.active.pausedAt ? ' paused' : ''}" aria-hidden="true"></i>${ex.name} ${u.active.pausedAt ? '일시정지' : '중'} · <span class="num" data-live="clock">${fmtClock(elapsed(u))}</span></span>
    <span>이어서 보기 ›</span>
  </button>`;
}

/* ---------------------------------------------------------
   9. 화면: 운동
   --------------------------------------------------------- */
function viewExercise(u) {
  if (u.active) return viewTimer(u);
  const m = coinMultiplier(u), xm = expMultiplier(u);
  return `
  ${appBar(u)}
  <header class="page-head">
    <div><h2>운동하기</h2><p>운동하는 방법은 두 가지예요: 개인 운동과 스테이지 모드</p></div>
  </header>
  ${m.parts.length ? `<p class="bonus-line">✨ 지금 보너스 코인 <b class="num">×${m.mult.toFixed(2)}</b>${xm.mult > 1 ? ` · 경험치 <b class="num">×${xm.mult.toFixed(2)}</b>` : ''} <span class="muted">(${m.parts.join(' · ')})</span></p>` : ''}
  ${isOpen(u, 'raid') ? raidBanner(u) : ''}
  <div class="ex-group-head"><h3><span aria-hidden="true">🏃</span> 개인 운동</h3><p>카드를 누르면 타이머가 시작돼요. 내 페이스로 운동하고, 운동량은 리그·친구 순위에 들어가요</p></div>
  <div class="ex-grid">
    ${EXERCISES.map(ex => `
      <button class="card ex-card" data-action="start-ex" data-ex="${ex.id}">
        <span class="ex-icon tone-${ex.id}${asset(ASSETS.exercise[ex.id]) ? ' has-art' : ''}">${exArt(ex)}</span>
        <span class="ex-name">${ex.name}</span>
        <span class="ex-kcal">시간당 ${ex.kcalPerHour}kcal</span>
        <span class="ex-reward" aria-label="10분에 코인 약 ${Math.floor(ex.kcalPerHour / 6)}, 경험치 ${EXP_PER_MIN * 10}">
          <span class="ex-min">10분</span>
          <span class="ex-chip coin">${curIcon('coins')}<span class="num">${Math.floor(ex.kcalPerHour / 6)}</span></span>
          <span class="ex-chip xp"><span aria-hidden="true">⭐</span><span class="num">${EXP_PER_MIN * 10}</span></span>
        </span>
      </button>`).join('')}
  </div>
  <div class="ex-group-head"><h3><span aria-hidden="true">⚔️</span> 스테이지 모드</h3><p>소리와 화면 안내에 맞춰 동작을 하면 악몽 몬스터를 공격하는 게임이에요</p></div>
  <div class="ex-more">
    ${isOpen(u, 'stage') ? stageEntryCard(u) : lockedCard('stage')}
  </div>
  <section class="card">
    <div class="card-head"><h3>최근 운동</h3>${u.workouts.length > 3 ? '<button class="btn btn-ghost btn-sm" data-nav="record">전체 기록 ›</button>' : ''}</div>
    ${workoutList(u.workouts.slice(-3).reverse())}
  </section>
  <p class="ex-formula small muted">💡 1kcal = 1코인 · 운동 1분 = 경험치 ${EXP_PER_MIN}</p>`;
}

function viewTimer(u) {
  const ex = exById(u.active.type);
  const sec = elapsed(u);
  const kcal = kcalOf(ex, Math.min(sec, MAX_WORKOUT_SEC));
  const basicSkin = equippedSkin(u).id === 'basic';
  const exImg = basicSkin ? asset(ASSETS.exercise[ex.id]) : null;
  const sheet = basicSkin && ASSETS.motion[ex.id] ? asset(ASSETS.motion[ex.id]) : null;
  const runner = sheet
    ? `<div class="sprite sprite-${ex.id}" role="img" aria-label="${ex.name} 중인 고양이" style="background-image:url('${sheet}')"></div>`
    : exImg
    ? `<img src="${exImg}" alt="${ex.name} 중인 고양이">`
    : `<i class="speed"></i><i class="speed"></i><i class="speed"></i>${catSVG(progressOf(u).stage, { sweat: true, skin: equippedSkin(u), label: `${ex.name} 중인 고양이` })}`;
  const paused = !!u.active.pausedAt;
  return `
  <section class="timer-screen${paused ? ' is-paused' : ''}">
    <p class="timer-label tone-${ex.id}">${ex.emoji} 헬냥이와 함께 ${ex.name} ${paused ? '일시정지 중' : '중'}</p>
    <div class="runner">${runner}</div>
    <div class="clock" data-live="clock" role="timer" aria-label="운동 시간">${fmtClock(sec)}</div>
    <div class="timer-stats">
      <div class="stat"><span>소모 칼로리</span><b class="num"><span data-live="kcal">${kcal.toFixed(1)}</span><small> kcal</small></b></div>
      <div class="stat hl"><span>받을 코인</span><b class="num" data-live="coins">${fmtInt(kcal * coinMultiplier(u).mult)}</b></div>
      <div class="stat xp"><span>받을 경험치</span><b class="num" data-live="exp">${fmtInt(workoutExp(u, Math.min(sec, MAX_WORKOUT_SEC)))}</b></div>
    </div>
    <div class="timer-btns">
      ${paused ? '<button class="btn btn-secondary btn-lg" data-action="resume-ex">▶ 다시 시작</button>' : '<button class="btn btn-ghost btn-lg" data-action="pause-ex">⏸ 일시정지</button>'}
      <button class="btn btn-primary btn-lg" data-action="stop-ex">운동 끝내기</button>
    </div>
    <button class="btn btn-text" data-action="cancel-ex">기록하지 않고 취소</button>
    <p class="timer-note">${paused ? '쉬는 동안은 시간이 멈춰 있어요. 다시 시작하면 이어서 재요.' : '다른 탭으로 가거나 창을 닫아도 시간은 계속 흘러가요. 한 번에 최대 3시간까지 인정돼요.'}</p>
  </section>`;
}

function workoutList(list) {
  if (!list.length) return '<p class="empty">아직 운동 기록이 없어요. 첫 운동을 시작해 볼까요?</p>';
  return `<ul class="list">${list.map(w => {
    const ex = exById(w.type);
    return `<li>
      <span class="li-icon tone-${ex.id}" aria-hidden="true">${exArt(ex)}</span>
      <span class="li-main"><span class="li-title">${ex.name}${w.verified ? ' <span class="verified">✓ 인증</span>' : ''}</span><span class="li-sub">${fmtDateTime(w.t)} · ${fmtDuration(w.sec)} · ${fmtInt(w.kcal)}kcal</span></span>
      ${safePhoto(w.proof) ? `<img class="proof-thumb" src="${safePhoto(w.proof)}" alt="운동 인증 사진">` : ''}
      <span class="li-right">+${fmtInt(w.coins)}</span>
    </li>`;
  }).join('')}</ul>`;
}

/* ---------------------------------------------------------
   10. 화면: 스토어
   --------------------------------------------------------- */
// 상점(viewShop, features.js)의 '냥냥 스토어' 탭
function coinStoreHTML(u) {
  return `
  <div class="store-grid">
    ${ITEMS.map(it => {
      const owned = u.inventory[it.id] || 0;
      const lack = it.price - u.coins;
      return `<article class="card item-card">
        ${owned ? `<span class="owned">${owned}개 보유</span>` : ''}
        <div class="item-art">${itemArt(it)}</div>
        <span class="item-en">${it.en}</span>
        <h3 class="item-name">${it.name}</h3>
        <p class="item-desc">${it.desc}</p>
        <p class="item-price"><span class="price">${coinIcon()}<span class="num">${fmtInt(it.price)}</span></span></p>
        ${lack > 0
          ? `<button class="btn" disabled>${fmtInt(lack)}코인 부족</button>`
          : `<button class="btn btn-primary" data-action="buy" data-item="${it.id}">구매하기</button>`}
      </article>`;
    }).join('')}
    <article class="card item-card">
      ${u.shields ? `<span class="owned">${u.shields}개 보유</span>` : ''}
      <div class="item-art"><span class="emoji" aria-hidden="true">${SHIELD.emoji}</span></div>
      <span class="item-en">Shield</span>
      <h3 class="item-name">${SHIELD.name}</h3>
      <p class="item-desc">출석을 하루 빠뜨려도 연속 출석을 지켜줘요</p>
      <p class="item-price"><span class="price">${coinIcon()}<span class="num">${fmtInt(SHIELD.price)}</span></span></p>
      ${u.coins < SHIELD.price
        ? `<button class="btn" disabled>${fmtInt(SHIELD.price - u.coins)}코인 부족</button>`
        : '<button class="btn btn-primary" data-action="buy-shield">구매하기</button>'}
    </article>
    ${careStoreHTML(u)}
  </div>
  <p class="store-tip">코인은 운동·퀘스트·출석·산책으로 모을 수 있어요 · 1kcal = 1코인</p>`;
}

/* ---------------------------------------------------------
   11. 화면: 내 정보
   --------------------------------------------------------- */
function viewMe(u) {
  const p = progressOf(u);
  const totalSec = u.workouts.reduce((s, w) => s + w.sec, 0);
  const totalKcal = u.workouts.reduce((s, w) => s + w.kcal, 0);
  const lost = u.startWeight - u.currentWeight;
  const days = Math.floor((now() - u.createdAt) / 86400000) + 1;
  const bmi = u.settings.bmiMode === 'number' ? bmiOf(u) : null;
  const L = levelInfo(u.exp);
  return `
  ${subHead('내 정보', '')}
  <section class="card profile">
    <div class="avatar">${catAvatar(p.stage)}</div>
    <div class="p-info">
      <div class="p-name">${esc(nameOf(u))}${u.isDemo ? ' <span class="small muted">(체험 계정)</span>' : ''}</div>
      <div class="p-sub">${fmtDateLong(u.createdAt)} 시작 · ${days}일째</div>
      <span class="stage-chip">${STAGES[p.stage].name} · ${p.achieved.toFixed(1)}%</span>
      <span class="stage-chip lv">${L.title.badge} Lv.${L.level} ${L.title.name}</span>
    </div>
  </section>
  <section class="card level-card">
    <div class="card-head"><h3>레벨</h3><span class="small muted num">경험치 ${fmtInt(L.cur)} / ${fmtInt(L.need)}</span></div>
    ${progressBar(L.cur, L.need, '다음 레벨까지 경험치')}
    <p class="small muted lv-next">다음 레벨 보상: ${rewardText(LEVEL_REWARD(L.level + 1))}${L.next ? ` · Lv.${L.next.lv}에 칭호 ${L.next.badge} ${L.next.name}` : ''}</p>
    <details class="table-toggle"><summary>경험치 얻는 법</summary>
      <table class="data-table"><tbody>
        <tr><td>운동</td><td>1분에 ${EXP_PER_MIN} (스킨 등급 보너스가 붙어요)</td></tr>
        ${Object.values(EXP_ACTIONS).map(a => `<tr><td>${a.name}</td><td>${a.exp}${a.perDay ? ` · 하루 ${a.perDay}번까지` : ' · 받을 때마다'}</td></tr>`).join('')}
      </tbody></table>
    </details>
    <div class="title-row" aria-label="칭호">${TITLES.map(t => `<span class="title-cell${L.level >= t.lv ? ' got' : ''}${L.title === t ? ' on' : ''}"><i aria-hidden="true">${L.level >= t.lv ? t.badge : '🔒'}</i><b>${t.name}</b><span class="num">Lv.${t.lv}</span></span>`).join('')}</div>
  </section>
  <div class="stat-grid">
    <div class="tile"><span>현재 체중</span><b class="num">${fmtKg(u.currentWeight)}<small>kg</small></b></div>
    <div class="tile"><span>목표 체중</span><b class="num">${fmtKg(u.targetWeight)}<small>kg</small></b></div>
    <div class="tile"><span>${lost >= 0 ? '감량한 체중' : '늘어난 체중'}</span><b class="num">${fmtKg(Math.abs(lost))}<small>kg</small></b></div>
    ${bmi ? `<div class="tile"><span>BMI (참고용)</span><b class="num">${bmi.toFixed(1)}</b></div>` : ''}
    <div class="tile"><span>총 운동 시간</span><b>${totalSec ? fmtDuration(totalSec) : '0분'}</b></div>
    <div class="tile"><span>총 소모 칼로리</span><b class="num">${fmtInt(totalKcal)}<small>kcal</small></b></div>
    <div class="tile"><span>연속 출석</span><b class="num">${u.attend.streak}<small>일</small></b></div>
    <div class="tile"><span>${SHIELD.emoji} 보호권</span><b class="num">${u.shields}<small>개</small></b></div>
  </div>
  <section class="card me-menu-card">
    <ul class="me-menu">
      <li><button data-nav="record"><span aria-hidden="true">⚖️</span><b>체중 · 운동 기록</b><span class="mm-sub">기록 탭에서 봐요</span><i aria-hidden="true">›</i></button></li>
      <li><button data-action="set-goal"><span aria-hidden="true">🎯</span><b>목표 다시 정하기</b><span class="mm-sub">목표 ${fmtKg(u.targetWeight)}kg</span><i aria-hidden="true">›</i></button></li>
      ${isOpen(u, 'walk') ? '<li><button data-nav="dex"><span aria-hidden="true">🗂️</span><b>도감</b><i aria-hidden="true">›</i></button></li>' : ''}
      <li><button data-action="go-card" data-to="settings" data-sel=".guide-card"><span aria-hidden="true">${GUIDE_BOOK.emoji}</span><b>헬냥이 안내서</b><span class="mm-sub">안내 다시 보기</span><i aria-hidden="true">›</i></button></li>
      <li><button data-action="go-card" data-to="settings" data-sel=".backup-card"><span aria-hidden="true">💾</span><b>기록 백업</b><span class="mm-sub">${u.lastBackup ? fmtDateLong(u.lastBackup) : '아직 안 했어요'}</span><i aria-hidden="true">›</i></button></li>
      <li><button data-nav="settings"><span aria-hidden="true">⚙️</span><b>설정</b><span class="mm-sub">소리 · 알림 · 화면</span><i aria-hidden="true">›</i></button></li>
      <li><button data-action="logout"><span aria-hidden="true">🚪</span><b>로그아웃</b><i aria-hidden="true">›</i></button></li>
    </ul>
  </section>
  <p class="me-delete"><button class="btn-link danger" data-action="delete-account">계정 삭제</button></p>`;
}

function weightTable(u) {
  const rows = u.weightLog.slice().reverse();
  return `<details class="table-toggle"${state.weightOpen ? ' open' : ''} data-weight-table><summary>표로 보기 · 고치기 (${rows.length}개)</summary>
    <table class="data-table weight-table"><thead><tr><th>날짜</th><th>체중</th><th><span class="sr-only">고치기</span></th></tr></thead>
    <tbody>${rows.map(d => `<tr><td>${fmtDateTime(d.t)}</td><td>${fmtKg(d.w)}kg</td><td><button class="icon-btn edit" data-action="weight-edit" data-t="${d.t}" aria-label="${fmtDateTime(d.t)} ${fmtKg(d.w)}kg 기록 고치기">✎</button></td></tr>`).join('')}</tbody></table>
  </details>`;
}
/* 체중 기록을 고치거나 지운 뒤: 시간순으로 정렬하고, 마지막 기록을 지금 체중으로 써요 */
function syncWeight(u) {
  u.weightLog.sort((a, b) => a.t - b.t);
  if (u.weightLog.length) u.currentWeight = u.weightLog[u.weightLog.length - 1].w;
}

/* 체중 변화 선 그래프: 실제 픽셀 폭으로 그려서 글자가 작아지지 않게 해요 */
function niceTicks(lo, hi, count) {
  const span = Math.max(hi - lo, 1);
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

function drawChart(u) {
  const wrap = document.querySelector('[data-chart]');
  if (!wrap) return;
  const log = u.weightLog.slice(-30);
  if (log.length < 2) {
    wrap.innerHTML = '<p class="empty">체중을 두 번 이상 기록하면 변화 그래프가 그려져요.</p>';
    return;
  }
  const Wd = Math.max(260, wrap.clientWidth), Ht = 190;
  const pad = { l: 34, r: 10, t: 26, b: 26 };
  const pw = Wd - pad.l - pad.r, ph = Ht - pad.t - pad.b;
  const ws = log.map(d => d.w);
  const ticks = niceTicks(Math.min(...ws, u.targetWeight), Math.max(...ws, u.targetWeight), 4);
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const t0 = log[0].t, t1 = log[log.length - 1].t;
  const X = (d, i) => pad.l + (t1 > t0 ? (d.t - t0) / (t1 - t0) : i / (log.length - 1)) * pw;
  const Y = w => pad.t + ((hi - w) / (hi - lo)) * ph;
  const pts = log.map((d, i) => ({ x: X(d, i), y: Y(d.w), w: d.w, t: d.t }));
  const last = pts[pts.length - 1];
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  const base = pad.t + ph;
  const area = `${line}L${last.x.toFixed(1)} ${base}L${pts[0].x.toFixed(1)} ${base}Z`;
  const ty = Y(u.targetWeight);
  const dots = (pts.length <= 12 ? pts : [last]).map(p => `<circle class="dot" cx="${p.x}" cy="${p.y}" r="4.5"/>`).join('');
  const tickFmt = v => (Number.isInteger(v) ? v : v.toFixed(1));
  // 끝값 라벨은 선이 들어오는 반대쪽에 둬서 선과 겹치지 않게 해요
  const prev = pts[pts.length - 2];
  const endLabelY = clamp(prev.y < last.y ? last.y + 20 : last.y - 12, pad.t + 10, base - 6);
  const aria = `체중 변화 그래프. ${fmtDate(t0)} ${fmtKg(log[0].w)}kg에서 ${fmtDate(t1)} ${fmtKg(last.w)}kg, 목표 ${fmtKg(u.targetWeight)}kg`;

  wrap.innerHTML = `
    <svg viewBox="0 0 ${Wd} ${Ht}" width="${Wd}" height="${Ht}" role="img" aria-label="${aria}" tabindex="0">
      <g class="grid">${ticks.map(v => `<line x1="${pad.l}" x2="${Wd - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/>`).join('')}</g>
      <g class="axis">
        ${ticks.map(v => `<text x="${pad.l - 8}" y="${Y(v) + 4}" text-anchor="end">${tickFmt(v)}</text>`).join('')}
        <text x="${pad.l}" y="${Ht - 6}">${fmtDate(t0)}</text>
        <text x="${Wd - pad.r}" y="${Ht - 6}" text-anchor="end">${fmtDate(t1)}</text>
      </g>
      <path class="series-area" d="${area}"/>
      <line class="target-line" x1="${pad.l}" x2="${Wd - pad.r}" y1="${ty}" y2="${ty}"/>
      <text class="target-label" x="${pad.l + 6}" y="${ty < pad.t + 14 ? ty + 15 : ty - 7}">목표 ${fmtKg(u.targetWeight)}kg</text>
      <path class="series-line" d="${line}"/>
      ${dots}
      <text class="end-label" x="${last.x - 8}" y="${endLabelY}" text-anchor="end">${fmtKg(last.w)}kg</text>
      <g class="hover" visibility="hidden">
        <line class="crosshair" x1="0" x2="0" y1="${pad.t}" y2="${base}"/>
        <circle class="hover-dot" r="6" cx="0" cy="0"/>
      </g>
    </svg>
    <div class="chart-tip" hidden><b></b><span></span></div>`;

  const svg = wrap.querySelector('svg');
  const hover = svg.querySelector('.hover');
  const cross = hover.querySelector('.crosshair');
  const hdot = hover.querySelector('.hover-dot');
  const tip = wrap.querySelector('.chart-tip');
  let idx = pts.length - 1;
  const show = i => {
    idx = clamp(i, 0, pts.length - 1);
    const p = pts[idx];
    hover.setAttribute('visibility', 'visible');
    cross.setAttribute('x1', p.x); cross.setAttribute('x2', p.x);
    hdot.setAttribute('cx', p.x); hdot.setAttribute('cy', p.y);
    tip.hidden = false;
    tip.querySelector('b').textContent = `${fmtKg(p.w)}kg`;
    tip.querySelector('span').textContent = fmtDateTime(p.t);
    tip.style.left = clamp(p.x, 56, Wd - 56) + 'px';
    tip.style.top = (p.y - 12) + 'px';
  };
  const hide = () => { hover.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointermove', e => {
    const x = e.clientX - svg.getBoundingClientRect().left;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs(pts[best].x - x)) best = i; });
    show(best);
  });
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('focus', () => show(idx));
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(idx + 1); }
  });
}
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { const u = me(); if (u && state.view === 'record') drawChart(u); }, 150);
});

/* ---------------------------------------------------------
   12. 모달 · 토스트 · 축하 효과
   --------------------------------------------------------- */
let modalOk = null, lastFocus = null;
function openModal(html) {
  const root = document.getElementById('modal-root');
  if (!root.childElementCount) lastFocus = document.activeElement;
  root.innerHTML = `<div class="modal-backdrop" data-action="backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const title = root.querySelector('.modal h3');
  if (title) { title.id = 'modal-title'; root.querySelector('.modal').setAttribute('aria-labelledby', 'modal-title'); }
  document.getElementById('app').inert = true; // 창이 열려 있는 동안 뒤 화면은 누르거나 Tab 으로 갈 수 없어요
  const target = root.querySelector('input:not([type="hidden"]):not([hidden])') || root.querySelector('.btn-primary:not(:disabled)') || root.querySelector('button:not(:disabled)');
  if (target) { target.focus(); if (target.select) target.select(); }
}
/* 창 안에서만 Tab 이 돌게 해요 (inert 를 모르는 브라우저를 위해) */
function trapModalTab(e) {
  const modal = document.querySelector('#modal-root .modal');
  if (!modal || e.key !== 'Tab') return;
  const list = [...modal.querySelectorAll('button, [href], input, select, textarea, label[tabindex], [tabindex]:not([tabindex="-1"])')]
    .filter(el => !el.disabled && !el.hidden && el.type !== 'hidden' && el.offsetParent !== null);
  if (!list.length) return;
  const first = list[0], last = list[list.length - 1];
  if (!modal.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
  document.getElementById('app').inert = tour.i >= 0;
  modalOk = null;
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  if (state.levelUps.length) setTimeout(showLevelUps, 250);
}
function confirmModal({ art = '', title, text, ok = '확인', okClass = 'btn-primary', cancel = '취소', onOk }) {
  modalOk = onOk;
  openModal(`
    ${art ? `<div class="modal-art">${art}</div>` : ''}
    <h3>${title}</h3>
    <p>${text}</p>
    <div class="modal-actions two">
      <button class="btn btn-ghost" data-action="close-modal">${cancel}</button>
      <button class="btn ${okClass}" data-action="modal-ok">${ok}</button>
    </div>`);
}
/* 알림은 한 번에 하나씩, 하단 탭 바로 위에 띄워요. 여러 개가 몰리면 차례로 보여주고, 기다리는 게 있으면 조금 빨리 넘겨요.
   방금 보여준(또는 기다리는) 알림과 같은 말은 다시 넣지 않아요. */
const toastQ = { list: [], cur: null, timer: null };
function toast(msg) {
  if (!msg) return;
  if (toastQ.cur === msg || toastQ.list.includes(msg)) return;
  toastQ.list.push(msg);
  if (!toastQ.timer) nextToast();
}
function nextToast() {
  const root = document.getElementById('toast-root');
  const old = root.querySelector('.toast:not(.out)');
  if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 250); }
  const msg = toastQ.list.shift();
  toastQ.cur = msg || null;
  if (!msg) { toastQ.timer = null; return; }
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  root.appendChild(t);
  const ms = toastQ.list.length ? 1800 : 2600;
  toastQ.timer = setTimeout(nextToast, ms);
}
function confetti(n = 36) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // 도트 연출(pixel-fx.js): 도트 별·하트·발바닥이 쏟아져요. 그림을 아직 못 받았거나 '연출 줄이기'면 아래 예전 색종이/없음
  if (typeof PFX !== 'undefined') { if (PFX.reduced()) return; if (PFX.rain(n)) return; }
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#E2652C', '#F2A600', '#1E8C70', '#FF8FA3', '#7AB8FF', '#FFC48A'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = 1.6 + Math.random() * 1.4 + 's';
    p.style.animationDelay = Math.random() * 0.3 + 's';
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3600);
}
function bumpCoin() {
  document.querySelectorAll('.wallet').forEach(b => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); });
}
function showError(form, msg) {
  const el = form.querySelector('.form-error');
  el.textContent = msg;
  el.hidden = false;
}
function celebrate() {
  confetti(90);
  openModal(`
    <div class="modal-cat">${catArt(0)}</div>
    <h3>목표 달성! 🎉</h3>
    <p>정말 해냈다냥! 꾸준히 운동한 덕분이다냥.<br>새 목표를 정하거나 지금 체중을 지켜 보자냥.</p>
    <div class="modal-actions two">
      <button class="btn btn-ghost" data-action="close-modal">좋아요</button>
      <button class="btn btn-primary" data-action="set-goal">새 목표 정하기</button>
    </div>`);
}

/* ---------------------------------------------------------
   13. 버튼 동작
   --------------------------------------------------------- */
const actions = {
  'auth-tab': el => { state.authTab = el.dataset.tab; render(); },

  demo: () => {
    const old = db.users[DEMO_ID];
    if (!old || old.demoV !== DEMO_VERSION) db.users[DEMO_ID] = makeDemoUser();
    db.session = DEMO_ID;
    state.lastStage = null;
    saveDB();
    toast('체험 계정이에요. 마음껏 눌러 보세요!');
    go('home');
  },

  'log-weight': () => {
    const u = me();
    openModal(`
      <div class="modal-art">⚖️</div>
      <h3>오늘 체중 기록</h3>
      <p>최근 기록 ${fmtKg(u.currentWeight)}kg · 목표 ${fmtKg(u.targetWeight)}kg</p>
      <form data-form="weight" novalidate>
        <label class="field"><span>몸무게</span><div class="input-unit"><input name="w" type="number" inputmode="decimal" step="0.1" min="20" max="300" value="${fmtKg(u.currentWeight)}"></div></label>
        <p class="form-error" hidden></p>
        <div class="modal-actions two">
          <button type="button" class="btn btn-ghost" data-action="close-modal">취소</button>
          <button type="submit" class="btn btn-primary">기록하기</button>
        </div>
      </form>`);
  },

  'set-goal': () => {
    const u = me();
    openModal(`
      <div class="modal-art">🎯</div>
      <h3>새 목표 정하기</h3>
      <p>지금 체중 ${fmtKg(u.currentWeight)}kg에서 다시 시작해요.<br>진행률은 0%부터 새로 계산돼요.</p>
      <form data-form="goal" novalidate>
        <label class="field"><span>새 목표 몸무게</span><div class="input-unit"><input name="target" type="number" inputmode="decimal" step="0.1" min="20" max="300" placeholder="${fmtKg(Math.max(20, u.currentWeight - 3))}"></div></label>
        <p class="form-error" hidden></p>
        <div class="modal-actions two">
          <button type="button" class="btn btn-ghost" data-action="close-modal">취소</button>
          <button type="submit" class="btn btn-primary">목표 정하기</button>
        </div>
      </form>`);
  },

  'pause-ex': () => {
    const u = me();
    if (!u || !u.active || u.active.pausedAt) return;
    u.active.pausedAt = Date.now();
    saveDB(); render(); Sound.play('tick');
  },
  'resume-ex': () => {
    const u = me();
    if (!u || !u.active || !u.active.pausedAt) return;
    u.active.pausedMs = (u.active.pausedMs || 0) + (Date.now() - u.active.pausedAt);
    u.active.pausedAt = null;
    saveDB(); render(); Sound.play('ok');
  },

  'weight-edit': el => {
    const u = me(), t = Number(el.dataset.t), d = u.weightLog.find(x => x.t === t);
    if (!d) return;
    state.weightOpen = true;
    openModal(`
      <div class="modal-art">✎</div>
      <h3>체중 기록 고치기</h3>
      <form data-form="weight-edit" novalidate>
        <input type="hidden" name="t" value="${t}">
        <div class="field-row">
          <label class="field"><span>날짜</span><input name="day" type="date" value="${dayKey(t)}" max="${dayKey()}"></label>
          <label class="field"><span>몸무게</span><div class="input-unit"><input name="w" type="number" inputmode="decimal" step="0.1" min="20" max="300" value="${fmtKg(d.w)}"></div></label>
        </div>
        <p class="form-error" hidden></p>
        <div class="modal-actions two">
          <button type="button" class="btn btn-danger" data-action="weight-del" data-t="${t}"${u.weightLog.length < 2 ? ' disabled title="기록이 하나뿐이라 지울 수 없어요"' : ''}>지우기</button>
          <button type="submit" class="btn btn-primary">저장하기</button>
        </div>
        <button type="button" class="btn btn-text btn-block" data-action="close-modal">취소</button>
      </form>`);
  },
  'weight-del': el => {
    const u = me(), t = Number(el.dataset.t), d = u.weightLog.find(x => x.t === t);
    if (!d || u.weightLog.length < 2) return;
    confirmModal({
      art: '🗑️', title: '이 체중 기록을 지울까요?', text: `${fmtDateTime(t)} · ${fmtKg(d.w)}kg 기록을 지워요. 되돌릴 수 없어요.`,
      ok: '지우기', okClass: 'btn-danger', cancel: '그만두기',
      onOk: () => { u.weightLog = u.weightLog.filter(x => x.t !== t); syncWeight(u); saveDB(); render(); toast('체중 기록을 지웠어요'); },
    });
  },

  'start-ex': el => {
    const u = me();
    if (!u || u.active) return;
    if (u.stageRun) { toast('진행 중인 스테이지를 먼저 끝내 주세요'); go('stagerun'); return; }
    if (restGate(() => actions['start-ex'](el))) return; // 55번: 휴식일이면 취소할지 먼저 물어요
    u.active = { type: el.dataset.ex, startedAt: Date.now() };
    saveDB();
    render();
  },

  'stop-ex': async () => {
    const u = me();
    if (!u || !u.active) return;
    const ex = exById(u.active.type);
    const raw = elapsed(u);
    const sec = Math.min(raw, MAX_WORKOUT_SEC);
    const kcal = kcalOf(ex, sec);
    const srv = srvRewardsOn(u); // ③ 서버 계정: 코인·경험치는 서버가 계산해요 (rewards.js)
    const bonus = srv ? { mult: 1, parts: [] } : coinMultiplier(u); // 시즌 패스 ×1.2, 스킨 등급 보너스
    let coins = srv ? 0 : Math.floor(kcal * bonus.mult);
    let exp = srv ? 0 : workoutExp(u, sec);
    const t = now(), startedAt = u.active.startedAt;
    u.active = null;
    const rec = sec > 0 ? { t, type: ex.id, sec, kcal: round1(kcal), coins, exp } : null;
    if (rec) { u.workouts.push(rec); raidAssign(u, rec); } // 24번: 기본 보스
    let res = null;
    if (srv && rec) {
      saveDB(); render();
      res = await srvWorkout(u, rec, { type: ex.id, started_at: new Date(startedAt).toISOString(), sec, kcal: round1(kcal), counted_by: 'timer', auto_stopped: raw > MAX_WORKOUT_SEC });
      ({ coins, exp } = res);
    } else {
      u.coins += coins;
      gainExp(u, exp);
    }
    saveDB();
    render();
    bumpCoin();
    if (coins > 0) { confetti(40); Sound.play('coin'); }
    const exImg = equippedSkin(u).id === 'basic' ? asset(ASSETS.exercise[ex.id]) : null;
    const quest = claimableCount(u);
    openModal(`
      <div class="modal-cat${exImg ? ' wide' : ''}">${exImg
        ? `<img src="${exImg}" alt="${eulReul(ex.name)} 마친 고양이">`
        : catSVG(progressOf(u).stage, { happy: true, skin: equippedSkin(u), label: '운동을 마친 고양이' })}</div>
      <h3>${kcal >= 1 ? '수고했다냥!' : '너무 짧았다냥'}</h3>
      <p>${ex.name} ${fmtDuration(sec)} 완료${kcal >= 1 ? '' : '<br>1kcal 이상 태우면 코인을 받을 수 있어요.'}</p>
      <div class="result-grid">
        <div class="stat"><span>운동 시간</span><b class="num">${fmtClock(sec)}</b></div>
        <div class="stat"><span>소모 칼로리</span><b class="num">${kcal.toFixed(1)}</b></div>
        ${srvRewardCells(res, coins, exp)}
      </div>
      ${bonus.parts.length && coins > 0 ? `<p class="small bonus-note">✨ 코인 보너스 ×${bonus.mult.toFixed(2)} (${bonus.parts.join(' · ')})</p>` : ''}
      <p class="small">지방으로 치면 약 ${Math.round((kcal / KCAL_PER_KG) * 1000)}g을 태운 셈이에요 (7,700kcal ≈ 1kg).${raw > MAX_WORKOUT_SEC ? '<br>3시간이 넘어서 3시간까지만 인정했어요.' : ''}</p>
      ${srvResultNote(res, sec)}
      ${raidPickHTML(u, t)}
      ${sec > 0 ? `<label class="btn btn-secondary btn-block proof-btn" role="button" tabindex="0">📷 사진으로 운동 인증하기 <input type="file" accept="image/*" capture="environment" hidden data-change="proof" data-t="${t}"></label>` : ''}
      <div class="modal-actions two">
        <button class="btn btn-ghost" data-action="close-modal">확인</button>
        ${quest ? '<button class="btn btn-primary" data-action="modal-nav" data-to="quest">퀘스트 보상 받기</button>'
          : '<button class="btn btn-primary" data-action="modal-nav" data-to="shop">상점 가기</button>'}
      </div>`);
  },

  'cancel-ex': () => confirmModal({
    art: '🛑', title: '운동을 취소할까요?',
    text: '지금까지의 시간은 기록되지 않고 코인도 받지 않아요.',
    ok: '취소하기', okClass: 'btn-danger', cancel: '계속 운동하기',
    onOk: () => { const u = me(); u.active = null; saveDB(); render(); toast('운동을 취소했어요.'); },
  }),

  buy: el => {
    const u = me();
    const it = itemById(el.dataset.item);
    if (!it) return;
    if (u.coins < it.price) { toast('코인이 부족해요.'); return; }
    confirmModal({
      art: itemArt(it),
      title: `${eulReul(it.name)} 살까요?`,
      text: `${fmtInt(it.price)}코인을 써요. 사고 나면 ${fmtInt(u.coins - it.price)}코인이 남아요.`,
      ok: '구매하기', cancel: '그만두기',
      onOk: () => {
        if (u.coins < it.price) return;
        u.coins -= it.price;
        u.inventory[it.id] = (u.inventory[it.id] || 0) + 1;
        saveDB();
        render();
        bumpCoin();
        confetti(24);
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
      onOk: () => {
        if (u.coins < SHIELD.price) return;
        u.coins -= SHIELD.price;
        u.shields++;
        saveDB(); render(); bumpCoin(); Sound.play('ok');
        toast(`${SHIELD.emoji} ${SHIELD.name}을 샀어요`);
      },
    });
  },

  logout: () => {
    if (serverMode() && !me().isDemo) { serverLogoutAsk(); return; } // 서버 계정 (account.js)
    db.session = null;
    state.lastStage = null;
    state.authTab = 'login';
    saveDB();
    history.replaceState(null, '', location.pathname + location.search);
    route();
    toast('로그아웃했어요. 또 만나요!');
  },

  'delete-account': () => {
    const u = me();
    if (serverMode() && !u.isDemo) { serverDeleteAsk(); return; } // 서버 계정: 닉네임을 입력해 확인해요 (account.js)
    confirmModal({
      art: '🗑️', title: '계정을 삭제할까요?',
      text: `<b>${esc(u.id)}</b> 계정과 체중·운동·구매 기록이 이 브라우저에서 모두 지워져요. 되돌릴 수 없어요.`,
      ok: '삭제하기', okClass: 'btn-danger', cancel: '그만두기',
      onOk: () => {
        delete db.users[u.id];
        db.session = null;
        state.lastStage = null;
        saveDB();
        history.replaceState(null, '', location.pathname + location.search);
        route();
        toast('계정을 삭제했어요.');
      },
    });
  },

  backdrop: (el, e) => { if (e.target === el) closeModal(); },
  'close-modal': () => closeModal(),
  'modal-ok': () => { const fn = modalOk; closeModal(); if (fn) fn(); },
  'modal-nav': el => { closeModal(); go(el.dataset.to); },
  'reload-app': () => location.reload(),
};
Object.assign(actions, featureActions); // features.js 의 버튼 동작
Object.assign(actions, accountActions); // account.js: 게스트·구글 시작, 닉네임, 구글 연결
Object.assign(actions, rewardActions);  // rewards.js: 꿈 바구니 받기
econWrapActions(actions);                // economy.js: 서버 계정이면 재화 쓰기·받기를 서버 함수로

/* ---------------------------------------------------------
   14. 폼 처리
   --------------------------------------------------------- */
const forms = {
  async login(f) {
    const id = f.elements.uid.value.trim();
    const pw = f.elements.pw.value;
    if (!id || !pw) return showError(f, '아이디와 비밀번호를 입력해 주세요.');
    const u = userById(id);
    if (!u || u.isDemo || !(await verifyPw(u.pwHash, id, pw))) return showError(f, '아이디 또는 비밀번호가 맞지 않아요.');
    if (needsRehash(u.pwHash)) u.pwHash = await hashPw(id, pw); // 예전 해시는 로그인할 때 새 형식으로 바꿔요
    db.session = id;
    state.lastStage = null;
    saveDB();
    toast(`${id}님, 다시 만나서 반가워요!`);
    go('home');
  },

  async register(f) {
    const el = f.elements;
    const id = el.uid.value.trim();
    const pw = el.pw.value;
    const start = round1(parseFloat(el.start.value));
    const target = round1(parseFloat(el.target.value));
    if (!ID_RE.test(id)) return showError(f, '아이디는 영문·숫자·한글·_ 로 2~20자예요.');
    if (!validId(id)) return showError(f, '쓸 수 없는 아이디예요. 다른 아이디로 정해 주세요.');
    if (id.toLowerCase() === DEMO_ID || userById(id)) return showError(f, '이미 사용 중인 아이디예요.');
    if (pw.length < 4) return showError(f, '비밀번호는 4자 이상으로 정해 주세요.');
    if (pw !== el.pw2.value) return showError(f, '비밀번호 확인이 일치하지 않아요.');
    if (!validWeight(start) || !validWeight(target)) return showError(f, '몸무게는 20~300kg 사이 숫자로 입력해 주세요.');
    if (target >= start) return showError(f, '목표 몸무게는 현재 몸무게보다 가벼워야 해요.');
    const pwHash = await hashPw(id, pw);
    if (userById(id)) return showError(f, '이미 사용 중인 아이디예요.'); // 해시를 만드는 동안 다른 탭에서 같은 아이디로 가입했을 때
    db.users[id] = newUser(id, pwHash, start, target);
    db.session = id;
    state.lastStage = null;
    saveDB();
    toast('가입을 축하해요! 오늘부터 같이 운동하자냥 🐾');
    go('home');
    setTimeout(startTour, 500);
  },

  weight(f) {
    const w = round1(parseFloat(f.elements.w.value));
    if (!validWeight(w)) return showError(f, '몸무게는 20~300kg 사이 숫자로 입력해 주세요.');
    const u = me();
    const before = progressOf(u).stage;
    u.currentWeight = w;
    u.weightLog.push({ t: now(), w });
    saveDB();
    closeModal();
    render();
    const after = progressOf(u).stage;
    if (after === 0 && before !== 0) celebrate();
    else if (after < before) { confetti(30); toast(`몸이 가벼워졌다냥! '${STAGES[after].name}' 단계가 됐어요`); }
    else if (after > before) toast('조금 늘었지만 괜찮다냥. 다시 힘내자냥!');
    else toast('체중을 기록했어요.');
  },

  'weight-edit'(f) {
    const u = me(), t = Number(f.elements.t.value), d = u.weightLog.find(x => x.t === t);
    if (!d) return closeModal();
    const w = round1(parseFloat(f.elements.w.value));
    if (!validWeight(w)) return showError(f, '몸무게는 20~300kg 사이 숫자로 입력해 주세요.');
    const day = f.elements.day.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return showError(f, '날짜를 골라 주세요.');
    if (day > dayKey()) return showError(f, '앞으로 올 날짜로는 기록할 수 없어요.');
    // 날짜만 바꾸고 시각은 그대로 둬요. 같은 시각 기록이 있으면 1ms 밀어요.
    let nt = parseDay(day) + (t - parseDay(dayKey(t)));
    while (nt !== t && u.weightLog.some(x => x.t === nt)) nt++;
    d.t = nt; d.w = w;
    syncWeight(u);
    saveDB(); closeModal(); render();
    toast('체중 기록을 고쳤어요');
  },

  goal(f) {
    const u = me();
    const t = round1(parseFloat(f.elements.target.value));
    if (!validWeight(t)) return showError(f, '몸무게는 20~300kg 사이 숫자로 입력해 주세요.');
    if (t >= u.currentWeight) return showError(f, `목표는 지금 체중(${fmtKg(u.currentWeight)}kg)보다 가벼워야 해요.`);
    u.startWeight = u.currentWeight;
    u.targetWeight = t;
    saveDB();
    closeModal();
    render();
    toast('새 목표를 정했어요. 다시 달려 보자냥!');
  },
};
Object.assign(forms, accountForms); // account.js: 시작·닉네임·탈퇴
Object.assign(featureChanges, accountChanges); // account.js: 동의 바꾸기
Object.assign(forms, featureForms); // features.js 의 폼 (일기, 키)

/* ---------------------------------------------------------
   15. 이벤트 연결 · 시작
   --------------------------------------------------------- */
document.addEventListener('click', e => {
  Sound.syncBgm(); // 브라우저는 클릭이 있어야 소리를 낼 수 있어요
  const nav = e.target.closest('[data-nav]');
  // 홈 '오늘' 창 안에서 다른 화면으로 가는 버튼은 창을 닫고 가요 (features.js homeTodayModal)
  if (e.target.closest('.today-modal [data-nav], .today-modal [data-action="go-card"]')) closeModal();
  if (nav) { go(nav.dataset.nav); return; }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});
document.addEventListener('submit', e => {
  const f = e.target, fn = forms[f.dataset.form];
  if (!fn) return;
  e.preventDefault();
  // 로그인·가입처럼 기다리는 폼은 끝날 때까지 다시 누를 수 없게 해요 (두 번 가입되거나 겹쳐 저장되지 않게)
  if (f.dataset.busy) return;
  const r = fn(f);
  if (r && typeof r.then === 'function') {
    f.dataset.busy = '1';
    r.catch(err => { console.error(err); showError(f, '처리하지 못했어요. 다시 해 주세요.'); }).finally(() => { delete f.dataset.busy; });
  }
});
/* 같은 브라우저에서 트윈핏을 탭 두 개로 열었을 때: 다른 탭이 저장하면 이 탭도 새 기록을 읽어요.
   그러지 않으면 예전 기록을 든 탭이 저장하면서 다른 탭의 구매·운동 기록을 덮어써 버려요 (2026-12-12) */
window.addEventListener('storage', e => {
  if (e.key !== STORAGE_KEY && e.key !== null) return; // null: 저장소를 통째로 지웠을 때
  db = loadDB();
  if (document.getElementById('modal-root').childElementCount) closeModal();
  route();
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-filter]');
  if (el && featureFilters[el.dataset.filter]) featureFilters[el.dataset.filter](el);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (el && featureChanges[el.dataset.change]) featureChanges[el.dataset.change](el, e);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.getElementById('modal-root').childElementCount) closeModal();
  trapModalTab(e);
  // 버튼처럼 보이는 파일 선택 칸(label)은 키보드로도 열 수 있게
  const lab = e.target.closest && e.target.closest('label[role="button"]');
  if (lab && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const inp = lab.querySelector('input[type="file"]'); if (inp) inp.click(); }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const u = me();
  // 다른 날로 넘어갔으면 일퀘·광고 횟수를 새로 그려요
  if (u && u.quests.day !== dayKey()) render(); else updateLive();
});
setInterval(checkReminder, 30000);

/* 휴대폰 뒤로 가기 (QA 2026-12-12: 뒤로 가기를 누르면 앱이 바로 꺼졌어요)
   안드로이드 앱(Capacitor App 플러그인)에서만 받아요. 웹은 브라우저 뒤로 가기(주소 #기록)를 그대로 써요.
   순서: 창 닫기 → 안내 멈추기 → 화면 안쪽 칸 → 화면의 ‹ 버튼(하위 화면) → 홈 → 앱 닫기(2초 안에 한 번 더) */
let backArmedAt = 0;
function handleBack() {
  const u = me();
  if (document.getElementById('modal-root').childElementCount) { closeModal(); return; }
  if (tour.i >= 0) {
    const g = curGuide();
    if (g && g.must && !tour.replay) toast('첫 안내는 끝까지 함께해 줘요. 거의 다 왔다냥!');
    else endGuide(false);
    return;
  }
  if (u && state.view === 'friends' && state.friendTab === 'add') { state.friendTab = 'list'; render(); return; }
  if (u && state.view === 'stagerun' && u.stageRun) { toast('전투 화면의 버튼으로 쉬거나 끝내 주세요'); return; }
  const back = u && SUB_VIEWS[state.view] && document.querySelector('#view .back-btn[data-nav]');
  if (back) { go(back.dataset.nav); return; }
  if (u && SUB_VIEWS[state.view]) { go(SUB_VIEWS[state.view]); return; }
  if (u && state.view !== 'home') { go('home'); return; }
  if (u && u.isDemo) {
    confirmModal({ art: '🐾', title: '체험 계정에서 나갈까요?', text: '로그인 화면으로 돌아가요. 체험 계정 기록은 다시 들어오면 새로 채워져요.', ok: '로그인 화면으로', cancel: '계속 둘러보기', onOk: () => actions.logout() });
    return;
  }
  if (Date.now() - backArmedAt < 2000) { exitNativeApp(); return; }
  backArmedAt = Date.now();
  toast('한 번 더 누르면 앱이 닫혀요');
}
function exitNativeApp() {
  try { window.Capacitor.nativeCallback('App', 'exitApp', {}); } catch (e) { console.warn('앱을 닫지 못했어요', e); }
}
(function listenNativeBack() {
  const cap = window.Capacitor;
  if (!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform())) return;
  if (typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('App')) return; // 플러그인이 없는 예전 APK
  try { cap.addListener('App', 'backButton', handleBack); } catch (e) { console.warn('뒤로 가기를 연결하지 못했어요', e); }
})();

// 예전 체험 계정으로 로그인된 채라면, 시작할 때 새 체험 계정으로 바꿔요
if (db.session === DEMO_ID && db.users[DEMO_ID] && db.users[DEMO_ID].demoV !== DEMO_VERSION) {
  db.users[DEMO_ID] = makeDemoUser();
  saveDB();
  setTimeout(() => toast('체험 계정을 새 내용으로 바꿨어요'), 1800);
}

applyTheme(); // 다크 모드 (features.js F31)
armFullscreenRestore(); // 전체화면 모드를 켜 뒀으면 첫 터치 때 다시 켜요 (features.js F31b)
runLoader();
probeAssets();
serverBoot(); // 서버 계정 확인 (account.js). 예전 아이디 계정 정리는 바로 하고, 서버 확인이 끝나면 화면을 다시 그려요
route();
registerSW(); // PWA (features.js F26)
