/* =========================================================
   트윈핏(Twinfit) 웹 — 기획 데이터
   docs/기능_아이디어.md 에서 정한 값과, 아직 정하지 않아 임시로 넣은 값을 모아 둔 파일이에요.
   - [확정] 표시: 기획 문서에서 결정한 값이에요. 바꾸려면 문서도 같이 고쳐 주세요.
   - [임시] 표시: 기획에서 아직 정하지 않아 임시로 넣은 값이에요. 결정되면 여기만 바꾸면 돼요.
   ========================================================= */
'use strict';

const DAY_MS = 86400000;

/* ---------------------------------------------------------
   재화 [확정]: 코인(기본), 구름담요(유료), 꿈조각(교환 전용)
   --------------------------------------------------------- */
const CURRENCY = {
  coins:    { name: '코인',     icon: '냥', unit: '코인' },
  blankets: { name: '구름담요', icon: '☁', unit: '개' },
  shards:   { name: '꿈조각',   icon: '✧', unit: '개' },
};
// 상단 재화 칩을 누르면 나오는 설명 (2026-12-12, 기능_아이디어.md '재화' 결정을 쉬운 말로) [문구 임시]
const CURRENCY_INFO = {
  coins: {
    desc: '운동하면 모이는 기본 재화예요. 1kcal를 태우면 1코인이에요.',
    earn: ['운동 (1kcal = 1코인)', '출석·퀘스트·산책', '리그·친구 보상, 레벨 업'],
    spend: ['냥냥 스토어에서 냥이 방 물건', '상시 꿈 뽑기', '교환소에서 나온 지 1주 지난 한정 꿈', '출석 보호권'],
  },
  blankets: {
    desc: '폭신한 담요를 덮으면 더 특별한 꿈(한정 꿈)을 꿔요.',
    earn: ['일일 퀘스트', '광고 보기 (하루 3번)', '월정액·결제', '한정 꿈이 겹치면 돌려받아요'],
    spend: ['한정 꿈 뽑기'],
  },
  shards: {
    desc: '이미 꾼 꿈을 또 꾸면 꿈이 부서져서 꿈조각이 돼요.',
    earn: ['상시 꿈 뽑기에서 겹친 꿈'],
    spend: ['교환소에서 원하는 꿈(스킨·배경)으로 바꾸기'],
  },
};

/* ---------------------------------------------------------
   등급 (템 랭크)
   shard: 무료 가챠 중복 시 받는 꿈조각 [확정]
   shardPrice: 교환소 가격 (꿈조각) [확정]
   refund: 유료 가챠 중복 시 돌려주는 구름담요 [임시] 꿈조각과 같은 수로 뒀어요
   bonus: 장착하면 붙는 능력치 [확정 2026-12-11]: 운동 코인과 경험치에 같은 % 보너스
   --------------------------------------------------------- */
const RANKS = {
  normal: { name: '노멀', shard: 5,   shardPrice: 25,  refund: 5,   bonus: 0.02 },
  rare:   { name: '레어', shard: 15,  shardPrice: 75,  refund: 15,  bonus: 0.04 },
  epic:   { name: '에픽', shard: 40,  shardPrice: 200, refund: 40,  bonus: 0.07 },
  legend: { name: '전설', shard: 100, shardPrice: 500, refund: 100, bonus: 0.10 },
};
const RANK_ORDER = ['normal', 'rare', 'epic', 'legend'];
const NEW_CHARACTER_SHARD_PRICE = 1000; // [확정] 새 캐릭터 교환가 (전설 스킨의 2배)

/* ---------------------------------------------------------
   캐릭터 [확정: 헬냥이가 첫 캐릭터, 다른 동물·식물·물건은 별도 캐릭터]
   새 캐릭터는 아직 정해지지 않아서 '준비 중' 자리만 둬요.
   --------------------------------------------------------- */
const CHARACTERS = [
  { id: 'hellnyang', name: '헬냥이', kind: '고양이', ready: true },
  { id: 'next', name: '새 친구', kind: '준비 중', ready: false },
];

/* ---------------------------------------------------------
   스킨 (10번 털색·품종, 18번 다른 동물 꿈 스킨)
   세계관 [확정]: 운동 후 잠든 헬냥이가 꿈속에서 다른 동물로 변해요.
   pal: 그림 색, ears: 귀 모양(cat/fox/dog/rabbit/round/none), tail: 꼬리(cat/short/puff/bushy)
   model3d: 홈 방 3D 모델이 있는 스킨(cat3d.js SKIN3D). 없으면 3D 대신 2D 그림으로 보여요
   이름·색·이야기는 [임시] 콘텐츠예요.
   --------------------------------------------------------- */
const SKINS = [
  { id: 'basic', name: '치즈 헬냥이', rank: null, type: '기본',
    story: '운동을 좋아하는 치즈색 고양이. 땀 흘린 날엔 꿈도 달콤하다냥.' },
  { id: 'gray', name: '구름 회색냥', rank: 'normal', type: '염색',
    pal: { body: '#C9CED6', belly: '#F2F4F7', stripe: '#9AA3AF' },
    story: '비 오는 날 창밖을 보다 털이 구름색으로 물들었대요.' },
  { id: 'white', name: '우유 흰냥', rank: 'normal', type: '염색',
    pal: { body: '#FFFFFF', belly: '#FFF4EA', stripe: '#F1DCCB' },
    story: '고양이 우유를 너무 많이 마신 날 꾼 꿈이에요.' },
  { id: 'black', name: '먹물 검은냥', rank: 'normal', type: '염색',
    pal: { body: '#4C4548', belly: '#6E6669', stripe: '#3A3436', line: '#231C1E', ear: '#E9A1B0' },
    story: '밤 산책을 좋아하는 헬냥이의 그림자 같은 모습.' },
  { id: 'calico', name: '삼색냥', rank: 'rare', type: '품종',
    pal: { body: '#FFF8F0', belly: '#FFFFFF', stripe: '#E8955A', patch: '#E8955A', patch2: '#4C4548' },
    story: '세 가지 색 털을 가진 행운의 고양이. 운동 운도 따른대요.' },
  { id: 'tuxedo', name: '턱시도냥', rank: 'rare', type: '품종',
    pal: { body: '#3D3638', belly: '#FFFFFF', stripe: '#3D3638', line: '#221C1E', ear: '#E9A1B0' },
    story: '언제나 정장 차림. 헬스장에서도 예의를 지킨다냥.' },
  { id: 'siamese', name: '샴냥', rank: 'rare', type: '품종',
    pal: { body: '#F6E8D6', belly: '#FFF8EE', stripe: '#F6E8D6', earFill: '#7A5A48', ear: '#9C7560', paw: '#7A5A48' },
    stripes: false, story: '파란 눈이 반짝이는 우아한 꿈. 요가를 제일 좋아해요.' },
  { id: 'dog', name: '꿈속 강아지', rank: 'epic', type: '꿈', ears: 'dog', tail: 'short',
    pal: { body: '#E8C49A', belly: '#FFF3E2', ear: '#B98A5E' }, stripes: false,
    story: '산책을 백 번 다녀온 날, 헬냥이는 꼬리를 흔드는 강아지가 됐어요.' },
  { id: 'rabbit', name: '꿈속 토끼', rank: 'epic', type: '꿈', ears: 'rabbit', tail: 'puff',
    pal: { body: '#FFFFFF', belly: '#FFF4F6', ear: '#FFC2CF' }, stripes: false,
    story: '줄넘기 꿈을 꾸다 깡충깡충 토끼가 됐대요.' },
  { id: 'turtle', name: '꿈속 거북', rank: 'epic', type: '꿈', ears: 'none', tail: 'short', model3d: true,
    pal: { body: '#98D4B6', belly: '#F1E2A6', stripe: '#98D4B6', line: '#2F5E4A' }, stripes: false,
    story: '수영장에서 백 바퀴를 돈 날, 헬냥이는 수경을 쓴 거북이가 됐어요. 느려도 끝까지 가요.' },
  // 한정 (전설) — 림버스식: 첫 1주는 유료 가챠로만, 1주 뒤부터 코인·꿈조각으로도
  { id: 'fox', name: '겨울잠 여우', rank: 'legend', type: '한정 꿈', limited: true, ears: 'fox', tail: 'bushy',
    pal: { body: '#F28C3A', belly: '#FFF4E6', ear: '#FFE3C8', stripe: '#F28C3A' }, stripes: false,
    story: '눈 덮인 숲을 달리는 꿈. 구름담요를 덮은 밤에만 찾아와요.' },
  { id: 'panda', name: '대나무 판다', rank: 'legend', type: '한정 꿈', limited: true, ears: 'round', tail: 'short',
    pal: { body: '#FFFFFF', belly: '#FFFFFF', earFill: '#2E2A2B', ear: '#2E2A2B', eyePatch: '#2E2A2B', paw: '#2E2A2B' }, stripes: false,
    story: '대나무 숲에서 느긋하게 스트레칭하는 꿈. 움직임은 느려도 꾸준하대요.' },
  { id: 'bear', name: '꿀단지 곰', rank: 'legend', type: '한정 꿈', limited: true, ears: 'round', tail: 'short',
    pal: { body: '#A66E45', belly: '#E8C39E', earFill: '#A66E45', ear: '#E8C39E', line: '#4A2C1A' }, stripes: false,
    story: '꿀단지를 들고 스쿼트하는 꿈. 꿈에서도 하체 운동은 빼먹지 않아요.' },
  { id: 'koala', name: '나무늘보 코알라', rank: 'legend', type: '한정 꿈', limited: true, ears: 'round', earSize: 1.35, tail: 'short',
    pal: { body: '#AEB4BC', belly: '#E6E9ED', earFill: '#AEB4BC', ear: '#F3F4F6', nose: '#3A3436' }, stripes: false,
    story: '유칼립투스 나무에 매달려 턱걸이하는 꿈. 팔 힘이 세졌대요.' },
];

/* ---------------------------------------------------------
   배경 (1번) [확정]: 테마 배경·계절 배경 모두 유저가 바꿀 수 있고, 배경 스킨도 림버스식 판매
   계절 배경은 계절에 맞춰 자동으로 바뀌고, 원하면 한 배경으로 고정해요.
   이름·색은 [임시] 콘텐츠예요. 모양은 style.css 의 .room.bg-<id> 에 있어요.
   --------------------------------------------------------- */
const BACKGROUNDS = [
  { id: 'room',   name: '기본 방',      kind: 'theme',  free: true, story: '헬냥이가 처음 이사 온 아늑한 방.' },
  { id: 'spring', name: '봄 · 벚꽃 방', kind: 'season', free: true, months: [3, 4, 5],  story: '창밖에 벚꽃잎이 흩날려요.' },
  { id: 'summer', name: '여름 · 바람 방', kind: 'season', free: true, months: [6, 7, 8], story: '선풍기 바람에 수염이 살랑살랑.' },
  { id: 'autumn', name: '가을 · 단풍 방', kind: 'season', free: true, months: [9, 10, 11], story: '바스락 낙엽 소리가 들리는 계절.' },
  { id: 'winter', name: '겨울 · 눈 방', kind: 'season', free: true, months: [12, 1, 2], story: '창밖에 소복소복 눈이 쌓여요.' },
  { id: 'beach',  name: '바닷가 방',    kind: 'theme', rank: 'normal', story: '모래사장에서 하는 달리기는 두 배로 힘들대요.' },
  { id: 'forest', name: '숲속 오두막',  kind: 'theme', rank: 'rare',   story: '나무 냄새 가득한 오두막. 하이킹 뒤 쉬기 좋아요.' },
  { id: 'starry', name: '별밤 다락방',  kind: 'theme', rank: 'epic',   story: '지붕 창으로 별이 쏟아지는 다락방.' },
  // 한정 배경 (에픽) — 림버스식
  { id: 'aurora',  name: '오로라 설원',   kind: 'theme', rank: 'epic', limited: true, story: '겨울잠 여우가 사는 북쪽 하늘.' },
  { id: 'lantern', name: '등불 축제',     kind: 'theme', rank: 'epic', limited: true, story: '대나무 숲에 등불이 하나둘 켜지는 밤.' },
  { id: 'cloud',   name: '구름 위 침실',  kind: 'theme', rank: 'epic', limited: true, story: '구름담요가 만들어진다는 하늘 위 침실.' },
  { id: 'candy',   name: '사탕 나라',     kind: 'theme', rank: 'epic', limited: true, story: '모든 게 달콤하지만, 먹으면 운동을 해야 해요.' },
];

