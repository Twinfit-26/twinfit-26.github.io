/* =========================================================
   트윈핏(Twinfit) 웹 — 휴식일 (55번, 2026-12-12 결정)
   출석은 앱을 열고 도장을 찍는 것이라 운동과 상관없어요. 휴식일은 운동 쪽 기록과 압박을 덜어 줘요.
   - 휴식일에는 연속 출석(앱을 안 열어도)·연속 운동이 끊기지 않아요. 누적 출석은 늘지 않아요.
   - 레이드 '운동 안 한 멤버'로 세지 않고, 친구가 깨울 수 없어요. 고양이는 하루 종일 낮잠을 자요.
   - 주 2일. 요일 고정이 기본이고, 이번 주만 다른 날로 옮길 수 있어요.
     고정 요일 바꾸기 + 이번 주 옮기기를 합쳐 2주(14일)에 1번. 옮기기는 전날까지(내일 이후 날로만).
     고정 요일을 바꾸면 다음 주부터 적용돼요. 처음 정할 때만 이번 주 내일부터 바로 적용되고, 횟수에 안 세요.
   - 휴식일에 운동을 시작하면 '휴식일을 취소하고 평소처럼 할까요?'를 물어요.
     취소하면 그날은 평소 날이 되고, 휴식일 하나를 돌려받아 이번 주 다른 날(내일 이후)에 다시 놓을 수 있어요. 변경으로 안 세요.
     오늘 휴식 퀘스트 보상을 이미 받았으면 취소할 수 없어요(휴식 퀘스트와 평소 일퀘를 둘 다 받지 않게).
   - 휴식일 일퀘는 가벼운 휴식 퀘스트(구름담요 합계 25개)로 바뀌어요.
   숫자는 catalog.js 의 REST 에 있어요. 이 파일은 raids.js 다음, app.js 앞에 불러와요.
   ========================================================= */
'use strict';

const WEEKDAY_KO = '일월화수목금토'; // Date.getDay() 순서 (0 = 일요일)
const wdName = wd => WEEKDAY_KO[wd];
const wdOf = k => new Date(parseDay(k)).getDay();
const wdList = wds => [...wds].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(wdName).join('·'); // 월요일부터 보여줘요

/* ---------------------------------------------------------
   T1. 기본값
   --------------------------------------------------------- */
function normalizeRest(u) {
  u.rest = Object.assign({
    plan: [],          // 고정 요일 기록 [{ from: 주(월요일), wd: [요일...] }] — from 주부터 적용
    weeks: {},         // 한 주를 손댄 기록 { 주: { days: [날짜], spare: 돌려받은 개수 } } (없으면 plan 으로 계산)
    lastChange: null,  // 마지막으로 바꾼 날 (2주 1번 제한, 처음 정한 것과 돌려받은 휴식일 놓기는 안 세요)
    asked: {},         // 휴식일에 운동할 때 고른 것 { 날짜: 'keep' | 'cancel' }
    stretch: [],       // 휴식 퀘스트 '스트레칭'을 했다고 누른 날
    prompted: false,   // 첫 안내 끝에서 휴식일 고르기를 보여줬는지
  }, u.rest || {});
  if (u.attend) u.attend.rested = u.attend.rested || []; // 앱을 안 열었지만 휴식일이라 연속 출석이 이어진 날
}
/** 오래된 기록 정리 (8주 넘은 것). 날짜를 쓰니 저장소를 읽는 중(normalize)이 아니라 syncDay 에서 불러요 */
function pruneRest(u) {
  if (!u.rest) return;
  const cut = addDays(dayKey(), -56);
  Object.keys(u.rest.asked).forEach(k => { if (k < cut) delete u.rest.asked[k]; });
  u.rest.stretch = u.rest.stretch.filter(k => k >= cut);
}

/* ---------------------------------------------------------
   T2. 어느 날이 휴식일인지
   --------------------------------------------------------- */
function restPlanAt(u, wk) {
  let wd = [];
  u.rest.plan.forEach(p => { if (p.from <= wk) wd = p.wd; });
  return wd;
}
const weekDays = wk => [0, 1, 2, 3, 4, 5, 6].map(i => addDays(wk, i));
const weekOfDay = k => weekKey(parseDay(k));
function restWeek(u, wk) {
  const w = u.rest.weeks[wk];
  if (w) return w;
  const wd = restPlanAt(u, wk);
  return { days: weekDays(wk).filter(k => wd.includes(wdOf(k))), spare: 0 };
}
function editWeek(u, wk) { // 이번 주를 손대기 전에 계산값을 저장해요
  if (!u.rest.weeks[wk]) { const w = restWeek(u, wk); u.rest.weeks[wk] = { days: [...w.days], spare: w.spare }; }
  return u.rest.weeks[wk];
}
function isRestDay(u, k) { return !!(u && u.rest) && restWeek(u, weekOfDay(k)).days.includes(k); }
const restToday = u => isRestDay(u, dayKey());

