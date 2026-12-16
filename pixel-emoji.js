/* =========================================================
   이모지 → 입체 도트 그림 (2026-12-16)
   - 화면 글자 속 이모지(🐾 💤 🎁 …)를 assets/pixel/emoji/sheet.png 칸 그림(<i class="pxe">)으로 바꿔 끼워요.
     그림·칸 번호는 web/tools/pixel_emoji.py 가 만들어요(pixel-emoji-map.js · pixel-emoji.css 자동 생성).
   - render()가 #view를 다시 그릴 때마다 MutationObserver가 새로 들어온 글자만 봐요. 기능 파일은 고치지 않아요.
   - 원래 이모지 글자는 <i> 안에 화면 읽기용으로 남겨요(.pxe-t, 눈에는 안 보임) → textContent·복사·접근성 그대로.
   - 건드리지 않는 곳: 입력칸·선택 목록·SVG·캔버스(3D 말판)·contenteditable·.no-pxe 안, 지도에 없는 이모지,
     ZWJ로 이어진 이모지(👨‍👩 등)·피부색 붙은 이모지.
   ========================================================= */
'use strict';
(function () {
  if (typeof PXE === 'undefined' || typeof MutationObserver === 'undefined' || !document.body) return;
  const RE = /\p{Extended_Pictographic}️?/gu;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'OPTGROUP', 'SELECT', 'TITLE', 'NOSCRIPT', 'CANVAS']);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const pos = i => `${(i % PXE.cols) * 100 / (PXE.cols - 1)}% ${Math.floor(i / PXE.cols) * 100 / (PXE.rows - 1)}%`;

  function allowed(el) {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (SKIP.has(e.tagName) || e.namespaceURI === SVG_NS || e.isContentEditable) return false;
      if (e.classList.contains('pxe') || e.classList.contains('no-pxe')) return false;
    }
    return true;
  }
  function swapText(t) {
    const s = t.nodeValue;
    let m, last = 0, frag = null;
    RE.lastIndex = 0;
    while ((m = RE.exec(s))) {
      const ch = m[0].replace('️', '');
      const i = PXE.map[ch];
      const after = s.codePointAt(m.index + m[0].length);
      if (i == null || s[m.index - 1] === '‍' || after === 0x200D || (after >= 0x1F3FB && after <= 0x1F3FF)) continue;
      if (!frag) frag = document.createDocumentFragment();
      if (m.index > last) frag.append(s.slice(last, m.index));
      const el = document.createElement('i');
      el.className = 'pxe';
      el.style.backgroundPosition = pos(i);
      const tx = document.createElement('span');
      tx.className = 'pxe-t';
      tx.textContent = m[0];
      el.append(tx);
      frag.append(el);
      last = m.index + m[0].length;
    }
    if (!frag) return;
    if (last < s.length) frag.append(s.slice(last));
    t.replaceWith(frag);
  }
  const hasEmoji = s => { RE.lastIndex = 0; return !!s && RE.test(s); };
  function scan(root) {
    if (root.nodeType === 3) {
      if (root.parentElement && hasEmoji(root.nodeValue) && allowed(root.parentElement)) swapText(root);
      return;
    }
    if (root.nodeType !== 1 || !hasEmoji(root.textContent) || !allowed(root)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) if (hasEmoji(n.nodeValue)) list.push(n);
    list.forEach(n => { if (n.parentElement && allowed(n.parentElement)) swapText(n); });
  }
  new MutationObserver(recs => {
    recs.forEach(r => {
      if (r.type === 'characterData') scan(r.target);
      else r.addedNodes.forEach(n => { if (n.isConnected) scan(n); });
    });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  scan(document.body);
})();