/* ---------------------------------------------------------
   한정 출시 (림버스식) [확정: 3주 주기, 첫 1주는 유료 가챠로만]
   BANNER_START: 첫 한정이 나오는 날 [임시]
   LIMITED_COIN_PRICE: 1주가 지난 한정을 코인으로 살 때 가격 [임시]
   --------------------------------------------------------- */
const BANNER_START = new Date(2026, 11, 7).getTime(); // 2026-12-07 (월)
const BANNER_DAYS = 21;
const LIMITED_PAID_ONLY_DAYS = 7;
const BANNERS = [
  { title: '겨울잠 여우의 꿈',   skin: 'fox',   bg: 'aurora' },
  { title: '대나무 숲 판다의 꿈', skin: 'panda', bg: 'lantern' },
  { title: '꿀단지 곰의 꿈',     skin: 'bear',  bg: 'cloud' },
  { title: '코알라의 낮잠 꿈',   skin: 'koala', bg: 'candy' },
];
/* 한정 코인 가격 (2026-12-12 결정)
   [확정] 코인 수입은 그대로 두고, 한정 가격을 '시즌 패스 + 매일 45분 운동하는 유저'의 3주 코인 수입에 맞춰요.
          그 유저가 3주마다 나오는 한정(전설 스킨 + 에픽 배경)을 1주 뒤 코인으로 모두 사면 수입의 약 15%만 남아요
          (가구·출석 보호권·상시 뽑기에 조금 쓸 여유). 꿈의 탑 패스 코인(한정 가격의 80%)도 이 수입에 들어가요.
   [임시] 숫자는 아래 COIN_REF 가정과 다른 보상 임시값으로 계산했어요. 보상 값을 바꾸면 단위 테스트가 가격과
          모델이 어긋났다고 알려줘요(coinIncomeModel, limitedPriceTarget). 전설:에픽 = 2.5:1 */
const LIMITED_COIN_PRICE = { legend: 46500, epic: 18600 }; // 3주 한정 합 65,100 (목표 limitedPriceTarget() ≈ 65,160)
/* 한정 꿈조각 가격 (2026-12-12 결정): 1주 지난 한정만 꿈조각 가격을 따로 올려요(상시 스킨·배경 가격은 RANKS 그대로).
   [확정] 상시 뽑기(500코인)를 돌려 중복 꿈조각으로 사도 코인으로 바로 사는 값과 비슷하게 맞춰요.
          상시 스킨을 다 모은 뒤에는 상시 뽑기 1회에 꿈조각이 평균 약 10.8개(62%×5 + 30%×15 + 8%×40) 나와서,
          전설 1,000개 ≈ 뽑기 93회 ≈ 46,300코인, 에픽 400개 ≈ 뽑기 37회 ≈ 18,500코인이에요.
   [임시] 숫자는 LIMITED_COIN_PRICE 와 상시 확률을 따라가요. 어긋나면 단위 테스트가 알려줘요. */
const LIMITED_SHARD_PRICE = { legend: 1000, epic: 400 };
// 기준 유저 가정 [임시]: 하루 45분 운동(1분 약 4kcal), 퀘스트·광고·출석·오늘의 스테이지(실내·야외)·3시간 산책 매일,
// 리그 2개 평균 175코인/주, 친구 응원 하루 4개·친구 퀘스트·대결(평균 100), 레벨 보상 하루 평균 75코인
const COIN_REF = { exMin: 45, kcalPerMin: 4, walkMin: 180, dailyStages: 2, leagueCoins: 175, cheersPerDay: 4, duelCoins: 100, levelCoinsPerDay: 75, leftover: 0.15 };

/* ---------------------------------------------------------
   가챠 (11·12번)
   cost [확정: 한정 1회 = 구름담요 150개, 상시 1회 = 500코인 (2026-12-11)]
   rates (%) — 한정은 [확정 2026-12-11: 전설 1·에픽 8], 상시 확률은 [임시]. 확률은 화면에 공개해요.
   pity [확정]: 100회 확정, 픽업이 바뀌어도 이월, 한정 스킨이 나오면 0으로
   --------------------------------------------------------- */
const GACHA = {
  limited: {
    name: '한정 꿈', currency: 'blankets', cost: 150, pity: 100, dup: 'blankets',
    rates: { legend: 1, epic: 8, rare: 28, normal: 63 }, // 레어·노멀 비율은 [임시]
    featuredBgShare: 0.5, // 에픽이 나왔을 때 한정 배경일 확률 [임시]
  },
  standard: {
    name: '상시 꿈', currency: 'coins', cost: 500, dup: 'shards',
    rates: { epic: 8, rare: 30, normal: 62 },
  },
};

/* ---------------------------------------------------------
   결제 상품 [확정] — 프로토타입이라 실제 결제는 하지 않고 '결제한 것으로' 처리해요.
   --------------------------------------------------------- */
const BLANKET_BUNDLES = [
  { id: 'b1500',  price: 1500,  amount: 150,  note: '가챠 1회' },
  { id: 'b7500',  price: 7500,  amount: 800,  note: '5회 + 덤 50개' },
  { id: 'b15000', price: 15000, amount: 1650, note: '10회 + 1회 덤' },
  { id: 'b30000', price: 30000, amount: 3450, note: '20회 + 3회 덤' },
  { id: 'b75000', price: 75000, amount: 9000, note: '50회 + 10회 덤' },
];
const MONTHLY_PASS = { price: 3000, days: 30, daily: 100 };           // 27번
const SEASON_PASS = { price: 5000, coinMult: 1.2 };                    // 28번 (시즌 2달)
const AD_REWARD = { perDay: 3, coins: 30, blankets: 15, seconds: 5 };  // 4번

// 시즌: 1~2월, 3~4월, … 두 달씩 [임시: 시즌 시작 달]
// 시즌 한정 치장템 [임시 콘텐츠]: 냥이 방 천장에 달리는 모빌
const SEASON_ITEMS = [
  { name: '눈꽃 모빌',   emoji: '❄️' }, // 1~2월
  { name: '벚꽃 모빌',   emoji: '🌸' }, // 3~4월
  { name: '무지개 모빌', emoji: '🌈' }, // 5~6월
  { name: '조개 모빌',   emoji: '🐚' }, // 7~8월
  { name: '단풍 모빌',   emoji: '🍁' }, // 9~10월
  { name: '반짝 별 모빌', emoji: '⭐' }, // 11~12월
];

/* ---------------------------------------------------------
   일퀘·주간퀘 (2번) [확정: 운동 시간·칼로리·앱 행동, 걸음 수 없음]
   일퀘 구름담요 합계 하루 50개 [확정]. 퀘스트 내용과 코인·보호권 보상은 [임시]
   metric: exMin(운동 분), kcal, meals, water, diary, exDays, appActions
   --------------------------------------------------------- */
const DAILY_QUESTS = [
  { id: 'd-time', title: '운동 20분 하기',  metric: 'exMin', goal: 20,  reward: { coins: 50, blankets: 20 } },
  { id: 'd-kcal', title: '150kcal 태우기', metric: 'kcal',  goal: 150, reward: { coins: 50, blankets: 15 } },
];
// 앱 행동 퀘스트는 날마다 하나씩 돌아가며 나와요
const DAILY_APP_QUESTS = [
  { id: 'd-meal',  title: '식단 1번 기록하기', metric: 'meals', goal: 1, reward: { coins: 20, blankets: 15 } },
  { id: 'd-water', title: '물 4잔 마시기',     metric: 'water', goal: 4, reward: { coins: 20, blankets: 15 } },
  { id: 'd-diary', title: '일기 쓰기',         metric: 'diary', goal: 1, reward: { coins: 20, blankets: 15 } },
];
const WEEKLY_QUESTS = [
  { id: 'w-days', title: '3일 운동하기',             metric: 'exDays',     goal: 3,   reward: { coins: 300 } },
  { id: 'w-time', title: '운동 150분 하기',          metric: 'exMin',      goal: 150, reward: { coins: 300, shields: 1 } },
  { id: 'w-app',  title: '식단·물·일기 10번 기록하기', metric: 'appActions', goal: 10,  reward: { coins: 200 } },
];

/* ---------------------------------------------------------
   출석 (3·23번) [확정: 누적·연속 보상 둘 다, 연속은 빠뜨리면 초기화, 보호권으로 막기]
   보상 수치와 보호권 가격은 [임시]
   --------------------------------------------------------- */
const ATTEND = {
  daily: { coins: 20 },
  // 이번 달 누적 출석
  monthly: [
    { days: 7,  reward: { coins: 200 } },
    { days: 14, reward: { shards: 25 } },
    { days: 21, reward: { coins: 500 } },
    { days: 28, reward: { shields: 1 } },
  ],
  // 연속 출석 (30일 뒤에는 30일마다 반복)
  streak: [
    { days: 3,  reward: { coins: 50 } },
    { days: 7,  reward: { coins: 150 } },
    { days: 14, reward: { coins: 300 } },
    { days: 30, reward: { shards: 40 } },
  ],
};
const SHIELD = { name: '출석 보호권', emoji: '🛡️', price: 300 }; // 55번 휴식일이 생겨서 500 → 300 [확정 2026-12-12]

/* ---------------------------------------------------------
   휴식일 (55번, 2026-12-12 결정)
   [임시] 주 2일 — QA(2026-12-12)에서 '주 5일 운동은 직장인에게 빡세다'는 의견이 나와 다시 고민 중. 정해질 때까지 2일로 둬요
   [확정] 요일 고정 + 이번 주만 옮기기, 둘을 합쳐 2주(14일)에 1번 변경, 옮기기는 전날까지(내일 이후 날로만)
   [확정] 휴식일에는 연속 출석·연속 운동이 끊기지 않고, 레이드 '운동 안 한 멤버'와 깨우기에서 빠져요
   [확정] 휴식일 일퀘 구름담요 합계 25개 (평소 50개). 휴식일에 운동하면 취소할지 물어보고, 취소하면 돌려받아요(변경으로 안 셈)
   휴식 퀘스트 내용·코인과 고양이 대사는 [임시]
   --------------------------------------------------------- */
