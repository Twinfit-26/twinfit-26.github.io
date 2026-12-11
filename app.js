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
const STORAGE_KEY = 'hellnyang.v1';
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
  { id: 'toy',  en: 'Toy',  name: '장난감 쥐',   price: 300, emoji: '🐭', slot: 'shelf',       desc: '선반 위에서 냥이의 운동을 지켜봐요' },
  { id: 'milk', en: 'Milk', name: '고양이 우유', price: 200, emoji: '🥛', slot: 'floor-right', desc: '운동 끝나고 마시는 시원한 한 잔' },
  { id: 'ball', en: 'Ball', name: '털실 공',     price: 100, emoji: '🧶', slot: 'floor-left',  desc: '굴리고 쫓고, 냥이의 첫 운동기구' },
  { id: 'gold', en: 'Gold', name: '금메달',      price: 50,  emoji: '🥇', slot: 'wall',        desc: '열심히 한 냥이에게 주는 메달' },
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
  exercise: { walk: 'assets/ex-walk', pilates: 'assets/ex-pilates', hike: 'assets/ex-hike', cycle: 'assets/ex-cycle' },
  item: { toy: 'assets/item-toy', milk: 'assets/item-milk', ball: 'assets/item-ball', gold: 'assets/item-gold' },
  // 로그인 화면 로고: 48칸 픽셀아트 1배율 원본 (web/tools/make_pixel_logo.py가 만들어요).
  // 예전 그림 로고(assets/logo.webp)로 되돌리려면 'assets/logo'로 바꾸면 돼요.
  logo: 'assets/pixel/logo-pixel-48-1x',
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
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && typeof data.users === 'object') {
        Object.values(data.users).forEach(normalizeUser);
        return data;
      }
    }
  } catch (e) { /* 저장소를 못 쓰면 새로 시작 */ }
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
}
const me = () => (db.session && db.users[db.session]) || null;

function newUser(id, pwHash, start, target) {
  const now = Date.now();
  return {
    id, pwHash, createdAt: now,
    startWeight: start, targetWeight: target, currentWeight: start,
    coins: 0, inventory: {},
    weightLog: [{ t: now, w: start }],
    workouts: [], active: null,
  };
}

function makeDemoUser() {
  const day = 86400000, now = Date.now();
  const weights = [80, 79.2, 78.6, 77.5, 76.9, 75.8, 74.9, 73.6, 72.5, 71.2];
  const u = newUser(DEMO_ID, null, 80, 60);
  u.isDemo = true;
  u.weightLog = weights.map((w, i) => ({ t: now - (weights.length - 1 - i) * 3 * day, w }));
  u.createdAt = u.weightLog[0].t;
  u.currentWeight = weights[weights.length - 1];
  u.coins = 350;
  u.inventory = { ball: 1, gold: 2 };
  u.workouts = [
    { t: now - 3 * day, type: 'walk',    sec: 2400, kcal: 144, coins: 144 },
    { t: now - 2 * day, type: 'hike',    sec: 3600, kcal: 600, coins: 600 },
    { t: now - day,     type: 'pilates', sec: 1800, kcal: 200, coins: 200 },
  ];
  return u;
}

// 브라우저 안에서만 쓰는 간단한 비밀번호 해시 (진짜 서버 보안은 아니에요)
async function hashPw(id, pw) {
  const text = `hellnyang:${id}:${pw}`;
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return 'x' + (h >>> 0).toString(16);
}

/* ---------------------------------------------------------
   3. 계산 도우미
   --------------------------------------------------------- */
const exById = id => EXERCISES.find(e => e.id === id) || EXERCISES[0];
const itemById = id => ITEMS.find(i => i.id === id);
const round1 = n => Math.round(n * 10) / 10;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const validWeight = w => Number.isFinite(w) && w >= 20 && w <= 300;
const kcalOf = (ex, sec) => (sec / 3600) * ex.kcalPerHour; // 원작 버그 수정: 초 → 시간으로 환산
const elapsed = u => (u.active ? Math.max(0, Math.floor((Date.now() - u.active.startedAt) / 1000)) : 0);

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
  const all = [...ASSETS.cat, ...Object.values(ASSETS.exercise), ...Object.values(ASSETS.item), ASSETS.logo];
  all.forEach(base => tryLoadAsset(base, 0));
}
function tryLoadAsset(base, i) {
  if (i >= ASSET_EXTS.length) return;
  const url = `${base}.${ASSET_EXTS[i]}`;
  const img = new Image();
  img.onload = () => {
    assetURL.set(base, url);
    if (hasTransparentCorner(img)) assetAlpha.add(base);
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
    const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    const modalOpen = document.getElementById('modal-root').childElementCount > 0;
    if (!typing && !modalOpen) render();
  }, 120);
}

