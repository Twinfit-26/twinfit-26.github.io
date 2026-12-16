/* =========================================================
   UI 숨김 (2026-12-16, 포켓캠프처럼)
   - 플레이어가 조작할 땐 UI가 보이고, 그 조작으로 고양이가 동작하면(쓰다듬기·사료·간식·놀아주기) UI를 숨겨요.
   - 동작이 끝나면(3D는 반응 동작이 끝날 때, 2D는 정해진 시간 뒤) 저절로 다시 보여요.
     화면을 누르거나 하단 가운데 ↑ 버튼(.ui-peek)을 눌러도, 화면을 옮기거나 창(모달)이 열려도 바로 보여요.
   - 세 세션 이름 약속(UI_숨김_약속.md): body 클래스 ui-hiding → ui-hidden, ui-showing (UI_FX_MS),
     숨길 요소 .ui-chrome, 이벤트 ui:hide / ui:show (detail.reason). 연출은 ui-fx.css가 이 이름에 걸어요.
   - 부르는 곳: care.js careReact() → uiHide('cat') · app.js sync3d() → uiHold(c.react(...))
   ========================================================= */
const UI_FX_MS = 350;
const UI_HIDE_MS = 2400;         // 2D 반응(careFx 1.6초) + 여유. 3D는 uiHold로 동작이 끝날 때까지 늘려요
const UI_HOLD_MAX = 8000;        // 3D 동작이 안 끝나도 이만큼 지나면 다시 보여요
const UI_CHROME_SEL = '#tabbar, .appbar, .hud-row, .room-quick, .room-claim, .care-card'; // .hud-row: 홈 전체화면 이름표·운동 중 알약 (2026-12-16)
const uiHideSt = { hidden: false, since: 0, fxTimer: 0, showTimer: 0, holdId: 0 };

function uiFire(name, reason) { document.dispatchEvent(new CustomEvent(name, { detail: { reason } })); }
/** 숨길 요소에 .ui-chrome 을 붙여요(화면을 다시 그릴 때마다). 숨은 동안 새로 그려진 것도 가려요 */
function uiMarkChrome() {
  document.querySelectorAll(UI_CHROME_SEL).forEach(el => {
    el.classList.add('ui-chrome');
    if (uiHideSt.hidden) uiInert(el, true);
  });
}
/* 접근성: 숨긴 요소는 inert + aria-hidden. 우리가 붙인 것만(data-ui-inert) 다시 떼요 */
function uiInert(el, on) {
  if (on) {
    if (el.dataset.uiInert) return;
    el.dataset.uiInert = el.getAttribute('aria-hidden') === 'true' ? 'had' : '1';
    el.inert = true; el.setAttribute('aria-hidden', 'true');
  } else if (el.dataset.uiInert) {
    if (el.dataset.uiInert !== 'had') el.removeAttribute('aria-hidden');
    el.inert = false; delete el.dataset.uiInert;
  }
}
function uiClearTimers() {
  clearTimeout(uiHideSt.fxTimer); clearTimeout(uiHideSt.showTimer);
  uiHideSt.fxTimer = uiHideSt.showTimer = 0; uiHideSt.holdId++;
}
/** UI 숨기기. 이미 숨어 있으면 다시 숨기지 않고 다시 보이는 시간만 늘려요. ms 뒤 저절로 보여요(0이면 그대로 둬요) */
function uiHide(reason = 'cat', ms = UI_HIDE_MS) {
  if (typeof tour !== 'undefined' && tour.i >= 0) return;               // 안내서가 도는 중엔 가리킬 버튼이 숨으면 안 돼요
  if (document.querySelector('#modal-root .modal')) return;
  const b = document.body;
  if (!uiHideSt.hidden) {
    uiClearTimers();
    uiHideSt.hidden = true; uiHideSt.since = Date.now();
    b.classList.remove('ui-showing');
    b.classList.add('ui-hiding');
    uiMarkChrome();
    uiHideSt.fxTimer = setTimeout(() => { b.classList.remove('ui-hiding'); b.classList.add('ui-hidden'); uiHideSt.fxTimer = 0; }, UI_FX_MS);
    uiFire('ui:hide', reason);
  }
  clearTimeout(uiHideSt.showTimer);
  uiHideSt.showTimer = ms > 0 ? setTimeout(() => uiShow(), ms) : 0;
}
/** 숨긴 동안 이 동작(Promise)이 끝날 때까지 기다렸다가 보여요(3D 반응 동작). 너무 짧게 끝나도 잠깐은 숨겨 둬요 */
function uiHold(p) {
  if (!uiHideSt.hidden || !p || typeof p.then !== 'function') return;
  const my = ++uiHideSt.holdId;
  clearTimeout(uiHideSt.showTimer);
  uiHideSt.showTimer = setTimeout(() => uiShow(), UI_HOLD_MAX);
  const done = () => {
    if (my !== uiHideSt.holdId || !uiHideSt.hidden) return;
    clearTimeout(uiHideSt.showTimer);
    const left = Math.max(400, 1600 - (Date.now() - uiHideSt.since));
    uiHideSt.showTimer = setTimeout(() => uiShow(), left);
  };
  p.then(done, done);
}
/** UI 다시 보이기. instant 면 나타나는 연출 없이 바로(화면 이동·모달) */
function uiShow(instant = false) {
  if (!uiHideSt.hidden) return;
  uiClearTimers();
  uiHideSt.hidden = false;
  const b = document.body;
  b.classList.remove('ui-hiding', 'ui-hidden');
  document.querySelectorAll('.ui-chrome').forEach(el => uiInert(el, false));
  if (!instant) {
    b.classList.add('ui-showing');
    uiHideSt.fxTimer = setTimeout(() => { b.classList.remove('ui-showing'); uiHideSt.fxTimer = 0; }, UI_FX_MS);
  } else b.classList.remove('ui-showing');
  uiFire('ui:show', instant ? 'instant' : 'show');
}