const REST = {
  perWeek: 2, // [임시] 일주일 휴식일 수 (QA 2026-12-12 이후 고민 중)
  changeGapDays: 14,
  // 휴식일 일퀘: 스트레칭(스스로 체크) + 물 + 기록 하나(날마다 돌아가며). 구름담요 10 + 8 + 7 = 25 [확정 합계]
  quests: [
    { id: 'r-stretch', title: '가볍게 스트레칭 5분 하기', metric: 'stretch', goal: 1, self: true, reward: { coins: 20, blankets: 10 } },
    { id: 'r-water',   title: '물 4잔 마시기',           metric: 'water',   goal: 4, reward: { coins: 15, blankets: 8 } },
  ],
  rotate: [
    { id: 'r-diary', title: '오늘 기분 일기 쓰기', metric: 'diary', goal: 1, reward: { coins: 15, blankets: 7 } },
    { id: 'r-meal',  title: '식단 1번 기록하기',   metric: 'meals', goal: 1, reward: { coins: 15, blankets: 7 } },
  ],
  lines: [
    '오늘은 푹 쉬는 날이다냥. 쉬는 것도 운동이다냥 💤',
    '근육은 쉴 때 자란다냥… 쿨쿨…',
    '오늘은 낮잠 데이다냥. 물 많이 마시라냥 💧',
    '푹 쉬고 내일 같이 뛰자냥 💤',
  ],
};

/* ---------------------------------------------------------
   고양이 산책 (22번) [확정: 30분·1시간·2시간·3시간, 길수록 좋은 보상 확률↑]
   산책 조건·보상표·장소는 [임시]
   --------------------------------------------------------- */
const WALK_REQUIRE_MIN = 20; // 오늘 운동 20분을 채우면 산책을 보낼 수 있어요 (하루 1번)
const WALK_OPTIONS = [
  { min: 30,  place: '동네 골목',     coins: 40,  odds: { normal: 75, rare: 20, epic: 5,  legend: 0 } },
  { min: 60,  place: '근처 공원',     coins: 80,  odds: { normal: 60, rare: 28, epic: 10, legend: 2 } },
  { min: 120, place: '강변 산책로',   coins: 150, odds: { normal: 45, rare: 33, epic: 17, legend: 5 } },
  { min: 180, place: '뒷산 꼭대기',   coins: 220, odds: { normal: 30, rare: 37, epic: 25, legend: 8 } },
];
const SOUVENIRS = [
  { id: 'pebble',  name: '동글 조약돌',   emoji: '🪨', rank: 'normal', story: '손에 쥐면 딱 맞는 동그란 돌.' },
  { id: 'leaf',    name: '초록 나뭇잎',   emoji: '🍃', rank: 'normal', story: '바람에 날아와 헬냥이 코에 붙었대요.' },
  { id: 'acorn',   name: '도토리',        emoji: '🌰', rank: 'normal', story: '다람쥐가 깜빡 두고 간 도토리.' },
  { id: 'dandelion', name: '민들레',      emoji: '🌼', rank: 'normal', story: '후 불면 소원이 이뤄진대요.' },
  { id: 'clover',  name: '네잎클로버',    emoji: '🍀', rank: 'rare',   story: '한참을 엎드려 찾아낸 행운.' },
  { id: 'feather', name: '하늘색 깃털',   emoji: '🪶', rank: 'rare',   story: '파랑새가 떨어뜨리고 간 깃털.' },
  { id: 'shell',   name: '조개껍데기',    emoji: '🐚', rank: 'rare',   story: '귀에 대면 바다 소리가 나요.' },
  { id: 'marble',  name: '반짝 유리구슬', emoji: '🔮', rank: 'epic',   story: '안을 들여다보면 작은 꿈이 보여요.' },
  { id: 'candy',   name: '무지개 사탕',   emoji: '🍭', rank: 'epic',   story: '산책 친구에게 받은 선물. 아까워서 못 먹어요.' },
  { id: 'meteor',  name: '별똥별 조각',   emoji: '🌠', rank: 'legend', story: '뒷산 꼭대기에서 주운, 아직 따뜻한 별 조각.' },
];
const WALK_STORIES = [
  '{place}에서 나비를 쫓아 뛰어다녔다냥. 숨이 찼지만 기분은 최고였다냥!',
  '{place}에서 만난 할머니가 쓰다듬어 줬다냥. 따뜻한 손이었다냥.',
  '{place} 벤치에서 햇볕을 쬐다가 깜빡 졸았다냥.',
  '{place}에서 비둘기랑 달리기 시합을 했다냥. 아깝게 졌다냥!',
  '{place}에서 반짝이는 걸 발견했다냥. 주머니에 쏙 넣어 왔다냥.',
  '{place}에서 강아지 친구를 사귀었다냥. 다음에 또 만나기로 했다냥.',
  '{place}에서 계단 오르기를 열 번 했다냥. 다리가 튼튼해졌다냥!',
];

/* ---------------------------------------------------------
   손님 도감 (25번) [임시 콘텐츠]: 방에 있는 물건에 따라 손님이 놀러 와요
   --------------------------------------------------------- */
const GUESTS = [
  { id: 'spot',      name: '길냥이 얼룩이',     emoji: '🐈',  needs: ['ball'],  story: '털실 공 굴러가는 소리를 듣고 창문으로 들어왔어요.' },
  { id: 'kitten',    name: '아기 고양이 꼬물이', emoji: '🐱',  needs: ['milk'],  story: '우유 냄새를 맡고 쪼르르 달려왔어요.' },
  { id: 'squirrel',  name: '다람쥐 도토리',     emoji: '🐿️', needs: ['toy'],   story: '장난감 쥐를 친구로 착각했대요.' },
  { id: 'puppy',     name: '옆집 강아지 멍순이', emoji: '🐕',  needs: ['gold'],  story: '금메달을 보고 시합하자며 찾아왔어요.' },
  { id: 'sparrow',   name: '참새 짹짹이',       emoji: '🐦',  needs: ['plant'], story: '화분에서 쉬어 가는 단골손님.' },
  { id: 'hedgehog',  name: '고슴도치 밤톨이',   emoji: '🦔',  needs: ['frame'], story: '액자 속 그림을 구경하러 왔어요.' },
  { id: 'butterfly', name: '나비 팔랑이',       emoji: '🦋',  needs: ['plant', 'frame'], story: '꽃과 그림이 모두 있는 방만 찾는 까다로운 손님.' },
];
const GUEST_VISIT_CHANCE = 0.7; // 하루에 손님이 올 확률 [임시]

/* ---------------------------------------------------------
   치장 보관함 · 방 배치 저장 (71번, 2026-12-13 결정) — decor.js
   [확정] 방 치장 전부(상점 가구·보상 소품·시즌 모빌·산책 기념품)는 보관함 ↔ 방. 새 물건은 늘 보관함으로.
   [확정] 방 칸 수는 레벨 + 코인 확장, 배치 저장 칸은 기본 + 코인 + 월정액 중 추가. 숫자는 [임시] (B안)
   --------------------------------------------------------- */
const DECOR = {
  baseSlots: 5,                          // [임시] 처음 방 칸 수
  slotEveryLv: 5,                        // [임시] 5레벨마다 +1칸
  slotCoinMax: 10,                       // [임시] 코인으로 늘릴 수 있는 칸
  slotCoinPrice: k => 200 + 100 * k,     // [임시] k번째로 사는 칸(0부터): 200·300·…·1,100코인
  presetBase: 2,                         // [임시] 배치 저장 기본 칸
  presetCoinPrices: [500, 1000, 1500],   // [임시] 코인으로 여는 배치 저장 칸
  presetMonthly: 2,                      // [임시] 월정액 중에 더 생기는 배치 저장 칸
};

/* ---------------------------------------------------------
   식단 (6번) [확정: 버튼 3개 / 음식 검색+칼로리 / 사진 기록]
   음식 칼로리는 1인분 대략값이에요 [임시]
   --------------------------------------------------------- */
const MEAL_TAGS = {
  healthy: { name: '건강식', emoji: '🥗' },
  normal:  { name: '보통',   emoji: '🍚' },
  snack:   { name: '간식',   emoji: '🍪' },
};
const FOODS = [
  ['현미밥 1공기', 290, 'healthy'], ['쌀밥 1공기', 300, 'normal'], ['닭가슴살 100g', 110, 'healthy'],
  ['샐러드 1접시', 150, 'healthy'], ['고구마 1개', 130, 'healthy'], ['바나나 1개', 90, 'healthy'],
  ['사과 1개', 100, 'healthy'], ['삶은 달걀 1개', 75, 'healthy'], ['두부 반 모', 130, 'healthy'],
  ['그릭요거트 1컵', 120, 'healthy'], ['오트밀 1그릇', 150, 'healthy'], ['연어 100g', 200, 'healthy'],
  ['미역국 1그릇', 100, 'healthy'], ['우유 1컵', 130, 'healthy'], ['김치찌개 1인분', 250, 'normal'],
  ['된장찌개 1인분', 200, 'normal'], ['순두부찌개 1인분', 350, 'normal'], ['비빔밥 1그릇', 550, 'normal'],
  ['김밥 1줄', 450, 'normal'], ['라면 1개', 500, 'normal'], ['짜장면 1그릇', 700, 'normal'],
  ['짬뽕 1그릇', 690, 'normal'], ['칼국수 1그릇', 600, 'normal'], ['냉면 1그릇', 550, 'normal'],
  ['삼겹살 1인분', 650, 'normal'], ['제육볶음 1인분', 450, 'normal'], ['돈가스 1인분', 750, 'normal'],
  ['샌드위치 1개', 350, 'normal'], ['아메리카노 1잔', 10, 'normal'], ['카페라테 1잔', 190, 'normal'],
  ['떡볶이 1인분', 480, 'snack'], ['치킨 반 마리', 1000, 'snack'], ['피자 1조각', 280, 'snack'],
  ['햄버거 1개', 550, 'snack'], ['콜라 1캔', 140, 'snack'], ['아이스크림 1개', 250, 'snack'],
  ['과자 1봉지', 500, 'snack'], ['초콜릿 1개', 250, 'snack'], ['케이크 1조각', 350, 'snack'], ['도넛 1개', 300, 'snack'],
].map(([name, kcal, tag]) => ({ name, kcal, tag }));

/* 간식을 많이 먹은 날 (간식 2번 이상, 건강식보다 많을 때) 배가 볼록해져요.
   그날 운동을 이만큼 하면 배가 다시 쏙 들어가요 [임시] */
const SNACK_WALKOFF_MIN = 20;

/* 물 마시기 (26번) [임시: 하루 목표 8잔, 1잔 250ml] */
const WATER_GOAL = 8;

/* ---------------------------------------------------------
   일기 (15번) [확정: 자유롭게 쓰기, 감정 스티커, 마무리 질문은 답할지 선택]
   --------------------------------------------------------- */
const STICKERS = [
  { id: 'smile', emoji: '😊', name: '좋아요' }, { id: 'yay', emoji: '😆', name: '신나요' },
  { id: 'calm', emoji: '😌', name: '편안해요' }, { id: 'proud', emoji: '🥰', name: '뿌듯해요' },
  { id: 'strong', emoji: '💪', name: '힘나요' }, { id: 'tired', emoji: '😴', name: '피곤해요' },
  { id: 'sad', emoji: '😢', name: '속상해요' }, { id: 'angry', emoji: '😤', name: '화나요' },
];
const DIARY_QUESTIONS = [
  '오늘 나를 칭찬하고 싶은 점은?', '오늘 몸이 가장 가벼웠던 순간은?', '내일의 나에게 한마디 한다면?',
  '오늘 고마웠던 사람은?', '오늘 먹은 것 중 가장 맛있었던 건?', '요즘 운동하면서 달라진 점은?',
  '오늘 하루를 한 단어로 표현하면?', '지금 가장 해 보고 싶은 운동은?',
];

/* ---------------------------------------------------------
   경험치 · 레벨 (2026-12-11 결정)
   [확정] 경험치는 운동 + 앱 행동으로 쌓여요. 운동 1분 = 경험치 10.
   [확정] 레벨 보상은 재화 + 칭호·배지. 스킨 등급 능력치는 코인과 경험치에 같은 %.
   앱 행동 경험치·하루 한도, 레벨 곡선, 보상 수치, 칭호 이름은 [임시]
   --------------------------------------------------------- */