/* ---------------------------------------------------------
   T3. 정하기 · 바꾸기 · 옮기기 · 취소 (문제가 있으면 안내 문장, 되면 null)
   --------------------------------------------------------- */
function restNextChange(u) { // 다음에 바꿀 수 있는 날 (지금 되면 null)
  if (!u.rest.lastChange) return null;
  const next = addDays(u.rest.lastChange, REST.changeGapDays);
  return next > dayKey() ? next : null;
}
function setRestWeekdays(u, wd) {
  wd = [...new Set(wd.map(Number))].filter(n => n >= 0 && n <= 6);
  if (wd.length > REST.perWeek) return `휴식일은 일주일에 ${REST.perWeek}일까지 정할 수 있어요.`;
  const today = dayKey(), wk = weekKey(), next = addDays(wk, 7);
  if (!u.rest.plan.length) { // 처음: 이번 주 내일부터 바로, 횟수에 안 세요
    if (!wd.length) return '쉬는 요일을 골라 주세요.';
    u.rest.plan = [{ from: wk, wd }];
    u.rest.weeks[wk] = { days: weekDays(wk).filter(k => k > today && wd.includes(wdOf(k))), spare: 0 };
    return null;
  }
  if (JSON.stringify([...wd].sort()) === JSON.stringify([...restPlanAt(u, next)].sort())) return '지금과 같은 요일이에요.';
  const wait = restNextChange(u);
  if (wait) return `휴식일은 2주에 한 번만 바꿀 수 있어요. ${fmtMD(wait)}부터 다시 바꿀 수 있어요.`;
  editWeek(u, wk); // 이번 주는 그대로 두고
  u.rest.plan = u.rest.plan.filter(p => p.from < next).concat({ from: next, wd }); // 다음 주부터 새 요일
  u.rest.lastChange = today;
  return null;
}
function moveRestDay(u, from, to) {
  const today = dayKey(), wk = weekKey(), w = restWeek(u, wk);
  if (!w.days.includes(from)) return '이번 주 휴식일이 아니에요.';
  if (from <= today) return '오늘이나 지난 휴식일은 옮길 수 없어요.';
  if (to <= today || weekOfDay(to) !== wk) return '휴식일은 전날까지, 이번 주 내일 이후 날로만 옮길 수 있어요.';
  if (w.days.includes(to)) return '이미 휴식일이에요.';
  const wait = restNextChange(u);
  if (wait) return `휴식일은 2주에 한 번만 바꿀 수 있어요. ${fmtMD(wait)}부터 다시 바꿀 수 있어요.`;
  const e = editWeek(u, wk);
  e.days = e.days.filter(k => k !== from).concat(to).sort();
  u.rest.lastChange = today;
  return null;
}
function placeSpareRest(u, to) { // 돌려받은 휴식일 놓기 (변경으로 안 세요)
  const today = dayKey(), wk = weekKey(), w = restWeek(u, wk);
  if (!w.spare) return '돌려받은 휴식일이 없어요.';
  if (to <= today || weekOfDay(to) !== wk) return '휴식일은 전날까지, 이번 주 내일 이후 날로만 정할 수 있어요.';
  if (w.days.includes(to)) return '이미 휴식일이에요.';
  const e = editWeek(u, wk);
  e.days = e.days.concat(to).sort();
  e.spare--;
  return null;
}
const restQuestClaimed = u => u.quests.day === dayKey() && u.quests.done.some(id => id.startsWith('r-'));
function cancelRestToday(u) {
  const today = dayKey();
  if (!restToday(u)) return '오늘은 휴식일이 아니에요.';
  if (restQuestClaimed(u)) return '오늘 휴식 퀘스트 보상을 이미 받아서 휴식일을 취소할 수 없어요.';
  const e = editWeek(u, weekKey());
  e.days = e.days.filter(k => k !== today);
  e.spare++;
  u.rest.asked[today] = 'cancel';
  return null;
}
const restSpareUsable = u => restWeek(u, weekKey()).spare > 0 && weekDays(weekKey()).some(k => k > dayKey() && !isRestDay(u, k));