function catArt(stage, opts) {
  const src = asset(ASSETS.cat[stage]);
  return src ? `<img src="${src}" alt="${STAGES[stage].name} 고양이">` : catSVG(stage, opts);
}
// 내 정보의 동그란 프로필: 이미지가 있으면 얼굴 쪽을 확대해서 보여줘요
function catAvatar(stage) {
  const src = asset(ASSETS.cat[stage]);
  return src ? `<img class="avatar-img" src="${src}" alt="">` : catSVG(stage, { crop: true });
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
/** 원작 아스키 고양이(A____A, ・ㅅ・, っ ｃ, U￣￣U)를 SVG로 옮긴 그림. 단계가 오를수록 배가 빵빵해져요. */
function catSVG(stage, opts = {}) {
  const C = CAT_COLORS;
  const id = 'cat' + (++svgSeq);
  const cx = 140, T = 66, B = 278;
  const W = [86, 86, 104, 126, 150, 176][stage];
  const bulge = [0, 0, 3, 7, 12, 18][stage];
  const L = cx - W / 2, R = cx + W / 2;
  const r = 36, rb = 24 + stage * 3;
  const body = `M${L + r} ${T}H${R - r}Q${R} ${T} ${R} ${T + r}C${R + bulge} ${T + r + 50} ${R + bulge} ${B - rb - 40} ${R} ${B - rb}Q${R} ${B} ${R - rb} ${B}H${L + rb}Q${L} ${B} ${L} ${B - rb}C${L - bulge} ${B - rb - 40} ${L - bulge} ${T + r + 50} ${L} ${T + r}Q${L} ${T} ${L + r} ${T}Z`;

  // 귀 (A____A)
  const ew = Math.min(1, W / 116);
  const ear = s => {
    const edge = s < 0 ? L : R;
    const P = [[6, 30], [14, -26], [50, 4]].map(([dx, dy]) => [edge - s * dx * ew, T + dy]);
    const c = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
    const I = P.map(([x, y]) => [c[0] + (x - c[0]) * 0.52, c[1] + (y - c[1]) * 0.52 + 3]);
    const pts = a => a.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts(P)}" fill="${C.body}" stroke="${C.line}" stroke-width="4" stroke-linejoin="round"/><polygon points="${pts(I)}" fill="${C.ear}"/>`;
  };

  // 꼬리
  const tail = `M${R - 8} ${B - 34}C${R + 30 + bulge} ${B - 30} ${R + 40 + bulge} ${B - 86} ${R + 16 + bulge} ${B - 108}`;

  // 얼굴 (・ㅅ・)
  const ex = 15 + stage * 2.5, ey = T + 46;
  const happy = stage === 0 || opts.happy;
  const eyes = [-1, 1].map(s => happy
    ? `<path d="M${cx + s * ex - 6} ${ey + 1}Q${cx + s * ex} ${ey - 7} ${cx + s * ex + 6} ${ey + 1}" fill="none" stroke="${C.line}" stroke-width="3.2" stroke-linecap="round"/>`
    : `<circle cx="${cx + s * ex}" cy="${ey}" r="5.6" fill="${C.line}"/><circle cx="${cx + s * ex - 1.7}" cy="${ey - 2}" r="1.8" fill="#fff"/>`).join('');
  const blush = [-1, 1].map(s => `<ellipse cx="${cx + s * (ex + 13)}" cy="${ey + 13}" rx="8" ry="5" fill="${C.blush}" opacity=".45"/>`).join('');
  const whiskers = [-1, 1].map(s => {
    const x = cx + s * (ex + 20);
    return `<path d="M${x} ${ey + 6}l${s * 20} -4M${x} ${ey + 12}l${s * 20} 2" stroke="${C.line}" stroke-width="2" stroke-linecap="round" opacity=".5"/>`;
  }).join('');
  const nose = `<path d="M${cx - 4.5} ${ey + 7}h9l-4.5 5z" fill="${C.nose}" stroke="${C.nose}" stroke-width="2" stroke-linejoin="round"/>`;
  const mouth = `<path d="M${cx - 9} ${ey + 14}q4.5 6 9 -1q4.5 7 9 1" fill="none" stroke="${C.line}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;

  // 앞발 (っ ｃ) 과 뒷발 (U￣￣U)
  const py = T + 98, px = W * 0.2 + 2;
  const paws = [-1, 1].map(s => `<ellipse cx="${cx + s * px}" cy="${py}" rx="12.5" ry="10" fill="${C.body}" stroke="${C.line}" stroke-width="3.5"/><path d="M${cx + s * px - 3} ${py + 3}v4.5M${cx + s * px + 3} ${py + 3}v4.5" stroke="${C.line}" stroke-width="2" stroke-linecap="round"/>`).join('');
  const fx = W * 0.25;
  const feet = [-1, 1].map(s => `<ellipse cx="${cx + s * fx}" cy="${B - 1}" rx="15" ry="9" fill="${C.body}" stroke="${C.line}" stroke-width="3.5"/><path d="M${cx + s * fx - 4} ${B - 5}v5M${cx + s * fx + 4} ${B - 5}v5" stroke="${C.line}" stroke-width="2" stroke-linecap="round"/>`).join('');

  // 소품
  const band = (stage === 0 || opts.band)
    ? `<rect x="${L - 30}" y="${T + 20}" width="${W + 60}" height="11" fill="#FF6B6B"/><rect x="${L - 30}" y="${T + 24.5}" width="${W + 60}" height="2" fill="#fff" opacity=".75"/>` : '';
  const star = (x, y, s) => `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="#FFC93C"/>`;
  const sparkles = stage === 0 ? star(L - 26, T + 8, 10) + star(R + 30, T + 34, 8) + star(L - 18, T + 124, 6) + star(R + 22, T + 150, 6) : '';
  const drop = (x, y) => `<path d="M${x} ${y}c5 8 7 12 7 15a7 7 0 0 1-14 0c0-3 2-7 7-15z" fill="#A8DEFF" stroke="#4AA8DA" stroke-width="1.5"/>`;
  const sweat = opts.sweat ? drop(R + 12, T + 6) + drop(L - 16, T + 34) : stage === 5 ? drop(R + 14, T + 16) : '';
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
    <path d="${tail}" fill="none" stroke="${C.line}" stroke-width="17" stroke-linecap="round"/>
    <path d="${tail}" fill="none" stroke="${C.body}" stroke-width="10" stroke-linecap="round"/>
    ${ear(-1)}${ear(1)}
    <path d="${body}" fill="${C.body}"/>
    <g clip-path="url(#${id}-clip)">
      <ellipse cx="${cx}" cy="${B - 74}" rx="${W * 0.31 + bulge * 0.6}" ry="${60 + stage * 3}" fill="${C.belly}"/>
      <path d="M${cx - 10} ${T + 6}v10M${cx} ${T + 4}v14M${cx + 10} ${T + 6}v10" stroke="${C.stripe}" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M${L - bulge - 2} ${T + 128}h${16 + bulge}M${L - bulge - 2} ${T + 144}h${11 + bulge}M${R + bulge + 2} ${T + 128}h${-16 - bulge}M${R + bulge + 2} ${T + 144}h${-11 - bulge}" stroke="${C.stripe}" stroke-width="4.5" stroke-linecap="round"/>
      ${band}
    </g>
    <path d="${body}" fill="none" stroke="${C.line}" stroke-width="4" stroke-linejoin="round"/>
    ${eyes}${blush}${whiskers}${nose}${mouth}
    ${dumbbell}${paws}${feet}
    ${sparkles}${sweat}
  </svg>`;
}

