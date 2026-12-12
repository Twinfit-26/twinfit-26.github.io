/* =========================================================
   트윈핏(Twinfit) 웹 — 창밖 실제 날씨 (61번, 2026-12-13 결정)
   - 위치는 휴대폰 현재 위치만 써요. 설정 › 화면 › '창밖 실제 날씨'를 켤 때 위치를 물어요.
     허락하지 않으면 날씨 없이 계절 배경 그대로예요.
   - 위치는 약 10km(소수 첫째 자리)로만 날씨 서비스에 보내고, 저장하지 않아요. 저장하는 건 받아 온 날씨뿐이에요.
   - 날씨는 Open-Meteo(키 없음, 무료, CC BY 4.0)에서 받아요. 30분마다 새로 받아요.
   - 창밖 날씨·낮밤(노을) + 방 안 효과(비·눈, 밤 조명) + 미세먼지(창밖이 뿌옇게) + 고양이 날씨 대사.
   - 배경 스킨마다 날씨 그림 6장을 그리기로 했는데, 아직 그림이 없어서 지금은 모든 배경에 효과만 더해요.
   - 날씨 퀘스트: 그날 처음 날씨를 알면 오늘의 퀘스트 하나(돌아가며 나오는 앱 행동 퀘스트)를 바꿔요. 하루 동안 고정해요.
   날씨는 기기 설정이라 계정마다가 아니라 db.weather 에 둬요: { on, at, code, kind, isDay, sunrise, sunset, pm10, pm25, err }
   숫자는 catalog.js 의 WEATHER 에 있어요. 이 파일은 care.js 다음, app.js 앞에 불러와요.
   ========================================================= */
'use strict';

const wxRun = { busy: false };
const WX_STALE_MS = 6 * 3600000; // 6시간 넘게 못 받았으면 날씨를 보여주지 않아요 (계절 배경으로)

/** 날씨 코드(WMO) → 맑음·흐림·비·눈 */
function wxKindOf(code) {
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain';
  if (code <= 1) return 'clear';
  return 'cloudy';
}
const wxOn = () => !!(db.weather && db.weather.on);
/** 지금 보여줄 날씨 (켜져 있고, 최근에 받았을 때만) */
function weatherNow() {
  const w = db.weather;
  if (!w || !w.on || !w.at || w.kind == null || Date.now() - w.at > WX_STALE_MS) return null;
  return w;
}
const wxMinutes = s => { const m = /T(\d{2}):(\d{2})/.exec(s || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
/** 낮 · 노을 · 밤 (해 뜨고 지는 시각 기준. 해 뜰 무렵 30분도 노을 색) */
function wxTod(w, t = Date.now()) {
  const rise = wxMinutes(w.sunrise), set = wxMinutes(w.sunset);
  if (rise == null || set == null) return w.isDay ? 'day' : 'night';
  const d = new Date(t), m = d.getHours() * 60 + d.getMinutes();
  if (Math.abs(m - set) <= WEATHER.duskMin || Math.abs(m - rise) <= 30) return 'dusk';
  return m > rise && m < set ? 'day' : 'night';
}
const wxDusty = w => (w.pm10 != null && w.pm10 >= WEATHER.dust.pm10) || (w.pm25 != null && w.pm25 >= WEATHER.dust.pm25);

/* ---------------------------------------------------------
   W1. 날씨 받기
   --------------------------------------------------------- */
const wxRound = n => Math.round(n / WEATHER.roundDeg) * WEATHER.roundDeg;
function wxPosition() {
  return new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error('nogeo'));
    navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: false, maximumAge: WEATHER.refreshMin * 60000, timeout: 15000 });
  });
}
/** 날씨를 새로 받아요. force 가 아니면 refreshMin 분이 지났을 때만 */
async function fetchWeather(force = false) {
  if (!wxOn() || wxRun.busy) return;
  if (!force && db.weather.at && Date.now() - db.weather.at < WEATHER.refreshMin * 60000) return;
  if (!force && db.weather.tried && Date.now() - db.weather.tried < 5 * 60000) return; // 실패하면 5분 뒤에 다시
  wxRun.busy = true;
  db.weather.tried = Date.now();
  try {
    const pos = await wxPosition();
    const lat = wxRound(pos.coords.latitude).toFixed(1), lon = wxRound(pos.coords.longitude).toFixed(1);
    const q = `latitude=${lat}&longitude=${lon}&timezone=auto`;
    const [f, a] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?${q}&current=weather_code,is_day&daily=sunrise,sunset&forecast_days=1`).then(r => { if (!r.ok) throw new Error('http'); return r.json(); }),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm10,pm2_5`).then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const cur = f.current || {}, code = Number(cur.weather_code);
    if (!Number.isFinite(code)) throw new Error('data');
    db.weather = {
      on: true, at: Date.now(), code, kind: wxKindOf(code), isDay: cur.is_day === 1,
      sunrise: f.daily && f.daily.sunrise ? String(f.daily.sunrise[0]) : null,
      sunset: f.daily && f.daily.sunset ? String(f.daily.sunset[0]) : null,
      pm10: a && a.current && Number.isFinite(a.current.pm10) ? a.current.pm10 : null,
      pm25: a && a.current && Number.isFinite(a.current.pm2_5) ? a.current.pm2_5 : null,
    };
    saveDB();
    if (state.view === 'home' || state.view === 'settings' || state.view === 'quest') render();
  } catch (e) {
    const denied = e && e.code === 1; // 위치 허락 안 함
    db.weather = { ...db.weather, err: denied ? 'denied' : e && e.message === 'nogeo' ? 'nogeo' : 'net' };
    if (denied) db.weather.on = false;
    saveDB();
    if (force) {
      toast(denied ? '위치를 허락하지 않아서 계절 배경을 그대로 보여줘요' : db.weather.err === 'nogeo' ? '이 기기에서는 위치를 쓸 수 없어요' : '날씨를 받아오지 못했어요. 잠시 뒤에 다시 해 볼게요');
      render();
    }
  } finally { wxRun.busy = false; }
}

