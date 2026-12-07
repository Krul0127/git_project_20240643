// =====================================================================
// 무비타임 - 영화 예매 웹 앱 (실습용)
// 외부 라이브러리 없이 바닐라 JS만 사용
// 영화 정보: TMDB API (설정에 API 키를 넣으면 실제 상영중·개봉예정 영화를 가져옴)
//            키가 없거나 불러오기에 실패하면 아래 '샘플 데이터'를 대신 사용
// 극장·상영시간표·좌석은 샘플 데이터, 계정·예매는 브라우저 localStorage에 저장
// 나중에 실제 서버를 붙일 때는 '6. 데이터 서비스' 함수들의 속만 바꾸면 됨
// =====================================================================


// ===== 1. 설정 (기능을 늘리거나 바꿀 때는 이 부분만 고치면 됨) =====

const APP_SETTINGS = { // 앱 전체 설정 모음
  ticketTypes: [ // 관람 인원 종류와 가격 (새 종류는 한 줄 추가)
    { id: 'adult', label: '성인', price: 14000 }, // 성인
    { id: 'teen', label: '청소년', price: 11000 }, // 청소년
    { id: 'senior', label: '경로·우대', price: 7000 }, // 경로·우대
  ], // 관람 인원 종류 끝
  maxSeatsPerBooking: 8, // 한 번에 고를 수 있는 최대 좌석 수
  cancelDeadlineMinutes: 20, // 상영 시작 몇 분 전까지 취소할 수 있는지
  scheduleDays: 5, // 오늘부터 며칠치 상영시간표를 보여줄지
  seatRows: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], // 좌석 줄 이름
  seatsPerRow: 12, // 한 줄의 좌석 수
  aisleAfterSeats: [3, 9], // 이 번호 좌석 뒤에 통로를 둠
  fakeLoadingMs: 300, // 서버에서 받는 것처럼 보이게 기다리는 시간
  movieApi: { // 영화 정보 API 설정 (TMDB - themoviedb.org)
    apiKey: (window.ENV && window.ENV.TMDB_API_KEY) || '', // TMDB API 키는 .env 에 저장 → node make-env.js 로 만든 js/env.js 에서 읽음 (없으면 샘플 데이터)
    baseUrl: 'https://api.themoviedb.org/3', // API 기본 주소
    proxyUrl: 'https://20240643-homepage.vercel.app/api/tmdb', // 키가 없을 때(온라인) 쓰는 중계 서버 - 키는 Vercel 에만 있음 (mobile/home/api/tmdb.js)
    imageBaseUrl: 'https://image.tmdb.org/t/p/w500', // 포스터 이미지 주소 앞부분
    backdropBaseUrl: 'https://image.tmdb.org/t/p/w1280', // 배너용 가로 배경 이미지 주소 앞부분
    language: 'ko-KR', // 한국어로 받기
    region: 'KR', // 한국 개봉 기준
    maxMovies: 12, // 한국영화·외국영화 각각 가져올 최대 영화 수
    recentDays: 60, // 며칠 전 개봉작까지 '상영중'으로 볼지 (한국영화 검색용)
    upcomingDays: 120, // 며칠 뒤 개봉작까지 '개봉예정'으로 볼지 (한국영화 검색용)
    timeoutMs: 10000, // 응답 최대 대기 시간 (10초)
  }, // 영화 API 설정 끝
  storageKeys: { // localStorage에 저장할 때 쓰는 이름들
    users: 'movietime-users', // 가입한 회원 목록
    bookings: 'movietime-bookings', // 전체 예매 목록
    loginUserId: 'movietime-login-user', // 지금 로그인한 회원 아이디
  }, // 저장 이름 끝
}; // 설정 끝


// ===== 2. 샘플 데이터 (실습용으로 만든 가상의 영화와 극장) =====

// 영화 목록 (status: 'now' = 상영중 → 예매 가능, 'upcoming' = 개봉예정 → 보기만 가능)
// bookingRate: 예매율(%) - 상영중 영화의 순위를 정하는 데 사용
const MOVIES = [ // 영화 목록 시작
  { id: 'm1', status: 'now', bookingRate: 31.2, title: '별을 쫓는 아이들', emoji: '🌠', color: '#5b6cf0', genre: '애니메이션', ageRating: 'all', runningMinutes: 108, director: '한별', cast: ['(목소리) 김하늘', '이도윤'], releaseDate: '2026-11-05', synopsis: '사라진 별을 찾아 떠난 세 아이의 한겨울 모험.' }, // 상영중 1
  { id: 'm2', status: 'now', bookingRate: 24.8, title: '마지막 신호', emoji: '📡', color: '#334155', genre: 'SF·스릴러', ageRating: '15', runningMinutes: 124, director: '정우진', cast: ['박서준', '최유리'], releaseDate: '2026-10-29', synopsis: '우주에서 온 마지막 신호를 해독하려는 연구팀에게 시간이 얼마 남지 않았다.' }, // 상영중 2
  { id: 'm3', status: 'now', bookingRate: 12.5, title: '골목 식당 이야기', emoji: '🍜', color: '#e07a2f', genre: '드라마', ageRating: '12', runningMinutes: 115, director: '오민지', cast: ['강하준', '윤지아'], releaseDate: '2026-11-12', synopsis: '' }, // 상영중 3 (줄거리 정보 없음 → 화면에 지어내지 않음)
  { id: 'm4', status: 'now', bookingRate: 18.1, title: '심야 추격', emoji: '🚓', color: '#b91c1c', genre: '액션', ageRating: '19', runningMinutes: 132, director: '', cast: [], releaseDate: '2026-11-01', synopsis: '도심 한복판, 하룻밤 동안 벌어지는 숨 막히는 추격전.' }, // 상영중 4 (감독·출연 정보 없음)
  { id: 'm6', status: 'now', bookingRate: 7.4, title: '우리 집 고양이', emoji: '🐈', color: '#d97706', genre: '가족·코미디', ageRating: 'all', runningMinutes: 98, director: '김냥', cast: ['이수아', '박도현'], releaseDate: '2026-10-22', synopsis: '말썽꾸러기 고양이 덕분에 다시 모이게 된 가족 이야기.' }, // 상영중 5
  { id: 'm7', status: 'now', bookingRate: 5.9, title: '검은 숲', emoji: '🌲', color: '#14532d', genre: '공포', ageRating: '15', runningMinutes: 101, director: '류어둠', cast: ['한지민'], releaseDate: '2026-11-08', synopsis: '길을 잃은 캠핑객들이 숲에서 마주한 정체불명의 존재.' }, // 상영중 6
  { id: 'm5', status: 'upcoming', title: '바다의 노래', emoji: '🐋', color: '#0e7490', genre: '다큐멘터리', ageRating: 'all', runningMinutes: 92, director: '서바다', cast: [], releaseDate: '2026-12-24', synopsis: '고래들의 노래를 따라가는 1년의 기록.' }, // 개봉예정 1
  { id: 'm8', status: 'upcoming', title: '시간 도둑', emoji: '⏳', color: '#7c3aed', genre: '판타지', ageRating: '12', runningMinutes: 0, director: '문시간', cast: ['정하윤', '김태오'], releaseDate: '2026-11-26', synopsis: '하루에 1시간씩 사라지는 남자의 비밀.' }, // 개봉예정 2 (상영 시간 미정)
  { id: 'm9', status: 'upcoming', title: '겨울 왕국의 기사', emoji: '🛡️', color: '#1d4ed8', genre: '액션·어드벤처', ageRating: '12', runningMinutes: 141, director: '', cast: [], releaseDate: '2026-12-10', synopsis: '' }, // 개봉예정 3 (정보 일부 미공개)
]; // 영화 목록 끝

// 지금 예매할 수 있는 영화인지 확인하는 함수 (상영중이면 예매 가능)
function isBookable(movie) { // 예매 가능 확인 함수
  return movie.status === 'now'; // 상영중일 때만 true
} // 예매 가능 확인 함수 끝

// 요일 이름 (일요일부터)
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토']; // 요일 글자

// 관람 등급 이름표 (새 등급은 여기에 추가)
const AGE_RATING_LABELS = { all: '전체', 12: '12', 15: '15', 19: '19' }; // 등급 글자

// 극장 목록 (halls: 상영관 이름들)
const THEATERS = [ // 극장 목록 시작
  { id: 't1', name: '강남점', halls: ['1관', '2관', '3관'] }, // 극장 1
  { id: 't2', name: '홍대점', halls: ['1관', '2관'] }, // 극장 2
  { id: 't3', name: '부산센텀점', halls: ['1관', '2관', 'IMAX관'] }, // 극장 3
]; // 극장 목록 끝

// 극장별 하루 상영 계획 ([무비차트 순위, 상영관 번호, 시작 시각들])
// 영화 id 대신 '순위'를 쓰기 때문에, API에서 어떤 영화가 오든 1위 영화가 가장 많이 상영됨
const DAILY_PLANS = { // 상영 계획 시작
  t1: [[1, 0, ['10:00', '12:20', '14:40', '17:00']], [2, 1, ['11:10', '14:00', '19:30', '22:10']], [4, 2, ['13:00', '17:20']], [3, 2, ['21:00']], [5, 0, ['19:20']], [6, 2, ['23:30']]], // 강남점
  t2: [[2, 0, ['10:30', '16:10', '20:40']], [4, 1, ['12:00', '15:00', '18:30']], [6, 1, ['21:40']], [1, 0, ['13:40']]], // 홍대점
  t3: [[1, 0, ['09:40', '13:10']], [2, 2, ['15:30', '20:00']], [3, 1, ['18:40', '23:00']], [5, 1, ['11:00', '14:20']]], // 부산센텀점
}; // 상영 계획 끝


// ===== 3. 앱 상태 (지금 화면에 필요한 값들을 한곳에 보관) =====

const appState = { // 앱 상태 시작
  currentScreenId: 'movieScreen', // 지금 보이는 화면
  movieTab: 'now', // 영화 목록 탭 ('now' = 상영중, 'upcoming' = 개봉예정)
  originFilter: 'all', // 영화 국적 필터 ('all' = 전체, 'korean' = 한국영화, 'foreign' = 외국영화)
  movieCatalog: [], // 불러온 영화 전체 (상영중 + 개봉예정, 같은 모양으로 정리됨)
  movieSource: 'sample', // 영화 정보 출처 ('tmdb' 또는 'sample')
  heroIndex: 0, // 메인 배너에 지금 보이는 영화 번호
  heroTimer: null, // 메인 배너 자동 넘김 타이머
  peopleCounts: {}, // 고른 관람 인원 (예: { adult: 2, teen: 1 })
  timetableFilter: { movieId: 'all', theaterId: THEATERS[0].id, date: '' }, // 상영시간표 조건
  selectedShowtime: null, // 고른 상영 회차
  selectedSeats: [], // 고른 좌석 번호들 (예: ['A1', 'A2'])
  lastBookingId: null, // 방금 확정된 예매 번호
  screenAfterLogin: null, // 로그인 후 돌아갈 화면
  cancelWaitingBookingId: null, // '한 번 더 누르면 취소' 상태인 예매 번호
}; // 앱 상태 끝


// ===== 4. 화면 요소 가져오기 (HTML의 id로 찾아서 변수에 담기) =====

const page = { // 화면 요소 모음 시작
  userGreeting: document.getElementById('userGreeting'), // 인사말
  loginMenuButton: document.getElementById('loginMenuButton'), // 로그인 버튼
  logoutButton: document.getElementById('logoutButton'), // 로그아웃 버튼
  heroBanner: document.getElementById('heroBanner'), // 메인 배너 자리
  heroDots: document.getElementById('heroDots'), // 메인 배너 아래 점 버튼 자리
  movieTabButtons: document.querySelectorAll('.chart-tab'), // 상영중/개봉예정 탭 버튼들
  originButtons: document.querySelectorAll('.origin-chip'), // 전체/한국영화/외국영화 버튼들
  movieList: document.getElementById('movieList'), // 영화 목록 자리
  dataSourceNotice: document.getElementById('dataSourceNotice'), // 영화 정보 출처 안내
  peopleCounter: document.getElementById('peopleCounter'), // 좌석: 인원 선택 자리
  movieDetail: document.getElementById('movieDetail'), // 영화 상세 자리
  movieFilterSelect: document.getElementById('movieFilterSelect'), // 시간표: 영화 선택 상자
  theaterChipList: document.getElementById('theaterChipList'), // 시간표: 극장 버튼 자리
  dateChipList: document.getElementById('dateChipList'), // 시간표: 날짜 버튼 자리
  showtimeList: document.getElementById('showtimeList'), // 시간표: 회차 목록 자리
  seatShowtimeInfo: document.getElementById('seatShowtimeInfo'), // 좌석: 회차 정보
  seatMap: document.getElementById('seatMap'), // 좌석: 배치도
  seatSummary: document.getElementById('seatSummary'), // 좌석: 요약 글자
  goToPaymentButton: document.getElementById('goToPaymentButton'), // 좌석: 결제하기 버튼
  paymentSummary: document.getElementById('paymentSummary'), // 결제: 요약
  paymentFailTest: document.getElementById('paymentFailTest'), // 결제: 실패 테스트 체크
  payButton: document.getElementById('payButton'), // 결제: 결제하기 버튼
  bookingDoneMessage: document.getElementById('bookingDoneMessage'), // 완료: 안내 글자
  showDoneTicketButton: document.getElementById('showDoneTicketButton'), // 완료: 입장권 보기 버튼
  bookingList: document.getElementById('bookingList'), // 예매 내역 자리
  ticketCard: document.getElementById('ticketCard'), // 입장권 자리
  showLoginTab: document.getElementById('showLoginTab'), // 로그인 탭
  showSignupTab: document.getElementById('showSignupTab'), // 가입 탭
  accountNotice: document.getElementById('accountNotice'), // 계정 안내 글자
  loginForm: document.getElementById('loginForm'), // 로그인 양식
  signupForm: document.getElementById('signupForm'), // 가입 양식
}; // 화면 요소 모음 끝