/* ↑ 다시 보이기 버튼: #view 밖(body)에 하나만 둬요. 화면을 다시 그려도 지워지지 않게. ui-hidden 일 때만 CSS로 보여요 */
function uiPeekMount() {
  if (document.querySelector('.ui-peek')) return;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'ui-peek';
  btn.dataset.action = 'ui-show';
  btn.setAttribute('aria-label', '메뉴 보이기');
  btn.innerHTML = '<span aria-hidden="true">↑</span>';
  document.body.appendChild(btn);
}
function uiHideInit() {
  uiPeekMount();
  uiMarkChrome();
  const mo = new MutationObserver(() => uiMarkChrome());
  ['view', 'tabbar'].forEach(id => { const el = document.getElementById(id); if (el) mo.observe(el, { childList: true, subtree: true }); });
  // 창(모달)이 열리면 바로 보여요
  const root = document.getElementById('modal-root');
  if (root) new MutationObserver(() => { if (root.childElementCount) uiShow(true); }).observe(root, { childList: true });
  // 숨은 동안 화면을 누르면: 먼저 UI만 보이고, 그 누름은 아래로 넘기지 않아요(↑ 버튼은 원래 동작으로)
  document.addEventListener('click', e => {
    if (!uiHideSt.hidden) return;
    if (e.target.closest && e.target.closest('#modal-root')) return;
    uiShow();
    if (!(e.target.closest && e.target.closest('.ui-peek'))) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  // 키보드로 움직여도 보여요(숨은 메뉴에 갇히지 않게)
  document.addEventListener('keydown', e => {
    if (uiHideSt.hidden && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) uiShow();
  }, true);
  window.addEventListener('hashchange', () => uiShow(true));
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', uiHideInit);
else uiHideInit();

Object.assign(featureActions, { 'ui-show': () => uiShow() });