const ICON = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/></svg>',
  exercise: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>',
  store: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.3 12H6.3L5 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg>',
  me: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.4-3.7 4.3-5.4 7.5-5.4s6.1 1.7 7.5 5.4"/></svg>',
};
const coinIcon = () => '<span class="coin-icon" aria-hidden="true">냥</span>';
const coinBadge = n => `<span class="coin-badge" aria-label="보유 코인 ${fmtInt(n)}개">${coinIcon()}<span class="num">${fmtInt(n)}</span></span>`;

/* ---------------------------------------------------------
   6. 화면 전환
   --------------------------------------------------------- */
const state = { view: 'auth', prevView: null, authTab: 'login', lastStage: null };
let tickTimer = null;
const VIEWS = ['home', 'exercise', 'store', 'me'];

function route() {
  const hash = location.hash.replace('#', '');
  state.view = me() ? (VIEWS.includes(hash) ? hash : 'home') : 'auth';
  render();
}
function go(view) {
  if (location.hash === '#' + view) route();
  else location.hash = view;
}
window.addEventListener('hashchange', route);

function render() {
  clearInterval(tickTimer);
  tickTimer = null;
  const u = me();
  if (!u) state.view = 'auth';
  const el = document.getElementById('view');
  el.innerHTML = !u ? viewAuth()
    : state.view === 'exercise' ? viewExercise(u)
    : state.view === 'store' ? viewStore(u)
    : state.view === 'me' ? viewMe(u)
    : viewHome(u);
  el.classList.toggle('no-tabbar', !u);
  if (state.prevView !== state.view) {
    el.style.animation = 'none'; void el.offsetHeight; el.style.animation = '';
    window.scrollTo(0, 0);
    state.prevView = state.view;
  }
  renderTabbar(u);
  afterRender(u);
}

