/* =========================================================
   트윈핏 계정 화면 (서버 ②-1) — server.js 의 Server 를 써요
   - 시작 화면: '게스트로 시작'(태어난 해·동의·몸무게) / '구글 계정으로 로그인' / 체험 계정
   - 설정 › 계정: 닉네임 바꾸기, 친구 코드, 구글 연결(게스트), 건강·광고 알림 동의
   - 로그아웃·탈퇴(닉네임 입력 확인)
   서버 연결 도구가 없으면(단위 테스트 페이지) 예전 아이디·비밀번호 화면을 그대로 써요.
   ========================================================= */
'use strict';

const serverMode = () => typeof Server !== 'undefined' && Server.available();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// 화면에 보이는 이름: 서버 계정은 닉네임, 예전 계정은 아이디
const nameOf = u => (u ? (u.nick || u.id) : '');
const kstYear = () => Number(new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 4));
const ageFrom = (year, passed) => kstYear() - year - (passed ? 0 : 1);

/* ---------------------------------------------------------
   시작할 때 서버 계정 확인
   --------------------------------------------------------- */
// '지금 바로 전환'(2026-12-13): 예전 아이디·비밀번호 계정은 더 쓰지 않아요.
// 혹시 몰라 지우지 않고 다른 키(…legacy)로 옮겨 둬요. 화면에서는 사라져요.
function retireLegacyAccounts() {
  const old = Object.keys(db.users).filter(id => id !== DEMO_ID && !UUID_RE.test(id));
  if (!old.length) return;
  try {
    const key = STORAGE_KEY + '.legacy';
    const kept = JSON.parse(localStorage.getItem(key) || '{}');
    old.forEach(id => { kept[id] = db.users[id]; });
    localStorage.setItem(key, JSON.stringify(kept));
  } catch (e) { console.warn('예전 계정을 옮겨 두지 못했어요', e); return; } // 옮기지 못하면 지우지 않아요
  old.forEach(id => { delete db.users[id]; });
  if (db.session && !userById(db.session)) db.session = null;
  saveDB();
  setTimeout(() => toast('이제 아이디·비밀번호 대신 게스트·구글 계정으로 시작해요'), 1200);
}

function syncAccountToLocal() {
  const u = me(), a = Server.account;
  if (!u || !a || u.id !== a.user_id) return;
  u.nick = a.nickname;
  u.acct = { friendCode: a.friend_code, isGuest: a.is_guest, consents: a.consents || {} };
  saveDB();
}

async function serverBoot() {
  if (!serverMode()) return;
  retireLegacyAccounts();
  const linking = sessionStorage.getItem('twinfit.linking');
  sessionStorage.removeItem('twinfit.linking');
  await Server.boot();
  const sid = Server.userId;
  if (Server.gone) {
    toast('계정을 찾지 못해 로그아웃했어요. 게스트 계정은 7일 동안 접속하지 않으면 정리돼요.');
  } else if (Server.bootError) toast(Server.bootError);
  if (!Server.offline) {
    if (!sid) { if (db.session && db.session !== DEMO_ID) db.session = null; }
    else if (db.session !== sid) db.session = userById(sid) ? sid : null; // 이 기기에 프로필이 없으면 몸무게 칸부터
    saveDB();
  }
  syncAccountToLocal();
  if (linking && Server.account && !Server.account.is_guest) toast('구글 계정을 연결했어요 ✨ 이제 다른 기기에서도 로그인할 수 있어요');
  state.lastStage = null;
  route();
  if (typeof srvRewardsBoot === 'function') srvRewardsBoot(); // ③ 모아 둔 운동 올리기·꿈 바구니 (rewards.js)
  // 다른 탭에서 로그아웃했거나 서버에서 로그인이 끝났을 때
  Server.onSignedOut(() => {
    if (db.session && db.session !== DEMO_ID) { db.session = null; saveDB(); }
    route();
  });
}

/* ---------------------------------------------------------
   시작 화면
   --------------------------------------------------------- */