const EXP_PER_MIN = 10;
const EXP_ACTIONS = {
  attend: { exp: 30, perDay: 1, name: '출석' },
  meal:   { exp: 10, perDay: 3, name: '식단 기록' },
  water:  { exp: 5,  perDay: 8, name: '물 마시기' },
  diary:  { exp: 20, perDay: 1, name: '일기' },
  daily:  { exp: 20, name: '일일 퀘스트' },  // 퀘스트는 받을 때마다 (퀘스트 수가 한도예요)
  weekly: { exp: 50, name: '주간 퀘스트' },
};
// 레벨 L → L+1 에 필요한 경험치: 200 + 100 × (L − 1). 하루 30분 운동 + 앱 행동이면 약 400이에요.
const expToNext = level => 200 + 100 * (level - 1);
// 레벨이 오를 때마다 코인, 5레벨마다 구름담요(가챠 1회분)
const LEVEL_REWARD = level => (level % 5 === 0 ? { coins: 100 + level * 10, blankets: 150 } : { coins: 100 + level * 10 });
const TITLES = [
  { lv: 1,  name: '새싹 운동냥',   badge: '🌱' },
  { lv: 5,  name: '꾸준 운동냥',   badge: '🐾' },
  { lv: 10, name: '땀방울 운동냥', badge: '💧' },
  { lv: 15, name: '탄탄 운동냥',   badge: '💪' },
  { lv: 20, name: '철인 운동냥',   badge: '🏅' },
  { lv: 30, name: '전설의 운동냥', badge: '👑' },
  { lv: 40, name: '별빛 운동냥',   badge: '🌟' },
];

/* ---------------------------------------------------------
   기능 해금 · 헬냥이 안내서 (29번 첫 안내 확장, 2026-12-12 결정)
   [확정] 레벨로 해금, 잠긴 기능은 🔒 + 열리는 레벨 표시, 해금 순서 C안(꿈·상점은 처음부터)
   [확정] 짧은 첫 안내(꼭 끝까지) + 기능이 열릴 때 헬냥이 대화형 · 직접 해보기 안내(건너뛸 수 있어요)
   [확정] 보상은 치장만: 단계 칭호 + 다 끝내면 방 소품. 꿈 안내 때 무료 뽑기 1회(천장에 안 세요)
   [확정] 이미 쓰던 계정은 전부 열고, 안내는 그 화면에 처음 들어갈 때
   칭호·소품 이름과 안내 대사는 [임시]
   Lv1 에 열린 것: 냥이 방·출석·퀘스트·운동·기록(식단·물·일기)·체중·꿈(뽑기·꾸미기)·상점·휴식일·설정
   --------------------------------------------------------- */
const UNLOCKS = {
  walk:     { lv: 2, name: '산책·손님 도감',   emoji: '🐾', view: 'walk' },
  stage:    { lv: 3, name: '스테이지',         emoji: '⚔️', view: 'stage' },
  friends:  { lv: 4, name: '친구',             emoji: '💌', view: 'friends' },
  league:   { lv: 4, name: '주간 리그',        emoji: '🏆', view: 'league' },
  tower:    { lv: 5, name: '꿈의 탑',          emoji: '🗼', view: 'stage' },
  rival:    { lv: 5, name: '친구 기록 경쟁',   emoji: '📜', view: 'friends' },
  exchange: { lv: 5, name: '교환소',           emoji: '🔁', view: 'dream' },
  raid:     { lv: 6, name: '협동 레이드·그룹', emoji: '🐳', view: 'raid' },
};
// 안내 칭호: 첫 안내 → 안내 절반 → 전부. 전부 끝내면 방 소품도 줘요 [임시 이름]
const GUIDE_TITLES = [
  { need: 'first', name: '신입 집사',   badge: '🎒' },
  { need: 'half',  name: '꼬마 집사',   badge: '📘' },
  { need: 'all',   name: '베테랑 집사', badge: '🎓' },
];
const GUIDE_BOOK = { name: '헬냥이 안내서', emoji: '📖' };

/* ---------------------------------------------------------
   가상 주간 리그 (7·23번을 웹에서 미리 보기) — 진짜 그룹 경쟁은 서버가 필요해서, 지금은 봇과 겨뤄요.
   [확정] 리그 2개: 하드 리그(운동량 그대로) · 노말 리그(각자 목표 달성률), 두 리그 기록을 모두 비교해 봐요.
   [확정] 주간 리그, 승급·강등 (듀오링고 참고)
   티어·인원·승급/강등 인원·봇 세기·보상은 [임시]. 보상은 재화 설계를 건드리지 않게 코인만 줘요.
   --------------------------------------------------------- */
const LEAGUE_TIERS = [
  { name: '브론즈',   emoji: '🥉' },
  { name: '실버',     emoji: '🥈' },
  { name: '골드',     emoji: '🥇' },
  { name: '플래티넘', emoji: '💠' },
  { name: '다이아',   emoji: '💎' },
];
const LEAGUE_KINDS = {
  hard:   { name: '하드 리그', desc: '이번 주 운동량(kcal)을 그대로 겨뤄요', unit: 'kcal' },
  normal: { name: '노말 리그', desc: '각자 정한 주간 운동 목표를 얼마나 채웠는지(%)로 겨뤄요', unit: '%' },
};
const LEAGUE = {
  size: 15,          // 한 조 인원 (나 + 봇 14)
  promote: 3,        // 위에서 3명 승급
  demote: 3,         // 아래에서 3명 강등
  // 티어별 봇의 한 주 기록 기준값 (하드: kcal, 노말: 달성률 %). 봇마다 0.3~1.6배로 흩어져요.
  botBase: { hard: [500, 800, 1200, 1700, 2300], normal: [40, 55, 70, 85, 100] },
  rewards: [ // 순위 → 코인
    { upTo: 1, coins: 400 }, { upTo: 3, coins: 250 }, { upTo: 7, coins: 120 }, { upTo: 15, coins: 40 },
  ],
  weeklyGoalDefault: 150, // 노말 리그의 주간 운동 목표 기본값(분). 바꾸면 다음 주부터 적용돼요.
};
const BOT_NAMES = [
  '새벽런 치즈', '요가하는 삼색이', '줄넘기 고등어', '헬스장 턱시도', '산책왕 누룽지', '스쿼트 호떡',
  '필라테스 모찌', '자전거 까망이', '등산하는 보리', '플랭크 두부', '런지 콩떡', '수영하는 미역',
  '계단왕 단호박', '스트레칭 솜사탕', '버피 감자', '덤벨 만두', '아침 조깅 라떼', '저녁 걷기 우동',
];

/* ---------------------------------------------------------
   친구 (33~44번을 웹에서 미리 보기) — 진짜 친구는 서버가 필요해서, 지금은 봇 친구와 놀아요.
   [확정] 보상: 쓰다듬기·응원(36번)과 친구 퀘스트(39번)는 코인만, 친구 초대(44번)만 구름담요
   [확정] 선물(43번): 산책 기념품·가구·치장템(시즌 패스 치장템 포함)까지. 재화와 스킨은 선물할 수 없어요.
   [확정] BMI·식단·체중은 친구에게 항상 비공개 (34번)
   하루 횟수 한도, 보상 수치, 목표량, 친구 수 상한, 봇 친구 콘텐츠는 [임시]
   --------------------------------------------------------- */
const FRIEND = {
  max: 30,               // 친구 수 상한 [임시]
  sendPerDay: 5,         // 쓰다듬기·응원 보내기, 하루 합계 (36번) [임시]
  recvCoins: 5,          // 받은 쓰다듬기·응원 1개당 코인 (36번) [임시]
  recvMaxPerDay: 10,     // 하루에 코인으로 받는 응원 수 상한 [임시]
  nudgePerDay: 3,        // 깨우기 하루 횟수 (38번) [임시]
  giftPerDay: 3,         // 선물 보내기 하루 횟수 (43번) [임시]
  guestChance: 0.35,     // 친구 고양이가 하루에 내 방에 놀러 올 확률 (42번) [임시]
  quest: { goalMin: 300, reward: { coins: 200 } }, // 친구 퀘스트: 둘이 합쳐 한 주 운동 분 (39번) [임시]
  duel: { days: 7, win: { coins: 150 }, draw: { coins: 100 }, lose: { coins: 50 } }, // 1:1 대결 (40번) [임시]
  invite: { blankets: 150 }, // 초대한 사람·가입한 사람 각각 (44번). 구름담요 [확정], 개수 [임시]
  // 아래는 봇 친구를 움직이는 값이에요 (미리 보기 전용)
  botCheerChance: 0.5,   // 봇 친구가 하루에 나를 응원할 확률
  botGiftChance: 0.15,   // 봇 친구가 하루에 선물을 보낼 확률
  botVisitChance: 0.3,   // 봇 친구가 하루에 내 방에 발자국을 남길 확률
};
// 봇 친구 [임시 콘텐츠]. mins: 한 번 운동하는 평균 분, days: 한 주에 운동하는 날 수, goal: 노말 기준 주간 목표(분)
const FRIEND_BOTS = [
  { id: 'bori',  nick: '보리집사',   cat: '보리', skin: 'gray',    bg: 'forest', items: ['plant', 'ball'],          stage: 2, mins: 40, days: 5, goal: 180, hi: '숲속 오두막에 놀러 온 걸 환영한다냥!' },
  { id: 'mochi', nick: '모찌언니',   cat: '모찌', skin: 'white',   bg: 'room',   items: ['milk', 'toy'],            stage: 3, mins: 25, days: 4, goal: 120, hi: '우유 한 잔 하고 가라냥~' },
  { id: 'kong',  nick: '콩이아빠',   cat: '콩이', skin: 'tuxedo',  bg: 'beach',  items: ['gold', 'ball', 'frame'],  stage: 1, mins: 55, days: 6, goal: 300, hi: '금메달 보이냥? 다음 대결도 질 생각 없다냥!' },
  { id: 'dubu',  nick: '두부랑',     cat: '두부', skin: 'calico',  bg: 'starry', items: ['plant', 'frame'],         stage: 4, mins: 20, days: 3, goal: 90,  hi: '별 보면서 스트레칭하는 중이다냥.', mobile: true },
  { id: 'nuri',  nick: '누리러너',   cat: '누리', skin: 'dog',     bg: 'room',   items: ['toy'],                    stage: 3, mins: 35, days: 4, goal: 150, hi: '꿈속에서는 강아지라 달리기가 빠르다냥!' },
  { id: 'haru',  nick: '하루하루',   cat: '하루', skin: 'fox',     bg: 'aurora', items: ['plant', 'milk', 'gold'],  stage: 1, mins: 60, days: 5, goal: 240, hi: '한정 꿈에서 여우가 됐다냥. 부럽냥?', mobile: true },
];
/* 친구 기록 경쟁 (46~49번, 2026-12-12 승인). 친구가 접속하지 않아도 친구가 남긴 기록과 겨뤄요.
   [확정] 보상은 치장만(재화 없음): 누적 칭호(성공 1·10·30·100번) + 친구별 추월 배지.
   [확정] 도전장: 3일 + 실패하면 한 번 3일 연장, 거절 불가, 같은 친구에게 진행 중 1개. 앱이 직접 센 기록만 인정.
   [확정] 기록판: 기본 공개·항목별로 끄기. 인증된 기록 ✔, 인증 없는 기록 ⚠ (빼지 않아요).
   [확정] 고스트: 스테이지 점수 40%·칼로리(거리) 30%·걸린 시간 30%. 실내는 소모 칼로리, 야외는 GPS로 잰 실제 이동 거리. 공식 도전은 일시정지 불가, 휴식·세는 방법·야외 공격 방식을 친구와 똑같이.
   [임시] 세 기준을 점수로 바꾸는 계산식, 별 기준, 전시 칸 수, 봇이 도전장을 보내는 확률 */