/* ---------------------------------------------------------
   T4. 다른 기능에 주는 값
   --------------------------------------------------------- */
/** 연속 운동처럼 날짜가 이어진 가장 긴 길이. 휴식일은 끊지 않지만 세지도 않아요 */
function longestRunRest(u, days) {
  const list = [...new Set(days)].sort();
  let best = 0, run = 0, prev = null;
  list.forEach(d => {
    let linked = !!prev;
    if (prev) for (let k = addDays(prev, 1); k < d; k = addDays(k, 1)) if (!isRestDay(u, k)) { linked = false; break; }
    run = linked ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  });
  return best;
}
/** 휴식일 일퀘 (평소 일퀘 대신) */
function restQuests() {
  const idx = Math.abs(daysBetween('2026-01-01', dayKey())) % REST.rotate.length;
  return [...REST.quests, REST.rotate[idx]];
}
const restStretched = u => u.rest.stretch.includes(dayKey());
const restLine = () => REST.lines[hashStr('rest|' + dayKey()) % REST.lines.length];

/* 봇 친구의 휴식일: 봇마다 정해진 두 요일 중, 그날 운동을 안 했으면 낮잠 중이에요 (봇의 운동량은 바꾸지 않아요) */
function botRestWd(bot) {
  const h = hashStr('rest:' + bot.id), a = h % 7;
  return [a, (a + 2 + ((h >>> 4) % 4)) % 7];
}
function botRestDay(bot, k) { return botRestWd(bot).includes(wdOf(k)) && !botDay(bot, k).active; }

/* ---------------------------------------------------------
   T5. 휴식일에 운동을 시작할 때 물어보기
   --------------------------------------------------------- */
let restPending = null;
/** 오늘이 휴식일이고 아직 안 물어봤으면 물어보고 true. 아니면 false (그냥 시작해요) */
function restGate(proceed) {
  const u = me(), today = dayKey();
  if (!u || !restToday(u) || u.rest.asked[today]) return false;
  restPending = proceed;
  const locked = restQuestClaimed(u);
  openModal(`<div class="modal-art">💤</div>
    <h3>오늘은 휴식일이에요</h3>
    <p>${locked ? '오늘 휴식 퀘스트 보상을 이미 받아서 휴식일은 취소할 수 없어요. 운동은 평소처럼 기록돼요.'
      : '휴식일을 취소하고 평소처럼 할까요?<br><span class="small muted">취소하면 평소 일퀘가 나오고, 휴식일 하나를 돌려받아 이번 주 다른 날(내일 이후)에 다시 정할 수 있어요.</span>'}</p>
    <div class="modal-actions rest-gate">
      ${locked ? '' : '<button class="btn btn-primary btn-block" data-action="rest-cancel-go">휴식일 취소하고 평소처럼</button>'}
      <button class="btn ${locked ? 'btn-primary' : 'btn-secondary'} btn-block" data-action="rest-keep-go">휴식일은 그대로 두고 운동</button>
      <button class="btn btn-ghost btn-block" data-action="close-modal">그만두기</button>
    </div>`);
  return true;
}
function runRestPending() {
  const fn = restPending;
  restPending = null;
  closeModal();
  if (fn) fn();
}

/* ---------------------------------------------------------
   T6. 화면 조각
   --------------------------------------------------------- */
