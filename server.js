/* =========================================================
   트윈핏 서버 연결 (Supabase) — docs/서버_기획.md 15절 ②-1 계정 뼈대
   - 게스트(익명)로 바로 시작 → 설정에서 구글 연결 (웹). APK 구글 로그인은 ②-3(안드로이드 구글 로그인)에서
   - 앱에는 프로젝트 주소와 공개 키(publishable)만 넣어요. 비밀 키는 앱·레포에 없어요.
   - 지금 서버가 맡는 것: 계정·닉네임·친구 코드·동의·나이·탈퇴, ③ 운동 보상(코인·경험치 계산·꿈 바구니),
     ④-1 지갑(코인·구름담요·꿈조각·보호권·사료)·가챠·교환소·상점·출석·퀘스트·레벨 보상(economy.js).
     산책·스테이지·탑·광고·월정액 하루치(④-2)와 체중·식단 내용 같은 나머지 기록은 아직 이 기기 저장소
   ========================================================= */
'use strict';

const SERVER_CONF = {
  url: 'https://wtgnnaotaqdkwlrzvejm.supabase.co',          // 개발용 twinfit-dev (서울). 운영용은 사용자가 지시할 때 바꿔요
  key: 'sb_publishable_h92lOn0R9zG97nwhlQPzvg_RKO6mppD',     // 공개 키 (RLS가 지켜요)
  docVersion: 'draft-2026-12-13',                            // 약관·개인정보 문서 판 (출시 전 전문가 검토 후 바꿔요)
  // 구글 웹 OAuth 클라이언트 ID (공개 값). APK는 이 ID로 휴대폰 구글 로그인을 해요(안드로이드 클라이언트는 Google Cloud에 패키지 이름·SHA-1만 등록)
  googleWebClientId: '406968042352-vka9jcndbo158brfukdd2nk93k3gcmqe.apps.googleusercontent.com',
};

/* ---------------------------------------------------------
   APK: 휴대폰 구글 로그인 (@capgo/capacitor-social-login, 안드로이드 Credential Manager)
   구글은 앱 안 웹 화면(WebView)의 구글 로그인을 막아서, APK에서는 휴대폰의 구글 계정 선택 창으로 ID 토큰을 받아
   Supabase signInWithIdToken / linkIdentity 로 넘겨요. 번들러가 없어서 플러그인은 Capacitor.nativePromise 로 불러요.
   --------------------------------------------------------- */
const nativeGoogleReady = () => {
  const cap = window.Capacitor;
  return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()
    && typeof cap.isPluginAvailable === 'function' && cap.isPluginAvailable('SocialLogin'));
};
let nativeGoogleInit = null;
async function nativeGoogleIdToken() {
  const cap = window.Capacitor;
  if (!nativeGoogleInit) {
    nativeGoogleInit = cap.nativePromise('SocialLogin', 'initialize', {
      google: { webClientId: SERVER_CONF.googleWebClientId, mode: 'online', skipAuthOnlyAuthorizationAfterSignIn: true },
    }).catch(e => { nativeGoogleInit = null; throw e; });
  }
  await nativeGoogleInit;
  // nonce: 구글에는 해시를, Supabase에는 원래 값을 줘요 (토큰을 다른 곳에서 다시 쓰지 못하게)
  const raw = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))), b => b.toString(16).padStart(2, '0')).join('');
  const res = await cap.nativePromise('SocialLogin', 'login', { provider: 'google', options: { nonce: hash, style: 'standard' } });
  const token = res && res.result && res.result.idToken;
  if (!token) throw new Error('구글에서 로그인 정보를 받지 못했어요.');
  return { token, nonce: raw };
}

let sbInstance = null;
function sbClient() {
  if (sbInstance) return sbInstance;
  if (!window.supabase || typeof window.supabase.createClient !== 'function') return null;
  sbInstance = window.supabase.createClient(SERVER_CONF.url, SERVER_CONF.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'twinfit.auth' },
  });
  return sbInstance;
}

// 구글 창에서 돌아올 주소: 지금 페이지(쿼리·해시 없이). Supabase 'Redirect URLs'에 등록돼 있어야 해요
const serverReturnUrl = () => location.origin + location.pathname;