const RIVAL = {
  challengeDays: 3,       // [확정] 도전장 기한
  extendDays: 3,          // [확정] 실패하면 한 번 늘리는 기한
  titles: [               // [확정] 도전 성공 누적 칭호
    { n: 1,   name: '꼬리 밟은 냥', badge: '🐾' },
    { n: 10,  name: '꼬리잡기 냥',  badge: '🧶' },
    { n: 30,  name: '사냥꾼 냥',    badge: '🎯' },
    { n: 100, name: '추격의 왕',    badge: '👑' },
  ],
  ghostPerDay: 3, // [확정 2026-12-12] 고스트 대결은 하루 3번(공식·연습·내 기록 남기기 모두)까지 경험치, 넘으면 보상 없이
  ghostWeight: { score: 0.4, total: 0.3, time: 0.3 }, // [확정] 고스트 점수 비중 (total = 실내 소모 칼로리 / 야외 이동 거리)
  stars: [50, 80],        // [임시] 스테이지 점수 50 이상 ★★, 80 이상 ★★★ (깨면 최소 ★)
  shelfMax: 3,            // [임시] 냥이 방에 전시하는 추월 배지 수
  logMax: 300,            // 도전장 판정에 쓰는 '앱이 센 기록' 보관 개수
  historyMax: 50,
  botSendChance: 0.35,    // 봇 친구가 한 주에 나에게 도전장을 보낼 확률 (미리 보기 전용)
};
// 기록판 항목 [확정 2026-12-12]. challenge: 도전장을 걸 수 있는 항목(앱이 직접 센 기록만 쓰는 것). 동작별 한 세트 최다는 rivals.js 가 STAGE_MOVES 로 채워요.
const RIVAL_GROUPS = { time: '운동 시간', move: '동작별 최다 횟수', stage: '스테이지·탑', attend: '출석·연속' };
const RIVAL_RECORDS = [
  { key: 'longest',     group: 'time',   name: '한 번 최장 운동',    unit: '분', challenge: true },
  { key: 'weekMin',     group: 'time',   name: '한 주 최다 운동',    unit: '분' },
  { key: 'weekRate',    group: 'time',   name: '한 주 최고 달성률',  unit: '%' },
  { key: 'guard',       group: 'move',   name: '버티기 최장',        unit: '초', challenge: true },
  { key: 'towerSeason', group: 'stage',  name: '꿈의 탑 (이번 시즌)', unit: '층', challenge: true },
  { key: 'towerAll',    group: 'stage',  name: '꿈의 탑 (역대)',     unit: '층' },
  { key: 'stars',       group: 'stage',  name: '모험 별',            unit: '개' },
  { key: 'dex',         group: 'stage',  name: '몬스터 도감',        unit: '종' },
  { key: 'streakMax',   group: 'attend', name: '최장 연속 출석',     unit: '일' },
  { key: 'exStreak',    group: 'attend', name: '최장 연속 운동',     unit: '일' },
  { key: 'attendTotal', group: 'attend', name: '누적 출석',          unit: '일' },
];
// 봇 친구의 기록 경쟁 성격 [임시 콘텐츠]. lvl: 0~1 실력, proof: 타이머 운동을 인증하는지, hide: 끈 기록판 묶음,
// count·rest·outMode·outKind: 고스트를 남길 때 쓴 환경 (실내 세는 방법·휴식 길이, 야외 공격 방식·운동 종류)
const FRIEND_BOT_RIVAL = {
  bori:  { lvl: 0.55, proof: true,  hide: [],         count: 'beat',   rest: 60,  outMode: 'voice', outKind: 'walk' },
  mochi: { lvl: 0.35, proof: false, hide: ['attend'], count: 'beat',   rest: 90,  outMode: 'time',  outKind: 'walk' },
  kong:  { lvl: 0.85, proof: false, hide: [],         count: 'sensor', rest: 30,  outMode: 'gps',   outKind: 'run' },
  dubu:  { lvl: 0.25, proof: true,  hide: ['move'],   count: 'beat',   rest: 120, outMode: 'voice', outKind: 'walk' },
  nuri:  { lvl: 0.6,  proof: true,  hide: [],         count: 'sensor', rest: 60,  outMode: 'gps',   outKind: 'run' },
  haru:  { lvl: 0.75, proof: true,  hide: [],         count: 'sensor', rest: 60,  outMode: 'voice', outKind: 'run' },
};
/* 협동 보스 레이드 (24번) + 그룹(길드, 50번) — 2026-12-12 결정. 웹은 봇 친구·봇 그룹으로 미리 보기.
   [확정] 친구 파티(2~4명)와 그룹(최대 30명, 공개 검색 + 그룹장 승인) 둘 다. 보스는 일주일(월~일)에 한 마리.
   [확정] 모든 운동이 데미지, 앱이 센 운동(스테이지·사진 인증)은 더 세게. 운동 하나는 파티·그룹 보스 중 하나에만(결과 창에서 고르기).
   [확정] 난이도 3단계를 멤버 투표로(금~일), 그날 운동 안 한 멤버 수만큼 보스 회복.
   [확정] 보상: 코인(작게, 한정 가격은 그대로) + 치장(보스 방 소품·누적 칭호·그룹 깃발 장식·MVP 배지). 기여 순위표.
   [확정] 그룹 소통은 정해진 문장·스티커만. 금칙어·신고·제재·그룹장 승계는 docs/기능_아이디어.md '협동 보스 레이드' 참고. */
const RAID = {
  dmgPerMin: 10,          // [임시] 운동 1분 = 데미지 10
  proofMult: 1.5,         // [임시] 앱이 센 운동(스테이지·사진 인증) 배수
  diffs: {                // [임시] 1인 주간 기준(분) · 1인 평균 코인
    easy:   { name: '쉬움',   emoji: '🌱', perWeek: 90,  coins: 100 },
    normal: { name: '보통',   emoji: '🔥', perWeek: 150, coins: 150 },
    hard:   { name: '어려움', emoji: '💀', perWeek: 250, coins: 220 },
  },
  healRate: 0.5,          // [임시] 안 한 멤버 1명당 1인 하루치(perWeek ÷ 7)의 50% 회복
  minMin: 30,             // [임시] 최소 참여: 그 레이드에 넣은 운동 30분
  baseShare: 0.4,         // [임시] 코인 중 최소 참여자에게 똑같이 나누는 비율 (나머지는 기여 비율)
  capMult: 2,             // [임시] 한 사람은 평균 코인의 2배까지
  partyMin: 2, partyMax: 4,
  groupMax: 30,
  subMax: 2,              // [확정] 부그룹장 최대 2명
  leaderAwayDays: 14,     // [임시] 그룹장 미접속 자동 승계
  voteDays: [5, 6, 0],    // [임시] 금·토·일에 다음 주 난이도 투표 (getDay)
  nameLen: [2, 12], introMax: 40, // [임시]
  stickerPerDay: 10,      // [임시] 응원 하루 보내기 한도
  hideReports: 5,         // [임시] 서로 다른 5명 신고 → 검색에서 자동 숨김 (서버 단계)
  reviewDays: 7,          // [확정] 금칙어 운영자 검토 7일 안
  botApproveMs: 60000,    // 미리 보기: 봇 그룹장이 가입 신청을 1분 뒤 승인
  titles: [               // [확정] 잡은 수(파티·그룹 합산) 누적 칭호
    { n: 1,  name: '꿈 지킴이 견습냥' },
    { n: 5,  name: '꿈 지킴이' },
    { n: 20, name: '꿈 수호대장' },
    { n: 50, name: '꿈나라 영웅' },
  ],
};
// [확정] 꿈나라의 재난 4마리를 매주 차례로. 이야기는 초안, 소품 이름은 [임시]
const RAID_BOSSES = [
  { id: 'tapir', emoji: '🐘', name: '꿈 먹는 맥',     prop: '맥 인형',     propEmoji: '🧸', story: '고양이들의 꿈을 후루룩 먹어치워요. 운동한 날의 꿈은 너무 튼튼해서 못 씹어요. 다 같이 튼튼한 꿈을 꾸면 배가 불러 돌아가요.' },
  { id: 'fog',   emoji: '🌫️', name: '새벽 안개 거인', prop: '안개 랜턴',   propEmoji: '🏮', story: '꿈과 아침 사이를 막아 아무도 깨지 못하게 해요. 모두 부지런히 움직이면 안개가 걷혀요.' },
  { id: 'whale', emoji: '🐳', name: '악몽 고래',      prop: '고래 꿈 어항', propEmoji: '🐠', story: '꿈의 바다 밑에서 꼬리를 쳐 큰 소용돌이를 일으켜요. 여럿이 함께 노를 저으면 소용돌이를 빠져나가요.' },
  { id: 'clock', emoji: '🕰️', name: '멈춘 시계탑',    prop: '멈춘 시계',   propEmoji: '⏰', story: '꿈속 시간을 멈춰 아무도 자라지 못하게 해요. 모두의 발걸음 소리가 모이면 시곗바늘이 다시 돌아가요.' },
];
// [확정] 정해진 문장·스티커만 (자유 채팅 없음). 문장은 [임시]
const RAID_PHRASES = ['힘내자냥! 💪', '오늘 운동 완료! 🐾', '보스 체력 얼마 안 남았어요!', '같이 하자냥 😺', '수고했어요 🌙', '내일도 함께해요 ☀️'];
const GROUP_EMBLEMS = ['🌙', '⭐', '🐾', '🔥', '🌸', '🍀', '🌊', '⚡'];
/* 금칙어 (50번). [확정] 4종: 욕설·비하·성적 / 혐오·차별 / 개인정보·광고·도박 / 사칭.
   실제 욕설·혐오 목록은 서버에 두고 운영자가 고쳐요(공개 목록 후보: 헬냥이/길드 비속어 검토목록). 웹에는 미리 보기용 예시만 넣었어요. */
const BANNED_WORDS = {
  abuse: ['나쁜말'],                       // 미리 보기용 예시 (실제 목록은 서버)
  hate: ['혐오말'],                        // 미리 보기용 예시 (실제 목록은 서버)
  ad: ['대출', '토토', '카지노', '바카라', '도박', '홍보', '광고', '무료충전', '코인지급', '오픈채팅', '오픈톡', '카톡', '카카오톡', '텔레그램', '인스타'],
  fake: ['운영자', '운영진', '관리자', '공식', '트윈핏', 'twinfit', '헬냥이', 'admin', 'staff', 'gm'],
};
const BANNED_EXCEPT = ['시발점']; // 잘못 걸리는 말 (운영자가 더해요)
// 미리 보기용 봇 그룹 [임시]. size = 멤버 수, mins·days = 멤버 평균 운동
const RAID_BOT_GROUPS = [
  { id: 'g-moon',  name: '달빛 산책단',   emblem: '🌙', intro: '저녁마다 같이 걸어요. 초보 환영!',          size: 18, mins: 30, days: 4 },
  { id: 'g-squat', name: '스쿼트 냥냥회', emblem: '🔥', intro: '하루 스쿼트 100개 도전 중',                 size: 27, mins: 45, days: 5 },
  { id: 'g-dawn',  name: '새벽 기상 클럽', emblem: '☀️', intro: '6시 기상, 아침 운동 인증해요',              size: 12, mins: 35, days: 5 },
  { id: 'g-cozy',  name: '느긋한 고양이들', emblem: '🌸', intro: '무리하지 않고 꾸준히, 주 3회 목표',          size: 9,  mins: 20, days: 3 },
  { id: 'g-full',  name: '꽉 찬 원정대',  emblem: '⭐', intro: '인원이 가득 찼어요',                         size: 30, mins: 40, days: 5 },
];
const RAID_NICKS = ['콩떡', '보송', '말랑', '구름', '호떡', '뭉치', '찹쌀', '단풍', '별사탕', '솜사탕', '모카', '라떼', '두유', '감자', '고구마', '밤톨', '도토리', '쿠키', '젤리', '마루'];