function renderTabbar(u) {
  const bar = document.getElementById('tabbar');
  if (!u) { bar.hidden = true; return; }
  bar.hidden = false;
  const tabs = [['home', '홈'], ['exercise', '운동'], ['store', '스토어'], ['me', '내 정보']];
  bar.innerHTML = tabs.map(([v, label]) => {
    const on = state.view === v;
    const live = v === 'exercise' && u.active ? '<i class="dot-live" aria-label="운동 중"></i>' : '';
    return `<button class="tab${on ? ' on' : ''}" data-nav="${v}"${on ? ' aria-current="page"' : ''}>${ICON[v]}<span>${label}</span>${live}</button>`;
  }).join('');
}

function afterRender(u) {
  if (!u) return;
  if (u.active && (state.view === 'home' || state.view === 'exercise')) {
    tickTimer = setInterval(updateLive, 250);
  }
  if (state.view === 'me') drawChart(u);
}

function updateLive() {
  const u = me();
  if (!u || !u.active) return;
  const ex = exById(u.active.type);
  const sec = elapsed(u);
  const kcal = kcalOf(ex, Math.min(sec, MAX_WORKOUT_SEC));
  document.querySelectorAll('[data-live="clock"]').forEach(n => { n.textContent = fmtClock(sec); });
  const k = document.querySelector('[data-live="kcal"]');
  if (k) k.textContent = kcal.toFixed(1);
  const c = document.querySelector('[data-live="coins"]');
  if (c) c.textContent = fmtInt(kcal);
}

/* ---------------------------------------------------------
   7. 화면: 로그인 / 회원가입
   --------------------------------------------------------- */
