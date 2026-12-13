/* =========================================================
   트윈핏 서버 연결 (Supabase) — docs/서버_기획.md 15절 ②-1 계정 뼈대
   - 게스트(익명)로 바로 시작 → 설정에서 구글 연결 (웹). APK 구글 로그인은 ②-3(안드로이드 구글 로그인)에서
   - 앱에는 프로젝트 주소와 공개 키(publishable)만 넣어요. 비밀 키는 앱·레포에 없어요.
   - 지금 서버가 맡는 것: 계정·닉네임·친구 코드·동의·나이·탈퇴. 재화·기록은 ③④에서 옮겨요(그때까지 이 기기 저장소)
   ========================================================= */
'use strict';

const SERVER_CONF = {
  url: 'https://wtgnnaotaqdkwlrzvejm.supabase.co',          // 개발용 twinfit-dev (서울). 운영용은 사용자가 지시할 때 바꿔요
  key: 'sb_publishable_h92lOn0R9zG97nwhlQPzvg_RKO6mppD',     // 공개 키 (RLS가 지켜요)
  docVersion: 'draft-2026-12-13',                            // 약관·개인정보 문서 판 (출시 전 전문가 검토 후 바꿔요)
};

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
    const { error } = await sbClient().auth.linkIdentity({ provider: 'google', options: { redirectTo: serverReturnUrl() } });
    if (error) throw error;
  },

  // 이미 구글을 연결한 계정으로 로그인 (새 기기·새 브라우저)
  async loginGoogle() {
    const { error } = await sbClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: serverReturnUrl() } });
    if (error) throw error;
  },

  async signOut() {
    const sb = sbClient();
    this.account = null; this.userId = null;
    if (sb) { try { await sb.auth.signOut({ scope: 'local' }); } catch (e) { console.warn('로그아웃 정리 실패', e); } }
  },

  async deleteAccount(nickname) {
    await this.rpc('delete_my_account', { p_nickname: nickname });
    await this.signOut();
  },
};
