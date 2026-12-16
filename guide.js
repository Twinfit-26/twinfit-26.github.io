/* =========================================================
   트윈핏(Twinfit) 웹 — 기능 해금 · 헬냥이 안내서 (29번 첫 안내 확장, 2026-12-12 결정)
   - 기능은 레벨로 열려요(catalog.js UNLOCKS). 잠긴 기능은 🔒 와 "Lv N에 열려요"로 보여줘요.
   - 가입하면 짧은 첫 안내를 꼭 끝까지 해요. 기능이 열리면 그 화면에 처음 들어갈 때 기능 안내가 떠요(건너뛸 수 있어요).
   - 안내는 헬냥이가 말하는 대화형이고, 짚은 곳을 직접 눌러야 넘어가는 '해보기' 단계가 섞여 있어요.
   - 보상은 치장만: 단계 칭호(GUIDE_TITLES) + 전부 끝내면 방 소품(GUIDE_BOOK). 첫 안내 때 무료 뽑기 1회.
   - 이미 쓰던 계정(u.guide 가 없던 계정)은 모든 기능을 열고, 안내는 그 화면에 처음 들어갈 때 보여줘요.
   - 새 안내가 생기면(GUIDES 에 추가) 기존 사용자도 그 화면에 처음 들어갈 때 자동으로 봐요.
   - 설정 › 헬냥이 안내서에서 골라 다시 볼 수 있어요. 건너뛴 안내도 다시 보면 칭호에 들어가요.
   이 파일은 rest.js 다음, app.js 앞에 불러와요.
   ========================================================= */
'use strict';

/* ---------------------------------------------------------
   G1. 기본값 · 해금
   --------------------------------------------------------- */
function normalizeGuide(u) {
  if (!u.guide) { // 예전 계정: 모든 기능을 열고, 예전 첫 안내를 봤으면 첫 안내는 끝낸 것으로
    u.guide = { all: true, done: {}, skipped: {}, freePull: null, titles: [], book: false };
    if (u.tourDone) u.guide.done.first = u.createdAt || 1;
  }
  u.guide = Object.assign({ all: false, done: {}, skipped: {}, freePull: null, titles: [], book: false }, u.guide);
}
const userLevel = u => levelInfo(u.exp || 0).level;
/** 기능이 열렸는지 (catalog.js UNLOCKS 에 없는 기능은 늘 열려 있어요) */
function isOpen(u, id) {
  const x = UNLOCKS[id];
  return !x || !u || !u.guide || u.guide.all || userLevel(u) >= x.lv;
}
const lockText = id => `Lv ${UNLOCKS[id].lv}에 열려요`;
/** 레벨이 from → to 로 오를 때 새로 열리는 기능 */
const unlocksBetween = (from, to) => Object.entries(UNLOCKS).filter(([, x]) => x.lv > from && x.lv <= to).map(([id, x]) => ({ id, ...x }));
function lockedCard(id) {
  const x = UNLOCKS[id];
  return `<section class="card locked-card"><span class="lk-emoji" aria-hidden="true">🔒</span><div><h3>${x.emoji} ${x.name}</h3><p class="small muted">${lockText(id)}. 운동해서 레벨을 올리면 헬냥이가 알려 줄게요.</p></div></section>`;
}
/** 화면(route)이 잠긴 기능이면 그 기능 id */
const VIEW_LOCK = { walk: 'walk', dex: 'walk', stage: 'stage', stagerun: 'stage', friends: 'friends', visit: 'friends', league: 'league', raid: 'raid' };
function viewLocked(u, view) { const id = VIEW_LOCK[view]; return id && !isOpen(u, id) ? id : null; }

/* ---------------------------------------------------------
   G2. 안내 내용 (헬냥이 대사는 [임시])
   guide: { id, tab: 안내서 묶음(GUIDE_GROUPS: basic·home·exercise·together·dream), name, emoji, view, unlock?, must?, when?, onAction?, steps }
     onAction: 사용자가 직접 연 화면(예: 꾸미기)에서 뜨는 안내라 '접속마다 하나만' 규칙과 상관없이 떠요
   step: { sel: 짚을 곳(문자열 또는 후보 배열, 없으면 가운데), say: 헬냥이 말,
           do: true 면 짚은 곳을 직접 눌러야 넘어가요, view: 그 단계가 있는 화면(말하기 단계는 그 화면으로 데려가요),
           skipIf(u): 참이면 건너뛰어요, enter(): 시작할 때 화면 상태를 맞춰요 }
   --------------------------------------------------------- */