const CONSENT_TEXT = {
  terms: { name: '이용약관', must: true, sum: '트윈핏을 쓰는 규칙이에요. 재화·구매·제재·탈퇴 규칙이 들어 있어요.' },
  privacy: { name: '개인정보 처리방침', must: true, sum: '계정(닉네임·친구 코드·태어난 해)과 기록을 서비스에만 쓰고, 탈퇴하면 바로 지워요. 구매 기록은 법에 따라 5년 보관해요.' },
  health: { name: '건강 기록 저장 (선택)', must: false, sum: '체중·식단·일기를 암호화해서 서버에 저장해요. 동의하지 않아도 앱은 쓸 수 있어요.' },
  marketing: { name: '이벤트·광고 알림 (선택)', must: false, sum: '새 꿈·이벤트 소식을 알림으로 받아요. 언제든 설정에서 끌 수 있어요.' },
};

function consentRows() {
  return Object.entries(CONSENT_TEXT).map(([k, c]) => `
    <label class="consent-row"><input type="checkbox" name="c_${k}"${c.must ? ' required' : ''}>
      <span><b>${c.must ? '<i class="must">필수</i> ' : ''}${c.name}</b><span class="small muted">${c.sum}</span></span></label>`).join('');
}
function birthFields() {
  const y = kstYear();
  const years = Array.from({ length: y - 1919 }, (_, i) => y - i);
  return `<div class="field-row">
      <label class="field"><span>태어난 해</span><select name="by"><option value="">고르기</option>${years.map(v => `<option value="${v}">${v}년</option>`).join('')}</select></label>
      <label class="field bday"><span>올해 생일</span><label class="check-inline"><input type="checkbox" name="bpass"> 지났어요</label></label>
    </div>
    <p class="small muted form-note">만 14세 이상만 가입할 수 있어요. 태어난 해는 나이 확인에만 써요.</p>`;
}
function bodyFields() {
  return `<div class="field-row">
      <label class="field"><span>현재 몸무게</span><div class="input-unit"><input name="start" type="number" inputmode="decimal" step="0.1" min="20" max="300" placeholder="70"></div></label>
      <label class="field"><span>목표 몸무게</span><div class="input-unit"><input name="target" type="number" inputmode="decimal" step="0.1" min="20" max="300" placeholder="60"></div></label>
    </div>`;
}

function viewServerAuth() {
  const a = Server.account;
  const hero = viewAuthHero();
  if (!Server.booted) {
    return `<section class="auth">${hero}<div class="card auth-wait"><p class="muted">계정을 확인하고 있어요…</p></div></section>`;
  }
  // 로그인은 됐는데 처음 설정(나이·동의)이나 이 기기의 몸무게가 아직이에요 (구글로 처음 로그인했거나 새 기기)
  if (a) {
    const needSetup = !a.setup_done;
    return `<section class="auth">${hero}
      <div class="card">
        <h3 class="auth-title">${needSetup ? '처음 설정' : '이 기기에서 시작하기'}</h3>
        <p class="small muted">${esc(a.nickname)}님${a.is_guest ? '' : ' (구글 연결됨)'} · ${needSetup ? '나이 확인과 동의, 몸무게를 알려 주세요.' : '이 기기에서 쓸 몸무게를 알려 주세요. 기록 옮기기는 서버 기록 단계에서 붙여요.'}</p>
        <form data-form="server-start" novalidate>
          ${needSetup ? birthFields() + `<div class="consent-list">${consentRows()}</div>` : ''}
          ${bodyFields()}
          <p class="form-error" hidden></p>
          <button class="btn btn-primary btn-block btn-lg" type="submit">시작하기</button>
        </form>
      </div>
      <div class="auth-extra"><button class="btn btn-text" data-action="server-cancel">다른 계정으로 시작하기</button></div>
    </section>`;
  }
  if (state.authStep === 'guest') {
    return `<section class="auth">${hero}
      <div class="card">
        <h3 class="auth-title">게스트로 시작</h3>
        <p class="small muted">아이디·비밀번호 없이 바로 시작해요. 닉네임은 자동으로 정해지고 설정에서 바꿀 수 있어요.</p>
        <form data-form="server-start" novalidate>
          ${birthFields()}
          <div class="consent-list">${consentRows()}</div>
          ${bodyFields()}
          <p class="form-error" hidden></p>
          <button class="btn btn-primary btn-block btn-lg" type="submit">동의하고 시작하기</button>
        </form>
        <p class="small muted form-note">게스트 계정은 이 기기(브라우저)에만 묶여요. 기기를 바꾸거나 브라우저 데이터를 지우기 전에 설정 › 계정에서 구글을 연결해 주세요. 7일 동안 접속하지 않은 게스트 계정은 정리돼요.</p>
      </div>
      <div class="auth-extra"><button class="btn btn-text" data-action="auth-step" data-step="">‹ 처음으로</button></div>
    </section>`;
  }
  return `<section class="auth">${hero}
    <div class="card auth-start">
      <button class="btn btn-primary btn-block btn-lg" data-action="auth-step" data-step="guest">🐾 게스트로 시작하기</button>
      <button class="btn btn-secondary btn-block" data-action="google-login"><span aria-hidden="true">G</span> 구글 계정으로 로그인</button>
      <p class="small muted form-note">구글 로그인은 구글을 연결해 둔 계정을 다른 기기에서 이어 쓸 때 써요. 처음이면 게스트로 시작한 뒤 설정에서 연결해요.</p>
    </div>
    <div class="auth-extra">
      <button class="btn btn-ghost" data-action="demo">🐾 체험 계정으로 둘러보기</button>
    </div>
    ${androidAppCard()}
  </section>`;
}

