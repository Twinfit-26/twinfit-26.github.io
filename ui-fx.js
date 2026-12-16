/* =========================================================
   UI 숨김·보임 연출 도우미 (ui-fx) — 2026-12-16
   - ui:hide / ui:show 이벤트만 들어요(숨김 로직은 ui-hide.js). 모양은 ui-fx.css.
   - 하는 일 두 가지
     1) 연출 줄이기 여부(PFX.reduced(): 기기 움직임 줄이기 또는 설정 '연출 줄이기')를
        body.ui-fx-less 로 알려 줘요 → CSS가 페이드만 해요.
     2) 숨을 때 방(.room)이 고양이 쪽으로 다가가도록 확대 원점(--uifx-ox/oy)을 고양이 위치로 넣어요.
   ========================================================= */
(function () {
  'use strict';

  function fxLess() {
    try { return typeof PFX !== 'undefined' && PFX.reduced ? !!PFX.reduced() : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  /** 방 안 고양이 가운데를 방 기준 %로 (3D면 cat3d.catRect, 2D면 도트 고양이 요소) */
  function catOrigin(room) {
    const c3 = window.cat3d;
    if (room.classList.contains('is3d') && c3 && c3.state === 'ready') {
      const r = c3.catRect && c3.catRect();
      if (r) return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    }
    const cat = room.querySelector('[data-pcat], .room-cat');
    if (!cat) return null;
    const R = room.getBoundingClientRect(), C = cat.getBoundingClientRect();
    if (!R.width || !R.height || !C.width) return null;
    return { x: (C.left + C.width / 2 - R.left) / R.width * 100, y: (C.top + C.height / 2 - R.top) / R.height * 100 };
  }

  function aimRoom() {
    document.querySelectorAll('.room[data-room]').forEach(room => {
      const o = catOrigin(room);
      if (!o) { room.style.removeProperty('--uifx-ox'); room.style.removeProperty('--uifx-oy'); return; }
      const clamp = v => Math.max(10, Math.min(90, Math.round(v)));   // 가장자리에 붙으면 한쪽만 밀려 보여서
      room.style.setProperty('--uifx-ox', clamp(o.x) + '%');
      room.style.setProperty('--uifx-oy', clamp(o.y) + '%');
    });
  }

  document.addEventListener('ui:hide', () => {
    document.body.classList.toggle('ui-fx-less', fxLess());
    aimRoom();
  });
  document.addEventListener('ui:show', () => {
    document.body.classList.toggle('ui-fx-less', fxLess());
  });
})();