const GUIDES = [
  { id: 'first', tab: 'basic', name: '첫 안내', emoji: '🐾', view: 'home', must: true, steps: [
    { view: 'home', sel: '.home-stage .cat-slot', say: '안녕하다냥! 나는 헬냥이다냥. 여기는 내 방이다냥. 네 체중이 목표에 가까워질수록 나도 같이 변한다냥!' },
    { view: 'home', sel: '.fs-btn', skipIf: () => !showFsButton(), say: '화면이 좁게 느껴지면 내 얼굴 옆 이 버튼을 눌러 보라냥. 주소창이 사라지고 화면을 넓게 쓸 수 있다냥! 설정에서 켜 두면 다음에도 그렇게 열린다냥.' },
    { view: 'home', sel: '.room-claim', do: true, skipIf: u => attendedToday(u) || !document.querySelector('.room-claim'), say: '매일 출석 도장부터 찍자냥. 왼쪽 아래 🎁 모아 받기를 눌러 보라냥! 출석 도장이랑 받을 보상을 한 번에 받는다냥.' },
    { view: 'home', sel: '[data-action="home-today"]', enter: () => { state.careOpen = false; state.quickOpen = true; }, say: '오른쪽 아래 버튼을 펼치면 바로가기가 나온다냥. 📋 오늘을 누르면 오늘 할 일이 보인다냥. 출석·운동·물·퀘스트를 하나씩 끝내면 ✓가 붙고, 빨간 점은 받을 보상이 있다는 뜻이다냥!' },
    { view: 'home', sel: '#tabbar [data-nav="together"]', say: '친구·리그·레이드는 아래 \'함께\' 탭에 모인다냥. 처음엔 🔒 잠겨 있지만 레벨이 오르면 하나씩 열리고, 열릴 때마다 내가 알려 주겠다냥!' },
    { sel: '#tabbar [data-nav="exercise"]', do: true, say: '이제 운동하러 가 보자냥. 아래 \'운동\' 탭을 눌러 보라냥!' },
    { view: 'exercise', sel: '.ex-grid', say: '운동은 두 가지다냥. 개인 운동 카드를 누르면 타이머가 시작되고, 태운 칼로리만큼 코인과 경험치를 받는다냥. 아래 스테이지 모드는 레벨이 오르면 열리는 몬스터 전투 게임이다냥!' },
    { sel: '#tabbar [data-nav="record"]', do: true, say: '먹은 것과 마신 물도 기록할 수 있다냥. \'기록\' 탭을 눌러 보라냥!' },
    { view: 'record', sel: '[data-action="water"][data-d="1"]', do: true, say: '물 한 잔 마셨으면 이걸 눌러 보라냥. 네가 마시면 나도 같이 마신다냥 💧' },
    { view: 'record', sel: '.date-bar', say: '‹ › 를 누르면 지난날 기록도 볼 수 있다냥. 지난날은 보기만 되고, 기록은 오늘 것만 남길 수 있다냥!' },
    { sel: '#tabbar [data-nav="dream"]', do: true, enter: () => { state.dreamTab = 'gacha'; }, say: '이제 제일 재밌는 꿈이다냥! \'꿈\' 탭을 눌러 보라냥.' },
    { view: 'dream', sel: '[data-action="guide-free-pull"]', do: true, enter: () => { state.dreamTab = 'gacha'; }, skipIf: u => !!u.guide.freePull, say: '운동하고 잠들면 나는 꿈속에서 다른 모습이 된다냥. 처음 한 번은 공짜로 꿈을 꿔 주겠다냥! 눌러 보라냥.' },
    { view: 'dream', sel: '.seg', say: '꿈에서 얻은 스킨과 배경은 \'꾸미기\'에서 입힐 수 있다냥. \'상점\' 칸에선 코인으로 내 방 물건을 산다냥. 새로 얻은 방 물건은 상점·보상·선물 모두 바로 방에 안 놓이고 <b>보관함</b>에 들어간다냥! 홈의 \'꾸미기\'에서 꺼내 놓아 달라냥. 코인이나 구름담요가 모이면 꿈을 더 꿀 수 있다냥.' },
    { sel: '#tabbar [data-nav="home"]', do: true, say: '이제 집에 가자냥. \'홈\' 탭을 눌러 보라냥!' },
    { view: 'home', sel: '.room-quick [data-action="log-weight"]', enter: () => { state.careOpen = false; state.quickOpen = true; }, say: '체중은 운동해도 저절로 바뀌지 않는다냥. 가끔 재서 여기 기록해 주면 나도 함께 변한다냥! 체중 그래프는 기록 탭 맨 위에 있다냥.' },
    { view: 'home', say: '기본은 여기까지다냥! 레벨이 오를 때마다 새 기능을 하나씩 알려 주겠다냥. 다시 보고 싶으면 내 얼굴을 눌러서 › 헬냥이 안내서에서 골라 보라냥.' },
  ] },
  // 59·60·52·70번 돌봄·친밀도 (2026-12-13): 홈에 처음부터 있어서 해금 없이, 홈에 들어갈 때 저절로 떠요
  { id: 'care', tab: 'home', name: '돌봄·친밀도', emoji: '💕', view: 'home', steps: [
    { view: 'home', sel: '.care-card', enter: () => { state.careOpen = false; }, say: '여기가 내 상태다냥! 🍚는 배부른 정도, 얼굴은 기분, 하트는 너와 나의 친밀도다냥. 레벨은 맨 위 바에 있고, 누르면 내 정보로 간다냥.' },
    { view: 'home', sel: '.room-quick', enter: () => { state.careOpen = false; state.quickOpen = true; }, say: '오른쪽 아래 버튼을 누르면 바로가기가 펼쳐진다냥. 오늘 할 일·체중·퀘스트·일기·꾸미기·도감에 바로 간다냥. 받을 보상이 있으면 왼쪽 아래에 🎁 모아 받기가 떠서 한 번에 받을 수 있다냥!' },
    { view: 'home', sel: '.cat-btn', do: true, skipIf: () => state.careOpen || !document.querySelector('.cat-btn'), say: '나를 눌러 보라냥!' },
    { view: 'home', sel: ['.care-ring', '.home-stage .cat-slot'], skipIf: () => !document.querySelector('.care-ring'), say: '밥은 네가 식단을 기록하면 나도 같이 먹는다냥. 아침 8시·점심 12시·저녁 6시가 지나면 배가 고파진다냥. 사료·간식은 상점에서 코인으로 사서 줄 수 있고, 쓰다듬거나 장난감으로 놀아 주면 친밀도가 오른다냥! 하나를 고르면 버튼이 닫히고 내가 반응하는 걸 볼 수 있다냥.' },
    { view: 'home', sel: '.room-quick', enter: () => { state.careOpen = false; }, say: '내가 반응하는 동안엔 화면 위 메뉴가 잠깐 숨어서 나를 크게 볼 수 있다냥. 반응이 끝나면 다시 나오고, 화면을 누르거나 아래 가운데 ↑ 버튼을 눌러도 바로 나온다냥!' },
    { view: 'home', sel: '.care-hearts', say: '배고픈 채로 두면 친밀도가 줄고, 단계도 내려간다냥… 하트가 깨져서 깜빡이면 밥을 챙겨 달라냥! 하트를 누르면 단계마다 내가 뭘 하는지 볼 수 있다냥.' },
  ] },
  // 3D 최소판 (2026-12-13): 홈 냥이 방이 3D로 보일 때만 저절로 떠요 (3D가 꺼진 기기·2D 대체 화면에서는 안 떠요)
  { id: 'room3d', tab: 'home', name: '움직이는 헬냥이', emoji: '🧸', view: 'home', when: () => cat3dReady(), steps: [
    { view: 'home', sel: '.room-card', say: '이제 나도 이 방에서 진짜로 산다냥! 배고프면 밥그릇에 가고, 졸리면 방석에서 자고, 심심하면 털실 공을 굴린다냥.' },
    { view: 'home', sel: '.room-card', say: '네가 식단을 기록하면 내 밥그릇에도 밥이 찬다냥. 밤이나 휴식일엔 쿨쿨 자고 있을 수도 있다냥.' },
    { view: 'home', sel: '.cat-btn', say: '어디 있든 나를 누르면 달려와서 돌봄 버튼이 나온다냥. 쓰다듬거나 사료를 주면 바로 반응한다냥!' },
    // 71번 3D 방 치장 (2026-12-13): 보상 소품·모빌·기념품도 3D 물건, 꾸미기도 3D 방 그대로
    { view: 'home', sel: '.room-card', say: '보상 소품·모빌·산책 기념품도 이 방에 진짜 물건으로 놓인다냥. \'꾸미기\'를 누르면 이 방 그대로 끌어서 바닥·선반·창턱·벽으로 옮길 수 있다냥!' },
    { view: 'home', say: '휴대폰이 힘들어하면 설정 › 화면 › \'3D 고양이\'를 끄면 가벼운 그림으로 바뀐다냥.' },
    { view: 'home', say: '반짝반짝 연출이 정신없으면 설정 › 화면 › \'연출 줄이기\'를 켜 보라냥. 뽑기만 빨리 보고 싶으면 \'뽑기 연출 짧게\'도 있다냥.' },
  ] },
  // 71번 치장 보관함·방 배치 저장 (2026-12-13): 홈에서 '꾸미기'를 처음 열면(보관함 시트가 보이면) 저절로 떠요
  { id: 'decor', tab: 'home', name: '보관함·꾸미기', emoji: '📦', view: 'home', onAction: true, when: () => !!state.roomEdit && !!document.querySelector('.deco-sheet'), steps: [
    { view: 'home', sel: '.deco-sheet', enter: () => { state.roomEdit = true; state.careOpen = false; }, say: '여기가 보관함이다냥! 상점에서 산 물건, 레이드·탑·안내서 보상 소품, 시즌 모빌, 산책 기념품은 새로 얻으면 전부 여기로 들어온다냥. 처음 들어온 물건엔 NEW가 붙는다냥.' },
    { view: 'home', sel: ['.ds-strip', '.deco-sheet'], say: '물건을 누르면 방에 놓이고, 위로 끌어서 원하는 자리에 놓을 수도 있다냥. 같은 물건이 여러 개면 하나하나 따로 놓을 수 있다냥!' },
    { view: 'home', sel: ['.room.editing', '.room-card'], say: '방에 놓인 물건은 끌어서 옮기고, ✕를 누르거나 아래 보관함으로 끌면 다시 들어간다냥. 손님과 놀아주기 장난감은 방에 놓인 물건만 본다냥!' },
    { view: 'home', sel: ['.ds-cap', '.deco-sheet'], say: '방에는 놓을 수 있는 칸 수가 정해져 있다냥. 5레벨마다 한 칸씩 늘고, 코인으로도 늘릴 수 있다냥.' },
    { view: 'home', sel: ['.ds-presets', '.deco-sheet'], say: '마음에 드는 방 모습은 배치 저장 칸에 통째로 저장해 두고 한 번에 불러올 수 있다냥. 칸은 코인으로 열거나 월정액 중에 두 칸 더 생긴다냥. 다 꾸몄으면 \'다 됐어요\'를 눌러 달라냥!' },
  ] },
  // 서버 ②-1 계정 (2026-12-13): 설정에 계정 칸이 보일 때(서버 계정) 처음 한 번 떠요. 게스트면 구글 연결을 권해요
  { id: 'account', tab: 'basic', name: '내 계정·구글 연결', emoji: '🔑', view: 'settings', when: () => serverMode() && !!document.querySelector('.account-card .acct-row'), steps: [
    { view: 'settings', sel: '.account-card', say: '여기가 네 계정이다냥! 닉네임은 처음에 내가 지어 줬는데, \'바꾸기\'로 마음대로 바꿀 수 있다냥. 친구 코드는 친구를 사귈 때 쓴다냥.' },
    { view: 'settings', sel: '.account-card [data-action="google-link"]', skipIf: () => !document.querySelector('.account-card [data-action="google-link"]'), say: '게스트 계정은 이 기기에만 묶여 있다냥. 기기를 바꾸거나 브라우저를 지우면 나를 다시 못 만난다냥… 구글을 연결해 두면 어디서든 로그인할 수 있다냥! 7일 동안 안 오면 게스트 계정은 정리되니 꼭 자주 와 달라냥.' },
  ] },
  // 홈 전체화면 개편 (2026-12-16, 포켓캠프식): 예전 홈을 쓰던 사람에게 한 번. 개편 뒤에 첫 안내를 끝낸 사람은 첫 안내에 들어 있어서 건너뛰어요
  { id: 'homefull', tab: 'home', name: '새 홈 화면', emoji: '🏠', view: 'home', when: () => { const u = me(); return !!u && guideDone(u, 'first') && u.guide.done.first < HOMEFULL_AT; }, steps: [
    { view: 'home', sel: '.home-stage .cat-slot', enter: () => { state.careOpen = false; }, say: '홈이 통째로 내 방이 됐다냥! 나를 누르면 밥·간식·쓰다듬기 버튼이 나오는 건 그대로다냥.' },
    { view: 'home', sel: '.room-quick', enter: () => { state.careOpen = false; state.quickOpen = true; }, say: '예전에 방 아래 있던 오늘 할 일·꿈 바구니·진행률은 오른쪽 아래 버튼을 펼쳐서 📋 오늘에, 체중 기록은 ⚖️ 체중에 있다냥. 한 번 더 누르면 접힌다냥.' },
    { view: 'home', sel: '#tabbar [data-nav="home"]', say: '아래 메뉴 가운데 동그라미가 이제 홈이다냥. 운동은 맨 왼쪽으로 옮겼다냥!' },
  ] },
  // 서버 ③ 기록·보상 (2026-12-14): 홈에 꿈 바구니 카드가 보일 때(서버 계정) 처음 한 번 떠요
  { id: 'basket', tab: 'home', name: '운동 보상·꿈 바구니', emoji: '☁️', view: 'home', when: () => serverMode() && !!(me() && basketCard(me())), steps: [
    { view: 'home', sel: '[data-action="home-today"]', enter: () => { state.careOpen = false; state.quickOpen = true; }, say: '운동 보상·꿈 바구니는 오른쪽 아래 바로가기의 📋 오늘 창에 있다냥. 이제 운동 보상은 서버가 계산한다냥! 운동을 끝내면 기록을 올리고, 서버가 준 코인·경험치만 받는다냥. 운동 코인은 하루 700개까지인데, 안 쓴 만큼은 다음 날로 넘어가서(월요일에 처음부터) 하루에 최대 1,400개까지 받을 수 있다냥.' },
    { view: 'home', sel: '[data-action="home-today"]', enter: () => { state.quickOpen = true; }, say: '인터넷이 없을 때 한 운동은 여기 꿈 바구니에 담긴다냥. 바구니는 마지막으로 연결한 때부터 24시간 동안 한 운동만 담으니까, 연결되면 \'받기\'를 꼭 눌러 달라냥. 받아야 다시 0시간부터 담긴다냥!' },
  ] },
  // 서버 ④-1 재화·가챠 (2026-12-14): 서버 계정이 꿈 화면(재화가 보일 때)에 처음 들어오면 한 번 떠요
  { id: 'wallet', tab: 'dream', name: '서버 지갑', emoji: '👛', view: 'dream', when: () => typeof Econ !== 'undefined' && Econ.synced && srvEconOn(me()) && !!document.querySelector('.wallet'), steps: [
    { view: 'dream', sel: '.wallet', say: '이제 코인·구름담요·꿈조각은 서버 지갑에 들어 있다냥! 꿈 꾸기·교환소·상점·사료 사기는 서버에서 바로 처리해서, 기기를 바꿔도 그대로 남는다냥.' },
    { view: 'dream', say: '그래서 재화를 쓰거나 출석·퀘스트·월정액·광고 보상을 받을 땐, 산책을 보내고 받을 때도 인터넷이 필요하다냥. 운동이랑 물·식단·일기 적기는 인터넷이 없어도 되고, 연결되면 알아서 올려 준다냥! 스테이지 클리어 보상도 그 운동이 올라갈 때 같이 받는다냥.' },
  ] },
  // 상점은 UI 개선 3단계부터 꿈 탭의 '상점' 칸이에요: when 이 참일 때(상점 칸을 볼 때)만 저절로 떠요
  { id: 'shop', tab: 'dream', name: '상점과 재화', emoji: '🛍️', view: 'dream', when: () => state.dreamTab === 'shop', steps: [
    { view: 'dream', sel: '.wallet', enter: () => { state.dreamTab = 'shop'; state.shopTab = 'coin'; }, say: '재화는 세 가지다냥. 코인은 운동으로, 구름담요는 퀘스트·광고·결제로, 꿈조각은 뽑기에서 겹친 꿈으로 모인다냥. 헷갈리면 위쪽 재화를 하나씩 눌러 보라냥, 어디서 얻고 어디에 쓰는지 알려 주고 상점으로 바로 데려다준다냥!' },
    { view: 'dream', sel: '.shop-seg', say: '냥냥 스토어에선 코인으로 내 방에 둘 물건을 산다냥. 산 물건은 늘 보관함에 들어가니까 홈 \'꾸미기\'에서 방에 꺼내 놓아 달라냥. 방에 놓인 물건을 보고 손님이 놀러 오기도 한다냥!' },
    { view: 'dream', sel: '[data-action="set-tab"][data-key="shopTab"][data-tab="pass"]', do: true, say: '\'패스\' 칸을 눌러 보라냥!' },
    { view: 'dream', say: '월정액은 한 달 동안 매일 구름담요를 주고, 시즌 패스는 운동 코인 1.2배와 시즌 한정 치장을 준다냥. 지금은 프로토타입이라 결제는 흉내만 낸다냥.' },
  ] },
  { id: 'together', tab: 'together', name: '함께 탭', emoji: '🤝', unlock: 'friends', view: 'together', steps: [
    { view: 'together', sel: ['.tg-sum', '.tg-card'], say: '함께 탭이 열렸다냥! 리그 순위, 레이드 보스 체력, 친구 새 소식을 여기서 한눈에 본다냥.' },
    { view: 'together', sel: '.tg-card', say: '친구·주간 리그·협동 레이드는 여기서 들어간다냥. 🔒 칸은 레벨이 더 오르면 열린다냥. 친구 소식이 오면 탭에 초록 숫자가 뜬다냥!' },
  ] },
  { id: 'walk', tab: 'home', name: '산책·손님 도감', emoji: '🐾', unlock: 'walk', view: 'walk', steps: [
    { view: 'walk', sel: '.walk-card', say: '산책이 열렸다냥! 하루에 운동을 20분 하면 나를 산책 보낼 수 있다냥.' },
    { view: 'walk', sel: ['.walk-opts', '.walk-card'], say: '오래 걸을수록 좋은 기념품을 가져올 확률이 높다냥. 다녀오면 짧은 이야기도 들려주겠다냥.' },
    { sel: '#tabbar [data-nav="home"]', do: true, say: '손님 도감도 보여 주겠다냥. \'홈\' 탭을 눌러 보라냥!' },
    { view: 'home', sel: '.room-card [data-nav="dex"]', say: '내 방 물건에 따라 날마다 다른 손님이 놀러 오고, 방 옆 \'🗂️ 도감\'에 모인다냥. 손님을 누르면 오늘은 집으로 돌려보낼 수도 있다냥. 다 채워 보자냥!' },
  ] },
  { id: 'stage', tab: 'exercise', name: '스테이지', emoji: '⚔️', unlock: 'stage', view: 'stage', steps: [
    { view: 'stage', sel: '.seg', enter: () => { state.stageWorld = 'in'; state.stageMode = 'adv'; }, say: '스테이지가 열렸다냥! 운동으로 악몽 몬스터와 싸운다냥. 실내는 제자리 운동 1번이 공격 1번이다냥. 그 1번을 박자 소리에 맞춰 셀지, 폰 센서로 저절로 셀지 스테이지를 열 때 고른다냥(\'공격 세는 방법\'). 어느 쪽이든 폰을 주머니에 넣거나 손에 쥐고 움직여야 공격이 들어간다냥. 야외는 걷기·달리기다냥.' },
    { view: 'stage', sel: '[data-action="set-tab"][data-key="stageWorld"][data-tab="out"]', do: true, say: '\'야외\'를 눌러 보라냥!' },
    { view: 'stage', sel: '.stage-world-desc', say: '야외에선 소리 안내에 맞춰 걷거나 달리면 공격이 들어간다냥.' },
    { view: 'stage', sel: '[data-action="set-tab"][data-key="stageWorld"][data-tab="in"]', do: true, say: '다시 \'실내\'로 돌아오라냥.' },
    { view: 'stage', sel: ['.chapter-card', '.st-path'], say: '모험에선 스테이지를 하나씩 깨면 다음이 열리고, 챕터 보스를 처음 깨면 구름담요를 준다냥.' },
    { view: 'stage', sel: '[data-action="set-tab"][data-key="stageMode"][data-tab="daily"]', do: true, say: '\'오늘\' 칸도 눌러 보라냥.' },
    { view: 'stage', sel: ['.daily-card', '.seg'], say: '오늘의 스테이지는 하루 한 번 코인을 더 준다냥. 세트 사이에 쉬는 동안엔 몬스터도 기다려 준다냥!' },
  ] },
  { id: 'friends', tab: 'together', name: '친구', emoji: '💌', unlock: 'friends', view: 'friends', steps: [
    { view: 'friends', sel: '.seg', enter: () => { state.friendTab = 'list'; }, say: '친구가 열렸다냥! 친구 고양이를 쓰다듬거나 응원하고, 방에 놀러 갈 수 있다냥. 자주 노는 친구는 ☆를 눌러 즐겨찾기에 모아 두면 맨 위에 보인다냥.' },
    { view: 'friends', sel: '[data-action="set-tab"][data-key="friendTab"][data-tab="add"]', do: true, say: '친구 목록 위 \'＋ 친구 추가\'를 눌러 보라냥.' },
    { view: 'friends', sel: ['.fr-code', '.fr-back'], say: '이게 네 친구 코드다냥. 코드나 닉네임으로 친구를 맺고, 초대해서 가입하면 둘 다 구름담요를 받는다냥.' },
    { view: 'friends', sel: '.fr-back', do: true, say: '\'‹ 친구 목록으로\'를 눌러 돌아오라냥.' },
    { view: 'friends', sel: '[data-action="set-tab"][data-key="friendTab"][data-tab="together"]', do: true, say: '\'함께 하기\'도 눌러 보라냥.' },
    { view: 'friends', say: '여기선 친구 퀘스트, 1:1 대결, 친구 순위표를 한다냥. BMI·식단·체중은 친구에게 절대 안 보인다냥. 지금은 봇 친구와 미리 해 볼 수 있다냥.' },
  ] },
  { id: 'league', tab: 'together', name: '주간 리그', emoji: '🏆', unlock: 'league', view: 'league', steps: [
    { view: 'league', sel: '.lg-sums', say: '주간 리그가 열렸다냥! 하드 리그는 운동량 그대로, 노말 리그는 각자 목표를 얼마나 채웠는지로 겨룬다냥.' },
    { view: 'league', sel: '[data-action="set-tab"][data-key="leagueTab"][data-tab="normal"]', do: true, say: '\'노말\' 리그를 눌러 보라냥.' },
    { view: 'league', sel: ['.lg-list', '.lg-sums'], say: '15명 중 위 3명은 승급, 아래 3명은 강등이다냥. 월요일에 정산하고 순위만큼 코인을 준다냥.' },
  ] },
  { id: 'tower', tab: 'exercise', name: '꿈의 탑', emoji: '🗼', unlock: 'tower', view: 'stage', steps: [
    { view: 'stage', sel: '[data-action="set-tab"][data-key="stageMode"][data-tab="tower"]', do: true, say: '꿈의 탑이 열렸다냥! \'꿈의 탑\'을 눌러 보라냥.' },
    { view: 'stage', sel: ['.tower-card', '.seg'], say: '시즌(2달)마다 100층이 새로 열린다냥. 10층마다 보스가 있고 구름담요를 준다냥.' },
    { view: 'stage', sel: ['.tower', '.tower-card'], say: '매일 조금씩 오르는 게 목표다냥. 친구 고양이가 오른 층도 여기 보인다냥!' },
  ] },
  { id: 'rival', tab: 'together', name: '친구 기록 경쟁', emoji: '📜', unlock: 'rival', view: 'friends', steps: [
    { view: 'friends', sel: '[data-action="set-tab"][data-key="friendTab"][data-tab="rival"]', do: true, say: '친구 기록 경쟁이 열렸다냥! \'기록 경쟁\'을 눌러 보라냥.' },
    { view: 'friends', sel: ['.rv-challenge', '.seg'], say: '내 기록으로 친구에게 도전장을 보낼 수 있다냥. 받은 친구는 3일 안에 그 기록을 넘기면 이긴다냥.' },
    { view: 'friends', sel: ['.rv-board', '.seg'], say: '기록 비교판에선 내 최고 기록과 친구 기록을 나란히 본다냥. ✔는 앱이 직접 센 기록이다냥.' },
    { view: 'friends', say: '스테이지에선 친구 고양이 그림자와 겨루는 고스트 대결도 할 수 있다냥. 보상은 칭호와 배지다냥!' },
  ] },
  { id: 'exchange', tab: 'dream', name: '교환소', emoji: '🔁', unlock: 'exchange', view: 'dream', steps: [
    { view: 'dream', sel: '[data-action="set-tab"][data-key="dreamTab"][data-tab="exchange"]', do: true, say: '교환소가 열렸다냥! \'교환소\'를 눌러 보라냥.' },
    { view: 'dream', sel: ['.ex-list', '.seg'], say: '뽑기에서 겹친 꿈으로 모은 꿈조각이나 코인으로 원하는 꿈을 바꿀 수 있다냥. 한정 꿈은 나오고 1주가 지나야 여기 들어온다냥.' },
  ] },
  { id: 'raid', tab: 'together', name: '협동 레이드·그룹', emoji: '🐳', unlock: 'raid', view: 'raid', steps: [
    { view: 'raid', sel: '.seg', enter: () => { state.raidTab = 'party'; }, say: '협동 레이드가 열렸다냥! 친구 파티(2~4명)나 그룹(최대 30명)이 함께 일주일에 보스 한 마리를 잡는다냥.' },
    { view: 'raid', sel: ['.raid-pickers', '.seg'], say: '운동한 만큼 보스에게 데미지가 들어간다냥. 아무도 운동 안 한 날엔 보스가 조금 회복하지만, 휴식일은 괜찮다냥!' },
    { view: 'raid', sel: '[data-action="set-tab"][data-key="raidTab"][data-tab="group"]', do: true, say: '\'그룹\'도 눌러 보라냥.' },
    { view: 'raid', say: '그룹은 검색해서 가입 신청하거나 직접 만들 수 있다냥. 정해진 응원 문장으로 서로 힘을 준다냥.' },
  ] },
];
const guideById = id => GUIDES.find(g => g.id === id);
const guideOpen = (u, g) => !g.unlock || isOpen(u, g.unlock);
const guideDone = (u, id) => u.guide.done[id] != null;
const HOMEFULL_AT = Date.UTC(2026, 11, 17); // 홈 전체화면 개편 안내(homefull): 이보다 먼저 첫 안내를 끝낸 사람만
const guideSeen = (u, id) => guideDone(u, id) || u.guide.skipped[id] != null;