// ===== 5. 저장소 도우미 (localStorage 읽기/쓰기) =====

// 저장소에서 목록을 읽는 함수 (없거나 깨졌으면 빈 목록)
function readList(storageKey) { // 목록 읽기 함수
  try { // 실패할 수 있으니 시도
    return JSON.parse(localStorage.getItem(storageKey)) || []; // 글자 → 목록으로 바꿔서 돌려주기
  } catch (error) { // 읽기 실패하면
    return []; // 빈 목록
  } // 시도 끝
} // 목록 읽기 함수 끝

// 저장소에 목록을 저장하는 함수
function saveList(storageKey, list) { // 목록 저장 함수
  localStorage.setItem(storageKey, JSON.stringify(list)); // 목록 → 글자로 바꿔서 저장
} // 목록 저장 함수 끝


// ===== 6. 데이터 서비스 (나중에 실제 서버 API로 바꿀 곳) =====
// 모든 함수가 Promise를 돌려주므로, 속만 fetch()로 바꾸면 화면 코드는 그대로 쓸 수 있음

// 서버에서 받는 것처럼 잠깐 기다리는 함수
function waitLikeServer() { // 기다리기 함수
  return new Promise(function (resolve) { setTimeout(resolve, APP_SETTINGS.fakeLoadingMs); }); // 설정한 시간만큼 기다림
} // 기다리기 함수 끝

// 앱을 시작할 때 영화 목록 전체를 한 번 불러오는 함수 (API 키가 있으면 TMDB, 없거나 실패하면 샘플)
async function loadMovieCatalog() { // 영화 목록 불러오기 함수
  if (APP_SETTINGS.movieApi.apiKey || APP_SETTINGS.movieApi.proxyUrl) { // API 키나 중계 서버가 있으면
    try { // 실패할 수 있으니 시도
      appState.movieCatalog = await fetchCatalogFromTmdb(); // TMDB에서 가져오기
      appState.movieSource = 'tmdb'; // 출처 기억
      return; // 성공하면 끝
    } catch (error) { // 실패하면
      console.warn('TMDB 영화 정보를 불러오지 못해 샘플 데이터를 사용합니다:', error.message); // 기록 남기기
      appState.movieSource = 'sample-after-error'; // 실패해서 샘플을 쓰는 중
    } // 시도 끝
  } // 키 확인 끝
  appState.movieCatalog = makeSampleCatalog(); // 샘플 데이터 사용
  if (appState.movieSource !== 'sample-after-error') appState.movieSource = 'sample'; // 출처 기억
} // 영화 목록 불러오기 함수 끝

// 샘플 영화(MOVIES)를 앱에서 쓰는 모양으로 정리하는 함수
function makeSampleCatalog() { // 샘플 정리 함수
  const nowMovies = MOVIES.filter(function (movie) { return movie.status === 'now'; }) // 상영중만
    .sort(function (a, b) { return b.bookingRate - a.bookingRate; }); // 예매율 높은 순
  const upcomingMovies = MOVIES.filter(function (movie) { return movie.status === 'upcoming'; }) // 개봉예정만
    .sort(function (a, b) { return a.releaseDate.localeCompare(b.releaseDate); }); // 개봉 빠른 순
  return nowMovies.map(function (movie, index) { return Object.assign({ isKorean: true }, movie, { rank: index + 1, detailLoaded: true }); }) // 상영중에 순위 붙이기 (샘플은 모두 한국영화)
    .concat(upcomingMovies.map(function (movie) { return Object.assign({ isKorean: true }, movie, { rank: 0, detailLoaded: true }); })); // 개봉예정은 순위 없음
} // 샘플 정리 함수 끝

// TMDB에서 상영중·개봉예정 영화를 가져와 앱 모양으로 바꾸는 함수
// 외국영화: TMDB '현재 상영작/개봉 예정작' 목록, 한국영화: 한국에서 만든 영화를 한국 개봉일로 따로 검색
async function fetchCatalogFromTmdb() { // TMDB 목록 가져오기 함수
  const settings = APP_SETTINGS.movieApi; // API 설정
  const today = toDateText(new Date()); // 오늘 날짜 글자
  const koreanSearch = { region: settings.region, with_origin_country: 'KR', with_release_type: '2|3', sort_by: 'popularity.desc' }; // 한국영화 검색 조건 (한국 극장 개봉작, 인기순)
  const results = await Promise.all([ // 다섯 가지를 동시에 요청
    callTmdb('/genre/movie/list', {}), // [0] 장르 번호 → 이름 표
    callTmdb('/movie/now_playing', { region: settings.region, page: 1 }), // [1] 현재 상영작
    callTmdb('/movie/upcoming', { region: settings.region, page: 1 }), // [2] 개봉 예정작
    callTmdb('/discover/movie', Object.assign({ 'release_date.gte': addDays(-settings.recentDays), 'release_date.lte': today }, koreanSearch)), // [3] 최근 개봉한 한국영화
    callTmdb('/discover/movie', Object.assign({ 'release_date.gte': addDays(1), 'release_date.lte': addDays(settings.upcomingDays) }, koreanSearch)), // [4] 개봉 예정 한국영화
  ]); // 요청 끝
  const genreNames = {}; // 장르 번호 → 이름
  results[0].genres.forEach(function (genre) { genreNames[genre.id] = genre.name; }); // 표 만들기
  const isUsable = function (item) { return !item.adult && item.release_date; }; // 성인물이 아니고 개봉일이 있는 영화만
  const nowItems = mergeTmdbLists( // 상영중: 외국 + 한국 합치기
    results[1].results.filter(function (item) { return isUsable(item) && item.release_date <= today; }).slice(0, settings.maxMovies), // 외국(현재 상영작) 중 개봉한 것
    results[3].results.filter(function (item) { return isUsable(item) && item.release_date >= addDays(-365); }).slice(0, settings.maxMovies) // 한국 (아주 옛날 영화 재개봉은 제외)
  ).sort(function (a, b) { return b.popularity - a.popularity; }); // 인기 높은 순
  const nowIds = nowItems.map(function (item) { return item.id; }); // 상영작 번호들 (중복 방지용)
  const upcomingItems = mergeTmdbLists( // 개봉예정: 외국 + 한국 합치기
    results[2].results.filter(function (item) { return isUsable(item) && item.release_date > today; }).slice(0, settings.maxMovies), // 외국 중 아직 개봉 전
    results[4].results.filter(function (item) { return isUsable(item) && item.release_date > today; }).slice(0, settings.maxMovies) // 한국 중 아직 개봉 전
  ).filter(function (item) { return !nowIds.includes(item.id); }) // 상영중에 이미 있는 영화는 빼기
    .sort(function (a, b) { return a.release_date.localeCompare(b.release_date); }); // 개봉 빠른 순
  if (nowItems.length === 0 && upcomingItems.length === 0) throw new Error('받은 영화가 없음'); // 하나도 없으면 실패로 처리
  return nowItems.map(function (item, index) { return convertTmdbMovie(item, 'now', index + 1, genreNames); }) // 상영중 (인기 순위 붙이기)
    .concat(upcomingItems.map(function (item) { return convertTmdbMovie(item, 'upcoming', 0, genreNames); })); // 개봉예정
} // TMDB 목록 가져오기 함수 끝

// 두 영화 목록을 합치면서 같은 영화가 두 번 들어가지 않게 하는 함수
function mergeTmdbLists(firstList, secondList) { // 목록 합치기 함수
  const merged = []; // 합친 목록
  firstList.concat(secondList).forEach(function (item) { // 영화 하나씩
    if (!merged.some(function (saved) { return saved.id === item.id; })) merged.push(item); // 아직 없으면 넣기
  }); // 반복 끝
  return merged; // 합친 목록
} // 목록 합치기 함수 끝

// 오늘부터 며칠 뒤(음수면 며칠 전) 날짜를 'YYYY-MM-DD'로 돌려주는 함수
function addDays(days) { // 날짜 더하기 함수
  const date = new Date(); // 오늘
  date.setDate(date.getDate() + days); // 날 수 더하기
  return toDateText(date); // 글자로
} // 날짜 더하기 함수 끝

// TMDB 영화 하나를 앱에서 쓰는 영화 모양으로 바꾸는 함수
function convertTmdbMovie(item, status, rank, genreNames) { // TMDB 영화 바꾸기 함수
  return { // 앱 영화 모양
    id: 'tmdb-' + item.id, // 고유 번호 (샘플과 겹치지 않게 앞에 tmdb- 붙임)
    tmdbId: item.id, // TMDB 원래 번호 (상세 정보 요청에 사용)
    status: status, // 상영중 / 개봉예정
    rank: rank, // 인기 순위 (개봉예정은 0)
    title: item.title, // 제목 (한국어)
    posterUrl: item.poster_path ? APP_SETTINGS.movieApi.imageBaseUrl + item.poster_path : '', // 포스터 주소 (없으면 빈 값)
    backdropUrl: item.backdrop_path ? APP_SETTINGS.movieApi.backdropBaseUrl + item.backdrop_path : '', // 배너 배경 주소 (없으면 빈 값)
    emoji: '🎬', // 포스터가 없을 때 쓸 그림
    color: '#503396', // 포스터가 없을 때 쓸 색
    genre: (item.genre_ids || []).map(function (id) { return genreNames[id]; }).filter(Boolean).slice(0, 2).join('·'), // 장르 이름 (최대 2개)
    ageRating: '', // 관람 등급 (목록에는 없어서 상세에서 채움)
    runningMinutes: 0, // 상영 시간 (상세에서 채움)
    director: '', // 감독 (상세에서 채움)
    cast: [], // 출연 (상세에서 채움)
    releaseDate: item.release_date || '', // 개봉일 (상세 정보에서 한국 개봉일로 바뀔 수 있음)
    isKorean: item.original_language === 'ko', // 한국어 영화인지 (한국영화/외국영화 구분용)
    popularity: item.popularity || 0, // TMDB 인기 점수
    synopsis: item.overview || '', // 줄거리 (없으면 빈 값 - 지어내지 않음)
    rating: item.vote_count > 0 ? Math.round(item.vote_average * 10) / 10 : 0, // 평점 (투표가 없으면 0)
    detailLoaded: false, // 상세 정보를 아직 안 불러왔음
  }; // 모양 끝
} // TMDB 영화 바꾸기 함수 끝

// TMDB에서 영화 한 편의 상세 정보(상영 시간, 감독, 출연, 등급)를 가져와 채우는 함수
async function loadTmdbMovieDetail(movie) { // TMDB 상세 가져오기 함수
  const detail = await callTmdb('/movie/' + movie.tmdbId, { append_to_response: 'credits,release_dates' }); // 상세 + 출연진 + 나라별 등급
  movie.runningMinutes = detail.runtime || 0; // 상영 시간
  movie.genre = (detail.genres || []).map(function (genre) { return genre.name; }).slice(0, 3).join('·') || movie.genre; // 장르
  movie.synopsis = detail.overview || movie.synopsis; // 줄거리
  const director = ((detail.credits && detail.credits.crew) || []).find(function (person) { return person.job === 'Director'; }); // 감독 찾기
  movie.director = director ? director.name : ''; // 감독 이름 (없으면 빈 값)
  movie.cast = ((detail.credits && detail.credits.cast) || []).slice(0, 4).map(function (person) { return person.name; }); // 주연 4명
  movie.ageRating = findKoreanAgeRating(detail.release_dates); // 한국 관람 등급
  movie.releaseDate = findKoreanReleaseDate(detail.release_dates) || movie.releaseDate; // 한국 극장 개봉일이 있으면 그 날짜로
  movie.detailLoaded = true; // 상세 정보를 불러왔음
} // TMDB 상세 가져오기 함수 끝