// 서버 오류를 사용자에게 보여줄 말로
function serverErrText(e) {
  const m = String((e && (e.message || e.error_description || e.msg)) || e || '');
  if (/fetch|network|Failed to fetch|NetworkError|Load failed/i.test(m)) return '인터넷 연결을 확인해 주세요.';
  if (/anonymous.*disabled|Anonymous sign-ins are disabled/i.test(m)) return '지금은 게스트 시작을 쓸 수 없어요. 잠시 뒤 다시 해 주세요.';
  if (/provider is not enabled|Unsupported provider/i.test(m)) return '구글 로그인이 아직 준비되지 않았어요.';
  if (/manual linking is disabled/i.test(m)) return '구글 연결이 아직 준비되지 않았어요.';
  if (/identity.*already|already linked|identity_already_exists/i.test(m)) return '이 구글 계정은 이미 다른 트윈핏 계정에 연결돼 있어요. 로그아웃한 뒤 \'구글 계정으로 로그인\'을 써 주세요.';
  if (/cancel|canceled|cancelled|User cancel/i.test(m)) return '구글 로그인을 그만뒀어요.';
  if (/No credentials|no credential|NoCredential/i.test(m)) return '이 휴대폰에 구글 계정이 없어요. 휴대폰 설정에서 구글 계정을 먼저 추가해 주세요.';
  if (/Developer console is not set up|28444|DEVELOPER_ERROR/i.test(m)) return '앱의 구글 로그인 설정이 아직 맞지 않아요. (안드로이드 클라이언트 SHA-1 확인)';
  if (/rate limit|too many/i.test(m)) return '잠시 뒤 다시 해 주세요. (요청이 너무 많아요)';
  // 서버 함수가 낸 한글 문구는 그대로 보여줘요
  if (/[가-힣]/.test(m)) return m.replace(/^.*?:\s*/, '').trim() || m;
  return '서버와 이야기하지 못했어요. 잠시 뒤 다시 해 주세요.';
}