/* ---------------------------------------------------------
   G3. 보상 (치장만)
   --------------------------------------------------------- */
function guideTitleOf(u) { // 지금 가진 가장 높은 안내 칭호
  const n = GUIDES.filter(g => guideDone(u, g.id)).length;
  const ok = { first: guideDone(u, 'first'), half: n >= Math.ceil(GUIDES.length / 2), all: n >= GUIDES.length };
  return GUIDE_TITLES.filter(t => ok[t.need]).pop() || null;
}
/** 안내를 끝냈을 때: 기록하고 새로 얻은 칭호·소품을 돌려줘요 */
function finishGuide(u, id) {
  if (!guideDone(u, id)) u.guide.done[id] = now();
  delete u.guide.skipped[id];
  const got = [];
  const n = GUIDES.filter(g => guideDone(u, g.id)).length;
  const ok = { first: guideDone(u, 'first'), half: n >= Math.ceil(GUIDES.length / 2), all: n >= GUIDES.length };
  GUIDE_TITLES.forEach(t => { if (ok[t.need] && !u.guide.titles.includes(t.name)) { u.guide.titles.push(t.name); got.push(`${t.badge} 칭호 '${t.name}'`); } });
  if (ok.all && !u.guide.book) { u.guide.book = true; got.push(`${GUIDE_BOOK.emoji} 방 소품 '${GUIDE_BOOK.name}'`); }
  return got;
}
/** 첫 안내용 무료 뽑기: 상시 꿈 확률로, 아직 없는 것만, 천장에 안 세요. 재화는 주지 않아요 */
function guideFreePull(u) {
  if (u.guide.freePull) return null;
  const rank = rollRank(GACHA.standard.rates);
  let pool = standardPool(rank).filter(x => !owns(u, x));
  if (!pool.length) pool = [...SKINS, ...BACKGROUNDS].filter(x => !x.limited && x.rank && !owns(u, x));
  if (!pool.length) return null;
  const item = pick(pool);
  addOwned(u, item);
  u.gachaLog.push({ t: now(), type: 'standard', id: item.id, dup: false, refund: 0, pityHit: false, free: true });
  u.guide.freePull = now();
  return { item, dup: false, refund: 0, cur: 'shards', pityHit: false };
}
function freePullCard(u) {
  if (!u.guide || u.guide.freePull) return '';
  return `<section class="card free-pull-card"><div><b>🎁 헬냥이의 첫 꿈 선물</b><p class="small muted">안내용 무료 뽑기 1회예요. 상시 꿈 확률로, 아직 없는 꿈이 나와요. 천장에는 세지 않아요.</p></div>
    <button class="btn btn-primary" data-action="guide-free-pull">무료로 꿈꾸기</button></section>`;
}