// TMDB 나라별 등급 정보에서 한국 등급을 찾아 앱 등급('all', '12', '15', '19')으로 바꾸는 함수
function findKoreanAgeRating(releaseDates) { // 한국 등급 찾기 함수
  const korea = ((releaseDates && releaseDates.results) || []).find(function (item) { return item.iso_3166_1 === 'KR'; }); // 한국 정보
  const certification = korea ? (korea.release_dates.find(function (item) { return item.certification; }) || {}).certification : ''; // 등급 글자
  const ratingTable = { 'All': 'all', '전체관람가': 'all', '12': '12', '15': '15', '18': '19', '19': '19', '청소년관람불가': '19' }; // 글자 → 앱 등급
  return ratingTable[certification] || ''; // 모르는 등급이면 빈 값 (지어내지 않음)
} // 한국 등급 찾기 함수 끝

// TMDB 나라별 개봉 정보에서 한국 극장 개봉일을 찾는 함수 (없으면 빈 값)
function findKoreanReleaseDate(releaseDates) { // 한국 개봉일 찾기 함수
  const korea = ((releaseDates && releaseDates.results) || []).find(function (item) { return item.iso_3166_1 === 'KR'; }); // 한국 정보
  if (!korea) return ''; // 한국 정보가 없으면 빈 값
  const theatrical = korea.release_dates.find(function (item) { return item.type === 3 || item.type === 2; }) || korea.release_dates[0]; // 극장 개봉 우선
  return theatrical && theatrical.release_date ? theatrical.release_date.slice(0, 10) : ''; // 'YYYY-MM-DD'만
} // 한국 개봉일 찾기 함수 끝

// TMDB API를 호출하는 함수 (키 종류에 맞게 인증 방식을 고름)
async function callTmdb(path, params) { // TMDB 호출 함수
  const settings = APP_SETTINGS.movieApi; // API 설정
  const query = new URLSearchParams(Object.assign({ language: settings.language }, params)); // 주소 뒤에 붙일 값들
  const headers = { accept: 'application/json' }; // JSON으로 받기
  let url; // 요청 주소
  if (settings.apiKey) { // 내 PC: 키로 TMDB 바로 호출
    if (settings.apiKey.length > 40) headers.Authorization = 'Bearer ' + settings.apiKey; // 긴 키 = v4 읽기 토큰 → 헤더로 보냄
    else query.set('api_key', settings.apiKey); // 짧은 키 = v3 API 키 → 주소에 붙임
    url = settings.baseUrl + path + '?' + query; // TMDB 주소
  } else { // 온라인: 중계 서버가 키를 붙여서 대신 호출
    query.set('path', path); // 어떤 TMDB 주소인지
    url = settings.proxyUrl + '?' + query; // 중계 서버 주소
  } // 주소 고르기 끝
  const response = await fetch(url, { headers: headers, signal: AbortSignal.timeout(settings.timeoutMs) }); // 요청 보내기
  if (!response.ok) throw new Error('TMDB 요청 실패: ' + response.status); // 실패 코드면 오류
  return response.json(); // JSON으로 돌려주기
} // TMDB 호출 함수 끝

// 상영중 또는 개봉예정 영화 목록을 가져오는 함수 (기능 1.1)
async function fetchMoviesByStatus(status) { // 상태별 영화 가져오기 함수
  if (appState.movieSource !== 'tmdb') await waitLikeServer(); // 샘플이면 서버처럼 잠깐 기다림
  return appState.movieCatalog.filter(function (movie) { return movie.status === status; }); // 같은 상태의 영화만 (이미 순서대로 정리됨)
} // 상태별 영화 가져오기 함수 끝

// 영화 한 편의 정보를 가져오는 함수 (기능 1.2)
async function fetchMovieById(movieId) { // 영화 하나 가져오기 함수
  const movie = findMovie(movieId); // id로 찾기
  if (!movie) throw new Error('영화 정보를 찾을 수 없음'); // 없으면 오류
  if (!movie.detailLoaded) await loadTmdbMovieDetail(movie); // TMDB 영화면 상세 정보 추가로 가져오기
  else await waitLikeServer(); // 샘플이면 잠깐 기다림
  return movie; // 찾은 영화
} // 영화 하나 가져오기 함수 끝

// 상영중 영화를 순위 순서로 돌려주는 함수
function getNowMovies() { // 상영중 영화 함수
  return appState.movieCatalog.filter(isBookable); // 상영중만 (이미 순위 순서)
} // 상영중 영화 함수 끝

// 조건(영화·극장·날짜)에 맞는 상영 회차를 가져오는 함수 (기능 2.1)
async function fetchShowtimes(filter) { // 상영 회차 가져오기 함수
  await waitLikeServer(); // 잠깐 기다림
  const plans = DAILY_PLANS[filter.theaterId] || []; // 고른 극장의 상영 계획
  const theater = findTheater(filter.theaterId); // 극장 정보
  const showtimes = []; // 결과를 담을 목록
  const nowMovies = getNowMovies(); // 순위 순서의 상영중 영화
  plans.forEach(function (plan) { // 계획 하나씩 (순위, 상영관, 시각들)
    const movie = nowMovies[plan[0] - 1]; // 그 순위의 영화
    if (!movie) return; // 그 순위 영화가 없으면 건너뜀
    const movieId = movie.id; // 영화 id
    if (filter.movieId !== 'all' && filter.movieId !== movieId) return; // 다른 영화면 건너뜀
    plan[2].forEach(function (startTime) { // 시작 시각 하나씩
      const startDateTime = new Date(filter.date + 'T' + startTime + ':00'); // 날짜 + 시각
      if (startDateTime <= new Date()) return; // 이미 시작한 회차는 예매 불가라 건너뜀
      showtimes.push({ // 회차 하나 추가
        id: [filter.theaterId, plan[1], filter.date, startTime].join('_'), // 회차 고유 번호
        movieId: movieId, // 영화
        theaterId: filter.theaterId, // 극장
        hallName: theater.halls[plan[1]], // 상영관 이름
        startDateTime: startDateTime.toISOString(), // 시작 일시
      }); // 추가 끝
    }); // 시각 반복 끝
  }); // 계획 반복 끝
  return showtimes.sort(function (a, b) { return a.startDateTime.localeCompare(b.startDateTime); }); // 시간 순서대로
} // 상영 회차 가져오기 함수 끝

// 한 회차에서 이미 팔린 좌석 목록을 가져오는 함수 (기능 3.1)
async function fetchSoldSeats(showtimeId) { // 팔린 좌석 가져오기 함수
  await waitLikeServer(); // 잠깐 기다림
  return getSoldSeatsNow(showtimeId); // 지금 팔린 좌석들
} // 팔린 좌석 가져오기 함수 끝

// 한 회차의 팔린 좌석을 바로 계산하는 함수 (샘플 판매분 + 실제 확정 예매)
function getSoldSeatsNow(showtimeId) { // 팔린 좌석 계산 함수
  const sampleSoldSeats = makeSampleSoldSeats(showtimeId); // 다른 관객이 이미 산 것처럼 보이는 좌석
  const bookedSeats = readList(APP_SETTINGS.storageKeys.bookings) // 저장된 예매 중에서
    .filter(function (booking) { return booking.showtimeId === showtimeId && booking.status === 'confirmed'; }) // 같은 회차의 확정 예매만
    .flatMap(function (booking) { return booking.seats; }); // 좌석들만 모으기
  return Array.from(new Set(sampleSoldSeats.concat(bookedSeats))); // 겹치지 않게 합치기
} // 팔린 좌석 계산 함수 끝

// 결제를 하고 예매를 확정하는 함수 (기능 3.2)
async function payAndConfirmBooking(request) { // 결제·예매 확정 함수
  await waitLikeServer(); // 잠깐 기다림
  const soldSeats = getSoldSeatsNow(request.showtime.id); // 결제 직전에 좌석 다시 확인
  const takenSeats = request.seats.filter(function (seat) { return soldSeats.includes(seat); }); // 그새 팔린 좌석
  if (takenSeats.length > 0) { // 이미 팔린 좌석이 있으면
    return { success: false, reason: takenSeats.join(', ') + ' 좌석은 다른 관객이 먼저 예매했어요. 좌석을 다시 골라 주세요.' }; // 확정하지 않음
  } // 좌석 확인 끝
  if (request.simulateFailure) { // 결제 실패 테스트를 체크했으면
    return { success: false, reason: '결제가 승인되지 않았어요. 결제 수단을 확인한 뒤 다시 시도해 주세요.' }; // 결제 실패
  } // 결제 확인 끝
  const booking = { // 확정 예매 만들기
    id: makeBookingNumber(), // 예매 번호
    userId: request.userId, // 예매한 회원
    showtimeId: request.showtime.id, // 상영 회차
    movieId: request.showtime.movieId, // 영화
    movieTitle: findMovie(request.showtime.movieId).title, // 영화 제목 (영화 목록이 바뀌어도 내역에 남도록 저장)
    movieAgeRating: findMovie(request.showtime.movieId).ageRating, // 관람 등급 (위와 같은 이유)
    theaterId: request.showtime.theaterId, // 극장
    hallName: request.showtime.hallName, // 상영관
    startDateTime: request.showtime.startDateTime, // 시작 일시
    seats: request.seats.slice(), // 좌석 (복사본)
    peopleCounts: Object.assign({}, request.peopleCounts), // 관람 인원 (복사본)
    totalPrice: calculateTotalPrice(request.peopleCounts), // 결제 금액
    paymentMethod: request.paymentMethod, // 결제 수단
    status: 'confirmed', // 상태: 예매 완료
    bookedAt: new Date().toISOString(), // 예매 일시
  }; // 예매 만들기 끝
  const bookings = readList(APP_SETTINGS.storageKeys.bookings); // 기존 예매 목록
  bookings.push(booking); // 새 예매 추가
  saveList(APP_SETTINGS.storageKeys.bookings, bookings); // 저장
  return { success: true, booking: booking }; // 성공 결과
} // 결제·예매 확정 함수 끝

// 로그인한 회원의 예매 목록을 가져오는 함수 (기능 4.1)
async function fetchMyBookings(userId) { // 내 예매 가져오기 함수
  await waitLikeServer(); // 잠깐 기다림
  return readList(APP_SETTINGS.storageKeys.bookings) // 전체 예매 중에서
    .filter(function (booking) { return booking.userId === userId; }) // 내 예매만 (다른 사람 것은 안 보임)
    .sort(function (a, b) { return b.bookedAt.localeCompare(a.bookedAt); }); // 최근 예매가 위로
} // 내 예매 가져오기 함수 끝

// 예매를 취소하는 함수 (기능 4.3)
async function cancelBooking(bookingId, userId) { // 예매 취소 함수
  await waitLikeServer(); // 잠깐 기다림
  const bookings = readList(APP_SETTINGS.storageKeys.bookings); // 전체 예매
  const booking = bookings.find(function (item) { return item.id === bookingId; }); // 취소할 예매 찾기
  if (!booking || booking.userId !== userId) return { success: false, reason: '본인의 예매만 취소할 수 있어요.' }; // 남의 예매는 차단
  const reason = getCancelBlockReason(booking); // 취소 못 하는 이유가 있는지
  if (reason) return { success: false, reason: reason }; // 있으면 취소 안 함
  booking.status = 'canceled'; // 상태를 '취소'로
  booking.canceledAt = new Date().toISOString(); // 취소 일시 기록
  saveList(APP_SETTINGS.storageKeys.bookings, bookings); // 저장
  return { success: true }; // 성공
} // 예매 취소 함수 끝

// 회원가입 함수 (기능 5.1)
async function registerUser(userName, userId, password) { // 회원가입 함수
  await waitLikeServer(); // 잠깐 기다림
  const users = readList(APP_SETTINGS.storageKeys.users); // 기존 회원 목록
  if (users.some(function (user) { return user.userId === userId; })) return { success: false, reason: '이미 사용 중인 아이디예요.' }; // 아이디 중복 확인
  users.push({ userName: userName, userId: userId, passwordHash: await hashPassword(password) }); // 비밀번호는 바꾼 값(해시)으로만 저장
  saveList(APP_SETTINGS.storageKeys.users, users); // 저장
  return { success: true }; // 성공
} // 회원가입 함수 끝

// 로그인 함수 (기능 5.2)
async function loginUser(userId, password) { // 로그인 함수
  await waitLikeServer(); // 잠깐 기다림
  const users = readList(APP_SETTINGS.storageKeys.users); // 회원 목록
  const passwordHash = await hashPassword(password); // 입력한 비밀번호를 같은 방식으로 바꾸기
  const user = users.find(function (item) { return item.userId === userId && item.passwordHash === passwordHash; }); // 아이디와 비밀번호가 둘 다 맞는 회원
  if (!user) return { success: false, reason: '아이디 또는 비밀번호가 맞지 않아요.' }; // 없으면 실패
  localStorage.setItem(APP_SETTINGS.storageKeys.loginUserId, user.userId); // 로그인 상태 저장
  return { success: true }; // 성공
} // 로그인 함수 끝


// ===== 7. 화면 전환 =====