/* ---------------------------------------------------------
   W2. 방 · 말풍선 · 퀘스트
   --------------------------------------------------------- */
/** 냥이 방에 붙이는 class (내 방에서만) */
function weatherRoomCls() {
  const w = weatherNow();
  if (!w) return '';
  return ` wx wx-${w.kind} tod-${wxTod(w)}${wxDusty(w) ? ' wx-dust' : ''}`;
}
function weatherFxHTML() {
  const w = weatherNow();
  if (!w) return '';
  return `${w.kind === 'rain' || w.kind === 'snow' ? `<div class="wx-fx wx-fx-${w.kind}" aria-hidden="true"></div>` : ''}<span class="wx-tag" aria-hidden="true">${weatherLabel(w, true)}</span>`;
}
function weatherLabel(w = weatherNow(), short = false) {
  if (!w) return '';
  const tod = wxTod(w), k = WEATHER.kinds[w.kind];
  const parts = [`${tod === 'night' ? '🌙' : tod === 'dusk' ? '🌇' : k.emoji} ${k.name}${tod === 'night' ? ' · 밤' : tod === 'dusk' ? ' · 노을' : ''}`];
  if (wxDusty(w)) parts.push(short ? '😷' : '😷 미세먼지 나쁨');
  return parts.join(short ? ' ' : ' · ');
}
function weatherLine() {
  const w = weatherNow();
  if (!w) return null;
  const L = WEATHER.lines;
  const pool = wxDusty(w) ? L.dust : wxTod(w) === 'night' && w.kind !== 'rain' && w.kind !== 'snow' ? L.night : L[w.kind];
  return pool[hashStr(`wx|${Math.floor(Date.now() / 45000)}`) % pool.length];
}
/** 날씨 퀘스트 종류: 'in'(비·눈·미세먼지) · 'out'(맑은 낮) · null. 그날 처음 정하면 하루 동안 그대로예요 */
function weatherQuestKind(u) {
  if (!u || !u.quests) return null;
  const today = dayKey();
  if (u.quests.wx && u.quests.wx.day === today) return u.quests.wx.kind;
  const w = weatherNow();
  if (!w || dayKey(w.at) !== dayKey(Date.now())) return null; // 오늘 날씨를 아직 모르면 바꾸지 않아요
  const tod = wxTod(w);
  const kind = w.kind === 'rain' || w.kind === 'snow' || wxDusty(w) ? 'in' : w.kind === 'clear' && tod === 'day' ? 'out' : null;
  u.quests.wx = { day: today, kind };
  return kind;
}
/** 돌아가며 나오는 앱 행동 퀘스트(base) 자리에 날씨 퀘스트를 넣어요. 보상은 base 와 같아요.
    이미 base 를 받았으면 바꾸지 않아요(두 번 받지 않게). */
function weatherQuestFor(u, base) {
  if (!u || !u.quests) return base;
  if (!(u.quests.wx && u.quests.wx.day === dayKey()) && u.quests.done.includes(base.id)) u.quests.wx = { day: dayKey(), kind: null };
  const k = weatherQuestKind(u);
  return k ? { ...WEATHER.quests[k], reward: base.reward, weather: true } : base;
}

/* ---------------------------------------------------------
   W3. 설정
   --------------------------------------------------------- */
function weatherRow() {
  const on = wxOn(), w = weatherNow(), err = db.weather && db.weather.err;
  const status = !on ? (err === 'denied' ? '위치를 허락하지 않아서 꺼 뒀어요.' : '')
    : w ? `지금: ${weatherLabel(w)} · ${new Date(w.at).getHours()}시 ${String(new Date(w.at).getMinutes()).padStart(2, '0')}분에 받음`
    : err === 'net' ? '날씨를 받아오지 못했어요. 인터넷이 되면 다시 받아요.' : '날씨를 받는 중이에요…';
  return `<label class="switch-row" style="margin-top:14px"><span><b>창밖 실제 날씨</b><span class="small muted">휴대폰 현재 위치로 동네 날씨·낮밤·미세먼지를 냥이 방 창밖에 보여줘요. 위치는 약 10km 단위로만 날씨 서비스에 보내고 저장하지 않아요. 날씨에 따라 오늘의 퀘스트 하나가 바뀌어요.</span>${status ? `<span class="small wx-status">${status}</span>` : ''}</span><input type="checkbox" class="switch" data-change="weather"${on ? ' checked' : ''}></label>
    <p class="small muted wx-credit">날씨 정보: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a></p>`;
}
Object.assign(featureChanges, {
  weather: el => {
    if (el.checked) { db.weather = { on: true }; saveDB(); render(); fetchWeather(true); }
    else { db.weather = { on: false }; saveDB(); render(); }
  },
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && typeof me === 'function' && me()) fetchWeather(); });