/* ---------------------------------------------------------
   설정 › 계정 칸
   --------------------------------------------------------- */
function accountCard(u) {
  if (!serverMode()) return '';
  if (u.isDemo) {
    return `<section class="card account-card"><div class="card-head"><h3>계정</h3></div>
      <p class="small muted">체험 계정은 이 브라우저에서만 쓰는 둘러보기용이라 서버 계정이 없어요. 로그아웃한 뒤 게스트로 시작해 보세요.</p></section>`;
  }
  const a = Server.account, acct = u.acct || {};
  const guest = a ? a.is_guest : acct.isGuest;
  const cons = (a && a.consents) || acct.consents || {};
  const code = (a && a.friend_code) || acct.friendCode || '';
  return `<section class="card account-card">
    <div class="card-head"><h3>계정</h3><span class="small ${guest ? 'acct-guest' : 'muted'}">${guest ? '게스트' : '구글 연결됨'}</span></div>
    <div class="acct-row"><span class="muted">닉네임</span><b>${esc(nameOf(u))}</b><button class="btn btn-ghost btn-sm" data-action="nick-edit">바꾸기</button></div>
    ${code ? `<div class="acct-row"><span class="muted">친구 코드</span><b class="num">${esc(code)}</b><span></span></div>` : ''}
    ${guest ? `<p class="small backup-warn">게스트 계정은 이 브라우저에만 묶여요. 기기를 바꾸거나 브라우저 데이터를 지우면 다시 들어올 수 없어요.</p>
      <button class="btn btn-primary btn-block" data-action="google-link"><span aria-hidden="true">G</span> 구글 계정 연결하기</button>` : ''}
    ${a ? `<div class="acct-consents">
      <label class="switch-row"><span><b>건강 기록 저장</b><span class="small muted">체중·식단·일기를 암호화해 서버에 저장해요 (서버 기록 단계부터)</span></span><input type="checkbox" class="switch" data-change="consent" data-kind="health"${cons.health ? ' checked' : ''}></label>
      <label class="switch-row"><span><b>이벤트·광고 알림</b><span class="small muted">새 꿈·이벤트 소식</span></span><input type="checkbox" class="switch" data-change="consent" data-kind="marketing"${cons.marketing ? ' checked' : ''}></label>
    </div>` : `<p class="small muted">${Server.offline ? '인터넷에 연결되면 계정 정보를 불러와요.' : '계정 정보를 불러오지 못했어요.'}</p>`}
  </section>`;
}