// 원하는 화면 하나만 보이게 하는 함수
function showScreen(screenId) { // 화면 보이기 함수
  if (screenId === 'bookingsScreen' && !getLoginUser()) { // 예매 내역은 로그인이 필요
    askLogin('예매 내역을 보려면 로그인해 주세요.', 'bookingsScreen'); // 로그인 화면으로 보냄
    return; // 여기서 끝
  } // 로그인 확인 끝
  document.querySelectorAll('.screen').forEach(function (screen) { // 모든 화면에 대해
    screen.hidden = screen.id !== screenId; // 고른 화면만 보이기
  }); // 반복 끝
  appState.currentScreenId = screenId; // 지금 화면 기억
  highlightMenu(screenId); // 메뉴 강조 바꾸기
  window.scrollTo(0, 0); // 맨 위로
  if (screenId === 'movieScreen') { showHeroBanner(); showMovieList(); } // 영화 목록 화면이면 배너와 목록 불러오기
  if (screenId === 'timetableScreen') showTimetable(); // 시간표 화면이면 회차 불러오기
  if (screenId === 'bookingsScreen') showMyBookings(); // 예매 내역 화면이면 내역 불러오기
} // 화면 보이기 함수 끝

// 지금 화면에 맞는 메뉴를 강조하는 함수
function highlightMenu(screenId) { // 메뉴 강조 함수
  const menuForScreen = { movieDetailScreen: 'movieScreen', seatScreen: 'timetableScreen', paymentScreen: 'timetableScreen', bookingDoneScreen: 'bookingsScreen', ticketScreen: 'bookingsScreen' }; // 하위 화면 → 어느 메뉴에 속하는지
  const menuId = menuForScreen[screenId] || screenId; // 속한 메뉴 찾기
  document.querySelectorAll('.menu-button').forEach(function (button) { // 메뉴 버튼마다
    button.classList.toggle('is-active', button.dataset.goScreen === menuId); // 맞는 메뉴만 강조
  }); // 반복 끝
} // 메뉴 강조 함수 끝

// data-go-screen 속성이 있는 버튼을 누르면 그 화면으로 가게 연결하는 함수
function connectScreenButtons() { // 화면 이동 버튼 연결 함수
  document.querySelectorAll('[data-go-screen]').forEach(function (button) { // 해당 버튼마다
    button.addEventListener('click', function () { showScreen(button.dataset.goScreen); }); // 누르면 화면 이동
  }); // 반복 끝
} // 화면 이동 버튼 연결 함수 끝


// ===== 8. 메인 배너, 영화 목록과 상세 (기능 1.1, 1.2) =====

// 메인 배너에 보여줄 영화 수 (무비차트 상위 몇 편을 돌려 보여줄지)
const HERO_MOVIE_COUNT = 5; // 상위 5편
const HERO_SLIDE_MS = 6000; // 6초마다 다음 영화

// 무비차트 상위 영화를 메인 배너로 크게 보여주고, 자동으로 넘기는 함수
function showHeroBanner() { // 메인 배너 함수
  const heroMovies = getNowMovies().slice(0, HERO_MOVIE_COUNT); // 상위 영화들
  if (heroMovies.length === 0) { page.heroBanner.hidden = true; page.heroDots.hidden = true; return; } // 상영중 영화가 없으면 배너 숨김
  page.heroBanner.hidden = false; // 배너 보이기
  page.heroDots.hidden = heroMovies.length < 2; // 한 편뿐이면 점 버튼 숨김
  appState.heroIndex = appState.heroIndex % heroMovies.length; // 번호가 범위를 넘지 않게
  drawHeroSlide(heroMovies); // 지금 번호의 영화 그리기
  clearInterval(appState.heroTimer); // 이전 타이머 멈추기
  appState.heroTimer = setInterval(function () { // 일정 시간마다
    if (appState.currentScreenId !== 'movieScreen') return; // 다른 화면을 보고 있으면 넘기지 않음
    appState.heroIndex = (appState.heroIndex + 1) % heroMovies.length; // 다음 번호 (끝이면 처음으로)
    drawHeroSlide(heroMovies); // 다시 그리기
  }, HERO_SLIDE_MS); // 타이머 설정 끝
} // 메인 배너 함수 끝

// 메인 배너 한 장(영화 한 편)을 그리는 함수
function drawHeroSlide(heroMovies) { // 배너 한 장 그리기 함수
  const movie = heroMovies[appState.heroIndex]; // 지금 보여줄 영화
  const background = movie.backdropUrl // 배경: 가로 배경 사진이 있으면 사진 위에 어두운 그라데이션
    ? 'linear-gradient(90deg, rgba(10,10,15,0.96) 25%, rgba(10,10,15,0.55) 60%, rgba(10,10,15,0.2)), url("' + movie.backdropUrl + '") center / cover' // 사진 배경
    : 'linear-gradient(90deg, #0a0a0f 30%, ' + movie.color + ')'; // 사진이 없으면 영화 색 그라데이션
  page.heroBanner.style.background = background; // 배경 적용
  const metaParts = [movie.genre, movie.rating ? '★ ' + movie.rating : '', movie.bookingRate ? '예매율 ' + movie.bookingRate + '%' : '', formatDot(movie.releaseDate) + ' 개봉'].filter(Boolean); // 장르·평점·예매율·개봉일 (있는 것만)
  page.heroBanner.replaceChildren( // 배너 내용 채우기
    makePoster(movie), // 왼쪽 포스터
    createElement('div', 'hero-text', '', [ // 오른쪽 글자 영역
      createElement('span', 'hero-label', 'NO.' + movie.rank + ' 무비차트'), // 순위 꼬리표
      createElement('h2', 'hero-title', '', [makeAgeBadge(movie.ageRating), document.createTextNode(movie.title)]), // 등급 + 제목
      createElement('p', 'hero-meta', metaParts.join('  |  ')), // 영화 정보 한 줄
      createElement('p', 'hero-synopsis', movie.synopsis), // 줄거리 (길면 CSS로 3줄까지만)
      createElement('div', 'hero-buttons', '', [ // 버튼 묶음
        makeActionButton('예매하기', 'main-button', function () { openTimetableForMovie(movie.id); }), // 예매하기
        makeActionButton('상세정보', 'outline-button', function () { showMovieDetail(movie.id); }), // 상세정보
      ]), // 버튼 묶음 끝
    ]), // 글자 영역 끝
  ); // 채우기 끝
  page.heroDots.replaceChildren(...heroMovies.map(function (item, index) { // 점 버튼들 (영화 수만큼)
    const dot = makeActionButton('', 'hero-dot' + (index === appState.heroIndex ? ' is-active' : ''), function () { // 점 버튼
      appState.heroIndex = index; // 누른 번호로
      showHeroBanner(); // 다시 그리고 타이머도 새로 시작
    }); // 점 버튼 끝
    dot.setAttribute('aria-label', (index + 1) + '번째 배너: ' + item.title); // 화면 낭독기용 설명
    return dot; // 만든 점
  })); // 점 버튼들 끝
} // 배너 한 장 그리기 함수 끝

// 상영중 / 개봉예정 탭을 바꾸는 함수
function switchMovieTab(tabName) { // 영화 탭 바꾸기 함수
  appState.movieTab = tabName; // 탭 기억
  page.movieTabButtons.forEach(function (button) { // 탭 버튼마다
    button.classList.toggle('is-active', button.dataset.movieTab === tabName); // 고른 탭만 강조
  }); // 반복 끝
  showMovieList(); // 목록 다시 그리기
} // 영화 탭 바꾸기 함수 끝

// 지금 탭(상영중/개봉예정)의 영화 목록을 보여주는 함수
async function showMovieList() { // 영화 목록 보이기 함수
  const screen = document.getElementById('movieScreen'); // 영화 목록 화면
  const tab = appState.movieTab; // 지금 탭
  showLoading(screen, '영화 목록을 불러오는 중...'); // 로딩 표시
  page.movieList.replaceChildren(); // 이전 목록 지우기
  try { // 실패할 수 있으니 시도
    const movies = filterByOrigin(await fetchMoviesByStatus(tab)); // 영화 가져와서 국적 필터 적용
    if (tab !== appState.movieTab) return; // 그 사이 탭이 바뀌었으면 무시
    if (movies.length === 0) { // 영화가 없으면
      showMessage(screen, '🎞️ ' + (tab === 'now' ? '지금 상영중인' : '개봉예정') + ' ' + ({ all: '', korean: '한국', foreign: '외국' }[appState.originFilter]) + '영화가 없어요.'); // 빈 결과 안내 (오류와 구분)
      return; // 끝
    } // 빈 결과 확인 끝
    clearStatus(screen); // 안내 지우기
    movies.forEach(function (movie) { // 영화 하나씩
      page.movieList.appendChild(makeMovieCard(movie, movie.rank)); // 카드 추가 (상영중이면 순위 표시)
    }); // 반복 끝
  } catch (error) { // 실패하면
    showError(screen, '영화 목록을 불러오지 못했어요.', showMovieList); // 오류 + 다시 시도
  } // 시도 끝
} // 영화 목록 보이기 함수 끝

// 전체/한국영화/외국영화 버튼을 눌렀을 때 실행되는 함수
function switchOriginFilter(origin) { // 국적 필터 바꾸기 함수
  appState.originFilter = origin; // 필터 기억
  page.originButtons.forEach(function (button) { // 버튼마다
    button.setAttribute('aria-pressed', button.dataset.origin === origin); // 고른 버튼만 강조
  }); // 반복 끝
  showMovieList(); // 목록 다시 그리기
} // 국적 필터 바꾸기 함수 끝

// 지금 국적 필터에 맞는 영화만 남기는 함수
function filterByOrigin(movies) { // 국적 거르기 함수
  if (appState.originFilter === 'all') return movies; // 전체면 그대로
  const wantKorean = appState.originFilter === 'korean'; // 한국영화를 원하는지
  return movies.filter(function (movie) { return Boolean(movie.isKorean) === wantKorean; }); // 맞는 것만
} // 국적 거르기 함수 끝

// 영화 카드 하나를 만드는 함수 (rank가 0이면 순위를 표시하지 않음)
function makeMovieCard(movie, rank) { // 영화 카드 만들기 함수
  const posterButton = createElement('button', 'poster-button', '', [makePoster(movie)]); // 누를 수 있는 포스터
  posterButton.type = 'button'; // 일반 버튼으로 지정
  posterButton.setAttribute('aria-label', movie.title + ' 상세정보'); // 화면 낭독기용 설명
  posterButton.addEventListener('click', function () { showMovieDetail(movie.id); }); // 누르면 상세 화면
  posterButton.appendChild(createElement('span', 'poster-overlay', '', [ // 마우스를 올리면 보이는 줄거리 미리보기
    createElement('span', 'overlay-text', movie.synopsis || '줄거리 정보가 아직 없어요.'), // 줄거리
    createElement('span', 'overlay-more', '상세정보 보기 →'), // 안내
  ])); // 미리보기 끝
  if (rank) posterButton.appendChild(createElement('span', 'rank-number', String(rank))); // 순위 숫자 (상영중만)
  if (!isBookable(movie)) posterButton.appendChild(createElement('span', 'dday-badge', makeDdayText(movie.releaseDate))); // D-day (개봉예정만)
  const scoreText = movie.bookingRate ? '예매율 ' + movie.bookingRate + '% · ' : movie.rating ? '★ ' + movie.rating + ' · ' : ''; // 예매율(샘플) 또는 평점(TMDB)
  const metaText = isBookable(movie) // 카드 아래 작은 글자
    ? scoreText + '개봉 ' + formatDot(movie.releaseDate) // 상영중: 예매율/평점 · 개봉일
    : formatDot(movie.releaseDate) + ' 개봉예정'; // 개봉예정: 개봉일
  const bookButton = isBookable(movie) // 오른쪽 버튼
    ? makeActionButton('예매', 'main-button small', function () { openTimetableForMovie(movie.id); }) // 상영중: 예매 버튼
    : makeActionButton('개봉예정', 'main-button small', null); // 개봉예정: 누를 수 없는 버튼
  return createElement('li', 'movie-item', '', [ // 카드
    posterButton, // 포스터
    createElement('p', 'movie-card-title', '', [makeAgeBadge(movie.ageRating), document.createTextNode(movie.title)]), // 등급 + 제목
    createElement('p', 'movie-card-meta', metaText), // 예매율, 개봉일
    createElement('div', 'card-buttons', '', [ // 버튼 줄
      makeActionButton('상세정보', 'outline-button small', function () { showMovieDetail(movie.id); }), // 상세정보
      bookButton, // 예매 / 개봉예정
    ]), // 버튼 줄 끝
  ]); // 카드 끝
} // 영화 카드 만들기 함수 끝