// 친구 소식 (37번): 숫자 대신 고양이 이야기로 보여줘요
const FRIEND_FEED = [
  '{nick}네 {cat}가 {ex} {min}분을 마치고 쿨쿨 잠들었다냥.',
  '{nick}네 {cat}가 {ex} {min}분을 하고 꿈속으로 떠났다냥.',
  '{nick}네 {cat}가 {ex} {min}분 뒤에 물을 벌컥벌컥 마셨다냥.',
  '{nick}네 {cat}가 {ex} {min}분을 해내고 꼬리를 살랑살랑 흔들었다냥.',
];

/* ---------------------------------------------------------
   스테이지 (45번, 2026-12-11 승인) — 링피트처럼 몬스터를 만나면 운동으로 공격해요
   세계관: 운동하고 잠든 헬냥이의 꿈에 '악몽 몬스터'가 나타나요. 운동으로 쓰러뜨리면 꿈이 맑아져요.
   [확정] 실내 스테이지와 야외 스테이지를 나눠요 (운동하는 곳에 맞게).
   [확정] 실내: 화면 박자 따라 하기가 기본, 휴대폰에서는 동작 센서 자동 세기도 골라요.
   [확정] 야외: 음성 인터벌 미션이 기본, '걸은 시간으로 자동 공격'과 'GPS 거리로 공격'은 사용자가 골라요.
   [확정] 스테이지 모드 3가지: 모험(월드맵 + 챕터 보스) · 꿈의 탑(무한) · 오늘의 스테이지(매일).
   [확정] 보상: 코인 + 챕터 보스 첫 클리어 구름담요 + 몬스터 도감. 운동 시간은 운동 기록·코인·경험치·리그·퀘스트에 그대로 들어가요.
   몬스터·동작·체력·데미지·보상 수치와 이름은 [임시]
   --------------------------------------------------------- */
// 스테이지에서 한 운동이 운동 기록에 남을 때의 종류 (실내는 횟수로, 야외는 시간으로 칼로리를 계산해요)
const STAGE_EXERCISES = [
  { id: 'stage-in',  name: '실내 스테이지', kcalPerHour: 300, emoji: '⚔️', stage: true },
  { id: 'stage-out', name: '야외 스테이지', kcalPerHour: 216, emoji: '🗺️', stage: true },
];
// 실내 공격 동작 [임시]: beat = 1회 박자(초), power = 1회 데미지, kcal = 1회 칼로리, set = 한 세트 횟수
// sensor = 폰 동작 센서로 셀 수 있는지, thr = 센서 문턱값(m/s²), cue = 박자 안내 [내려가기, 올라오기]
/* 실내 공격 동작 (45번)
   QA 2026-12-12 뒤 바꿈 — 폰 하나로 세기:
   - hold: 폰을 두는 곳. pocket = 바지 앞주머니(허벅지와 같이 기울어요), back = 바지 뒷주머니, hand = 손에 쥐기
   - how: 센서로 세는 방법. tilt = 주머니 속 폰이 기운 각도(허벅지가 올라가면 70~90° 기울어요), bounce = 흔들림 크기, null = 센서로 못 세요(박자로)
   - tilt: 이만큼(도) 기울었다가 돌아오면 1번 / perLift: 한 번 올릴 때 세는 횟수(양쪽 번갈아 하는 동작은 주머니 쪽 다리만 보여서 2)
   - 박자 따라 하기도 폰이 움직여야 공격이 들어가요(STAGE_MOTION). 각도·문턱값은 [임시] */
const STAGE_MOVES = [
  { id: 'squat', name: '스쿼트',       emoji: '🏋️', beat: 3.0, power: 12, kcal: 0.32, set: 10, sensor: true,  hold: 'pocket', how: 'tilt', tilt: 40, perLift: 1, thr: 1.6, cue: ['앉아요', '일어나요'], tip: '발은 어깨너비, 무릎이 발끝을 넘지 않게' },
  { id: 'jack',  name: '점핑잭',       emoji: '🤸', beat: 1.4, power: 6,  kcal: 0.2,  set: 20, sensor: true,  hold: 'hand', how: 'bounce', thr: 3.0, cue: ['벌려요', '모아요'],   tip: '층간 소음이 걱정되면 뛰지 말고 발을 옆으로 내딛어요' },
  { id: 'knee',  name: '제자리 무릎 올리기', emoji: '🦵', beat: 1.2, power: 5, kcal: 0.15, set: 20, sensor: true, hold: 'pocket', how: 'tilt', tilt: 50, perLift: 2, thr: 2.0, cue: ['왼쪽', '오른쪽'], tip: '배꼽 높이까지 무릎을 번갈아 올려요(주머니 쪽 다리를 올릴 때 양쪽 2번으로 세요)' },
  { id: 'lunge', name: '런지',         emoji: '🚶', beat: 3.2, power: 14, kcal: 0.35, set: 10, sensor: true,  hold: 'pocket', how: 'tilt', tilt: 40, perLift: 2, thr: 1.6, cue: ['내려가요', '올라와요'], tip: '다리를 번갈아 앞으로 내딛어요(주머니 쪽 다리가 앞일 때 양쪽 2번으로 세요)' },
  { id: 'push',  name: '무릎 대고 팔굽혀펴기', emoji: '💪', beat: 3.0, power: 15, kcal: 0.4, set: 8, sensor: false, hold: 'back', how: null, thr: 0, cue: ['내려가요', '밀어요'], tip: '센서로는 못 세서 박자를 따라 해요. 폰이 같이 오르내려야 공격이 들어가요' },
];
/* 폰으로 움직임 확인 (QA 2026-12-12: 박자 따라 하기는 폰을 세워 두고 가만히 있어도 공격이 들어갔어요)
   박자 한 번(내려가요·올라와요) 동안 폰이 이만큼 움직이지 않으면 빗나가요. 값은 [임시] */
const STAGE_MOTION = {
  beatMinShake: 1.2,  // 흔들림(가속도 크기 변화, m/s²)이 이만큼 넘거나
  beatMinTilt: 12,    // 기운 각도 폭(도)이 이만큼 넘으면 움직였다고 봐요
  tiltBack: 0.45,     // 기울기 세기: tilt × 이 비율 아래로 돌아오면 1번
  missWarn: 3,        // 연속으로 빗나가면 폰 위치를 알려 줘요
  missStop: 10,       // 연속으로 이만큼 빗나가면 세트를 멈춰요
};
/* 자세 맞추기 (각도로 세는 동작, 센서 세기) — 사람마다 다리 길이·바지·주머니 깊이가 달라서 각도가 달라요.
   매 세트: 폰이 주머니에 세로로 있고 가만히 선 것을 확인해 그때의 자세를 기준(0°)으로 잡아요.
   처음 한 번(동작마다): 연습 3번으로 내가 올리는 각도를 재서 '내 기준 각도'를 정해요(u.stage.calib). 값은 [임시] */
const STAGE_CALIB = {
  stillMs: 1200,      // 이만큼 가만히 있으면 선 자세로 잡아요
  stillShake: 0.8,    // 가만히: 흔들림(m/s²) 이 아래
  stillDeg: 6,        // 가만히: 기울기 변화(도) 이 아래
  giveUpMs: 15000,    // 이만큼 지나도 가만히 못 있으면 지금 자세로 그냥 시작해요
  flatZ: 0.8,         // 폰 화면 방향 중력이 이 비율보다 크면 '폰이 누워 있어요'(책상 위·손바닥 위)
  reps: 3,            // 연습 횟수
  probeArm: 20,       // 연습: 이 각도(도)를 넘었다가
  probeBack: 10,      //       이 아래로 돌아오면 1번, 그동안 가장 큰 각도를 재요
  ratio: 0.6,         // 내 기준 각도 = 연습 각도(가운데 값) × 이 비율
  min: 20, max: 75,   // 내 기준 각도 범위
  hintMs: 12000,      // 이만큼 동안 연습 동작이 안 잡히면 다시 알려 줘요
};
const HOLD_TEXT = { pocket: '바지 앞주머니에 넣고', back: '바지 뒷주머니에 넣고', hand: '손에 쥐고' };
const HOLD_SHORT = { pocket: '👖 앞주머니', back: '👖 뒷주머니', hand: '✋ 손에 쥐기' };
/* 휴식 타이머 (2026-12-12 결정): 스테이지 중에 사용자가 직접 정한 길이만큼 쉬어요. 쉬는 동안 몬스터 체력은 그대로예요.
   실내: 세트 사이 휴식은 운동의 일부라 운동 시간에 들어가요. 세트를 끝까지 하면 자동으로 쉬게 할 수 있어요(기본 켜짐).
   야외: 시간·거리가 곧 공격이라 쉬는 동안은 진행이 멈추고 운동 시간에서도 빠져요. 끝나면 소리로 다시 출발해요.
   길이 고르기·한 번에 늘리는 시간은 [임시] */
const STAGE_REST = { options: [30, 60, 90, 120, 180, 300], defaultSec: 60, addSec: 30, maxSec: 600 };
/* 사용자 체력과 몬스터 공격 (2026-12-12 결정)
   [확정] 실내: 세트를 하나 끝내면 몬스터 차례. 버티기 방어(고를 수 있어요)로 피해를 줄이고, '그냥 맞기'도 돼요.
          정한 휴식 시간이 끝나고도 오래 쉬면(일시정지는 빼고) 몬스터가 공격해요.
   [확정] 야외: GPS 모드에서만 공격해요. 싸우는 동안 일정 시간마다 실제로 움직인 속도가 기준보다 느리면 맞아요.
   [확정] 체력이 0이 되면 기절: 정해진 시간 쉬고 체력 절반으로 이어서 싸워요(몬스터 체력은 그대로). 기절할 때마다 클리어 코인이 줄어요.
   숫자는 모두 [임시] */