/* ---------------------------------------------------------
   G4. 안내 엔진: 화면을 어둡게 덮고 짚은 곳만 밝혀요. '해보기' 단계는 짚은 곳만 누를 수 있어요.
   - 첫 안내(must)는 끝까지 함께해요: 하단 탭까지 막아요.
   - 기능 안내는 길을 막지 않아요 (2026-12-12 UI 개선 1단계): 하단 탭은 언제나 누를 수 있고,
     다른 화면으로 가면 안내를 잠깐 멈췄다가 그 화면에 돌아오면 멈춘 곳부터 이어서 보여줘요.
   - 저절로 뜨는 기능 안내는 앱을 한 번 열 때 하나만이에요. 나머지는 다음에 열 때 보여줘요.
   --------------------------------------------------------- */
const tour = { id: null, i: -1, replay: false, tries: 0, busy: false }; // app.js 가 tour.i 를 봐요
const curGuide = () => (tour.id ? guideById(tour.id) : null);
const curStep = () => { const g = curGuide(); return g ? g.steps[tour.i] : null; };
function guideStart(id, replay = false) {
  const g = guideById(id);
  if (!g) return;
  const pause = state.guidePause;
  state.guidePause = null;
  // 멈췄던 안내면 그 단계부터. 단, 그 단계가 이 안내의 첫 화면에 있을 때만 (아니면 처음부터)
  const from = !replay && pause && pause.id === id && g.steps[pause.i] && g.steps[pause.i].view === g.view ? pause.i : 0;
  tour.id = id; tour.i = from; tour.replay = replay; tour.tries = 0;
  closeModal();
  enterStep();
  if (state.view !== g.view) go(g.view); else render();
}
function startTour() { if (tour.id !== 'first') guideStart('first'); } // 가입 직후 (app.js)
function enterStep() {
  const s = curStep(), u = me();
  if (!s) return;
  if (s.skipIf && u && s.skipIf(u)) { tour.i++; return curStep() ? enterStep() : null; }
  if (s.enter) s.enter();
  tour.tries = 0;
}
function nextStep() {
  const g = curGuide();
  if (!g) return;
  tour.i++;
  if (tour.i >= g.steps.length) return endGuide(true);
  enterStep();
  if (!curStep()) return endGuide(true);
  const s = curStep();
  if (s.view && !s.do && state.view !== s.view) go(s.view); else render();
}
function clearTourRoot() {
  const root = document.getElementById('tour-root');
  if (root) root.remove();
  tourPlace.el = null; tourPlace.scrolledFor = null; // 다시 그리면 짚을 곳을 다시 화면 가운데로 옮겨요
  if (tourPlace.ro) tourPlace.ro.disconnect();
  const app = document.getElementById('app');
  if (app) app.inert = false;
  const view = document.getElementById('view');
  if (view) view.inert = false;
  document.body.classList.remove('tour-free');
}
/** 기능 안내 도중 다른 화면으로 가면: 건너뛴 것으로 치지 않고 멈춰 둬요. 그 화면에 돌아오면 이어서 (guideAuto) */
function pauseGuide() {
  if (!tour.id) return;
  state.guidePause = { id: tour.id, i: tour.i };
  tour.id = null; tour.i = -1; tour.busy = false;
  clearTourRoot();
}
function endGuide(done) {
  const g = curGuide(), u = me();
  tour.id = null; tour.i = -1; tour.busy = false;
  clearTourRoot();
  if (!g || !u) return;
  let got = [];
  if (done) got = finishGuide(u, g.id);
  else if (!guideDone(u, g.id)) u.guide.skipped[g.id] = now();
  if (g.id === 'first') u.tourDone = true;
  saveDB();
  if (got.length) {
    openModal(`<div class="modal-art">${guideTitleOf(u) ? guideTitleOf(u).badge : '🎉'}</div><h3>${g.emoji} ${g.name} 끝!</h3>
      <p>헬냥이가 선물을 준비했다냥.</p><ul class="got-list">${got.map(x => `<li>${x}</li>`).join('')}</ul>
      <p class="small muted guide-again">${GUIDE_AGAIN}</p>
      <div class="modal-actions"><button class="btn btn-primary" data-action="${g.id === 'first' ? 'guide-after-first' : 'close-modal'}">좋아요</button></div>`);
  } else if (g.id === 'first') afterFirstGuide();
  else if (done) toast(`${g.emoji} ${g.name} 안내를 마쳤어요. 내 얼굴 › 헬냥이 안내서에서 다시 볼 수 있어요`);
  else toast('안내는 내 얼굴 › 헬냥이 안내서에서 다시 볼 수 있어요');
}
function afterFirstGuide() {
  const u = me();
  closeModal();
  if (u && !u.rest.prompted && !u.rest.plan.length) setTimeout(openRestIntro, 250); // 55번: 첫 안내 끝에서 쉬는 요일 고르기
  else toast('이제 같이 시작해 볼까요? 🐾');
}
const modalOpen = () => { const m = document.getElementById('modal-root'); return !!(m && m.childElementCount); };
function findTarget(sel) {
  const list = Array.isArray(sel) ? sel : [sel];
  for (const s of list) { const el = document.querySelector(s); if (el && el.getClientRects().length) return el; }
  return null;
}
function drawTour() {
  const g = curGuide(), s = curStep(), u = me();
  if (!g || !s || !u) return clearTourRoot();
  if (modalOpen()) { clearTourRoot(); return; } // 창이 닫히면 다시 그려요 (아래 MutationObserver)
  if (s.view && state.view !== s.view) {
    if (!g.must) { pauseGuide(); return; } // 사용자가 다른 화면으로 갔어요
    if (!s.do) { go(s.view); return; }
  }
  if (!g.must && g.when && !g.when()) { pauseGuide(); return; } // 같은 화면의 다른 칸으로 갔어요 (꿈 탭 › 상점 안내)
  const el = s.sel ? findTarget(s.sel) : null;
  if (s.sel && !el) {
    if (tour.tries++ < 12) { setTimeout(drawTour, 120); return; }
    if (s.do) { nextStep(); return; } // 짚을 곳이 끝내 없으면 넘어가요
  }
  // 짚을 곳을 화면 가운데로 옮기는 건 단계가 바뀔 때 한 번만이에요.
  // (예전에는 다시 그릴 때마다 옮겨서, 사용자가 화면을 내리면 다시 끌려 올라갔어요)
  const key = `${g.id}:${tour.i}`;
  const firstDraw = tourPlace.scrolledFor !== key;
  if (el && firstDraw && !el.closest('#tabbar')) el.scrollIntoView({ block: 'center' });
  tourPlace.scrolledFor = key;
  let root = document.getElementById('tour-root');
  if (!root) { root = document.createElement('div'); root.id = 'tour-root'; document.body.appendChild(root); }
  // 말하기 단계는 뒤 화면을 막고, 해보기 단계는 짚은 곳만 열어요. 기능 안내(free)는 하단 탭을 막지 않아요
  const free = !g.must;
  document.getElementById('app').inert = !s.do && !free;
  document.getElementById('view').inert = !s.do && free;
  document.body.classList.toggle('tour-free', free); // 하단 탭을 어두운 막 위로 올려요 (style.css)
  const skippable = !g.must || tour.replay;
  const total = g.steps.length;
  // 막·구멍·말풍선의 자리는 placeTour 가 정해요 (화면을 움직이면 다시 정해요)
  const blocks = !el ? '<div class="tour-block dim"></div>'
    : s.do ? '<div class="tour-block part"></div>'.repeat(4) // 구멍 둘레 네 조각만 막아서 짚은 곳은 직접 누를 수 있어요
    : '<div class="tour-block"></div>';
  root.innerHTML = `${blocks}
    ${el ? `<div class="tour-hole${s.do ? ' do' : ''}"></div>` : ''}
    <div class="tour-tip" role="dialog" aria-modal="${!s.do && !free}" aria-labelledby="tour-title">
      <div class="tour-who"><span class="tour-ava" aria-hidden="true">${catSVG(2, { crop: true, skin: equippedSkin(u) })}</span>
        <div><b id="tour-title">헬냥이</b><span class="tour-step num">${g.emoji} ${g.name} · ${tour.i + 1} / ${total}</span></div></div>
      <p>${s.say}</p>
      <div class="tour-btns">
        ${skippable ? '<button class="btn btn-text btn-sm" data-tour="skip">건너뛰기</button>' : '<span class="small muted">첫 안내는 끝까지 함께해요</span>'}
        ${s.do ? '<span class="tour-do">👆 반짝이는 곳을 눌러 봐요</span>' : `<button class="btn btn-primary btn-sm" data-tour="next">${tour.i === total - 1 ? '좋아요' : '다음'}</button>`}
      </div>
    </div>`;
  tourPlace.el = el;
  tourPlace.free = free;
  placeTour();
  if (el && firstDraw && !el.closest('#tabbar')) fitTallTarget(el, root.querySelector('.tour-tip'));
  watchTourTarget(el);
  const nb = root.querySelector('[data-tour="next"]');
  if (nb) nb.focus({ preventScroll: true });
}