// 영화 한 편의 상세 정보를 보여주는 함수
async function showMovieDetail(movieId) { // 영화 상세 보이기 함수
  showScreen('movieDetailScreen'); // 상세 화면으로
  const screen = document.getElementById('movieDetailScreen'); // 상세 화면
  page.movieDetail.replaceChildren(); // 이전 내용 지우기
  showLoading(screen, '영화 정보를 불러오는 중...'); // 로딩 표시
  try { // 실패할 수 있으니 시도
    const movie = await fetchMovieById(movieId); // 영화 가져오기
    clearStatus(screen); // 안내 지우기
    const infoRows = [ // 표에 넣을 정보들 (값이 있는 것만 표시됨)
      ['예매율', isBookable(movie) && movie.bookingRate ? movie.bookingRate + '%' : ''], // 예매율 (샘플 상영중만)
      ['평점', movie.rating ? '★ ' + movie.rating + ' / 10' : ''], // 평점 (TMDB만)
      ['장르', movie.genre], // 장르
      ['관람 등급', !movie.ageRating ? '' : movie.ageRating === 'all' ? '전체 관람가' : movie.ageRating === '19' ? '청소년 관람불가' : movie.ageRating + '세 이상 관람가'], // 등급 (모르면 빼기)
      ['상영 시간', movie.runningMinutes ? movie.runningMinutes + '분' : ''], // 상영 시간 (미정이면 빼기)
      ['개봉일', formatDot(movie.releaseDate)], // 개봉일
      ['감독', movie.director], // 감독
      ['출연', movie.cast.join(', ')], // 출연
    ].filter(function (row) { return row[1]; }); // 값이 비어 있는 항목은 빼기 (지어내지 않음)
    const table = createElement('table', 'detail-table', '', infoRows.map(function (row) { return makeTableRow(row[0], row[1]); })); // 정보 표
    const bottomPart = isBookable(movie) // 아래쪽: 예매 버튼 또는 개봉예정 안내
      ? makeActionButton('예매하기', 'main-button wide', function () { openTimetableForMovie(movie.id); }) // 상영중: 예매하기
      : createElement('p', 'upcoming-notice', makeDdayText(movie.releaseDate) + ' · 아직 예매가 열리지 않았어요.'); // 개봉예정: 안내
    page.movieDetail.append( // 상세 내용 채우기
      makePoster(movie), // 포스터
      createElement('div', 'movie-detail-body', '', [ // 글자 영역
        createElement('span', 'status-label ' + movie.status, isBookable(movie) ? '상영중' : '개봉예정'), // 상영 상태 꼬리표
        createElement('h2', '', '', [makeAgeBadge(movie.ageRating), document.createTextNode(movie.title)]), // 등급 + 제목
        table, // 정보 표
        createElement('p', 'synopsis', movie.synopsis || '줄거리 정보가 아직 없어요.'), // 줄거리 (없으면 없다고 안내)
        bottomPart, // 예매 버튼 / 안내
      ]), // 글자 영역 끝
    ); // 채우기 끝
  } catch (error) { // 실패하면
    showError(screen, '영화 정보를 불러오지 못했어요.', function () { showMovieDetail(movieId); }); // 오류 + 다시 시도
  } // 시도 끝
} // 영화 상세 보이기 함수 끝

// '예매하기'를 누르면 그 영화로 상영시간표를 여는 함수
function openTimetableForMovie(movieId) { // 영화별 시간표 열기 함수
  appState.timetableFilter.movieId = movieId; // 영화 조건 바꾸기
  page.movieFilterSelect.value = movieId; // 선택 상자도 맞추기
  showScreen('timetableScreen'); // 시간표 화면으로
} // 영화별 시간표 열기 함수 끝


// ===== 9. 상영시간표 (기능 2.1) =====

// 시간표 화면의 선택 상자와 버튼들을 처음 한 번 만드는 함수
function prepareTimetableFilters() { // 시간표 조건 준비 함수
  page.movieFilterSelect.append(new Option('전체 영화', 'all')); // '전체 영화' 선택지
  getNowMovies().forEach(function (movie) { // 예매 가능한(상영중) 영화마다
    page.movieFilterSelect.append(new Option(movie.title, movie.id)); // 선택지 추가
  }); // 반복 끝
  page.movieFilterSelect.addEventListener('change', function () { // 영화를 바꾸면
    appState.timetableFilter.movieId = page.movieFilterSelect.value; // 조건 바꾸고
    showTimetable(); // 다시 불러오기
  }); // 연결 끝
  THEATERS.forEach(function (theater) { // 극장마다
    page.theaterChipList.appendChild(makeChip(theater.name, theater.id, 'theaterId')); // 극장 버튼 만들기
  }); // 반복 끝
  getScheduleDates().forEach(function (date) { // 날짜마다
    const chip = makeChip('', date, 'date'); // 날짜 버튼 만들기
    const dayNumber = new Date(date + 'T00:00:00').getDay(); // 요일 번호 (0 = 일요일, 6 = 토요일)
    chip.classList.add('date-chip'); // 날짜 버튼 모양
    if (dayNumber === 0) chip.classList.add('is-sunday'); // 일요일은 빨간 글자
    if (dayNumber === 6) chip.classList.add('is-saturday'); // 토요일은 파란 글자
    chip.append( // 버튼 안 글자 두 줄
      createElement('small', '', date === toDateText(new Date()) ? '오늘' : DAY_NAMES[dayNumber]), // 위: 오늘 또는 요일
      createElement('strong', '', String(new Date(date + 'T00:00:00').getDate())), // 아래: 날짜 숫자
    ); // 글자 끝
    page.dateChipList.appendChild(chip); // 날짜 줄에 넣기
  }); // 반복 끝
  appState.timetableFilter.date = getScheduleDates()[0]; // 처음 날짜는 오늘
  updateChipHighlight(); // 선택된 버튼 강조
} // 시간표 조건 준비 함수 끝

// 극장·날짜 버튼 하나를 만드는 함수
function makeChip(label, value, filterName) { // 조건 버튼 만들기 함수
  const chip = createElement('button', 'chip', label); // 버튼 만들기
  chip.type = 'button'; // 일반 버튼으로 지정
  chip.dataset.filterName = filterName; // 어떤 조건인지 기억 (theaterId / date)
  chip.dataset.value = value; // 조건 값 기억
  chip.addEventListener('click', function () { // 누르면
    appState.timetableFilter[filterName] = value; // 조건 바꾸고
    updateChipHighlight(); // 강조 바꾸고
    showTimetable(); // 다시 불러오기
  }); // 연결 끝
  return chip; // 만든 버튼
} // 조건 버튼 만들기 함수 끝

// 지금 조건에 맞는 버튼만 강조하는 함수
function updateChipHighlight() { // 조건 버튼 강조 함수
  document.querySelectorAll('.chip[data-filter-name]').forEach(function (chip) { // 시간표 조건 버튼마다 (국적 버튼은 제외)
    chip.setAttribute('aria-pressed', appState.timetableFilter[chip.dataset.filterName] === chip.dataset.value); // 선택된 것만 true
  }); // 반복 끝
} // 조건 버튼 강조 함수 끝

// 조건에 맞는 상영 회차를 불러와 보여주는 함수
async function showTimetable() { // 시간표 보이기 함수
  const screen = document.getElementById('timetableScreen'); // 시간표 화면
  const filter = Object.assign({}, appState.timetableFilter); // 지금 조건 복사
  page.showtimeList.replaceChildren(); // 이전 목록 지우기
  showLoading(screen, '상영시간표를 불러오는 중...'); // 로딩 표시
  try { // 실패할 수 있으니 시도
    const showtimes = await fetchShowtimes(filter); // 회차 가져오기
    if (JSON.stringify(filter) !== JSON.stringify(appState.timetableFilter)) return; // 그 사이 조건이 바뀌었으면 무시
    if (showtimes.length === 0) { // 회차가 없으면
      showMessage(screen, '🗓️ 선택한 조건에 남은 상영 회차가 없어요. 다른 날짜나 극장을 골라 보세요.'); // 빈 결과 안내 (오류와 구분)
      return; // 끝
    } // 빈 결과 확인 끝
    clearStatus(screen); // 안내 지우기
    groupBy(showtimes, 'movieId').forEach(function (group) { // 영화별로 묶어서
      const movie = findMovie(group.key); // 영화 정보
      const buttons = group.items.map(makeShowtimeButton); // 회차 버튼들
      const thumbnail = makePoster(movie); // 작은 포스터
      thumbnail.classList.add('thumb'); // 작은 크기로
      page.showtimeList.appendChild(createElement('div', 'showtime-group', '', [ // 영화 묶음 카드
        thumbnail, // 왼쪽 작은 포스터
        createElement('div', 'showtime-group-body', '', [ // 오른쪽 내용
          createElement('h3', '', '', [makeAgeBadge(movie.ageRating), document.createTextNode(movie.title)]), // 등급 + 제목
          createElement('p', 'group-meta', [movie.genre, movie.runningMinutes ? movie.runningMinutes + '분' : ''].filter(Boolean).join(' · ')), // 장르·시간
          createElement('div', 'showtime-buttons', '', buttons), // 회차 버튼들
        ]), // 오른쪽 내용 끝
      ])); // 카드 추가 끝
    }); // 반복 끝
  } catch (error) { // 실패하면
    showError(screen, '상영시간표를 불러오지 못했어요.', showTimetable); // 오류 + 다시 시도
  } // 시도 끝
} // 시간표 보이기 함수 끝

// 상영 회차 버튼 하나를 만드는 함수
function makeShowtimeButton(showtime) { // 회차 버튼 만들기 함수
  const totalSeats = APP_SETTINGS.seatRows.length * APP_SETTINGS.seatsPerRow; // 전체 좌석 수
  const leftSeats = totalSeats - getSoldSeatsNow(showtime.id).length; // 남은 좌석 수
  const button = createElement('button', 'showtime-button', '', [ // 버튼
    createElement('strong', '', formatTime(showtime.startDateTime)), // 시작 시각
    createElement('small', '', showtime.hallName), // 상영관
    createElement('small', 'left-seats', leftSeats + '/' + totalSeats), // 남은 좌석 / 전체 좌석
  ]); // 버튼 끝
  button.type = 'button'; // 일반 버튼으로 지정
  button.disabled = leftSeats === 0; // 매진이면 못 누름
  button.addEventListener('click', function () { openSeatSelection(showtime); }); // 누르면 좌석 선택
  return button; // 만든 버튼
} // 회차 버튼 만들기 함수 끝


// ===== 10. 좌석 선택 (기능 3.1) =====

// 회차를 고르면 좌석 선택 화면을 여는 함수
async function openSeatSelection(showtime) { // 좌석 선택 열기 함수
  appState.selectedShowtime = showtime; // 고른 회차 기억
  appState.selectedSeats = []; // 고른 좌석 초기화
  appState.peopleCounts = {}; // 고른 인원 초기화
  showScreen('seatScreen'); // 좌석 화면으로
  page.seatShowtimeInfo.replaceChildren(...describeShowtime(showtime)); // 회차 정보 표시
  showPeopleCounter(); // 인원 선택 그리기
  await showSeatMap(); // 좌석 배치도 그리기
} // 좌석 선택 열기 함수 끝

// 관람 인원(성인·청소년·경로)을 고르는 줄을 그리는 함수
function showPeopleCounter() { // 인원 선택 그리기 함수
  page.peopleCounter.replaceChildren(...APP_SETTINGS.ticketTypes.map(function (type) { // 인원 종류마다
    const count = appState.peopleCounts[type.id] || 0; // 지금 고른 수
    return createElement('div', 'people-type', '', [ // 한 종류 묶음
      createElement('span', 'people-label', type.label), // 이름 (성인 등)
      makeActionButton('−', 'count-button', function () { changePeopleCount(type.id, -1); }), // 빼기 버튼
      createElement('span', 'people-count', String(count)), // 고른 수
      makeActionButton('+', 'count-button', function () { changePeopleCount(type.id, 1); }), // 더하기 버튼
    ]); // 묶음 끝
  })); // 반복 끝
} // 인원 선택 그리기 함수 끝

// 인원 수를 늘리거나 줄이는 함수
function changePeopleCount(typeId, change) { // 인원 바꾸기 함수
  const nextCount = (appState.peopleCounts[typeId] || 0) + change; // 바뀐 뒤의 수
  if (nextCount < 0) return; // 0보다 적게는 못 줄임
  if (change > 0 && getTotalPeople() >= APP_SETTINGS.maxSeatsPerBooking) { // 최대 인원을 넘으면
    showMessage(document.getElementById('seatScreen'), '한 번에 최대 ' + APP_SETTINGS.maxSeatsPerBooking + '명까지 예매할 수 있어요.'); // 안내
    return; // 더 늘리지 않음
  } // 최대 확인 끝
  appState.peopleCounts[typeId] = nextCount; // 새 수 저장
  if (appState.selectedSeats.length > getTotalPeople()) { // 인원을 줄여서 고른 좌석이 더 많아지면
    appState.selectedSeats = []; // 좌석 선택 초기화 (영화관 사이트와 같은 방식)
    page.seatMap.querySelectorAll('.is-selected').forEach(function (seat) { seat.classList.remove('is-selected'); }); // 좌석 색도 되돌리기
  } // 좌석 확인 끝
  clearStatus(document.getElementById('seatScreen')); // 안내 지우기
  showPeopleCounter(); // 인원 줄 다시 그리기
  updateSeatSummary(); // 요약 갱신
} // 인원 바꾸기 함수 끝