const STAGE_FIGHT = {
  hp: { base: 100, perLevel: 5 },            // 사용자 체력 = 100 + 레벨 × 5
  atk: { normal: 12, boss: 20, grow: 0.3 },  // 몬스터 공격력. 스테이지 체력 배수가 오른 만큼의 30%씩 세져요
  guards: [                                  // 버티기 방어 동작
    { id: 'wallsit',   name: '벽 스쿼트',         emoji: '🧱', sec: 20, tip: '벽에 등을 대고 무릎을 90도로 굽혀 버텨요' },
    { id: 'plank',     name: '플랭크',            emoji: '🪵', sec: 20, tip: '팔꿈치와 발끝으로 몸을 일자로. 힘들면 무릎을 대요' },
    { id: 'squathold', name: '스쿼트 자세 버티기', emoji: '🧘', sec: 15, tip: '스쿼트로 앉은 자세에서 멈춰 버텨요' },
  ],
  guardBlock: 0.8,         // 끝까지 버티면 피해를 80% 줄여요. 중간에 그만두면 버틴 비율만큼
  guardKcalPerSec: 0.07,   // 버티기 1초 칼로리 (1분 약 4kcal)
  restGraceSec: 30,        // 정한 휴식이 끝나고 30초 안에 다음 세트를 시작하지 않으면 공격
  restRepeatSec: 60,       // 그 뒤로도 시작하지 않으면 60초마다
  faint: { sec: 60, hpBack: 0.5, coinCut: 0.1, coinCutMax: 0.5 }, // 기절: 60초 쉬고 체력 50%로. 기절마다 클리어 코인 −10% (최대 −50%, 패스 코인은 그대로)
  weakKillHeal: 0.1,       // 약점 동작으로 몬스터를 쓰러뜨리면 체력 10% 회복
  gps: { everySec: 60, minMpm: { walk: 50, run: 100 } }, // 1분마다 확인: 걷기 1분 50m(시속 3km)·달리기 1분 100m(시속 6km)보다 느리면 맞아요
};
const STAGE_WEAK_MULT = 1.5;   // 약점 동작으로 공격하면 데미지 ×1.5 [임시]
// 야외 [임시]: 몬스터 체력 1 = GPS 1m. 시간 모드는 1분에 80(걷는 속도쯤), 음성 인터벌은 빠르게 1번에 120.
const STAGE_OUT = {
  kinds: {
    walk: { name: '걷기',   emoji: '🚶', kcalPerHour: 216, fast: '빠르게 걷기', slow: '천천히 걷기' },
    run:  { name: '달리기', emoji: '🏃', kcalPerHour: 480, fast: '힘껏 달리기', slow: '가볍게 뛰기' },
  },
  modes: {
    voice: { name: '음성 인터벌 미션', emoji: '🔊', desc: '몬스터를 만나면 "30초 빠르게!" 같은 음성 안내를 따라 해요. 기본 방식이에요.' },
    time:  { name: '걸은 시간으로 자동 공격', emoji: '⏱️', desc: '계속 움직이면 시간이 지날수록 자동으로 공격해요. 소리·진동으로 알려줘요.' },
    gps:   { name: 'GPS 거리로 공격', emoji: '📍', desc: '실제로 이동한 거리(1m = 데미지 1)로 공격해요. 위치 권한이 필요해요.' },
  },
  exploreSec: 60,     // 몬스터를 만나기 전 탐험 시간 (음성·시간 모드)
  exploreM: 80,       // 몬스터를 만나기 전 탐험 거리 (GPS 모드)
  timeDpm: 80,        // 시간 모드: 1분에 주는 데미지
  fastSec: 30,        // 음성 인터벌: 빠르게
  slowSec: 60,        // 음성 인터벌: 쉬며 천천히
  fastDmg: 120,       // 음성 인터벌: 빠르게 1번에 주는 데미지
  gpsMaxSpeed: 7,     // GPS 튐 거르기: 초속 7m(시속 25km)보다 빠른 이동은 버려요
  gpsMaxAccuracy: 35, // GPS 오차가 35m보다 크면 버려요
};
// 악몽 몬스터 [임시 콘텐츠]. world: in(실내)/out(야외), hp: 기본 체력, weak: 약점 동작(실내)
const MONSTERS = [
  // 실내 — 집 안의 유혹
  { id: 'slime',   world: 'in',  name: '뒹굴 슬라임',   emoji: '🫠', hp: 120, weak: 'squat', story: '이불 속에서 태어난 말랑한 게으름. 일어나기만 하면 녹아 없어져요.' },
  { id: 'pillow',  world: 'in',  name: '늦잠 베개',     emoji: '🛏️', hp: 150, weak: 'jack',  story: '"5분만 더…"를 속삭이는 베개. 폴짝 뛰면 깜짝 놀라 도망가요.' },
  { id: 'phone',   world: 'in',  name: '폰박쥐',        emoji: '🦇', hp: 140, weak: 'knee',  story: '밤새 화면을 보게 만드는 박쥐. 무릎을 올리면 날개가 꺾여요.' },
  { id: 'snack',   world: 'in',  name: '야식 유령',     emoji: '👻', hp: 170, weak: 'lunge', story: '밤 11시에 냉장고 문을 열게 하는 유령. 런지 한 번에 배고픔이 사라져요.' },
  { id: 'soda',    world: 'in',  name: '탄산 요정',     emoji: '🫧', hp: 160, weak: 'jack',  story: '톡톡 튀는 유혹. 같이 뛰어 주면 김이 빠져요.' },
  { id: 'sofa',    world: 'in',  name: '소파 골렘',     emoji: '🛋️', hp: 220, weak: 'push',  story: '앉으면 못 일어나게 붙잡는 골렘. 팔 힘으로 밀어내요.' },
  { id: 'snail',   world: 'in',  name: '미루기 달팽이', emoji: '🐌', hp: 190, weak: 'knee',  story: '"내일부터 하자"가 입버릇인 달팽이. 빠른 발놀림에 약해요.' },
  // 실내 보스
  { id: 'blanketKing', world: 'in', boss: true, name: '이불 대왕',   emoji: '👑', hp: 520, weak: 'squat', story: '침실을 다스리는 포근한 왕. 스쿼트로 일어설 때마다 왕관이 흔들려요.' },
  { id: 'nightDragon', world: 'in', boss: true, name: '야식 드래곤', emoji: '🐉', hp: 680, weak: 'lunge', story: '치킨 냄새를 뿜는 드래곤. 런지로 한 걸음씩 다가가요.' },
  { id: 'couchTitan',  world: 'in', boss: true, name: '소파 거인',   emoji: '🗿', hp: 820, weak: 'push',  story: '거실 전체가 소파가 된 거인. 마지막 꿈의 문지기예요.' },
  // 야외 — 바깥길의 방해꾼
  { id: 'crow',    world: 'out', name: '귀찮음 까마귀', emoji: '🐦', hp: 300, story: '"그냥 집에 가자"고 까악까악 울어요. 계속 걸으면 지쳐서 날아가요.' },
  { id: 'puddle',  world: 'out', name: '웅덩이 개구리', emoji: '🐸', hp: 260, story: '길 한가운데서 첨벙첨벙. 성큼성큼 지나가면 비켜요.' },
  { id: 'wind',    world: 'out', name: '맞바람 도깨비', emoji: '🌬️', hp: 340, story: '앞에서 바람을 불어 발걸음을 늦춰요. 꾸준한 걸음엔 못 버텨요.' },
  { id: 'hill',    world: 'out', name: '오르막 거북',   emoji: '🐢', hp: 380, story: '등껍질이 언덕만 해요. 한 걸음씩 오르면 결국 넘어가요.' },
  { id: 'cloud',   world: 'out', name: '먹구름 양',     emoji: '🌧️', hp: 320, story: '비를 뿌릴 듯 말 듯 겁을 줘요. 움직이면 구름이 흩어져요.' },
  { id: 'shadow',  world: 'out', name: '밤길 그림자',   emoji: '🌑', hp: 360, story: '해 질 녘에 길게 늘어나는 그림자. 발걸음 소리를 싫어해요.' },
  // 야외 보스
  { id: 'stormKing', world: 'out', boss: true, name: '장마 구름왕', emoji: '⛈️', hp: 700, story: '공원 하늘을 뒤덮은 구름의 왕. 끝까지 걸으면 해가 나와요.' },
  { id: 'mountain',  world: 'out', boss: true, name: '언덕 산신령', emoji: '⛰️', hp: 850, story: '"여기까지 올라오면 인정해 주마." 구름 언덕의 주인이에요.' },
  { id: 'nightmare', world: 'out', boss: true, name: '악몽 늑대',   emoji: '🐺', hp: 1000, story: '꿈속 바깥길 끝에서 기다리는 늑대. 쓰러뜨리면 아침이 와요.' },
];
// 모험 (월드맵): 챕터마다 스테이지 3개 + 보스 1개. hpMult: 챕터 체력 배수 [임시]
const STAGE_WORLDS = {
  in: {
    name: '꿈속 집', emoji: '🏠', desc: '거실에서 제자리 운동으로 싸워요',
    chapters: [
      { name: '포근한 침실', hpMult: 1,    stages: [['slime'], ['pillow', 'slime'], ['phone', 'pillow']], boss: 'blanketKing' },
      { name: '야식 부엌',   hpMult: 1.25, stages: [['snack'], ['soda', 'snack'], ['phone', 'soda', 'snack']], boss: 'nightDragon' },
      { name: '소파 거실',   hpMult: 1.5,  stages: [['sofa'], ['snail', 'sofa'], ['slime', 'snail', 'sofa']], boss: 'couchTitan' },
    ],
  },
  out: {
    name: '꿈속 바깥길', emoji: '🌳', desc: '걷거나 달리면서, 화면 대신 소리로 싸워요',
    chapters: [
      { name: '새벽 골목',  hpMult: 1,    stages: [['crow'], ['puddle', 'crow'], ['wind', 'puddle']], boss: 'stormKing' },
      { name: '바람 공원',  hpMult: 1.2,  stages: [['cloud'], ['wind', 'cloud'], ['crow', 'cloud', 'wind']], boss: 'mountain' },
      { name: '구름 언덕',  hpMult: 1.4,  stages: [['hill'], ['shadow', 'hill'], ['puddle', 'shadow', 'hill']], boss: 'nightmare' },
    ],
  },
};
// 보상 [임시]: 운동 코인·경험치는 평소처럼 따로 받아요. 아래는 스테이지를 깼을 때 더 주는 보상이에요.
const STAGE_REWARD = {
  first: chapter => ({ coins: 60 + 20 * chapter }),      // 모험 스테이지 첫 클리어 (chapter 0부터)
  repeat: {},                                             // [확정 2026-12-12] 이미 깬 스테이지를 다시 하면 경험치만 (코인 없음)
  bossFirst: chapter => ({ coins: 200 + 50 * chapter, blankets: 50 }), // [확정: 보스 첫 클리어 구름담요] 개수는 [임시]
  bossRepeat: {},
  daily: { coins: 80 },                                   // 오늘의 스테이지 (실내·야외 각각 하루 1번)
};
/* 꿈의 탑 — 시즌제 (2026-12-12 결정)
   [확정] 시즌(시즌 패스와 같은 두 달)마다 100층까지, 시즌이 바뀌면 1층부터 다시 올라요.
   [확정] 보상은 실내·야외 탑을 묶어서, 둘 중 더 높이 오른 층 기준으로 시즌에 한 번만 줘요.
   [확정] 구름담요는 10층마다. 재화 대신 시즌 한정 배지·트로피(치장)도 줘요.
   [확정] 코인: 시즌 패스가 있으면 100층까지 받는 탑 코인 합이 그 시즌 한정(1주 뒤 코인 가격) 합의 80%가 돼요.
          패스가 없으면 층마다 조금만 줘요. 시즌 중간에 패스를 사면 이미 오른 층의 패스 코인도 받아요.
   층 코인·구름담요 개수·체력 증가·배지 이름은 [임시] */
const TOWER = {
  maxFloor: 100,
  bossEvery: 10,
  grow: { in: { hp: 0.12, maxMonsters: 3 }, out: { hp: 0.02, maxMonsters: 2 } }, // 층마다 체력 증가. 야외는 걸어서 100층에 닿게 완만하게 [임시]
  floorCoins: 20,          // 무료: 처음 오른 층마다 코인 [임시]
  blanketsEvery: 10,       // [확정] 10층마다 구름담요
  blankets: 30,            // [임시] 한 번에 30개 → 시즌 최대 300개
  passShare: 0.8,          // [확정] 패스가 있으면 탑 코인 합 = 시즌 한정 코인 가격 합 × 80%
  cosmetics: [             // 시즌 한정 치장 보상 [임시 이름]
    { floor: 50,  id: 'badge',  name: '꿈의 탑 50층 배지',   emoji: '🎖️' },
    { floor: 100, id: 'trophy', name: '꿈의 탑 정복 트로피', emoji: '🏆' },
  ],
};