/* 강조 창 자리 맞추기 (2026-12-12 버그 수정)
   예전에는 그릴 때 한 번만 자리를 재서, 화면을 내리거나(스크롤) 화면이 들어오는 움직임·이미지 로딩으로
   칸이 움직이면 강조 창이 엉뚱한 곳에 남았어요. 이제 화면이 움직일 때마다 짚은 곳의 지금 자리로 다시 맞춰요. */
const tourPlace = { el: null, free: false, scrolledFor: null, raf: 0, ro: null };
function placeTour() {
  tourPlace.raf = 0;
  const root = document.getElementById('tour-root');
  if (!root || tour.i < 0) return;
  const el = tourPlace.el;
  if (el && !document.contains(el)) { requestAnimationFrame(drawTour); return; } // 화면을 새로 그려서 짚을 곳이 바뀌었어요
  const tb = document.getElementById('tabbar');
  const tbH = tourPlace.free && tb && !tb.hidden ? tb.getBoundingClientRect().height : 0;
  const H = window.innerHeight - tbH, W = window.innerWidth;
  const pad = 6, r = el ? el.getBoundingClientRect() : null;
  const hole = r ? { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 } : null;
  const set = (node, box) => { if (node) Object.assign(node.style, box); };
  set(root.querySelector('.tour-hole'), hole ? { left: hole.x + 'px', top: hole.y + 'px', width: hole.w + 'px', height: hole.h + 'px' } : {});
  const parts = root.querySelectorAll('.tour-block.part');
  if (parts.length === 4 && hole) {
    const top = Math.max(0, hole.y), bottom = Math.max(top, Math.min(H, hole.y + hole.h));
    [
      { left: '0px', top: '0px', width: W + 'px', height: top + 'px' },
      { left: '0px', top: bottom + 'px', width: W + 'px', height: Math.max(0, H - bottom) + 'px' },
      { left: '0px', top: top + 'px', width: Math.max(0, hole.x) + 'px', height: (bottom - top) + 'px' },
      { left: (hole.x + hole.w) + 'px', top: top + 'px', width: Math.max(0, W - hole.x - hole.w) + 'px', height: (bottom - top) + 'px' },
    ].forEach((box, i) => set(parts[i], box));
  } else {
    root.querySelectorAll('.tour-block:not(.part)').forEach(b => { b.style.bottom = tbH ? tbH + 'px' : ''; });
  }
  // 말풍선: 짚은 곳 아래가 넉넉하면 아래, 아니면 위. 어느 쪽이든 화면 밖으로 나가지 않게 해요
  const tip = root.querySelector('.tour-tip');
  if (!tip) return;
  const tipH = tip.offsetHeight, m = 12;
  let top;
  if (!hole) top = H / 2 - tipH / 2;
  else if (hole.y + hole.h + m + tipH <= H - m) top = hole.y + hole.h + m;
  else if (hole.y - m - tipH >= m) top = hole.y - m - tipH;
  else top = hole.y > H / 2 ? m : H - m - tipH; // 짚은 곳이 화면보다 크면: 시작 부분(위쪽)이 보이게 말풍선은 아래 끝에
  tip.style.top = clamp(top, m, Math.max(m, H - m - tipH)) + 'px';
}
/* 짚은 곳이 커서 가운데에 두면 말풍선이 위아래 어디에도 안 들어갈 때: 짚은 곳을 화면 위쪽에 붙여 아래에 말풍선 자리를 만들어요 */
function fitTallTarget(el, tip) {
  if (!tip) return;
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
  if (t.bottom <= r.top || t.top >= r.bottom) return; // 이미 겹치지 않아요
  const tb = document.getElementById('tabbar');
  const tbH = tourPlace.free && tb && !tb.hidden ? tb.getBoundingClientRect().height : 0;
  const H = window.innerHeight - tbH, m = 12, pad = 6;
  if (r.height + pad * 2 + t.height + m * 3 > H) return; // 위로 붙여도 다 안 들어가면 그대로 둬요 (말풍선은 화면 안에 있어요)
  window.scrollBy(0, r.top - pad - m);
  placeTour();
}
const schedulePlaceTour = () => { if (tour.i >= 0 && !tourPlace.raf) tourPlace.raf = requestAnimationFrame(placeTour); };
/* 짚은 곳의 크기가 바뀌면(이미지 로딩, 글자 바뀜) 다시 맞춰요 */
function watchTourTarget(el) {
  if (typeof ResizeObserver === 'undefined') return;
  if (!tourPlace.ro) tourPlace.ro = new ResizeObserver(schedulePlaceTour);
  tourPlace.ro.disconnect();
  if (el) tourPlace.ro.observe(el);
  tourPlace.ro.observe(document.body);
}
// 스크롤은 안쪽 칸(가로로 넘기는 목록 등)에서 일어나도 잡도록 capture 로 들어요
window.addEventListener('scroll', schedulePlaceTour, { capture: true, passive: true });
if (window.visualViewport) { visualViewport.addEventListener('resize', schedulePlaceTour); visualViewport.addEventListener('scroll', schedulePlaceTour); }
document.addEventListener('animationend', e => { if (e.target && e.target.id === 'view') schedulePlaceTour(); }); // 화면이 들어오는 움직임(view-in)이 끝나면
/* 해보기 단계: 짚은 곳을 누르면 앱이 그 동작을 한 뒤 다음 단계로 */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-tour]');
  if (b) {
    if (b.dataset.tour === 'skip') return endGuide(false);
    if (b.dataset.tour === 'next') return nextStep();
  }
  const s = curStep(), g = curGuide();
  if (s && g && !g.must && e.target.closest && e.target.closest('#tabbar')) {
    const t = s.do && s.sel ? findTarget(s.sel) : null;
    if (!(t && t.contains(e.target))) { pauseGuide(); return; } // 다른 탭으로 가요: 안내는 멈춰 둬요
  }
  if (!s || !s.do || !s.sel || tour.busy) return;
  const el = findTarget(s.sel);
  if (el && el.contains(e.target)) {
    tour.busy = true;
    setTimeout(() => { tour.busy = false; if (curStep() === s) nextStep(); }, 80);
  }
}, true);
document.addEventListener('keydown', e => {
  const s = curStep();
  if (!s) return;
  const g = curGuide();
  if (e.key === 'Escape' && (!g.must || tour.replay)) { e.stopPropagation(); endGuide(false); }
  if (e.key === 'Tab' && !s.do && g.must) { // 첫 안내 말하기 단계: 안내 상자 안에서만 돌아요
    const bs = [...document.querySelectorAll('#tour-root button')];
    if (!bs.length) return;
    const i = bs.indexOf(document.activeElement);
    e.preventDefault();
    bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
  }
}, true);
let tourResize = null;
window.addEventListener('resize', () => { if (tour.i >= 0) { clearTimeout(tourResize); tourResize = setTimeout(drawTour, 120); } });
(function watchModals() { // 창이 열리면 안내를 숨기고, 닫히면 다시 그려요
  const m = document.getElementById('modal-root');
  if (!m || typeof MutationObserver === 'undefined') return;
  new MutationObserver(() => { if (tour.i >= 0) setTimeout(drawTour, 60); else setTimeout(() => { const u = me(); if (u) guideAuto(u); }, 80); }).observe(m, { childList: true });
})();