// 고른 전체 인원 수를 구하는 함수
function getTotalPeople() { // 전체 인원 함수
  return Object.values(appState.peopleCounts).reduce(function (sum, count) { return sum + count; }, 0); // 모두 더하기
} // 전체 인원 함수 끝

// 인원별 가격을 더해 결제 금액을 구하는 함수
function calculateTotalPrice(peopleCounts) { // 결제 금액 함수
  return APP_SETTINGS.ticketTypes.reduce(function (sum, type) { return sum + (peopleCounts[type.id] || 0) * type.price; }, 0); // 종류별 (수 × 가격) 더하기
} // 결제 금액 함수 끝

// 인원을 '성인 2, 청소년 1' 같은 글자로 바꾸는 함수
function describePeople(peopleCounts) { // 인원 글자 함수
  return APP_SETTINGS.ticketTypes // 인원 종류 중에서
    .filter(function (type) { return peopleCounts[type.id] > 0; }) // 1명 이상인 것만
    .map(function (type) { return type.label + ' ' + peopleCounts[type.id]; }) // '성인 2' 모양으로
    .join(', '); // 쉼표로 잇기
} // 인원 글자 함수 끝

// 좌석 배치도를 그리는 함수
async function showSeatMap() { // 좌석 배치도 그리기 함수
  const screen = document.getElementById('seatScreen'); // 좌석 화면
  const showtime = appState.selectedShowtime; // 고른 회차
  page.seatMap.replaceChildren(); // 이전 배치도 지우기
  showLoading(screen, '좌석 정보를 불러오는 중...'); // 로딩 표시
  try { // 실패할 수 있으니 시도
    const soldSeats = await fetchSoldSeats(showtime.id); // 팔린 좌석 가져오기
    clearStatus(screen); // 안내 지우기
    APP_SETTINGS.seatRows.forEach(function (rowName) { // 줄마다
      const row = createElement('div', 'seat-row', '', [createElement('span', 'seat-row-label', rowName)]); // 줄 + 줄 이름
      for (let number = 1; number <= APP_SETTINGS.seatsPerRow; number++) { // 좌석 번호마다
        const seatName = rowName + number; // 좌석 이름 (예: A1)
        const seat = createElement('button', 'seat', String(number)); // 좌석 버튼
        seat.type = 'button'; // 일반 버튼으로 지정
        seat.dataset.seat = seatName; // 좌석 이름 기억
        seat.title = seatName; // 마우스를 올리면 좌석 이름 보이기
        if (soldSeats.includes(seatName)) { // 팔린 좌석이면
          seat.classList.add('is-sold'); // 회색으로
          seat.disabled = true; // 못 누름
          seat.setAttribute('aria-label', seatName + ' 선택 불가'); // 화면 낭독기용 설명
        } else { // 빈 좌석이면
          seat.addEventListener('click', function () { toggleSeat(seatName, seat); }); // 누르면 선택/해제
        } // 좌석 상태 확인 끝
        row.appendChild(seat); // 줄에 좌석 추가
        if (APP_SETTINGS.aisleAfterSeats.includes(number)) row.appendChild(createElement('span', 'seat-aisle')); // 통로 넣기
      } // 좌석 반복 끝
      page.seatMap.appendChild(row); // 배치도에 줄 추가
    }); // 줄 반복 끝
    updateSeatSummary(); // 요약 줄 갱신
  } catch (error) { // 실패하면
    showError(screen, '좌석 정보를 불러오지 못했어요.', showSeatMap); // 오류 + 다시 시도
  } // 시도 끝
} // 좌석 배치도 그리기 함수 끝

// 좌석을 고르거나, 이미 고른 좌석을 다시 눌러 해제하는 함수
function toggleSeat(seatName, seatButton) { // 좌석 선택/해제 함수
  const index = appState.selectedSeats.indexOf(seatName); // 이미 골랐는지 확인
  if (index >= 0) { // 이미 골랐으면
    appState.selectedSeats.splice(index, 1); // 목록에서 빼기
  } else if (getTotalPeople() === 0) { // 인원을 아직 안 골랐으면
    showMessage(document.getElementById('seatScreen'), '먼저 관람 인원을 선택해 주세요.'); // 안내
    return; // 좌석을 고르지 않음
  } else if (appState.selectedSeats.length >= getTotalPeople()) { // 인원 수만큼 이미 골랐으면
    showMessage(document.getElementById('seatScreen'), '선택한 인원(' + getTotalPeople() + '명)만큼 좌석을 모두 골랐어요. 바꾸려면 고른 좌석을 다시 눌러 해제해 주세요.'); // 안내
    return; // 더 고르지 않음
  } else { // 새로 고르면
    appState.selectedSeats.push(seatName); // 목록에 넣기
  } // 선택 확인 끝
  seatButton.classList.toggle('is-selected', index < 0); // 고른 좌석 색 바꾸기
  clearStatus(document.getElementById('seatScreen')); // 안내 지우기
  updateSeatSummary(); // 요약 줄 갱신
} // 좌석 선택/해제 함수 끝

// 아래 요약 줄(고른 좌석, 금액)을 갱신하는 함수
function updateSeatSummary() { // 좌석 요약 함수
  const seatCount = appState.selectedSeats.length; // 고른 좌석 수
  const peopleCount = getTotalPeople(); // 고른 인원 수
  if (peopleCount === 0) { // 인원을 안 골랐으면
    page.seatSummary.textContent = '관람 인원을 선택해 주세요.'; // 안내 문구
  } else { // 인원을 골랐으면
    page.seatSummary.textContent = '좌석 ' + seatCount + '/' + peopleCount // 고른 좌석 수 / 인원
      + (seatCount ? ' (' + sortSeats(appState.selectedSeats).join(', ') + ')' : '') // 고른 좌석 이름들
      + ' · ' + formatPrice(calculateTotalPrice(appState.peopleCounts)); // 금액
  } // 안내 끝
  page.goToPaymentButton.disabled = peopleCount === 0 || seatCount !== peopleCount; // 인원 수만큼 좌석을 골라야 결제 가능
} // 좌석 요약 함수 끝

// '결제하기'를 누르면 로그인 확인 후 결제 화면으로 가는 함수
function goToPayment() { // 결제로 가기 함수
  if (!getLoginUser()) { // 로그인 안 했으면
    askLogin('예매하려면 로그인이 필요해요. 로그인하면 고른 좌석으로 결제를 이어서 할 수 있어요.', 'paymentScreen'); // 로그인 화면으로
    return; // 여기서 끝
  } // 로그인 확인 끝
  openPaymentScreen(); // 결제 화면 열기
} // 결제로 가기 함수 끝


// ===== 11. 결제 (기능 3.2) =====

// 결제 화면을 여는 함수
function openPaymentScreen() { // 결제 화면 열기 함수
  if (!appState.selectedShowtime || appState.selectedSeats.length === 0 || appState.selectedSeats.length !== getTotalPeople()) { // 회차·좌석이 없거나 인원과 안 맞으면
    showScreen('timetableScreen'); // 시간표로 돌려보냄
    return; // 끝
  } // 확인 끝
  showScreen('paymentScreen'); // 결제 화면으로
  clearStatus(document.getElementById('paymentScreen')); // 이전 결과 안내 지우기
  page.payButton.disabled = false; // 결제 버튼 다시 켜기
  page.paymentSummary.replaceChildren( // 결제 요약 채우기
    ...describeShowtime(appState.selectedShowtime), // 회차 정보
    createElement('div', '', '인원: ' + describePeople(appState.peopleCounts)), // 인원
    createElement('div', '', '좌석: ' + sortSeats(appState.selectedSeats).join(', ')), // 좌석
    createElement('strong', '', '결제 금액: ' + formatPrice(calculateTotalPrice(appState.peopleCounts))), // 금액
  ); // 채우기 끝
} // 결제 화면 열기 함수 끝

// '결제하기'를 누르면 결제하고 결과를 보여주는 함수
async function requestPayment() { // 결제 요청 함수
  const screen = document.getElementById('paymentScreen'); // 결제 화면
  const user = getLoginUser(); // 로그인한 회원
  if (!user) { askLogin('로그인이 풀렸어요. 다시 로그인해 주세요.', 'paymentScreen'); return; } // 로그인 확인
  page.payButton.disabled = true; // 두 번 누르지 못하게 막기
  showLoading(screen, '결제를 진행하는 중...'); // 로딩 표시
  const result = await payAndConfirmBooking({ // 결제·예매 확정 요청
    userId: user.userId, // 회원
    showtime: appState.selectedShowtime, // 회차
    seats: appState.selectedSeats, // 좌석
    peopleCounts: appState.peopleCounts, // 인원
    paymentMethod: document.querySelector('input[name="paymentMethod"]:checked').value, // 결제 수단
    simulateFailure: page.paymentFailTest.checked, // 실패 테스트 여부
  }); // 요청 끝
  if (result.success) { // 성공하면
    appState.lastBookingId = result.booking.id; // 예매 번호 기억
    appState.selectedSeats = []; // 고른 좌석 비우기
    page.bookingDoneMessage.textContent = '예매 번호 ' + result.booking.id + ' · ' + formatPrice(result.booking.totalPrice) + ' 결제 완료'; // 완료 안내
    showScreen('bookingDoneScreen'); // 완료 화면으로
  } else { // 실패하면
    showError(screen, '예매가 확정되지 않았어요. ' + result.reason); // 실패 이유 안내 (예매 확정 안 됨)
    page.payButton.disabled = false; // 다시 시도할 수 있게 버튼 켜기
  } // 결과 확인 끝
} // 결제 요청 함수 끝


// ===== 12. 예매 내역, 입장권, 취소 (기능 4.1 ~ 4.3) =====

// 내 예매 내역을 보여주는 함수
async function showMyBookings() { // 예매 내역 보이기 함수
  const screen = document.getElementById('bookingsScreen'); // 예매 내역 화면
  const user = getLoginUser(); // 로그인한 회원
  page.bookingList.replaceChildren(); // 이전 목록 지우기
  showLoading(screen, '예매 내역을 불러오는 중...'); // 로딩 표시
  try { // 실패할 수 있으니 시도
    const bookings = await fetchMyBookings(user.userId); // 내 예매 가져오기
    if (bookings.length === 0) { // 예매가 없으면
      showMessage(screen, '🎟️ 아직 예매한 영화가 없어요.'); // 빈 결과 안내
      return; // 끝
    } // 빈 결과 확인 끝
    clearStatus(screen); // 안내 지우기
    bookings.forEach(function (booking) { page.bookingList.appendChild(makeBookingCard(booking)); }); // 예매 카드 추가
  } catch (error) { // 실패하면
    showError(screen, '예매 내역을 불러오지 못했어요.', showMyBookings); // 오류 + 다시 시도
  } // 시도 끝
} // 예매 내역 보이기 함수 끝

// 예매 카드 하나를 만드는 함수
function makeBookingCard(booking) { // 예매 카드 만들기 함수
  const movie = findBookingMovie(booking); // 영화 정보
  const isConfirmed = booking.status === 'confirmed'; // 예매 완료 상태인지
  const statusBadge = createElement('span', 'booking-status ' + (isConfirmed ? 'status-confirmed' : 'status-canceled'), isConfirmed ? '예매 완료' : '취소 완료 · 환불 진행 중'); // 상태 배지
  const message = createElement('p', 'booking-message'); // 취소 불가 사유 등을 넣을 자리
  const actions = createElement('div', 'booking-actions'); // 버튼 줄
  if (isConfirmed) { // 예매 완료 상태일 때만 버튼 표시
    const ticketButton = createElement('button', 'main-button', '입장권 보기'); // 입장권 버튼
    ticketButton.type = 'button'; // 일반 버튼으로 지정
    ticketButton.addEventListener('click', function () { showTicket(booking.id); }); // 누르면 입장권
    const cancelButton = createElement('button', 'danger-button', appState.cancelWaitingBookingId === booking.id ? '한 번 더 누르면 취소돼요' : '예매 취소'); // 취소 버튼
    cancelButton.type = 'button'; // 일반 버튼으로 지정
    cancelButton.addEventListener('click', function () { handleCancelClick(booking, cancelButton, message); }); // 누르면 취소 처리
    actions.append(ticketButton, cancelButton); // 버튼 줄에 넣기
  } // 버튼 표시 끝
  return createElement('li', 'booking-card', '', [ // 카드
    createElement('h3', '', '', [document.createTextNode(movie.title), statusBadge]), // 제목 + 상태
    createElement('div', '', formatDateTime(booking.startDateTime)), // 상영 일시
    createElement('div', '', findTheater(booking.theaterId).name + ' ' + booking.hallName + ' · 좌석 ' + sortSeats(booking.seats).join(', ')), // 극장 · 상영관 · 좌석
    createElement('div', 'notice-text', '예매 번호 ' + booking.id + ' · ' + (booking.peopleCounts ? describePeople(booking.peopleCounts) + ' · ' : '') + formatPrice(booking.totalPrice)), // 예매 번호 · 인원 · 금액
    message, // 안내 자리
    actions, // 버튼 줄
  ]); // 카드 끝
} // 예매 카드 만들기 함수 끝