/* ---------------------------------------------------------
   버튼 · 폼
   --------------------------------------------------------- */
async function serverLogout() {
  await Server.signOut();
  db.session = null;
  state.lastStage = null;
  state.authStep = '';
  saveDB();
  history.replaceState(null, '', location.pathname);
  route();
}

const accountActions = {
  'auth-step': el => { state.authStep = el.dataset.step || ''; render(); },
  'server-cancel': async () => { await serverLogout(); },
  'google-login': async () => {
    try {
      const acc = await Server.loginGoogle();
      if (acc) afterNativeLogin(acc); // APK: 바로 돌아와요 (웹은 구글 창으로 갔다가 serverBoot 에서 이어져요)
    } catch (e) { toast(serverErrText(e)); }
  },
  'google-link': async () => {
    try {
      sessionStorage.setItem('twinfit.linking', '1');
      const acc = await Server.linkGoogle();
      if (acc) { // APK
        sessionStorage.removeItem('twinfit.linking');
        syncAccountToLocal(); render();
        toast('구글 계정을 연결했어요 ✨ 이제 다른 기기에서도 로그인할 수 있어요');
      }
    } catch (e) { sessionStorage.removeItem('twinfit.linking'); toast(serverErrText(e)); }
  },
  'nick-edit': () => {
    const u = me();
    openModal(`
      <div class="modal-art">✏️</div>
      <h3>닉네임 바꾸기</h3>
      <form data-form="nickname" novalidate>
        <label class="field"><span>새 닉네임 (1~12자)</span><input name="nick" maxlength="12" value="${esc(nameOf(u))}" autocomplete="off"></label>
        <p class="form-error" hidden></p>
        <div class="modal-actions two">
          <button type="button" class="btn btn-ghost" data-action="close-modal">그만두기</button>
          <button class="btn btn-primary" type="submit">바꾸기</button>
        </div>
      </form>`);
  },
};

// APK 구글 로그인 뒤: 이 기기에 프로필이 있으면 바로 들어가고, 없으면 처음 설정·몸무게 칸이 떠요
function afterNativeLogin(acc) {
  db.session = userById(acc.user_id) ? acc.user_id : null;
  state.lastStage = null;
  saveDB();
  syncAccountToLocal();
  if (me()) toast(`${acc.nickname}님, 다시 만나서 반가워요!`);
  go('home');
}

const accountChanges = {
  consent: async el => {
    const kind = el.dataset.kind, on = el.checked;
    el.disabled = true;
    try {
      await Server.setConsent(kind, on);
      syncAccountToLocal();
      toast(on ? '동의했어요' : '동의를 거뒀어요');
    } catch (e) { el.checked = !on; toast(serverErrText(e)); }
    finally { el.disabled = false; }
  },
};

