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

/* ---------------------------------------------------------
   등급 (템 랭크)
   shard: 무료 가챠 중복 시 받는 꿈조각 [확정]
   shardPrice: 교환소 가격 (꿈조각) [확정]
   refund: 유료 가챠 중복 시 돌려주는 구름담요 [임시] 꿈조각과 같은 수로 뒀어요
   bonus: 장착하면 붙는 운동 코인 보너스 [임시] (등급 효과는 '능력치'로 확정, 수치는 미정)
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
   pal: 그림 색, ears: 귀 모양(cat/fox/dog/rabbit/round), tail: 꼬리(cat/short/puff/bushy)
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
const LIMITED_COIN_PRICE = { legend: 3000, epic: 1200 };

/* ---------------------------------------------------------
   가챠 (11·12번)
   cost [확정: 한정 1회 = 구름담요 150개] / 상시 비용은 [임시]
   rates (%) [임시] — 확률은 화면에 공개해요.
   pity [확정]: 100회 확정, 픽업이 바뀌어도 이월, 한정 스킨이 나오면 0으로
   --------------------------------------------------------- */
const GACHA = {
  limited: {
    name: '한정 꿈', currency: 'blankets', cost: 150, pity: 100, dup: 'blankets',
    rates: { legend: 2, epic: 10, rare: 28, normal: 60 },
    featuredBgShare: 0.5, // 에픽이 나왔을 때 한정 배경일 확률 [임시]
  },
  standard: {
    name: '상시 꿈', currency: 'coins', cost: 300, dup: 'shards',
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
const SHIELD = { name: '출석 보호권', emoji: '🛡️', price: 500 };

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