function viewAuth() {
  const isLogin = state.authTab === 'login';
  const hero = asset(ASSETS.logo)
    ? `<img class="pixel" src="${asset(ASSETS.logo)}" alt="트윈핏 로고">`
    : catSVG(0, { dumbbell: true, label: '덤벨을 든 헬냥이' });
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
    <div class="auth-hero">
      <div class="hero-cat${asset(ASSETS.logo) ? ' is-pixel' : ''}">${hero}</div>
      <h1 class="brand"><span class="star" aria-hidden="true">✦</span>트윈핏<span class="star" aria-hidden="true">✦</span></h1>
      <p class="brand-en" lang="en">Twinfit</p>
      <p class="tagline">나를 닮아 가는 운동 친구</p>
    </div>
    <div class="card">
      <div class="seg" role="tablist">
        <button type="button" role="tab" aria-selected="${isLogin}" class="${isLogin ? 'on' : ''}" data-action="auth-tab" data-tab="login">로그인</button>
        <button type="button" role="tab" aria-selected="${!isLogin}" class="${!isLogin ? 'on' : ''}" data-action="auth-tab" data-tab="register">회원가입</button>
      </div>
      ${isLogin ? loginForm : registerForm}
    </div>
    <div class="auth-extra">
      <button class="btn btn-ghost" data-action="demo">🐾 체험 계정으로 둘러보기</button>    </div>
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
  const owned = ITEMS.filter(it => (u.inventory[it.id] || 0) > 0);
  const roomLabel = `냥이 방: ${st.name} 고양이${owned.length ? ', ' + owned.map(i => i.name).join(', ') : ''}`;

  return `
  <header class="topbar">
    <div><p class="hello">안녕하세요, <b>${esc(u.id)}</b>님</p><h2 class="stage-name">${st.name}</h2></div>
    ${coinBadge(u.coins)}
  </header>
  ${u.active ? activeBanner(u) : ''}
  <section class="card room-card">
    <div class="bubble">${st.msg}</div>
    <div class="room" role="img" aria-label="${esc(roomLabel)}">
      <div class="window"></div>
      <div class="shelf"></div>
      ${owned.map(it => `<div class="room-item slot-${it.slot}${blendCls(ASSETS.item[it.id])}" title="${it.name}">${itemArt(it)}${u.inventory[it.id] > 1 ? `<span class="count">×${u.inventory[it.id]}</span>` : ''}</div>`).join('')}
      <div class="cat-slot${pop ? ' pop' : ''}${blendCls(ASSETS.cat[p.stage])}">${catArt(p.stage)}</div>
    </div>
    ${owned.length ? '' : '<p class="room-empty">스토어에서 물건을 사면 냥이 방에 놓여요</p>'}
  </section>
  <section class="card">
    <div class="progress-head"><span>다이어트 진행률</span><b class="num">${p.achieved.toFixed(1)}%</b></div>
    <div class="bar" role="progressbar" aria-label="다이어트 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.achieved.toFixed(1)}">
      <div class="bar-fill" style="width:${p.achieved}%"></div>
      ${[10, 40, 70, 90].map(m => `<i class="bar-mark" style="left:${m}%"></i>`).join('')}
    </div>
    <div class="bar-labels"><span style="left:0">시작</span><span style="left:100%">목표</span></div>
    <div class="stat-row">
      <div class="stat"><span>시작</span><b class="num">${fmtKg(u.startWeight)}<small>kg</small></b></div>
      <div class="stat hl"><span>현재</span><b class="num">${fmtKg(u.currentWeight)}<small>kg</small></b></div>
      <div class="stat"><span>목표</span><b class="num">${fmtKg(u.targetWeight)}<small>kg</small></b></div>
    </div>
    <p class="left-kg">${p.stage === 0 ? '🎉 목표 체중을 달성했어요!' : `목표까지 <b class="num">${fmtKg(p.leftKg)}kg</b> 남았어요`}</p>
    ${p.gained ? '<p class="small muted" style="text-align:center;margin:6px 0 0">시작 체중보다 조금 늘었어요. 천천히 다시 해 보자냥</p>' : ''}
  </section>
  <div class="action-row">
    <button class="btn btn-primary btn-lg" data-nav="exercise">🏃 운동하러 가기</button>
    <button class="btn btn-secondary btn-lg" data-action="log-weight">⚖️ 체중 기록</button>
  </div>`;
}

function activeBanner(u) {
  const ex = exById(u.active.type);
  return `<button class="active-banner" data-nav="exercise">
    <span><i class="pulse" aria-hidden="true"></i>${ex.name} 중 · <span class="num" data-live="clock">${fmtClock(elapsed(u))}</span></span>
    <span>이어서 보기 ›</span>
  </button>`;
}

/* ---------------------------------------------------------
   9. 화면: 운동
   --------------------------------------------------------- */
function viewExercise(u) {
  if (u.active) return viewTimer(u);
  return `
  <header class="page-head">
    <div><h2>운동하기</h2><p>운동한 칼로리만큼 코인을 받아요 · 1kcal = 1코인</p></div>
    ${coinBadge(u.coins)}
  </header>
  <div class="ex-grid">
    ${EXERCISES.map(ex => `
      <button class="card ex-card" data-action="start-ex" data-ex="${ex.id}">
        <span class="ex-icon tone-${ex.id}${asset(ASSETS.exercise[ex.id]) ? ' has-art' : ''}">${exArt(ex)}</span>
        <span class="ex-name">${ex.name}</span>
        <span class="ex-kcal">시간당 ${ex.kcalPerHour}kcal</span>
        <span class="ex-coin">10분 ≈ ${Math.floor(ex.kcalPerHour / 6)}코인</span>
      </button>`).join('')}
  </div>
  <section class="card">
    <div class="card-head"><h3>최근 운동</h3></div>
    ${workoutList(u.workouts.slice(-5).reverse())}
  </section>`;
}