// 예매 취소 버튼을 눌렀을 때 (실수 방지를 위해 두 번 눌러야 취소됨)
async function handleCancelClick(booking, cancelButton, message) { // 취소 버튼 처리 함수
  const reason = getCancelBlockReason(booking); // 취소 못 하는 이유
  if (reason) { message.textContent = reason; return; } // 이유가 있으면 안내만 하고 끝
  if (appState.cancelWaitingBookingId !== booking.id) { // 처음 누른 거면
    appState.cancelWaitingBookingId = booking.id; // '한 번 더' 상태로
    cancelButton.textContent = '한 번 더 누르면 취소돼요'; // 버튼 글자 바꾸기
    return; // 아직 취소하지 않음
  } // 첫 클릭 확인 끝
  appState.cancelWaitingBookingId = null; // '한 번 더' 상태 풀기
  cancelButton.disabled = true; // 두 번 처리되지 않게 막기
  const result = await cancelBooking(booking.id, getLoginUser().userId); // 취소 요청
  if (result.success) { // 성공하면
    showMyBookings(); // 목록을 다시 불러와 바뀐 상태 표시
  } else { // 실패하면
    message.textContent = result.reason; // 실패 이유 안내
    cancelButton.disabled = false; // 버튼 다시 켜기
  } // 결과 확인 끝
} // 취소 버튼 처리 함수 끝

// 예매를 취소할 수 없는 이유를 알려주는 함수 (취소할 수 있으면 빈 값)
function getCancelBlockReason(booking) { // 취소 불가 이유 함수
  if (booking.status !== 'confirmed') return '이미 취소된 예매예요.'; // 이미 취소됨
  const deadline = new Date(booking.startDateTime).getTime() - APP_SETTINGS.cancelDeadlineMinutes * 60000; // 취소 마감 시각
  if (Date.now() > deadline) return '상영 시작 ' + APP_SETTINGS.cancelDeadlineMinutes + '분 전부터는 취소할 수 없어요.'; // 마감 지남
  return ''; // 취소 가능
} // 취소 불가 이유 함수 끝

// 모바일 입장권을 보여주는 함수
function showTicket(bookingId) { // 입장권 보이기 함수
  showScreen('ticketScreen'); // 입장권 화면으로
  const screen = document.getElementById('ticketScreen'); // 입장권 화면
  const user = getLoginUser(); // 로그인한 회원
  const booking = readList(APP_SETTINGS.storageKeys.bookings).find(function (item) { return item.id === bookingId; }); // 예매 찾기
  page.ticketCard.replaceChildren(); // 이전 입장권 지우기
  if (!user || !booking || booking.userId !== user.userId) { showError(screen, '본인의 예매 입장권만 볼 수 있어요.'); return; } // 남의 입장권은 차단
  if (booking.status !== 'confirmed') { showError(screen, '취소된 예매라 입장권이 유효하지 않아요.'); return; } // 확정 예매만 입장권 제공
  clearStatus(screen); // 안내 지우기
  const movie = findBookingMovie(booking); // 예매한 영화
  const ticketPoster = movie.posterUrl || movie.emoji ? makePoster(movie) : createElement('div'); // 작은 포스터 (정보가 없으면 빈 칸)
  ticketPoster.classList.add('thumb'); // 작은 크기로
  page.ticketCard.append( // 입장권 채우기
    createElement('div', 'ticket-top', '', [ // 윗부분
      ticketPoster, // 포스터
      createElement('div', '', '', [ // 제목 영역
        createElement('span', 'ticket-label', 'MOBILE TICKET'), // 작은 꼬리표
        createElement('h2', '', '', [makeAgeBadge(movie.ageRating), document.createTextNode(movie.title)]), // 등급 + 제목
      ]), // 제목 영역 끝
    ]), // 윗부분 끝
    createElement('div', 'ticket-cut'), // 절취선 (점선 + 양쪽 반원)
    createElement('div', 'ticket-body', '', [ // 아랫부분
      createElement('table', 'detail-table', '', [ // 정보 표
        makeTableRow('일시', formatDateTime(booking.startDateTime)), // 상영 일시
        makeTableRow('극장', findTheater(booking.theaterId).name + ' ' + booking.hallName), // 극장, 상영관
        makeTableRow('좌석', sortSeats(booking.seats).join(', ')), // 좌석
        makeTableRow('인원', booking.peopleCounts ? describePeople(booking.peopleCounts) : booking.seats.length + '명'), // 인원
        makeTableRow('예매자', user.userName), // 예매자 이름
      ]), // 정보 표 끝
      createElement('div', 'barcode'), // 장식용 바코드
      createElement('div', 'ticket-number', booking.id), // 예매 번호
    ]), // 아랫부분 끝
  ); // 채우기 끝
} // 입장권 보이기 함수 끝


// ===== 13. 계정: 가입, 로그인, 로그아웃 (기능 5.1, 5.2) =====

// 지금 로그인한 회원 정보를 돌려주는 함수 (없으면 null)
function getLoginUser() { // 로그인 회원 함수
  const userId = localStorage.getItem(APP_SETTINGS.storageKeys.loginUserId); // 저장된 로그인 아이디
  return readList(APP_SETTINGS.storageKeys.users).find(function (user) { return user.userId === userId; }) || null; // 회원 찾기
} // 로그인 회원 함수 끝

// 로그인이 필요할 때 로그인 화면으로 보내는 함수
function askLogin(message, screenAfterLogin) { // 로그인 요청 함수
  appState.screenAfterLogin = screenAfterLogin; // 로그인 후 돌아갈 화면 기억
  page.accountNotice.textContent = message; // 안내 문구
  switchAccountTab('login'); // 로그인 탭 보이기
  showScreen('accountScreen'); // 계정 화면으로
} // 로그인 요청 함수 끝

// 로그인 / 회원가입 탭을 바꾸는 함수
function switchAccountTab(tabName) { // 탭 바꾸기 함수
  const isLogin = tabName === 'login'; // 로그인 탭인지
  page.loginForm.hidden = !isLogin; // 로그인 양식 보이기/숨기기
  page.signupForm.hidden = isLogin; // 가입 양식 보이기/숨기기
  page.showLoginTab.classList.toggle('is-active', isLogin); // 로그인 탭 강조
  page.showSignupTab.classList.toggle('is-active', !isLogin); // 가입 탭 강조
} // 탭 바꾸기 함수 끝

// 로그인 양식을 제출했을 때 실행되는 함수
async function handleLoginSubmit(event) { // 로그인 제출 함수
  event.preventDefault(); // 페이지가 새로고침되지 않게 막기
  const formData = new FormData(page.loginForm); // 입력값 모으기
  showLoading(page.loginForm, '로그인 중...'); // 로딩 표시
  const result = await loginUser(formData.get('userId').trim(), formData.get('password')); // 로그인 요청
  if (!result.success) { showError(page.loginForm, result.reason); return; } // 실패하면 이유 안내
  page.loginForm.reset(); // 입력 칸 비우기
  clearStatus(page.loginForm); // 안내 지우기
  finishLogin(); // 로그인 마무리
} // 로그인 제출 함수 끝

// 가입 양식을 제출했을 때 실행되는 함수
async function handleSignupSubmit(event) { // 가입 제출 함수
  event.preventDefault(); // 페이지가 새로고침되지 않게 막기
  const formData = new FormData(page.signupForm); // 입력값 모으기
  const userName = formData.get('userName').trim(); // 이름
  const userId = formData.get('userId').trim(); // 아이디
  const password = formData.get('password'); // 비밀번호
  const problem = checkSignupInput(userName, userId, password); // 입력값 검사
  if (problem) { showError(page.signupForm, problem); return; } // 문제가 있으면 안내
  showLoading(page.signupForm, '가입 중...'); // 로딩 표시
  const result = await registerUser(userName, userId, password); // 가입 요청
  if (!result.success) { showError(page.signupForm, result.reason); return; } // 실패하면 이유 안내
  await loginUser(userId, password); // 가입하면 바로 로그인
  page.signupForm.reset(); // 입력 칸 비우기
  clearStatus(page.signupForm); // 안내 지우기
  finishLogin(); // 로그인 마무리
} // 가입 제출 함수 끝

// 가입 입력값이 올바른지 검사하는 함수 (문제가 있으면 안내 문구, 없으면 빈 값)
function checkSignupInput(userName, userId, password) { // 가입 입력 검사 함수
  if (!userName) return '이름을 입력해 주세요.'; // 이름 확인
  if (!/^[a-zA-Z0-9]{4,}$/.test(userId)) return '아이디는 영문·숫자 4자 이상이어야 해요.'; // 아이디 형식 확인
  if (password.length < 6) return '비밀번호는 6자 이상이어야 해요.'; // 비밀번호 길이 확인
  return ''; // 문제 없음
} // 가입 입력 검사 함수 끝

// 로그인이 끝난 뒤 화면을 정리하는 함수
function finishLogin() { // 로그인 마무리 함수
  page.accountNotice.textContent = ''; // 안내 지우기
  updateUserArea(); // 머리 영역 갱신
  const nextScreen = appState.screenAfterLogin || 'movieScreen'; // 돌아갈 화면 (없으면 영화 목록)
  appState.screenAfterLogin = null; // 기억 지우기
  if (nextScreen === 'paymentScreen') openPaymentScreen(); else showScreen(nextScreen); // 결제였으면 결제 화면 다시 열기
} // 로그인 마무리 함수 끝

// 로그아웃 함수
function logout() { // 로그아웃 함수
  localStorage.removeItem(APP_SETTINGS.storageKeys.loginUserId); // 로그인 상태 지우기
  updateUserArea(); // 머리 영역 갱신
  showScreen('movieScreen'); // 영화 목록으로
} // 로그아웃 함수 끝

// 머리 영역의 로그인 상태를 갱신하는 함수
function updateUserArea() { // 로그인 상태 표시 함수
  const user = getLoginUser(); // 로그인한 회원
  page.userGreeting.textContent = user ? user.userName + '님' : ''; // 이름 표시
  page.loginMenuButton.hidden = Boolean(user); // 로그인했으면 로그인 버튼 숨기기
  page.logoutButton.hidden = !user; // 로그인했으면 로그아웃 버튼 보이기
} // 로그인 상태 표시 함수 끝

// 비밀번호를 그대로 저장하지 않도록 해시(알아볼 수 없는 값)로 바꾸는 함수
// ※ 실습용: 실제 서비스에서는 비밀번호를 반드시 서버에서 처리해야 함
async function hashPassword(password) { // 비밀번호 해시 함수
  if (window.crypto && crypto.subtle) { // 브라우저가 암호 기능을 지원하면
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password)); // SHA-256으로 바꾸기
    return Array.from(new Uint8Array(bytes)).map(function (byte) { return byte.toString(16).padStart(2, '0'); }).join(''); // 16진수 글자로
  } // 지원 확인 끝
  let hash = 0; // 지원하지 않으면 간단한 방식 사용
  for (const character of password) hash = (hash * 31 + character.charCodeAt(0)) >>> 0; // 글자마다 섞기
  return 'simple-' + hash; // 간단한 해시
} // 비밀번호 해시 함수 끝


// ===== 14. 안내 상자 (로딩 / 빈 결과 / 오류 - 모든 화면이 같이 씀) =====

// 영역 안의 안내 상자를 찾는 함수
function findStatusBox(area) { // 안내 상자 찾기 함수
  return area.querySelector('.status-box'); // 영역 안의 첫 안내 상자
} // 안내 상자 찾기 함수 끝

// 로딩 문구를 보여주는 함수
function showLoading(area, message) { // 로딩 표시 함수
  setStatus(area, '⏳ ' + message, ''); // 모래시계 + 문구
} // 로딩 표시 함수 끝

// 일반 안내 문구(빈 결과 등)를 보여주는 함수
function showMessage(area, message) { // 안내 표시 함수
  setStatus(area, message, ''); // 문구만
} // 안내 표시 함수 끝

// 오류 문구와 (있으면) 다시 시도 버튼을 보여주는 함수
function showError(area, message, retryFunction) { // 오류 표시 함수
  setStatus(area, '⚠️ ' + message, 'is-error'); // 빨간 문구
  if (!retryFunction) return; // 다시 시도 기능이 없으면 끝
  const retryButton = createElement('button', 'text-button', '다시 시도'); // 다시 시도 버튼
  retryButton.type = 'button'; // 일반 버튼으로 지정
  retryButton.addEventListener('click', retryFunction); // 누르면 다시 실행
  findStatusBox(area).append(document.createElement('br'), retryButton); // 문구 아래에 버튼 추가
} // 오류 표시 함수 끝