const Server = {
  account: null,   // account_touch() 결과 { user_id, nickname, friend_code, is_guest, setup_done, status, consents }
  userId: null,    // 로그인한 서버 계정 (인터넷이 끊겨도 저장된 로그인에서 알아요)
  booted: false,
  bootError: null,
  offline: false,  // 인터넷이 끊겨 확인하지 못했어요 → 이 기기 기록으로 그대로 써요
  gone: false,     // 서버에 계정이 없어요 (탈퇴했거나 게스트 정리로 지워졌어요) → 로그아웃해요

  available() { return !!sbClient(); },

  // 앱을 열 때: 저장된 로그인(또는 구글 창에서 돌아온 결과)을 확인하고 계정 상태를 받아요
  async boot() {
    const sb = sbClient();
    this.bootError = null; this.offline = false; this.gone = false;
    if (!sb) { this.bootError = '서버 연결 도구를 불러오지 못했어요.'; this.booted = true; return null; }
    try {
      const q = new URLSearchParams(location.search);
      const oauthErr = q.get('error_description') || q.get('error');
      if (oauthErr) this.bootError = serverErrText(oauthErr);
      const { data, error } = await sb.auth.getSession();
      if (q.has('code') || oauthErr) history.replaceState(null, '', serverReturnUrl() + location.hash); // 구글 창에서 돌아온 주소 정리
      if (error) throw error;
      this.userId = data.session ? data.session.user.id : null;
      if (!data.session) { this.account = null; return null; }
      return await this.touch();
    } catch (e) {
      console.error('서버 시작 확인 실패', e);
      const m = String((e && e.message) || e);
      if (/fetch|network|Load failed/i.test(m)) this.offline = true;
      else if ((e && e.code === 'P0002') || /sub claim|user_not_found|User not found/i.test(m)) {
        this.gone = true;
        await this.signOut();
        return null;
      }
      this.bootError = serverErrText(e);
      return null;
    } finally { this.booted = true; }
  },

  // 다른 탭에서 로그아웃했거나 로그인이 끝났을 때 알려 줘요
  onSignedOut(fn) {
    const sb = sbClient();
    if (!sb) return;
    sb.auth.onAuthStateChange(ev => {
      if (ev !== 'SIGNED_OUT') return;
      this.account = null; this.userId = null;
      setTimeout(fn, 0);
    });
  },

  async rpc(name, args) {
    const sb = sbClient();
    if (!sb) throw new Error('서버 연결 도구를 불러오지 못했어요.');
    const { data, error } = await sb.rpc(name, args || {});
    if (error) throw error;
    return data;
  },

  async touch() {
    this.account = await this.rpc('account_touch');
    this.userId = this.account.user_id;
    return this.account;
  },

  // 게스트로 시작: 나이 확인(만 14세 미만은 계정을 만들기 전에 막아요) → 익명 로그인 → 처음 설정
  async startGuest(setup) {
    const sb = sbClient();
    if (!sb) throw new Error('서버 연결 도구를 불러오지 못했어요.');
    const { error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    await this.touch(); // 처음 설정이 실패해도 다음 화면에서 '처음 설정'부터 다시 할 수 있게
    return this.setup(setup);
  },

  async setup({ birthYear, birthdayPassed, health, marketing }) {
    this.account = await this.rpc('account_setup', {
      p_birth_year: birthYear, p_birthday_passed: !!birthdayPassed,
      p_doc_version: SERVER_CONF.docVersion, p_health: !!health, p_marketing: !!marketing,
    });
    return this.account;
  },

  async setNickname(n) {
    const name = await this.rpc('set_nickname', { p_nickname: n });
    if (this.account) this.account.nickname = name;
    return name;
  },

  // 동의 바꾸기 (추가만 하는 표에 한 줄)
  async setConsent(kind, agreed) {
    const sb = sbClient();
    const { error } = await sb.from('consents').insert({ kind, doc_version: SERVER_CONF.docVersion, agreed: !!agreed });
    if (error) throw error;
    if (this.account) this.account.consents = { ...(this.account.consents || {}), [kind]: !!agreed };
  },

  // 게스트에 구글 연결 (웹): 구글 창으로 갔다가 이 페이지로 돌아와요
  async linkGoogle() {
    if (nativeGoogleReady()) { // APK: 페이지를 떠나지 않고 바로 연결돼요
      const { token, nonce } = await nativeGoogleIdToken();
      const { error } = await sbClient().auth.linkIdentity({ provider: 'google', token, nonce });
      if (error) throw error;
      return this.touch();
    }
    const { error } = await sbClient().auth.linkIdentity({ provider: 'google', options: { redirectTo: serverReturnUrl() } });
    if (error) throw error;
    return null; // 웹: 구글 창으로 갔다가 돌아와요
  },

  // 이미 구글을 연결한 계정으로 로그인 (새 기기·새 브라우저)
  async loginGoogle() {
    if (nativeGoogleReady()) {
      const { token, nonce } = await nativeGoogleIdToken();
      const { error } = await sbClient().auth.signInWithIdToken({ provider: 'google', token, nonce });
      if (error) throw error;
      return this.touch();
    }
    const { error } = await sbClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: serverReturnUrl() } });
    if (error) throw error;
    return null;
  },

  async signOut() {
    const sb = sbClient();
    this.account = null; this.userId = null;
    if (sb) { try { await sb.auth.signOut({ scope: 'local' }); } catch (e) { console.warn('로그아웃 정리 실패', e); } }
    // APK: 다음 로그인 때 다른 구글 계정을 고를 수 있게 휴대폰 쪽 구글 로그인도 끊어요
    if (nativeGoogleReady() && nativeGoogleInit) { try { await window.Capacitor.nativePromise('SocialLogin', 'logout', { provider: 'google' }); } catch (e) { /* 이미 끊김 */ } }
  },

  async deleteAccount(nickname) {
    await this.rpc('delete_my_account', { p_nickname: nickname });
    await this.signOut();
  },

  /* ③ 기록·보상 (rewards.js 가 불러요). 코인·경험치는 서버가 계산해요 */
  // 운동 올리기 → { status, note, coins, exp, base_coins, credit_sec, cap_left, … }. 같은 client_id 는 처음 결과 그대로
  async submitWorkout(p, timeoutMs = 10000) {
    let timer;
    const late = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('network timeout')), timeoutMs); });
    try { return await Promise.race([this.rpc('workout_submit', { p }), late]); } finally { clearTimeout(timer); }
  },
  rewardStatus() { return this.rpc('reward_status'); },
  basketClaim() { return this.rpc('basket_claim'); },
  registerDevice(hash) { return this.rpc('device_register', { p_device_hash: hash }); },

  /* ④-1 재화·가챠 (economy.js 가 불러요). 지갑은 서버에 있고, 할 수 없는 요청은 { ok:false, error } 로 와요 */
  economyState() { return this.rpc('economy_state'); },
  checkIn(p) { return this.rpc('check_in', { p }); },
  questClaim(p) { return this.rpc('quest_claim', { p }); },
  actionLog(p, timeoutMs = 10000) {
    let timer;
    const late = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('network timeout')), timeoutMs); });
    return Promise.race([this.rpc('action_log', { p }), late]).finally(() => clearTimeout(timer));
  },
  actionRemove(cid) { return this.rpc('action_remove', { p_client_id: cid }); },
  gachaPull(p) { return this.rpc('gacha_pull', { p }); },
  guideFreePull() { return this.rpc('guide_free_pull'); },
  exchange(p) { return this.rpc('exchange', { p }); },
  shopBuy(p) { return this.rpc('shop_buy', { p }); },
  careUse(kind) { return this.rpc('care_use', { p_kind: kind }); },
  equip(kind, id) { return this.rpc('equip', { p_kind: kind, p_id: id }); },
  testPurchase(p) { return this.rpc('test_purchase', { p }); },

  // ④-2 산책·탑 패스·월정액 하루치·광고 (economy.js) — 스테이지 클리어 보상은 submitWorkout 결과의 clear 에 와요
  walkStart(minutes) { return this.rpc('walk_start', { p: { minutes } }); },
  walkClaim() { return this.rpc('walk_claim'); },
  towerPassClaim() { return this.rpc('tower_pass_claim'); },
  monthlyClaim() { return this.rpc('monthly_claim'); },
  adStart() { return this.rpc('ad_start'); },
  adClaim(id) { return this.rpc('ad_claim', { p_ad_id: id }); },
};

// 인터넷이 끊겨서 실패했나 (그럼 기기에 모아 두고 나중에 올려요)
const isNetErr = e => /fetch|network|Load failed|timeout/i.test(String((e && (e.message || e.name)) || e));