function viewTimer(u) {
  const ex = exById(u.active.type);
  const sec = elapsed(u);
  const kcal = kcalOf(ex, Math.min(sec, MAX_WORKOUT_SEC));
  const exImg = asset(ASSETS.exercise[ex.id]);
  const runner = exImg
    ? `<img src="${exImg}" alt="${ex.name} 중인 고양이">`
    : `<i class="speed"></i><i class="speed"></i><i class="speed"></i>${catSVG(progressOf(u).stage, { sweat: true, label: `${ex.name} 중인 고양이` })}`;
  return `
  <section class="timer-screen">
    <p class="timer-label tone-${ex.id}">${ex.emoji} ${ex.name} 중</p>
    <div class="runner">${runner}</div>
    <div class="clock" data-live="clock" role="timer" aria-label="운동 시간">${fmtClock(sec)}</div>
    <div class="timer-stats">
      <div class="stat"><span>소모 칼로리</span><b class="num"><span data-live="kcal">${kcal.toFixed(1)}</span><small> kcal</small></b></div>
      <div class="stat hl"><span>받을 코인</span><b class="num" data-live="coins">${fmtInt(kcal)}</b></div>
    </div>
    <button class="btn btn-primary btn-lg btn-block" data-action="stop-ex">운동 끝내기</button>
    <button class="btn btn-text" data-action="cancel-ex">기록하지 않고 취소</button>
    <p class="timer-note">다른 탭으로 가거나 창을 닫아도 시간은 계속 흘러가요. 한 번에 최대 3시간까지 인정돼요.</p>
  </section>`;
}

function workoutList(list) {
  if (!list.length) return '<p class="empty">아직 운동 기록이 없어요. 첫 운동을 시작해 볼까요?</p>';
  return `<ul class="list">${list.map(w => {
    const ex = exById(w.type);
    return `<li>
      <span class="li-icon tone-${ex.id}" aria-hidden="true">${exArt(ex)}</span>
      <span class="li-main"><span class="li-title">${ex.name}</span><span class="li-sub">${fmtDateTime(w.t)} · ${fmtDuration(w.sec)} · ${fmtInt(w.kcal)}kcal</span></span>
      <span class="li-right">+${fmtInt(w.coins)}</span>
    </li>`;
  }).join('')}</ul>`;
}

/* ---------------------------------------------------------
   10. 화면: 스토어
   --------------------------------------------------------- */
function viewStore(u) {
  return `
  <header class="page-head">
    <div><h2>냥냥 스토어</h2><p>산 물건은 홈 화면 냥이 방에 놓여요</p></div>
    ${coinBadge(u.coins)}
  </header>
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
  </div>
  <p class="store-tip">코인은 운동으로 모을 수 있어요 · 1kcal = 1코인</p>`;
}

/* ---------------------------------------------------------
   11. 화면: 내 정보
   --------------------------------------------------------- */