// 안내 상자의 내용을 바꾸는 함수 (위 함수들이 같이 사용)
function setStatus(area, message, className) { // 안내 바꾸기 함수
  const box = findStatusBox(area); // 안내 상자
  box.textContent = message; // 문구 넣기
  box.className = 'status-box ' + className; // 색 바꾸기
} // 안내 바꾸기 함수 끝

// 안내 상자를 비우는 함수
function clearStatus(area) { // 안내 지우기 함수
  setStatus(area, '', ''); // 빈 문구로
} // 안내 지우기 함수 끝


// ===== 15. 공통 도구 함수 =====

// 화면 요소를 쉽게 만드는 함수 (글자는 textContent로 넣어 안전하게 처리)
function createElement(tagName, className, text, children) { // 요소 만들기 함수
  const element = document.createElement(tagName); // 요소 만들기
  if (className) element.className = className; // 클래스 넣기
  if (text) element.textContent = text; // 글자 넣기
  if (children) element.append(...children); // 자식 요소 넣기
  return element; // 만든 요소
} // 요소 만들기 함수 끝

// 글자와 클릭 동작으로 버튼을 만드는 함수 (동작이 없으면 누를 수 없는 버튼)
function makeActionButton(text, className, clickAction) { // 버튼 만들기 함수
  const button = createElement('button', className, text); // 버튼 만들기
  button.type = 'button'; // 일반 버튼으로 지정
  if (clickAction) button.addEventListener('click', clickAction); // 동작 연결
  else button.disabled = true; // 동작이 없으면 못 누르게
  return button; // 만든 버튼
} // 버튼 만들기 함수 끝

// 개봉일까지 남은 날을 'D-10' 모양으로 만드는 함수
function makeDdayText(releaseDate) { // D-day 글자 함수
  const today = new Date(toDateText(new Date()) + 'T00:00:00'); // 오늘 0시
  const days = Math.round((new Date(releaseDate + 'T00:00:00') - today) / 86400000); // 남은 날 수
  return days > 0 ? 'D-' + days : 'D-DAY'; // 남았으면 D-숫자, 당일이면 D-DAY
} // D-day 글자 함수 끝

// 'YYYY-MM-DD'를 'YYYY.MM.DD'로 바꾸는 함수
function formatDot(dateText) { // 점 날짜 함수
  return dateText.replace(/-/g, '.'); // 하이픈 → 점
} // 점 날짜 함수 끝

// 표 한 줄을 만드는 함수
function makeTableRow(title, value) { // 표 줄 만들기 함수
  return createElement('tr', '', '', [createElement('th', '', title), createElement('td', '', value)]); // 항목 이름 + 값
} // 표 줄 만들기 함수 끝

// 포스터 대신 쓰는 색 상자를 만드는 함수
function makePoster(movie) { // 포스터 만들기 함수
  const poster = createElement('div', 'movie-poster', movie.posterUrl ? '' : movie.emoji); // 포스터 상자 (사진이 없으면 이모지)
  poster.style.background = 'linear-gradient(135deg, ' + movie.color + ', #111)'; // 영화별 색으로 배경
  if (movie.posterUrl) { // 실제 포스터 사진이 있으면
    const image = document.createElement('img'); // 사진 요소
    image.src = movie.posterUrl; // 사진 주소
    image.alt = movie.title + ' 포스터'; // 사진 설명
    image.loading = 'lazy'; // 화면에 보일 때 불러오기 (데이터 절약)
    image.className = 'poster-image'; // 모양
    poster.appendChild(image); // 상자에 넣기
  } // 사진 확인 끝
  return poster; // 만든 포스터
} // 포스터 만들기 함수 끝

// 관람 등급 배지를 만드는 함수
function makeAgeBadge(ageRating) { // 등급 배지 함수
  if (!AGE_RATING_LABELS[ageRating]) return document.createTextNode(''); // 등급을 모르면 배지 없음 (지어내지 않음)
  return createElement('span', 'age-badge age-' + ageRating, AGE_RATING_LABELS[ageRating]); // 등급별 색 배지
} // 등급 배지 함수 끝

// 상영 회차를 글자 줄들로 설명하는 함수 (좌석·결제 화면에서 사용)
function describeShowtime(showtime) { // 회차 설명 함수
  return [ // 줄들
    createElement('strong', '', findMovie(showtime.movieId).title), // 영화 제목
    createElement('div', '', formatDateTime(showtime.startDateTime)), // 일시
    createElement('div', '', findTheater(showtime.theaterId).name + ' ' + showtime.hallName), // 극장 + 상영관
  ]; // 줄들 끝
} // 회차 설명 함수 끝

// id로 영화를 찾는 함수
function findMovie(movieId) { // 영화 찾기 함수
  return appState.movieCatalog.find(function (movie) { return movie.id === movieId; }); // 같은 id인 영화
} // 영화 찾기 함수 끝

// 예매에 연결된 영화를 찾는 함수 (영화 목록에서 빠졌으면 예매에 저장된 제목·등급 사용)
function findBookingMovie(booking) { // 예매 영화 찾기 함수
  return findMovie(booking.movieId) || { title: booking.movieTitle || '알 수 없는 영화', ageRating: booking.movieAgeRating || '' }; // 목록 → 저장값 순서로
} // 예매 영화 찾기 함수 끝

// id로 극장을 찾는 함수
function findTheater(theaterId) { // 극장 찾기 함수
  return THEATERS.find(function (theater) { return theater.id === theaterId; }); // 같은 id인 극장
} // 극장 찾기 함수 끝

// 목록을 어떤 값 기준으로 묶는 함수 (순서 유지)
function groupBy(list, keyName) { // 묶기 함수
  const groups = []; // 묶음 목록
  list.forEach(function (item) { // 항목마다
    let group = groups.find(function (g) { return g.key === item[keyName]; }); // 같은 값 묶음 찾기
    if (!group) { group = { key: item[keyName], items: [] }; groups.push(group); } // 없으면 새 묶음
    group.items.push(item); // 묶음에 넣기
  }); // 반복 끝
  return groups; // 묶음들
} // 묶기 함수 끝

// 오늘부터 설정한 날 수만큼 날짜 목록을 만드는 함수 (예: ['2026-11-16', ...])
function getScheduleDates() { // 날짜 목록 함수
  const dates = []; // 날짜 목록
  for (let day = 0; day < APP_SETTINGS.scheduleDays; day++) { // 날 수만큼
    const date = new Date(); // 오늘
    date.setDate(date.getDate() + day); // 며칠 뒤
    dates.push(toDateText(date)); // 'YYYY-MM-DD' 글자로 추가
  } // 반복 끝
  return dates; // 날짜 목록
} // 날짜 목록 함수 끝

// 날짜를 'YYYY-MM-DD' 글자로 바꾸는 함수 (내 컴퓨터 시간 기준)
function toDateText(date) { // 날짜 글자 함수
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0'); // 연-월-일
} // 날짜 글자 함수 끝

// 날짜 버튼 글자를 만드는 함수 (예: 오늘 11.16(월))
function formatDateChip(dateText) { // 날짜 버튼 글자 함수
  const date = new Date(dateText + 'T00:00:00'); // 글자 → 날짜
  const prefix = dateText === toDateText(new Date()) ? '오늘 ' : ''; // 오늘이면 '오늘' 붙이기
  return prefix + (date.getMonth() + 1) + '.' + date.getDate() + '(' + DAY_NAMES[date.getDay()] + ')'; // 월.일(요일)
} // 날짜 버튼 글자 함수 끝

// 시각만 'HH:MM'으로 바꾸는 함수
function formatTime(isoText) { // 시각 글자 함수
  const date = new Date(isoText); // 글자 → 날짜
  return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0'); // 시:분
} // 시각 글자 함수 끝

// 날짜와 시각을 함께 보여주는 글자로 바꾸는 함수 (예: 11.16(월) 14:00)
function formatDateTime(isoText) { // 일시 글자 함수
  return formatDateChip(toDateText(new Date(isoText))).replace('오늘 ', '') + ' ' + formatTime(isoText); // 날짜 + 시각
} // 일시 글자 함수 끝

// 금액을 '14,000원' 모양으로 바꾸는 함수
function formatPrice(price) { // 금액 글자 함수
  return price.toLocaleString('ko-KR') + '원'; // 세 자리마다 쉼표 + 원
} // 금액 글자 함수 끝

// 좌석 이름을 줄·번호 순서로 정렬하는 함수 (A2, A10 순서가 맞게)
function sortSeats(seats) { // 좌석 정렬 함수
  return seats.slice().sort(function (a, b) { // 복사본을 정렬
    return a[0] === b[0] ? Number(a.slice(1)) - Number(b.slice(1)) : a.localeCompare(b); // 같은 줄이면 번호순, 아니면 줄순
  }); // 정렬 끝
} // 좌석 정렬 함수 끝

// 예매 번호를 만드는 함수 (예: MT-20261116-4821)
function makeBookingNumber() { // 예매 번호 함수
  return 'MT-' + toDateText(new Date()).replace(/-/g, '') + '-' + String(Math.floor(Math.random() * 10000)).padStart(4, '0'); // 날짜 + 무작위 4자리
} // 예매 번호 함수 끝

// 회차마다 '이미 팔린 것처럼 보이는' 좌석을 항상 같게 만드는 함수 (샘플용)
function makeSampleSoldSeats(showtimeId) { // 샘플 판매 좌석 함수
  let seed = 0; // 회차 번호로 만드는 시작값
  for (const character of showtimeId) seed = (seed * 31 + character.charCodeAt(0)) >>> 0; // 회차 번호 글자를 숫자로 섞기
  const soldSeats = []; // 팔린 좌석 목록
  APP_SETTINGS.seatRows.forEach(function (rowName) { // 줄마다
    for (let number = 1; number <= APP_SETTINGS.seatsPerRow; number++) { // 좌석마다
      seed = (seed * 1103515245 + 12345) >>> 0; // 다음 의사 난수
      if (seed % 100 < 25) soldSeats.push(rowName + number); // 약 25%를 팔린 좌석으로
    } // 좌석 반복 끝
  }); // 줄 반복 끝
  return soldSeats; // 팔린 좌석들
} // 샘플 판매 좌석 함수 끝


// ===== 16. 앱 시작 =====

// 앱을 처음 시작할 때 한 번 실행하는 함수
async function startApp() { // 앱 시작 함수
  showLoading(document.getElementById('movieScreen'), '영화 정보를 불러오는 중...'); // 로딩 표시
  await loadMovieCatalog(); // 영화 목록 먼저 불러오기 (TMDB 또는 샘플)
  showDataSource(); // 영화 정보 출처 안내
  connectScreenButtons(); // 화면 이동 버튼 연결
  page.movieTabButtons.forEach(function (button) { // 상영중/개봉예정 탭마다
    button.addEventListener('click', function () { switchMovieTab(button.dataset.movieTab); }); // 누르면 탭 바꾸기
  }); // 탭 연결 끝
  page.originButtons.forEach(function (button) { // 전체/한국/외국 버튼마다
    button.addEventListener('click', function () { switchOriginFilter(button.dataset.origin); }); // 누르면 필터 바꾸기
  }); // 버튼 연결 끝
  prepareTimetableFilters(); // 시간표 조건 준비
  page.goToPaymentButton.addEventListener('click', goToPayment); // 좌석 → 결제
  page.payButton.addEventListener('click', requestPayment); // 결제 요청
  page.showDoneTicketButton.addEventListener('click', function () { showTicket(appState.lastBookingId); }); // 완료 → 입장권
  page.logoutButton.addEventListener('click', logout); // 로그아웃
  page.showLoginTab.addEventListener('click', function () { switchAccountTab('login'); }); // 로그인 탭
  page.showSignupTab.addEventListener('click', function () { switchAccountTab('signup'); }); // 가입 탭
  page.loginForm.addEventListener('submit', handleLoginSubmit); // 로그인 제출
  page.signupForm.addEventListener('submit', handleSignupSubmit); // 가입 제출
  updateUserArea(); // 로그인 상태 표시
  showScreen('movieScreen'); // 첫 화면: 영화 목록
} // 앱 시작 함수 끝

// 영화 정보를 어디서 가져왔는지 화면 아래에 알려주는 함수
function showDataSource() { // 출처 안내 함수
  const messages = { // 출처별 문구
    tmdb: '영화 정보 제공: TMDB (themoviedb.org) · 이 서비스는 TMDB API를 사용하지만 TMDB의 보증이나 인증을 받지 않았습니다. 상영시간표·좌석은 실습용 샘플입니다.', // TMDB 사용 중
    sample: '현재 샘플 영화 데이터를 보여주고 있어요. js/script.js의 APP_SETTINGS.movieApi.apiKey에 TMDB API 키를 넣으면 실제 영화가 나와요.', // 키 없음
    'sample-after-error': '⚠️ TMDB에서 영화 정보를 불러오지 못해 샘플 데이터를 보여주고 있어요. API 키와 인터넷 연결을 확인해 주세요.', // 실패
  }; // 문구 끝
  page.dataSourceNotice.textContent = messages[appState.movieSource]; // 문구 넣기
} // 출처 안내 함수 끝

startApp(); // 앱 시작!
