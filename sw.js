/* =========================================================
   트윈핏(Twinfit) 서비스 워커 — PWA
   - 오프라인에서도 앱이 열리게 화면 파일과 이미지를 저장해 둬요.
   - 화면 파일(HTML·CSS·JS)은 '인터넷 먼저': 연결돼 있으면 항상 새 파일을 받고, 끊겼을 때만 저장본을 써요.
   - 이미지·글꼴은 '저장본 먼저': 바로 보여주고, 뒤에서 새 파일로 바꿔 둬요.
   - 운동 알림: 설치한 앱(크롬)에서는 앱이 닫혀 있어도 브라우저가 정한 때에 한 번씩 깨워 줘서
     알림을 보낼 수 있어요(periodic background sync). 시각은 브라우저가 정해서 정확하지 않아요.
   파일 목록이나 캐시 방식을 바꾸면 CACHE 이름의 숫자를 올려 주세요.
   ========================================================= */
'use strict';

const CACHE = 'twinfit-v33';
const META = 'twinfit-meta';          // 알림 설정을 앱과 주고받는 곳 (앱의 localStorage는 여기서 못 읽어요)
const REMINDER_URL = './__reminder.json';
const SHELL = [
  './', './index.html', './style.css', './lib/supabase.js', './server.js', './catalog.js', './features.js', './stage.js', './rivals.js', './raids.js', './rest.js', './guide.js', './care.js', './weather.js', './decor.js', './account.js', './rewards.js', './economy.js', './app.js', './manifest.webmanifest',
  './assets/logo.webp', './assets/icon-192.png', './assets/icon-512.png',
  ...[0, 1, 2, 3, 4, 5].map(n => `./assets/cat-${n}.webp`),
  ...['walk', 'pilates', 'hike', 'cycle'].map(n => `./assets/ex-${n}.webp`),
  ...['walk', 'pilates', 'hike', 'cycle'].map(n => `./assets/ex-${n}-sheet.webp`),
  ...['toy', 'milk', 'ball', 'gold', 'plant', 'frame'].map(n => `./assets/item-${n}.webp`),
  // 3D 최소판 (2026-12-13): 생활 규칙·3D 그리기(홈 방 cat3d, 로딩창·시작화면 intro3d)·three 묶음·고양이 모델. 모델 주소의 ?v=는 cat3d.js MODEL_VER와 같게 맞춰요
  // 도트(2026-12-16): 고양이 시트·방·이모지·연출. 이모지 낱장 그림은 처음 볼 때 받아 저장해요
  './pixel-cat.css', './pixel-cat.js', './pixel-room.css', './pixel-emoji.css', './pixel-emoji-map.js', './pixel-emoji.js', './pixel-fx.css', './pixel-fx.js',
  ...[0, 1, 2, 3, 4, 5].map(n => `./assets/pixel/cat/cat-${n}.png`), './assets/pixel/fx/particles.png', './assets/pixel/fx/pixel-font.png',
  ...['dream-bg', 'dream-cloud', 'dream-door', 'door-light-normal', 'door-light-rare', 'door-light-epic', 'door-light-legend',
    'card-back', 'card-flip', 'card-frame-normal', 'card-frame-rare', 'card-frame-epic', 'card-frame-legend',
    'legend-paw', 'legend-band', 'dream-bg-limited', 'dream-door-limited', 'cloud-blanket', 'light-pillar', 'stamp-paw', 'star-stamp', 'loader-bar', 'dissolve-0', 'dissolve-1', 'dissolve-2', 'dissolve-3'].map(n => `./assets/pixel/fx/${n}.png`),
  // UI 개편(2026-12-16): UI 숨김·연출, 홈 전체화면 냥이 방(기본 방의 세로로 긴 도트 배경. 다른 배경은 처음 볼 때 받아 저장)
  './ui-hide.css', './ui-hide.js', './ui-fx.css', './ui-fx.js', './home-full.css', './assets/pixel/room/bg-room-tall.png',
  './catlife.js', './cat3d.js', './intro3d.js', './lib/three-lite.js', './assets/3d/cat.glb?v=1', './assets/3d/cat-basic.webp?v=1',
  // 3D 방 치장(71번): assets/3d/decor/<이름>.glb(?v=cat3d.js DECOR_VER)는 여기 안 넣어요. 방에 놓은 것만 처음 볼 때 받아 저장해요(저장본 먼저)
];

self.addEventListener('install', e => {
  // 파일 하나가 없어도 설치가 멈추지 않게 하나씩 저장해요
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== META).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const isShell = url => url.origin === self.location.origin && /(\.html|\.css|\.js|\.webmanifest|\/)$/.test(url.pathname);

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!/^https?:$/.test(url.protocol) || url.pathname.endsWith('/__reminder.json')) return;
  if (url.hostname.endsWith('open-meteo.com')) return; // 날씨(61번)는 늘 새로 받아요. 저장해 두지 않아요
  if (url.hostname.endsWith('.supabase.co')) return;  // 서버(②-1~): 로그인·계정 응답은 저장하지 않아요

  if (req.mode === 'navigate' || isShell(url)) {
    // 인터넷 먼저. 브라우저 HTTP 캐시가 옛 파일을 주지 않게 매번 서버에 확인해요(no-cache)
    // 저장할 때는 ?v=… 를 뗀 주소로 저장해요. 배포할 때마다 ?v= 가 바뀌어서, 그대로 저장하면 예전 파일이 계속 쌓였어요.
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok && res.type === 'basic' && !res.redirected) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(url.origin + url.pathname, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
    return;
  }
  // 저장본 먼저 (이미지·글꼴)
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => hit || Response.error());
    return hit || net;
  }));
});

/* ---------- 운동 알림 ---------- */
function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
async function readReminder() {
  const hit = await (await caches.open(META)).match(REMINDER_URL);
  return hit ? hit.json() : null;
}
async function writeReminder(r) {
  await (await caches.open(META)).put(REMINDER_URL, new Response(JSON.stringify(r), { headers: { 'Content-Type': 'application/json' } }));
}
async function maybeRemind() {
  const r = await readReminder();
  if (!r || !r.notify) return;
  const d = new Date(), today = dayKey(d);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (hm < r.notifyAt || r.exercisedDay === today || r.notifiedDay === today) return;
  r.notifiedDay = today;
  await writeReminder(r);
  await self.registration.showNotification('트윈핏', {
    body: '운동할 시간이다냥! 헬냥이가 기다리고 있어요 🐾',
    icon: './assets/icon-192.png', badge: './assets/icon-192.png', tag: 'twinfit-reminder',
  });
}
self.addEventListener('periodicsync', e => { if (e.tag === 'twinfit-reminder') e.waitUntil(maybeRemind()); });
self.addEventListener('message', e => {
  // 같은 사이트의 창에서 온, 모양이 맞는 알림 설정만 저장해요
  if (!e.source || !e.data || e.data.type !== 'reminder') return;
  const r = e.data.reminder;
  if (!r || typeof r !== 'object' || typeof r.notifyAt !== 'string' || !/^\d{2}:\d{2}$/.test(r.notifyAt)) return;
  const day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  e.waitUntil(writeReminder({ notify: !!r.notify, notifyAt: r.notifyAt, exercisedDay: day(r.exercisedDay), notifiedDay: day(r.notifiedDay) }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => 'focus' in c);
    return open ? open.focus() : self.clients.openWindow('./#exercise');
  }));
});