function restPickerHTML(sel, action) {
  return `<div class="rest-wd" role="group" aria-label="쉬는 요일 고르기 (최대 ${REST.perWeek}일)">${[1, 2, 3, 4, 5, 6, 0].map(wd => {
    const on = sel.includes(wd);
    return `<button type="button" class="rest-chip${on ? ' on' : ''}" data-action="${action}" data-wd="${wd}" aria-pressed="${on}">${wdName(wd)}</button>`;
  }).join('')}</div>`;
}
/* 첫 안내 끝: 쉬는 요일 고르기 (건너뛸 수 있어요) */
function openRestIntro(fresh = true) {
  const u = me();
  if (!u || u.rest.plan.length) return;
  u.rest.prompted = true;
  saveDB();
  if (fresh || !state.restPick) state.restPick = []; // 처음 열 때는 아무것도 안 고른 채로
  openModal(`<div class="modal-art">💤</div>
    <h3>쉬는 요일을 골라 주세요</h3>
    <p class="small">일주일에 <b>${REST.perWeek}일</b>까지 휴식일을 정할 수 있어요. 휴식일에는 운동을 안 해도 연속 기록이 끊기지 않고, 헬냥이도 낮잠을 자요.</p>
    ${restPickerHTML(state.restPick, 'rest-intro-pick')}
    <p class="small muted">나중에 설정에서 바꿀 수 있어요. (바꾸기는 2주에 한 번)</p>
    <div class="modal-actions two">
      <button class="btn btn-ghost" data-action="rest-intro-skip">나중에 할게요</button>
      <button class="btn btn-primary" data-action="rest-intro-save"${state.restPick.length ? '' : ' disabled'}>정하기</button>
    </div>`);
}
/* 설정의 휴식일 카드 */
function restCard(u) {
  const today = dayKey(), wk = weekKey(), next = addDays(wk, 7);
  const cur = restPlanAt(u, wk), nxt = restPlanAt(u, next);
  const w = restWeek(u, wk), wait = restNextChange(u);
  if (state.restPick === undefined || state.restPickFor !== u.id) { state.restPick = [...nxt]; state.restPickFor = u.id; }
  const sel = state.restPick;
  const same = JSON.stringify([...sel].sort()) === JSON.stringify([...nxt].sort());
  const days = weekDays(wk).map(k => {
    const rest = w.days.includes(k), past = k < today, isToday = k === today;
    const cancelled = u.rest.asked[k] === 'cancel';
    return `<li class="rest-day${rest ? ' on' : ''}${past ? ' past' : ''}${isToday ? ' today' : ''}">
      <span class="rd-name">${wdName(wdOf(k))}<small>${fmtMD(k).replace('월 ', '/').replace('일', '')}</small></span>
      <span class="rd-mark" aria-label="${rest ? '휴식일' : cancelled ? '휴식일 취소함' : '운동하는 날'}">${rest ? '💤' : cancelled ? '↩️' : ''}</span>
      ${rest && k > today ? `<button class="btn btn-ghost btn-sm" data-action="rest-move-pick" data-from="${k}"${wait ? ' disabled' : ''}>옮기기</button>` : ''}
    </li>`;
  }).join('');
  const planText = !u.rest.plan.length ? '아직 정하지 않았어요'
    : JSON.stringify(cur) === JSON.stringify(nxt) ? (cur.length ? `매주 ${wdList(cur)}` : '휴식일 없음')
    : `이번 주 ${cur.length ? wdList(cur) : '없음'} → 다음 주부터 ${nxt.length ? wdList(nxt) : '없음'}`;
  return `<section class="card rest-card">
    <div class="card-head"><h3>💤 휴식일</h3><span class="small muted">일주일에 ${REST.perWeek}일까지</span></div>
    <p class="small muted" style="margin:-4px 0 10px">휴식일에는 운동·출석을 안 해도 연속 기록이 끊기지 않고, 레이드 회복과 친구 깨우기에서 빠져요. 일퀘는 가벼운 휴식 퀘스트로 바뀌어요.</p>
    <p class="small"><b>고정 요일</b> · ${planText}</p>
    ${restPickerHTML(sel, 'rest-pick')}
    <button class="btn btn-secondary btn-block btn-sm" data-action="rest-save"${(same && u.rest.plan.length) || (!u.rest.plan.length && !sel.length) || (u.rest.plan.length && wait) ? ' disabled' : ''}>${u.rest.plan.length ? '고정 요일 바꾸기 (다음 주부터)' : '휴식일 정하기'}</button>
    <h4 class="rest-sub">이번 주</h4>
    <ul class="rest-week">${days}</ul>
    ${restSpareUsable(u) ? `<button class="btn btn-primary btn-block btn-sm" data-action="rest-spare-pick">돌려받은 휴식일 ${w.spare}개 놓기</button>` : ''}
    <p class="small muted rest-rule">${wait ? `⏳ 휴식일은 2주에 한 번만 바꿀 수 있어요. <b>${fmtMD(wait)}</b>부터 다시 바꿀 수 있어요.` : '고정 요일 바꾸기와 이번 주 옮기기를 합쳐 2주에 한 번 할 수 있어요.'} 옮기기는 전날까지만 돼요.</p>
  </section>`;
}
function openRestDayPick(mode, from) {
  const u = me(), today = dayKey();
  const targets = weekDays(weekKey()).filter(k => k > today && !isRestDay(u, k));
  if (!targets.length) { toast('이번 주에 휴식일로 정할 수 있는 날이 남지 않았어요'); return; }
  openModal(`<h3>${mode === 'spare' ? '돌려받은 휴식일을 어느 날에 둘까요?' : `${fmtMD(from)} 휴식일을 어느 날로 옮길까요?`}</h3>
    <p class="small muted">${mode === 'spare' ? '돌려받은 휴식일은 2주 1번 변경으로 세지 않아요.' : '옮기면 2주 동안 휴식일을 다시 바꿀 수 없어요. 이번 주에만 적용돼요.'}</p>
    <div class="opt-list">${targets.map(k => `<button class="opt" data-action="${mode === 'spare' ? 'rest-spare-to' : 'rest-move-to'}" data-from="${from || ''}" data-to="${k}"><b>${fmtMD(k)} (${wdName(wdOf(k))})</b></button>`).join('')}</div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">그만두기</button></div>`);
}