function viewMe(u) {
  const p = progressOf(u);
  const totalSec = u.workouts.reduce((s, w) => s + w.sec, 0);
  const totalKcal = u.workouts.reduce((s, w) => s + w.kcal, 0);
  const lost = u.startWeight - u.currentWeight;
  const days = Math.floor((Date.now() - u.createdAt) / 86400000) + 1;
  return `
  <header class="page-head"><h2>내 정보</h2></header>
  <section class="card profile">
    <div class="avatar">${catAvatar(p.stage)}</div>
    <div>
      <div class="p-name">${esc(u.id)}${u.isDemo ? ' <span class="small muted">(체험 계정)</span>' : ''}</div>
      <div class="p-sub">${fmtDateLong(u.createdAt)} 시작 · ${days}일째</div>
      <span class="stage-chip">${STAGES[p.stage].name} · ${p.achieved.toFixed(1)}%</span>
    </div>
  </section>
  <div class="stat-grid">
    <div class="tile"><span>현재 체중</span><b class="num">${fmtKg(u.currentWeight)}<small>kg</small></b></div>
    <div class="tile"><span>목표 체중</span><b class="num">${fmtKg(u.targetWeight)}<small>kg</small></b></div>
    <div class="tile"><span>${lost >= 0 ? '감량한 체중' : '늘어난 체중'}</span><b class="num">${fmtKg(Math.abs(lost))}<small>kg</small></b></div>
    <div class="tile"><span>보유 코인</span><b class="num">${fmtInt(u.coins)}<small>코인</small></b></div>
    <div class="tile"><span>총 운동 시간</span><b>${totalSec ? fmtDuration(totalSec) : '0분'}</b></div>
    <div class="tile"><span>총 소모 칼로리</span><b class="num">${fmtInt(totalKcal)}<small>kcal</small></b></div>
  </div>
  <section class="card">
    <div class="card-head"><h3>체중 변화</h3><button class="btn btn-secondary btn-sm" data-action="log-weight">+ 기록</button></div>
    <div class="chart-wrap" data-chart></div>
    ${weightTable(u)}
  </section>
  <section class="card">
    <div class="card-head"><h3>운동 기록</h3><span class="small muted">${u.workouts.length}회</span></div>
    ${workoutList(u.workouts.slice(-10).reverse())}
  </section>
  <section class="card">
    <div class="card-head"><h3>보관함</h3></div>
    <div class="inv-grid">
      ${ITEMS.map(it => {
        const n = u.inventory[it.id] || 0;
        return `<div class="inv${n ? '' : ' none'}"><div class="inv-art">${itemArt(it)}</div><div class="inv-name">${it.name}</div><div class="inv-count">${n}개</div></div>`;
      }).join('')}
    </div>
  </section>
  <button class="btn btn-ghost btn-block" data-action="set-goal" style="margin-bottom:10px">🎯 목표 다시 정하기</button>
  <div class="bottom-actions">
    <button class="btn btn-ghost" data-action="logout">로그아웃</button>
    <button class="btn btn-danger" data-action="delete-account">계정 삭제</button>
  </div>`;
}

function weightTable(u) {
  const rows = u.weightLog.slice().reverse();
  return `<details class="table-toggle"><summary>표로 보기 (${rows.length}개)</summary>
    <table class="data-table"><thead><tr><th>날짜</th><th>체중</th></tr></thead>
    <tbody>${rows.map(d => `<tr><td>${fmtDateTime(d.t)}</td><td>${fmtKg(d.w)}kg</td></tr>`).join('')}</tbody></table>
  </details>`;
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
  const Wd = Math.max(260, wrap.clientWidth), Ht = 220;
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
  resizeTimer = setTimeout(() => { const u = me(); if (u && state.view === 'me') drawChart(u); }, 150);
});

/* ---------------------------------------------------------
   12. 모달 · 토스트 · 축하 효과
   --------------------------------------------------------- */
let modalOk = null, lastFocus = null;
function openModal(html) {
  const root = document.getElementById('modal-root');
  if (!root.childElementCount) lastFocus = document.activeElement;
  root.innerHTML = `<div class="modal-backdrop" data-action="backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const target = root.querySelector('input') || root.querySelector('.btn-primary') || root.querySelector('button');
  if (target) { target.focus(); if (target.select) target.select(); }
}
function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
  modalOk = null;
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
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
function toast(msg) {
  const root = document.getElementById('toast-root');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  root.appendChild(t);
  setTimeout(() => t.remove(), 2800);
}
function confetti(n = 36) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
  document.querySelectorAll('.coin-badge').forEach(b => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); });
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
    if (!db.users[DEMO_ID]) db.users[DEMO_ID] = makeDemoUser();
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

  'start-ex': el => {
    const u = me();
    if (!u || u.active) return;
    u.active = { type: el.dataset.ex, startedAt: Date.now() };
    saveDB();
    render();
  },

  'stop-ex': () => {
    const u = me();
    if (!u || !u.active) return;
    const ex = exById(u.active.type);
    const raw = elapsed(u);
    const sec = Math.min(raw, MAX_WORKOUT_SEC);
    const kcal = kcalOf(ex, sec);
    const coins = Math.floor(kcal);
    u.active = null;
    if (sec > 0) u.workouts.push({ t: Date.now(), type: ex.id, sec, kcal: round1(kcal), coins });
    u.coins += coins;
    saveDB();
    render();
    bumpCoin();
    if (coins > 0) confetti(40);
    openModal(`
      <div class="modal-cat${asset(ASSETS.exercise[ex.id]) ? ' wide' : ''}">${asset(ASSETS.exercise[ex.id])
        ? `<img src="${asset(ASSETS.exercise[ex.id])}" alt="${eulReul(ex.name)} 마친 고양이">`
        : catSVG(progressOf(u).stage, { happy: true, label: '운동을 마친 고양이' })}</div>
      <h3>${coins > 0 ? '수고했다냥!' : '너무 짧았다냥'}</h3>
      <p>${ex.name} ${fmtDuration(sec)} 완료${coins > 0 ? '' : '<br>1kcal 이상 태우면 코인을 받을 수 있어요.'}</p>
      <div class="result-grid">
        <div class="stat"><span>운동 시간</span><b class="num">${fmtClock(sec)}</b></div>
        <div class="stat"><span>소모 칼로리</span><b class="num">${kcal.toFixed(1)}</b></div>
        <div class="stat hl"><span>받은 코인</span><b class="num">+${fmtInt(coins)}</b></div>
      </div>
      <p class="small">지방으로 치면 약 ${Math.round((kcal / KCAL_PER_KG) * 1000)}g을 태운 셈이에요 (7,700kcal ≈ 1kg).${raw > MAX_WORKOUT_SEC ? '<br>3시간이 넘어서 3시간까지만 인정했어요.' : ''}</p>
      <div class="modal-actions two">
        <button class="btn btn-ghost" data-action="close-modal">확인</button>
        <button class="btn btn-primary" data-action="modal-nav" data-to="store">스토어 가기</button>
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
        toast(`${eulReul(it.name)} 샀어요! 냥이 방에 놓아 뒀어요 🐾`);
      },
    });
  },

  logout: () => {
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
};