/* ---------------------------------------------------------
   돌봄 · 포만감 · 친밀도 (59·60·52번, 2026-12-13 결정) — care.js
   [확정] 밥 = 식단 기록(코인 없음). 코인으로는 추가 사료·간식을 사서 돌봄 버튼으로 줘요.
   [확정] 쓰다듬기는 무료, 놀아주기는 방에 둔 장난감이 있어야 해요.
   [확정] 포만감 0~100. 한 끼 기록 +35, 아침 8시·점심 12시·저녁 18시가 지날 때마다 −35.
   [확정] 사료 60코인 → 포만감 +30, 간식 120코인 → 포만감 +15 · 친밀도 +5.
   [확정] 포만감 30 아래면 친밀도 하루 −10, 0이면 하루 −30 (머문 시간만큼). 휴식일·처음 7일에도 같아요(예외 없음).
   [확정] 친밀도 5단계 0/100/300/700/1500. 점수가 단계 기준 아래로 떨어지면 바로 한 단계 내려가요.
   [확정] 단계 보상은 대사·행동·방 반응만(재화·치장 없음). 다시 오르면 다시 열려요.
   [확정] 위험 경고: 내려가기까지 30점 이하 + 배고파서 줄고 있을 때, 앱 안 + 휴대폰 알림(하루 1번, 설정에서 끔).
   [확정] 코인 쓸 곳이 늘어도 한정 코인 가격은 그대로 둬요(사용자 지시, 바꿀 땐 먼저 물어봐요).
   하루 점수 나눔(운동 10 · 끼니 5×3 · 돌봄 20 · 출석 5)은 제안값, 돌봄 안 나눔·단계 이름·대사는 [임시]
   --------------------------------------------------------- */
const CARE = {
  fullMax: 100,
  startFull: 100,              // 처음 시작할 때 포만감 [임시]
  mealFull: 35,                // [확정] 식단 한 끼 기록
  mealHours: [8, 12, 18],      // [확정] 끼니 시간
  mealDrop: 35,                // [확정] 끼니 시간이 지날 때마다
  lowFull: 30,                 // [확정] 이 아래면 친밀도가 줄어요
  lossLow: 10,                 // [확정] 포만감 30 아래: 하루 −10
  lossZero: 30,                // [확정] 포만감 0: 하루 −30
  warnWithin: 30,              // [확정] 내려가기까지 이 점수 이하면 경고
  foods: {
    feed:  { name: '사료', emoji: '🥣', price: 60,  full: 30, bond: 0, desc: '포만감 +30. 식단을 기록하지 못한 끼니에 챙겨 줘요' },              // [확정]
    snack: { name: '간식', emoji: '🐟', price: 120, full: 15, bond: 5, desc: '포만감 +15 · 친밀도 +5. 하루 돌봄 점수 한도 안에서 올라요' },   // [확정]
  },
  gain: {                      // 하루 최대 약 50점 (제안값)
    exercise: 10, exerciseMin: 10,   // 그날 운동 10분을 넘기면 한 번
    meal: 5, mealPerDay: 3,          // 끼니 기록
    attend: 5,                       // 출석 도장
    careCap: 20,                     // 돌봄(간식·놀기·쓰다듬기) 합계 한도
    pet: 2, petPerDay: 5,            // [임시]
    play: 5, playPerDay: 2,          // [임시]
  },
  toys: ['toy', 'ball'],       // 놀아주기에 쓰는 장난감 (ITEMS id) [임시]
  keepDays: 3,                 // 하루 기록(days)을 남기는 날 수
};
// 친밀도 단계 [확정: 5단계·기준 점수] 이름·행동 설명은 [임시]
const BOND_STAGES = [
  { min: 0,    name: '낯가림', act: '방 구석에 앉아 있고, 누르면 움찔 물러나요' },
  { min: 100,  name: '관심',   act: '꼬리를 살랑이고, 누르면 고개를 갸웃해요' },
  { min: 300,  name: '친구',   act: '다가와 머리를 비비고, 골골송을 불러요' },
  { min: 700,  name: '단짝',   act: '꾹꾹이를 하고, 집사 이름을 불러요' },
  { min: 1500, name: '가족',   act: '배를 보이고 눕고, 그날 처음 오면 마중 나와요' },
];
/* 친밀도 대사 [임시]. [확정] 단계마다 말투가 바뀌고(낯가림 → 가족), 단계가 오를수록 대사 수도 늘어나요.
   {name} 은 집사 이름(아이디)으로 바뀌어요. */
const BOND_LINES = [
  { greet: ['…왔냥.', '…누구냥. 아, 너구냥.'],
    idle: ['…밥은 줄 거냥?', '…거기서 보고만 있으라냥.'],
    pet: ['…! 깜짝 놀랐다냥.', '…조금만이다냥.'], play: ['…흥, 조금 재밌다냥.'], snack: ['…냠. 고맙다는 말은 안 한다냥.'], feed: ['…냠냠.'] },
  { greet: ['오늘도 왔다냥?', '어, 왔냥? 기다린 건 아니다냥.'],
    idle: ['오늘은 뭐 할 거냥?', '창밖 구경하고 있었다냥.', '그 장난감… 조금 궁금하다냥.'],
    pet: ['거기 좋다냥…', '흠, 나쁘지 않다냥.'], play: ['잡았다냥! 한 번 더냥!'], snack: ['간식이다냥! 냠냠.'], feed: ['잘 먹겠다냥.'] },
  { greet: ['왔다냥! 같이 뛰자냥!', '반갑다냥! 오늘 컨디션 어떠냥?'],
    idle: ['골골골… 같이 있으니 좋다냥.', '오늘 운동하면 나도 같이 뛴다냥!', '어제보다 조금 더 움직여 보자냥.', '같이 물 한 잔 마시자냥!'],
    pet: ['골골골… 더 해 달라냥.', '머리 비빈다냥~'], play: ['신난다냥! 너랑 노는 게 제일 좋다냥!'], snack: ['최고의 간식이다냥!'], feed: ['배부르다냥, 고맙다냥!'] },
  { greet: ['{name}! 오늘도 와 줬다냥!', '{name}, 보고 싶었다냥!'],
    idle: ['{name}, 오늘 멋졌다냥.', '꾹꾹… 여기가 제일 편하다냥.', '{name}가 운동하는 거 보면 나도 힘이 난다냥.', '쿠션에서 낮잠 자다 {name} 꿈 꿨다냥.', '{name}, 오늘 하루는 어땠냥?'],
    pet: ['꾹꾹꾹… {name} 손이 제일 따뜻하다냥.', '{name}만 만질 수 있다냥.'], play: ['{name}랑 노는 시간이 제일 좋다냥!'], snack: ['{name}가 주는 간식은 두 배로 맛있다냥!'], feed: ['{name} 덕분에 든든하다냥.'] },
  { greet: ['기다렸다냥! 보고 싶었다냥, {name}!', '{name} 왔다냥! 문 앞에서 기다렸다냥!'],
    idle: ['{name}랑 가족이라 행복하다냥.', '배 만져도 된다냥… {name}니까 특별히다냥.', '{name} 냄새가 나면 마음이 편하다냥.', '우리 오래오래 같이 운동하자냥.', '{name}가 제일 멋진 집사다냥!', '오늘도 내 옆에 있어 줘서 고맙다냥.'],
    pet: ['배 보여 줄게냥. {name}만이다냥!', '세상에서 {name} 손길이 제일 좋다냥.'], play: ['우리 가족 최고다냥!'], snack: ['{name}, 사랑한다냥!'], feed: ['{name}가 차려 준 밥이 최고다냥.'] },
];
// 배고플 때 · 단계가 바뀔 때 대사 [임시]
const CARE_LINES = {
  hungry: ['배고프다냥… 밥 기록해 주면 같이 먹을 수 있다냥.', '꼬르륵… 배고파서 기운이 없다냥.'],
  starving: ['너무 배고프다냥… 이러다 서운해질 것 같다냥.'],
  up: stage => `${BOND_STAGES[stage].name} 단계가 됐다냥! ${BOND_STAGES[stage].act.replace(/요$/, '게 됐다냥')}`,
  down: stage => `…요즘 좀 서운했다냥. (친밀도가 '${BOND_STAGES[stage].name}'로 내려갔어요)`,
};

/* ---------------------------------------------------------
   창밖 실제 날씨 (61번, 2026-12-13 결정) — weather.js
   [확정] 위치는 휴대폰 현재 위치만. 허락하지 않으면 날씨 없이 계절 배경 그대로.
   [확정] 창밖 날씨·낮밤 + 방 안 효과(비·눈, 밤 조명) + 고양이 날씨 대사 + 미세먼지.
   [확정] 배경 스킨마다 날씨 6장(맑음·흐림·비·눈·노을·밤). 그림이 아직 없는 스킨은 효과만 더해요(지금은 모두 효과만).
   [확정] 날씨 퀘스트: 오늘의 퀘스트 하나(돌아가며 나오는 앱 행동 퀘스트)를 날씨 퀘스트로 바꿔요. 보상은 그 퀘스트와 같아요.
   아래 숫자·문장은 Claude 제안 [임시]: 위치는 약 10km(0.1도)로만 쓰고 저장하지 않아요. 30분마다 새로 받아요.
   날씨는 Open-Meteo(키 없음, 무료) — 출시 땐 서버를 거치는 것을 검토해요.
   --------------------------------------------------------- */
const WEATHER = {
  refreshMin: 30,
  roundDeg: 0.1,
  duskMin: 40,                     // 해 지기 전후 40분은 노을
  dust: { pm10: 81, pm25: 36 },    // 국내 '나쁨' 기준
  kinds: {
    clear:  { name: '맑음', emoji: '☀️' },
    cloudy: { name: '흐림', emoji: '☁️' },
    rain:   { name: '비',   emoji: '🌧️' },
    snow:   { name: '눈',   emoji: '❄️' },
  },
  lines: {
    clear: ['날씨가 맑다냥! 밖에서 걷기 딱 좋다냥.', '햇볕이 따뜻하다냥. 산책 가고 싶다냥.'],
    cloudy: ['구름이 잔뜩 꼈다냥. 그래도 움직이면 기분이 좋아진다냥.'],
    rain: ['비 온다냥, 오늘은 실내 운동 어떠냥?', '빗소리 들으면서 스트레칭하자냥.'],
    snow: ['눈이 온다냥! 미끄러우니 오늘은 집에서 운동하자냥.'],
    night: ['밖이 깜깜하다냥. 오늘 하루도 수고했다냥.'],
    dust: ['밖에 먼지가 많다냥. 오늘은 창문 닫고 실내 운동하자냥.'],
  },
  // 날씨 퀘스트 [임시 목표]: 비·눈·미세먼지 → 실내, 맑은 날 → 실외. 흐린 날은 바꾸지 않아요
  quests: {
    in:  { id: 'd-wx-in',  title: '실내 운동 15분 하기', metric: 'exInMin',  goal: 15 },
    out: { id: 'd-wx-out', title: '밖에서 걷기 20분',   metric: 'exOutMin', goal: 20 },
  },
};
// 운동 종류별 실내·실외 (날씨 퀘스트용)
const EX_PLACE = { walk: 'out', hike: 'out', 'stage-out': 'out', pilates: 'in', cycle: 'in', 'stage-in': 'in' };