/* render() 가 끝날 때마다 불러요: 진행 중인 안내를 다시 그리거나, 처음 들어온 화면의 안내를 시작해요 */
function guideAfterRender(u) {
  if (tour.i >= 0) { requestAnimationFrame(drawTour); return; }
  guideAuto(u);
}
function guideAuto(u) {
  if (!u || !u.guide || tour.i >= 0 || modalOpen() || u.active || state.levelUps.length) return;
  if (!u.tourDone) { if (state.view === 'home') setTimeout(() => { if (tour.i < 0 && !modalOpen()) guideStart('first'); }, 400); return; } // 첫 안내는 꼭 끝까지
  // 저절로 뜨는 기능 안내는 접속마다 하나만 (멈춘 안내는 그 하나로 쳐서 이어서 보여줘요)
  const g = GUIDES.find(x => !x.must && x.view === state.view && (!x.when || x.when()) && guideOpen(u, x) && !guideSeen(u, x.id)
    && (!state.guideShown || state.guideShown === x.id || x.onAction));
  if (g) setTimeout(() => {
    if (tour.i >= 0 || modalOpen() || state.view !== g.view || (g.when && !g.when())) return;
    state.guideShown = g.id;
    guideStart(g.id);
  }, 450);
}

/* ---------------------------------------------------------
   G5. 설정 › 헬냥이 안내서
   --------------------------------------------------------- */