const accountForms = {
  async 'server-start'(f) {
    const el = f.elements, a = Server.account;
    const needSetup = !a || !a.setup_done;
    let setup = null;
    if (needSetup) {
      const by = Number(el.by.value), passed = el.bpass.checked;
      if (!by) return showError(f, '태어난 해를 골라 주세요.');
      if (ageFrom(by, passed) < 14) return showError(f, '만 14세 이상만 가입할 수 있어요. 보호자 동의 가입은 준비 중이에요.');
      if (!el.c_terms.checked || !el.c_privacy.checked) return showError(f, '필수 항목(이용약관·개인정보 처리방침)에 동의해 주세요.');
      setup = { birthYear: by, birthdayPassed: passed, health: el.c_health.checked, marketing: el.c_marketing.checked };
    }
    const start = round1(parseFloat(el.start.value));
    const target = round1(parseFloat(el.target.value));
    if (!validWeight(start) || !validWeight(target)) return showError(f, '몸무게는 20~300kg 사이 숫자로 입력해 주세요.');
    if (target >= start) return showError(f, '목표 몸무게는 현재 몸무게보다 가벼워야 해요.');
    const btn = f.querySelector('[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      if (!a) await Server.startGuest(setup);
      else if (needSetup) await Server.setup(setup);
    } catch (e) {
      if (btn) btn.disabled = false;
      // 구글로 처음 들어온 만 14세 미만 계정은 바로 지워요 (게스트는 나이 확인 뒤에 만들어서 여기까지 안 와요)
      if (e && e.hint === 'under14' && Server.account) { try { await Server.deleteAccount(Server.account.nickname); } catch (x) { /* 정리는 예약 작업이 해요 */ } route(); }
      return showError(f, serverErrText(e));
    }
    const acc = Server.account;
    const u = newUser(acc.user_id, null, start, target);
    db.users[acc.user_id] = u;
    db.session = acc.user_id;
    state.lastStage = null;
    state.authStep = '';
    syncAccountToLocal();
    saveDB();
    toast(`${acc.nickname}님, 반가워요! 오늘부터 같이 운동하자냥 🐾`);
    go('home');
    setTimeout(startTour, 500);
    if (typeof econRefresh === 'function') econRefresh(); // ④-1: 새 계정의 서버 지갑·출석·퀘스트를 받아 와요 (economy.js)
  },

  async nickname(f) {
    const n = f.elements.nick.value.trim();
    if (!n) return showError(f, '닉네임을 입력해 주세요.');
    if (n.length > 12) return showError(f, '닉네임은 12자까지예요.');
    if (typeof hasBannedWord === 'function' && hasBannedWord(n)) return showError(f, '쓸 수 없는 말이 들어 있어요.');
    try { await Server.setNickname(n); } catch (e) { return showError(f, serverErrText(e)); }
    syncAccountToLocal();
    closeModal(); render();
    toast('닉네임을 바꿨어요');
  },

  async 'delete-account'(f) {
    const u = me(), n = f.elements.nick.value.trim();
    if (n !== nameOf(u)) return showError(f, '닉네임이 맞지 않아요. 띄어쓰기까지 똑같이 입력해 주세요.');
    try { await Server.deleteAccount(n); } catch (e) { return showError(f, serverErrText(e)); }
    delete db.users[u.id];
    db.session = null;
    state.lastStage = null;
    state.authStep = '';
    saveDB();
    closeModal();
    history.replaceState(null, '', location.pathname);
    route();
    toast('계정을 삭제했어요. 그동안 고마웠다냥 🐾');
  },
};

// 서버 계정의 로그아웃·탈퇴 창 (app.js 의 logout·delete-account 가 서버 계정이면 이걸 불러요)
function serverLogoutAsk() {
  const a = Server.account, guest = a ? a.is_guest : (me().acct || {}).isGuest;
  if (!guest) { serverLogout().then(() => toast('로그아웃했어요. 또 만나요!')); return; }
  confirmModal({
    art: '⚠️', title: '게스트 계정에서 로그아웃할까요?',
    text: '게스트 계정은 로그아웃하면 <b>다시 들어올 수 없어요.</b> 계속 쓰려면 먼저 설정 › 계정에서 구글을 연결해 주세요.',
    ok: '그래도 로그아웃', okClass: 'btn-danger', cancel: '그만두기',
    onOk: () => { serverLogout().then(() => toast('로그아웃했어요.')); },
  });
}
function serverDeleteAsk() {
  const u = me();
  openModal(`
    <div class="modal-art">🗑️</div>
    <h3>계정을 삭제할까요?</h3>
    <p>계정과 기록이 서버와 이 기기에서 바로 지워져요. 되돌릴 수 없어요. 친구와 함께 남긴 기록은 '떠난 냥이'로 남고, 구매 기록은 법에 따라 5년 보관한 뒤 지워요.</p>
    <form data-form="delete-account" novalidate>
      <label class="field"><span>확인을 위해 닉네임 <b>${esc(nameOf(u))}</b> 을(를) 입력해 주세요</span><input name="nick" autocomplete="off"></label>
      <p class="form-error" hidden></p>
      <div class="modal-actions two">
        <button type="button" class="btn btn-ghost" data-action="close-modal">그만두기</button>
        <button class="btn btn-danger" type="submit">삭제하기</button>
      </div>
    </form>`);
}