/* ---------------------------------------------------------
   T7. 버튼 동작
   --------------------------------------------------------- */
function toggleRestPick(el) {
  const wd = Number(el.dataset.wd), sel = state.restPick || (state.restPick = []);
  const i = sel.indexOf(wd);
  if (i >= 0) sel.splice(i, 1);
  else if (sel.length >= REST.perWeek) { toast(`휴식일은 일주일에 ${REST.perWeek}일까지예요`); return false; }
  else sel.push(wd);
  return true;
}
function restDone(err, msg) {
  if (err) { toast(err); return false; }
  state.restPick = undefined; // 설정 카드의 고르기 칸을 저장된 요일로 다시 맞춰요
  saveDB(); closeModal(); render(); toast(msg);
  return true;
}
Object.assign(featureActions, {
  'rest-pick': el => { if (toggleRestPick(el)) render(); },
  'rest-save': () => {
    const u = me(), first = !u.rest.plan.length, sel = [...(state.restPick || [])];
    if (!first && !sel.length) {
      confirmModal({ art: '💤', title: '휴식일을 끌까요?', text: '다음 주부터 휴식일이 없어져요. 끄는 것도 2주 1번 변경으로 세요.', ok: '끄기', cancel: '그만두기',
        onOk: () => restDone(setRestWeekdays(u, []), '다음 주부터 휴식일이 없어요') });
      return;
    }
    if (first) { restDone(setRestWeekdays(u, sel), `매주 ${wdList(sel)}요일이 휴식일이에요 💤`); return; }
    confirmModal({ art: '💤', title: `고정 요일을 ${wdList(sel)}로 바꿀까요?`, text: '다음 주부터 적용되고, 바꾸면 2주 동안 휴식일을 다시 바꿀 수 없어요.', ok: '바꾸기', cancel: '그만두기',
      onOk: () => restDone(setRestWeekdays(u, sel), `다음 주부터 ${wdList(sel)}요일이 휴식일이에요`) });
  },
  'rest-move-pick': el => openRestDayPick('move', el.dataset.from),
  'rest-move-to': el => restDone(moveRestDay(me(), el.dataset.from, el.dataset.to), `이번 주 휴식일을 ${fmtMD(el.dataset.to)}로 옮겼어요`),
  'rest-spare-pick': () => openRestDayPick('spare'),
  'rest-spare-to': el => restDone(placeSpareRest(me(), el.dataset.to), `${fmtMD(el.dataset.to)}을(를) 휴식일로 정했어요 💤`),
  'rest-intro-pick': el => { if (toggleRestPick(el)) openRestIntro(false); },
  'rest-intro-save': () => {
    const u = me(), sel = [...(state.restPick || [])];
    restDone(setRestWeekdays(u, sel), `매주 ${wdList(sel)}요일이 휴식일이에요 💤`);
  },
  'rest-intro-skip': () => { state.restPick = undefined; closeModal(); toast('휴식일은 설정에서 언제든 정할 수 있어요'); },
  'rest-keep-go': () => { const u = me(); u.rest.asked[dayKey()] = 'keep'; saveDB(); runRestPending(); },
  'rest-cancel-go': () => {
    const err = cancelRestToday(me());
    if (err) { toast(err); return; }
    saveDB();
    toast('휴식일을 취소했어요. 이번 주 다른 날에 다시 정할 수 있어요');
    runRestPending();
  },
  'rest-stretch': () => {
    const u = me();
    if (!restToday(u) || restStretched(u)) return;
    u.rest.stretch.push(dayKey());
    saveDB(); render(); toast('스트레칭 완료! 퀘스트 보상을 받을 수 있어요 🧘');
  },
});