/* ---------------------------------------------------------
   14. 폼 처리
   --------------------------------------------------------- */
const forms = {
  async login(f) {
    const id = f.elements.uid.value.trim();
    const pw = f.elements.pw.value;
    if (!id || !pw) return showError(f, '아이디와 비밀번호를 입력해 주세요.');
    const u = db.users[id];
    if (!u || u.isDemo || u.pwHash !== await hashPw(id, pw)) return showError(f, '아이디 또는 비밀번호가 맞지 않아요.');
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
    if (!/^[A-Za-z0-9_가-힣]{2,20}$/.test(id)) return showError(f, '아이디는 영문·숫자·한글·_ 로 2~20자예요.');
    if (id.toLowerCase() === DEMO_ID || db.users[id]) return showError(f, '이미 사용 중인 아이디예요.');
    if (pw.length < 4) return showError(f, '비밀번호는 4자 이상으로 정해 주세요.');
    if (pw !== el.pw2.value) return showError(f, '비밀번호 확인이 일치하지 않아요.');
    if (!validWeight(start) || !validWeight(target)) return showError(f, '몸무게는 20~300kg 사이 숫자로 입력해 주세요.');
    if (target >= start) return showError(f, '목표 몸무게는 현재 몸무게보다 가벼워야 해요.');
    db.users[id] = newUser(id, await hashPw(id, pw), start, target);
    db.session = id;
    state.lastStage = null;
    saveDB();
    toast('가입을 축하해요! 오늘부터 같이 운동하자냥 🐾');
    go('home');
  },

  weight(f) {
    const w = round1(parseFloat(f.elements.w.value));
    if (!validWeight(w)) return showError(f, '몸무게는 20~300kg 사이 숫자로 입력해 주세요.');
    const u = me();
    const before = progressOf(u).stage;
    u.currentWeight = w;
    u.weightLog.push({ t: Date.now(), w });
    saveDB();
    closeModal();
    render();
    const after = progressOf(u).stage;
    if (after === 0 && before !== 0) celebrate();
    else if (after < before) { confetti(30); toast(`몸이 가벼워졌다냥! '${STAGES[after].name}' 단계가 됐어요`); }
    else if (after > before) toast('조금 늘었지만 괜찮다냥. 다시 힘내자냥!');
    else toast('체중을 기록했어요.');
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

/* ---------------------------------------------------------
   15. 이벤트 연결 · 시작
   --------------------------------------------------------- */
document.addEventListener('click', e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { go(nav.dataset.nav); return; }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});
document.addEventListener('submit', e => {
  const fn = forms[e.target.dataset.form];
  if (!fn) return;
  e.preventDefault();
  fn(e.target);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.getElementById('modal-root').childElementCount) closeModal();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateLive(); });

probeAssets();
route();