function guideCard(u) {
  const t = guideTitleOf(u), n = GUIDES.filter(g => guideDone(u, g.id)).length;
  return `<section class="card guide-card">
    <div class="card-head"><h3>${GUIDE_BOOK.emoji} 헬냥이 안내서</h3><span class="small muted num">${n} / ${GUIDES.length}</span></div>
    <p class="small muted" style="margin:-4px 0 10px">레벨이 오르면 새 기능이 열리고 헬냥이가 알려 줘요. 여기서 골라 다시 볼 수 있어요.${t ? ` 지금 칭호: <b>${t.badge} ${t.name}</b>` : ''}</p>
    <div class="guide-titles">${GUIDE_TITLES.map(x => `<span class="gt${u.guide.titles.includes(x.name) ? ' got' : ''}">${u.guide.titles.includes(x.name) ? x.badge : '🔒'} ${x.name}</span>`).join('')}<span class="gt${u.guide.book ? ' got' : ''}">${u.guide.book ? GUIDE_BOOK.emoji : '🔒'} ${GUIDE_BOOK.name}</span></div>
    ${GUIDE_GROUPS.map(([tab, label]) => {
      const list = GUIDES.filter(g => g.tab === tab);
      if (!list.length) return '';
      return `<h4 class="guide-group">${label}</h4><ul class="list guide-list">${list.map(g => {
        const open = guideOpen(u, g), done = guideDone(u, g.id), skipped = u.guide.skipped[g.id] != null;
        return `<li><span class="li-icon" aria-hidden="true">${open ? g.emoji : '🔒'}</span><span class="li-main"><span class="li-title">${g.name}</span>
          <span class="li-sub">${!open ? lockText(g.unlock) : done ? '✔ 끝냄' : skipped ? '건너뜀 · 다시 보면 칭호에 들어가요' : '아직 안 봤어요'}</span></span>
          ${open ? `<button class="btn btn-ghost btn-sm" data-action="guide-replay" data-id="${g.id}">${done ? '다시 보기' : '보기'}</button>` : ''}</li>`;
      }).join('')}</ul>`;
    }).join('')}
  </section>`;
}
/* 안내서 묶음: 하단 탭 순서대로 (QA 2026-12-12: 안내가 많아서 한 줄로 늘어놓으면 찾기 어려워요. 함께·친구는 같은 묶음) */
const GUIDE_GROUPS = [['basic', '🐾 처음 시작'], ['home', '🏠 홈'], ['exercise', '🏃 운동'], ['together', '🤝 함께 (친구·리그·레이드)'], ['dream', '🌙 꿈 (뽑기·상점·교환소)']];
const GUIDE_AGAIN = '📖 지금 본 안내는 내 얼굴 › 헬냥이 안내서에서 언제든 다시 볼 수 있어요.';

/* ---------------------------------------------------------
   G6. 버튼 동작
   --------------------------------------------------------- */
Object.assign(featureActions, {
  'tour-start': () => guideStart('first', true),
  'guide-replay': el => guideStart(el.dataset.id, true),
  'guide-after-first': () => afterFirstGuide(),
  'guide-goto': el => { closeModal(); go(el.dataset.view); },
  locked: el => { const x = UNLOCKS[el.dataset.id]; if (x) toast(`🔒 ${x.name}은(는) Lv ${x.lv}에 열려요. 운동해서 레벨을 올려 보라냥!`); },
  'guide-free-pull': () => {
    const u = me(), r = guideFreePull(u);
    if (!r) return;
    saveDB();
    Sound.play('pull');
    openModal(pullResultHTML([r], 'standard'));
  },
});
