// =====================================================================
// 여행 맛집 날씨 - 현재 위치의 날씨와 주변 맛집을 보여주는 웹 앱
// 외부 라이브러리 없이 바닐라 JS만 사용
// 사용하는 무료 API (키 필요 없음):
//   - 날씨: Open-Meteo (api.open-meteo.com)
//   - 주소 이름: BigDataCloud (api.bigdatacloud.net)
//   - 맛집: OpenStreetMap Overpass API (실패하면 OpenStreetMap Nominatim 검색으로 대신)
// =====================================================================


// ===== 1. 설정 (기능을 늘리거나 바꿀 때는 이 부분만 고치면 됨) =====

const APP_SETTINGS = { // 앱 전체 설정 모음
  searchRadiusMeters: 1000, // 맛집을 찾을 반경 (미터)
  maxRestaurantCount: 60, // 한 번에 가져올 최대 맛집 수
  locationTimeoutMs: 10000, // 위치 찾기 최대 대기 시간 (10초)
  requestTimeoutMs: 10000, // 서버 응답 최대 대기 시간 (10초)
  weatherApiUrl: 'https://api.open-meteo.com/v1/forecast', // 날씨 API 주소
  placeNameApiUrl: 'https://api.bigdatacloud.net/data/reverse-geocode-client', // 좌표 → 동네 이름 API 주소
  overpassApiUrls: [ // Overpass 서버 목록 (동시에 요청해서 가장 먼저 답한 곳 사용, 서버 추가 가능)
    'https://overpass-api.de/api/interpreter', // 기본 서버
    'https://overpass.private.coffee/api/interpreter', // 예비 서버
  ], // Overpass 서버 목록 끝
  nominatimApiUrl: 'https://nominatim.openstreetmap.org/search', // 예비 맛집 검색 API 주소
}; // 앱 설정 끝

// 음식 종류 목록 (새 종류는 여기에 한 줄 추가하면 버튼과 필터가 자동으로 생김)
// osmCuisines: OpenStreetMap에서 쓰는 음식 종류 이름들
const FOOD_CATEGORIES = [ // 음식 종류 목록 시작
  { id: 'korean', label: '🍚 한식', osmCuisines: ['korean'] }, // 한식
  { id: 'chinese', label: '🥟 중식', osmCuisines: ['chinese'] }, // 중식
  { id: 'japanese', label: '🍣 일식', osmCuisines: ['japanese', 'sushi', 'ramen', 'udon'] }, // 일식
  { id: 'western', label: '🍝 양식', osmCuisines: ['italian', 'pizza', 'pasta', 'french', 'steak_house', 'american', 'burger'] }, // 양식
  { id: 'chicken', label: '🍗 치킨', osmCuisines: ['chicken', 'fried_chicken'] }, // 치킨
  { id: 'asian', label: '🍜 아시아', osmCuisines: ['vietnamese', 'thai', 'indian', 'asian'] }, // 아시아 음식
  { id: 'snack', label: '🌭 분식/패스트푸드', osmCuisines: ['fast_food', 'sandwich', 'hot_dog', 'kebab'] }, // 분식, 패스트푸드
]; // 음식 종류 목록 끝

// 음식 종류를 알 수 없는 맛집에 붙이는 이름 (임의의 종류로 바꾸지 않기 위해 따로 둠)
const UNCLASSIFIED_CATEGORY = { id: 'unclassified', label: '❔ 종류 정보 없음' }; // 분류 없음

// 위치 권한이 없을 때 직접 고를 수 있는 위치 목록 (여행지를 여기에 추가하면 됨)
const MANUAL_LOCATIONS = [ // 직접 고르는 위치 목록 시작
  { name: '서울역', latitude: 37.5547, longitude: 126.9707 }, // 서울역
  { name: '명동', latitude: 37.5636, longitude: 126.9826 }, // 명동
  { name: '부산 해운대', latitude: 35.1587, longitude: 129.1604 }, // 해운대
  { name: '대구 동성로', latitude: 35.8694, longitude: 128.5953 }, // 동성로
  { name: '전주 한옥마을', latitude: 35.8151, longitude: 127.1530 }, // 전주 한옥마을
  { name: '강릉역', latitude: 37.7642, longitude: 128.8995 }, // 강릉역
  { name: '제주시청', latitude: 33.4996, longitude: 126.5312 }, // 제주시청
]; // 직접 고르는 위치 목록 끝

// 날씨 코드 → 한국어 설명과 아이콘 (Open-Meteo가 주는 WMO 날씨 코드 기준)
const WEATHER_DESCRIPTIONS = { // 날씨 설명표 시작
  0: { text: '맑음', icon: '☀️' }, // 맑음
  1: { text: '대체로 맑음', icon: '🌤️' }, // 대체로 맑음
  2: { text: '구름 조금', icon: '⛅' }, // 구름 조금
  3: { text: '흐림', icon: '☁️' }, // 흐림
  45: { text: '안개', icon: '🌫️' }, // 안개
  48: { text: '짙은 안개', icon: '🌫️' }, // 서리 안개
  51: { text: '약한 이슬비', icon: '🌦️' }, // 이슬비 (약)
  53: { text: '이슬비', icon: '🌦️' }, // 이슬비 (중)
  55: { text: '강한 이슬비', icon: '🌧️' }, // 이슬비 (강)
  61: { text: '약한 비', icon: '🌦️' }, // 비 (약)
  63: { text: '비', icon: '🌧️' }, // 비 (중)
  65: { text: '강한 비', icon: '🌧️' }, // 비 (강)
  71: { text: '약한 눈', icon: '🌨️' }, // 눈 (약)
  73: { text: '눈', icon: '🌨️' }, // 눈 (중)
  75: { text: '많은 눈', icon: '❄️' }, // 눈 (강)
  80: { text: '약한 소나기', icon: '🌦️' }, // 소나기 (약)
  81: { text: '소나기', icon: '🌧️' }, // 소나기 (중)
  82: { text: '강한 소나기', icon: '⛈️' }, // 소나기 (강)
  95: { text: '뇌우', icon: '⛈️' }, // 천둥번개
  96: { text: '우박 동반 뇌우', icon: '⛈️' }, // 천둥번개 + 우박
  99: { text: '강한 우박 뇌우', icon: '⛈️' }, // 천둥번개 + 강한 우박
}; // 날씨 설명표 끝


// ===== 2. 앱 상태 (지금 화면에 필요한 데이터를 한곳에 보관) =====

const appState = { // 앱 상태 시작
  currentLocation: null, // 현재 기준 위치 { name, latitude, longitude }
  restaurants: [], // 불러온 주변 맛집 목록
  selectedCategoryId: 'all', // 선택한 음식 종류 ('all' = 전체)
  locationRequestNumber: 0, // 위치 요청 번호 (늦게 도착한 옛날 응답을 무시하기 위해 사용)
}; // 앱 상태 끝


// ===== 3. 화면 요소 가져오기 (HTML의 id로 찾아서 변수에 담기) =====

const page = { // 화면 요소 모음 시작
  locationName: document.getElementById('locationName'), // 위치 이름 글자
  findLocationAgainButton: document.getElementById('findLocationAgainButton'), // 위치 다시 찾기 버튼
  offlineNotice: document.getElementById('offlineNotice'), // 인터넷 끊김 안내
  locationHelpBox: document.getElementById('locationHelpBox'), // 위치 실패 도움말 상자
  locationHelpMessage: document.getElementById('locationHelpMessage'), // 위치 실패 이유 글자
  retryLocationButton: document.getElementById('retryLocationButton'), // 위치 다시 시도 버튼
  manualLocationSelect: document.getElementById('manualLocationSelect'), // 직접 위치 선택 상자
  useManualLocationButton: document.getElementById('useManualLocationButton'), // 고른 위치로 보기 버튼
  homeScreen: document.getElementById('homeScreen'), // 홈 화면
  weatherSection: document.getElementById('weatherSection'), // 날씨 영역
  categoryButtonList: document.getElementById('categoryButtonList'), // 음식 종류 버튼 자리
  restaurantSection: document.getElementById('restaurantSection'), // 맛집 영역
  detailScreen: document.getElementById('detailScreen'), // 상세 화면
  backToHomeButton: document.getElementById('backToHomeButton'), // 목록으로 버튼
  detailName: document.getElementById('detailName'), // 상세: 이름
  detailCategory: document.getElementById('detailCategory'), // 상세: 음식 종류
  detailDistance: document.getElementById('detailDistance'), // 상세: 거리
  detailAddress: document.getElementById('detailAddress'), // 상세: 주소
  detailMap: document.getElementById('detailMap'), // 상세: 작은 지도
  openMapLink: document.getElementById('openMapLink'), // 상세: 지도에서 보기 링크
  openDirectionsLink: document.getElementById('openDirectionsLink'), // 상세: 길찾기 링크
}; // 화면 요소 모음 끝


// ===== 4. 앱 시작 =====

// 앱을 처음 시작할 때 한 번 실행하는 함수
function startApp() { // 앱 시작 함수
  connectButtonEvents(); // 버튼들에 클릭 동작 연결
  showCategoryButtons(); // 음식 종류 버튼 만들기
  fillManualLocationOptions(); // 직접 고르기 위치 목록 채우기
  watchInternetConnection(); // 인터넷 끊김/연결 감시 시작
  showSectionWaiting(page.weatherSection, '위치를 확인하면 날씨를 보여드려요.'); // 날씨 영역 대기 문구
  showSectionWaiting(page.restaurantSection, '위치를 확인하면 주변 맛집을 보여드려요.'); // 맛집 영역 대기 문구
  findCurrentLocation(); // 현재 위치 찾기 시작 (앱 실행 = 트리거)
} // 앱 시작 함수 끝

// 버튼들에 클릭했을 때 할 일을 연결하는 함수
function connectButtonEvents() { // 버튼 연결 함수
  page.findLocationAgainButton.addEventListener('click', findCurrentLocation); // 위치 다시 찾기
  page.retryLocationButton.addEventListener('click', findCurrentLocation); // 위치 권한 다시 시도
  page.useManualLocationButton.addEventListener('click', useSelectedManualLocation); // 직접 고른 위치 사용
  page.backToHomeButton.addEventListener('click', showHomeScreen); // 상세 → 홈으로
} // 버튼 연결 함수 끝


// ===== 5. 현재 위치 찾기 (기능 1.1) =====

// 브라우저에게 현재 위치를 물어보는 함수
function findCurrentLocation() { // 현재 위치 찾기 함수
  hideLocationHelp(); // 이전 실패 안내 숨기기
  const requestNumber = ++appState.locationRequestNumber; // 이번 요청 번호 만들기
  page.locationName.textContent = '위치 확인 중...'; // 위치 글자를 '확인 중'으로
  if (!navigator.geolocation) { // 브라우저가 위치 기능을 지원하지 않으면
    showLocationHelp('이 브라우저는 위치 기능을 지원하지 않아요. 아래에서 위치를 직접 골라 주세요.'); // 안내 표시
    return; // 더 진행하지 않음
  } // 지원 확인 끝
  navigator.geolocation.getCurrentPosition( // 위치 요청 (처음이면 권한 팝업이 뜸)
    function (position) { if (requestNumber === appState.locationRequestNumber) handleLocationFound(position); }, // 성공 (최신 요청일 때만)
    function (error) { if (requestNumber === appState.locationRequestNumber) handleLocationFailed(error); }, // 실패 (최신 요청일 때만)
    { timeout: APP_SETTINGS.locationTimeoutMs, enableHighAccuracy: false } // 옵션: 최대 대기 시간
  ); // 위치 요청 끝
} // 현재 위치 찾기 함수 끝

// 위치 찾기에 성공했을 때 실행되는 함수
function handleLocationFound(position) { // 위치 성공 함수
  const latitude = position.coords.latitude; // 위도
  const longitude = position.coords.longitude; // 경도
  setCurrentLocation({ name: null, latitude: latitude, longitude: longitude }); // 기준 위치로 정하기 (이름은 나중에 찾음)
} // 위치 성공 함수 끝

// 위치 찾기에 실패했을 때 이유를 알려주는 함수
function handleLocationFailed(error) { // 위치 실패 함수
  const failReasons = { // 실패 코드별 안내 문구
    1: '위치 권한이 거부되었어요. 주소창 왼쪽 🔒 아이콘에서 위치를 "허용"으로 바꾼 뒤 다시 시도해 주세요.', // 권한 거부
    2: '현재 위치를 확인할 수 없어요. GPS나 인터넷 상태를 확인해 주세요.', // 위치 확인 불가
    3: '위치를 찾는 데 시간이 너무 오래 걸렸어요. 다시 시도해 주세요.', // 시간 초과
  }; // 안내 문구 끝
  const message = failReasons[error.code] || '알 수 없는 이유로 위치를 찾지 못했어요.'; // 코드에 맞는 문구 고르기
  page.locationName.textContent = '위치를 찾지 못했어요'; // 위치 글자 바꾸기
  showLocationHelp(message + ' 또는 아래에서 위치를 직접 골라 주세요.'); // 도움말 상자 보이기
  if (!appState.currentLocation) { // 아직 기준 위치가 한 번도 없으면
    showSectionWaiting(page.weatherSection, '위치를 정하면 날씨를 보여드려요.'); // 날씨 영역 안내
    showSectionWaiting(page.restaurantSection, '위치를 정하면 주변 맛집을 보여드려요.'); // 맛집 영역 안내
  } // 기준 위치 확인 끝
} // 위치 실패 함수 끝

// 직접 고르기 선택 상자에 위치 목록을 채우는 함수
function fillManualLocationOptions() { // 위치 목록 채우기 함수
  MANUAL_LOCATIONS.forEach(function (location, index) { // 위치 하나씩 반복
    const option = document.createElement('option'); // 선택지 하나 만들기
    option.value = index; // 값은 목록 번호
    option.textContent = location.name; // 보이는 글자는 위치 이름
    page.manualLocationSelect.appendChild(option); // 선택 상자에 넣기
  }); // 반복 끝
} // 위치 목록 채우기 함수 끝

// 사용자가 직접 고른 위치를 기준 위치로 쓰는 함수
function useSelectedManualLocation() { // 고른 위치 사용 함수
  const selectedLocation = MANUAL_LOCATIONS[page.manualLocationSelect.value]; // 고른 위치 꺼내기
  appState.locationRequestNumber++; // 진행 중인 GPS 요청의 결과는 무시하도록 번호 올리기
  hideLocationHelp(); // 도움말 상자 숨기기
  setCurrentLocation(selectedLocation); // 기준 위치로 정하기
} // 고른 위치 사용 함수 끝

// 기준 위치를 정하고, 날씨와 맛집을 각각 따로 불러오는 함수 (기능 5.1)
function setCurrentLocation(location) { // 기준 위치 정하기 함수
  appState.currentLocation = location; // 상태에 저장
  if (location.name) { // 이름이 이미 있으면 (직접 고른 위치)
    page.locationName.textContent = location.name; // 바로 표시
  } else { // 이름이 없으면 (GPS 위치)
    page.locationName.textContent = '현재 위치'; // 우선 '현재 위치'로 표시
    loadPlaceName(location); // 동네 이름은 따로 찾아서 바꿈
  } // 이름 확인 끝
  loadWeather(); // 날씨 불러오기 (실패해도 맛집에 영향 없음)
  loadNearbyRestaurants(); // 맛집 불러오기 (날씨와 동시에 따로 진행)
} // 기준 위치 정하기 함수 끝

// 좌표로 동네 이름(예: 서울특별시 회현동)을 찾아 표시하는 함수
async function loadPlaceName(location) { // 동네 이름 찾기 함수
  const url = APP_SETTINGS.placeNameApiUrl // API 주소에
    + '?latitude=' + location.latitude // 위도 붙이기
    + '&longitude=' + location.longitude // 경도 붙이기
    + '&localityLanguage=ko'; // 한국어로 받기
  try { // 실패할 수 있으니 시도
    const data = await fetchJson(url); // 데이터 받기
    const placeName = [data.city, data.locality].filter(Boolean).join(' '); // 시 + 동 이름 합치기 (없는 건 빼기)
    if (placeName && appState.currentLocation === location) { // 이름이 있고 그 사이 위치가 안 바뀌었으면
      page.locationName.textContent = placeName; // 동네 이름 표시
    } // 표시 끝
  } catch (error) { // 실패하면
    page.locationName.textContent = '현재 위치 (' + location.latitude.toFixed(3) + ', ' + location.longitude.toFixed(3) + ')'; // 좌표로 대신 표시
  } // 시도 끝
} // 동네 이름 찾기 함수 끝

// 위치 실패 도움말 상자를 보여주는 함수
function showLocationHelp(message) { // 도움말 보이기 함수
  page.locationHelpMessage.textContent = message; // 실패 이유 글자 넣기
  page.locationHelpBox.hidden = false; // 상자 보이기
} // 도움말 보이기 함수 끝

// 위치 실패 도움말 상자를 숨기는 함수
function hideLocationHelp() { // 도움말 숨기기 함수
  page.locationHelpBox.hidden = true; // 상자 숨기기
} // 도움말 숨기기 함수 끝


// ===== 6. 날씨 (기능 1.2) =====

// 기준 위치의 현재 날씨를 불러와 표시하는 함수
async function loadWeather() { // 날씨 불러오기 함수
  const location = appState.currentLocation; // 기준 위치
  showSectionLoading(page.weatherSection, '날씨를 불러오는 중...'); // 로딩 표시
  const url = APP_SETTINGS.weatherApiUrl // API 주소에
    + '?latitude=' + location.latitude // 위도
    + '&longitude=' + location.longitude // 경도
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m' // 받고 싶은 현재 날씨 항목
    + '&timezone=auto'; // 현지 시간대 사용
  try { // 실패할 수 있으니 시도
    const data = await fetchJson(url); // 날씨 데이터 받기
    if (appState.currentLocation !== location) return; // 그 사이 위치가 바뀌었으면 무시
    showWeather(data.current); // 화면에 표시
  } catch (error) { // 실패하면
    showSectionError(page.weatherSection, '날씨 정보를 불러오지 못했어요. 맛집 찾기는 계속 이용할 수 있어요.', loadWeather); // 오류 + 다시 시도 버튼
  } // 시도 끝
} // 날씨 불러오기 함수 끝

// 받아온 날씨 데이터를 화면에 그리는 함수
function showWeather(currentWeather) { // 날씨 그리기 함수
  const weather = WEATHER_DESCRIPTIONS[currentWeather.weather_code] || { text: '날씨 정보', icon: '🌡️' }; // 코드에 맞는 설명 (없으면 기본값)
  const content = page.weatherSection.querySelector('.section-content'); // 날씨 내용 자리
  content.replaceChildren( // 기존 내용을 지우고 새로 채우기
    createElement('div', 'weather-icon', weather.icon), // 날씨 아이콘
    createElement('div', '', '', [ // 글자 묶음
      createElement('div', 'weather-temperature', Math.round(currentWeather.temperature_2m) + '°C'), // 현재 온도
      createElement('div', '', weather.text), // 날씨 상태 (맑음, 비 등)
      createElement('div', 'weather-detail', // 추가 정보 한 줄
        '체감 ' + Math.round(currentWeather.apparent_temperature) + '°C · 습도 ' // 체감 온도, 습도
        + currentWeather.relative_humidity_2m + '% · 바람 ' + currentWeather.wind_speed_10m + 'km/h'), // 습도 값, 바람
    ]), // 글자 묶음 끝
  ); // 채우기 끝
  clearSectionStatus(page.weatherSection); // 로딩 문구 지우기
} // 날씨 그리기 함수 끝


// ===== 7. 주변 맛집 (기능 2.1) =====

// 맛집 데이터 출처 목록 (앞에서부터 차례로 시도, 새 출처는 여기에 한 줄 추가하면 됨)
// 각 출처는 같은 모양의 장소 목록 { id, name, cuisine, amenity, latitude, longitude, address } 을 돌려줌
const RESTAURANT_SOURCES = [ // 맛집 출처 목록 시작
  { name: 'Overpass', fetchPlaces: fetchPlacesFromOverpass }, // 1순위: 음식 종류 정보가 풍부함
  { name: 'Nominatim', fetchPlaces: fetchPlacesFromNominatim }, // 2순위: 예비용 (음식 종류 정보가 거의 없음)
]; // 맛집 출처 목록 끝

// 기준 위치 주변 맛집을 불러오는 함수
async function loadNearbyRestaurants() { // 맛집 불러오기 함수
  const location = appState.currentLocation; // 기준 위치
  showSectionLoading(page.restaurantSection, '주변 맛집을 찾는 중...'); // 로딩 표시
  try { // 실패할 수 있으니 시도
    const places = await fetchPlacesFromAnySource(location); // 출처를 차례로 시도해서 장소 가져오기
    if (appState.currentLocation !== location) return; // 그 사이 위치가 바뀌었으면 무시
    appState.restaurants = places // 받은 장소들을
      .map(function (place) { return convertToRestaurant(place, location); }) // 앱에서 쓰는 맛집 모양으로 바꾸고
      .filter(function (restaurant) { return restaurant.name; }) // 이름 없는 곳은 빼고 (이름을 지어내지 않음)
      .sort(function (a, b) { return a.distanceMeters - b.distanceMeters; }); // 가까운 순으로 정렬
    showRestaurantList(); // 목록 그리기
  } catch (error) { // 실패하면
    if (appState.currentLocation !== location) return; // 그 사이 위치가 바뀌었으면 무시
    appState.restaurants = []; // 목록 비우기
    page.restaurantSection.querySelector('.section-content').replaceChildren(); // 화면 목록도 비우기
    showSectionError(page.restaurantSection, '맛집 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', loadNearbyRestaurants); // 오류 + 다시 시도 버튼
  } // 시도 끝
} // 맛집 불러오기 함수 끝

// 맛집 출처를 차례로 시도해서 처음 성공한 결과를 돌려주는 함수
async function fetchPlacesFromAnySource(location) { // 출처 차례로 시도 함수
  for (const source of RESTAURANT_SOURCES) { // 출처 하나씩
    try { // 이 출처로 시도
      return await source.fetchPlaces(location); // 성공하면 바로 돌려주기
    } catch (error) { // 실패하면
      console.warn('맛집 출처 실패, 다음 출처 시도:', source.name); // 기록만 남기고 다음 출처로
    } // 시도 끝
  } // 반복 끝
  throw new Error('모든 맛집 출처가 응답하지 않음'); // 전부 실패하면 오류
} // 출처 차례로 시도 함수 끝

// [출처 1] Overpass에서 주변 식당을 가져오는 함수 (서버 여러 곳에 동시에 요청)
async function fetchPlacesFromOverpass(location) { // Overpass 가져오기 함수
  const around = '(around:' + APP_SETTINGS.searchRadiusMeters + ',' + location.latitude + ',' + location.longitude + ')'; // 반경 조건
  const query = '[out:json][timeout:25];(' // 질의 시작
    + 'node["amenity"~"^(restaurant|fast_food)$"]' + around + ';' // 점으로 등록된 식당
    + 'way["amenity"~"^(restaurant|fast_food)$"]' + around + ';' // 건물로 등록된 식당
    + ');out center ' + APP_SETTINGS.maxRestaurantCount + ';'; // 중심 좌표와 함께 최대 개수만큼
  const requests = APP_SETTINGS.overpassApiUrls.map(function (apiUrl) { // 서버마다 요청 만들기
    return fetchJson(apiUrl + '?data=' + encodeURIComponent(query)); // 질의 보내기
  }); // 요청 만들기 끝
  const data = await Promise.any(requests); // 가장 먼저 성공한 서버의 답 사용
  return data.elements.map(function (element) { // 장소 하나씩 공통 모양으로 바꾸기
    const tags = element.tags || {}; // 장소 정보 (없으면 빈 값)
    const center = element.center || {}; // 건물이면 중심점 정보
    return { // 공통 모양
      id: 'overpass-' + element.type + '-' + element.id, // 고유 번호
      name: tags['name:ko'] || tags.name || '', // 이름 (한국어 이름 우선)
      cuisine: tags.cuisine || '', // 음식 종류 원본 값
      amenity: tags.amenity || '', // 가게 종류 (restaurant, fast_food)
      latitude: element.lat || center.lat, // 위도 (건물이면 중심점)
      longitude: element.lon || center.lon, // 경도 (건물이면 중심점)
      address: tags['addr:full'] || buildAddress([tags['addr:city'], tags['addr:district'], tags['addr:street'], tags['addr:housenumber']]), // 주소
    }; // 공통 모양 끝
  }); // 바꾸기 끝
} // Overpass 가져오기 함수 끝

// [출처 2] Nominatim 검색으로 주변 식당을 가져오는 함수 (예비용)
async function fetchPlacesFromNominatim(location) { // Nominatim 가져오기 함수
  const gap = APP_SETTINGS.searchRadiusMeters / 111000; // 반경(m)을 위도·경도 차이로 바꾸기 (1도 ≈ 111km)
  const viewBox = [location.longitude - gap, location.latitude + gap, location.longitude + gap, location.latitude - gap].join(','); // 검색할 네모 범위
  const url = APP_SETTINGS.nominatimApiUrl // API 주소에
    + '?format=jsonv2&q=restaurant' // 식당 검색
    + '&viewbox=' + viewBox + '&bounded=1' // 범위 안에서만
    + '&limit=40&addressdetails=1&extratags=1&accept-language=ko'; // 최대 40개, 주소·추가정보 포함, 한국어
  const results = await fetchJson(url); // 검색하기
  return results.map(function (result) { // 결과 하나씩 공통 모양으로 바꾸기
    const address = result.address || {}; // 주소 조각들
    const extra = result.extratags || {}; // 추가 정보
    return { // 공통 모양
      id: 'nominatim-' + result.osm_type + '-' + result.osm_id, // 고유 번호
      name: result.name || '', // 이름
      cuisine: extra.cuisine || '', // 음식 종류 (대부분 없음)
      amenity: result.type || '', // 가게 종류
      latitude: Number(result.lat), // 위도 (글자 → 숫자)
      longitude: Number(result.lon), // 경도 (글자 → 숫자)
      address: buildAddress([address.city, address.borough, address.road, address.house_number]), // 주소
    }; // 공통 모양 끝
  }); // 바꾸기 끝
} // Nominatim 가져오기 함수 끝

// 공통 모양의 장소를 앱에서 쓰는 맛집 정보로 바꾸는 함수
function convertToRestaurant(place, location) { // 맛집 정보 만들기 함수
  return { // 맛집 정보 돌려주기
    id: place.id, // 고유 번호
    name: place.name, // 이름
    category: findFoodCategory(place.cuisine, place.amenity), // 음식 종류
    address: place.address, // 주소 (없으면 빈 값)
    latitude: place.latitude, // 위도
    longitude: place.longitude, // 경도
    distanceMeters: calculateDistanceMeters(location.latitude, location.longitude, place.latitude, place.longitude), // 기준 위치에서 거리
  }; // 돌려주기 끝
} // 맛집 정보 만들기 함수 끝

// 지도 데이터의 음식 종류(cuisine)를 앱의 음식 종류로 찾아주는 함수
function findFoodCategory(cuisineText, amenityType) { // 음식 종류 찾기 함수
  const cuisineNames = (cuisineText || '').toLowerCase().split(';').map(function (name) { return name.trim(); }); // "korean;bbq" → ['korean', 'bbq']
  if (amenityType === 'fast_food') cuisineNames.push('fast_food'); // 패스트푸드점이면 패스트푸드도 후보에 추가
  const foundCategory = FOOD_CATEGORIES.find(function (category) { // 음식 종류 목록에서
    return category.osmCuisines.some(function (name) { return cuisineNames.includes(name); }); // 하나라도 맞는 종류 찾기
  }); // 찾기 끝
  return foundCategory || UNCLASSIFIED_CATEGORY; // 못 찾으면 '종류 정보 없음' (임의로 정하지 않음)
} // 음식 종류 찾기 함수 끝

// 주소 조각들을 한 줄 주소로 만드는 함수 (정보가 없으면 빈 값)
function buildAddress(addressParts) { // 주소 만들기 함수
  return addressParts.filter(Boolean).join(' '); // 있는 조각만 이어 붙이기
} // 주소 만들기 함수 끝

// 지금 선택한 음식 종류에 맞는 맛집만 골라주는 함수
function getFilteredRestaurants() { // 맛집 거르기 함수
  if (appState.selectedCategoryId === 'all') return appState.restaurants; // 전체면 그대로
  return appState.restaurants.filter(function (restaurant) { // 아니면
    return restaurant.category.id === appState.selectedCategoryId; // 같은 종류만 남기기
  }); // 거르기 끝
} // 맛집 거르기 함수 끝

// 맛집 목록을 화면에 그리는 함수
function showRestaurantList() { // 맛집 목록 그리기 함수
  const list = page.restaurantSection.querySelector('.section-content'); // 목록 자리
  const filteredRestaurants = getFilteredRestaurants(); // 선택한 종류에 맞는 맛집
  list.replaceChildren(); // 기존 목록 지우기
  clearSectionStatus(page.restaurantSection); // 안내 문구 지우기
  if (appState.restaurants.length === 0) { // 주변에 맛집이 하나도 없으면
    showSectionEmpty(page.restaurantSection, '반경 ' + APP_SETTINGS.searchRadiusMeters + 'm 안에서 찾은 맛집이 없어요.', '다시 찾기', loadNearbyRestaurants); // 이유 + 다시 찾기
    return; // 그리기 끝
  } // 맛집 없음 확인 끝
  if (filteredRestaurants.length === 0) { // 선택한 종류의 맛집이 없으면
    showSectionEmpty(page.restaurantSection, '선택한 음식 종류의 맛집이 근처에 없어요. 다른 종류를 골라 보세요.', '전체 보기', function () { selectFoodCategory('all'); }); // 다른 종류 고르기 안내
    return; // 그리기 끝
  } // 결과 없음 확인 끝
  filteredRestaurants.forEach(function (restaurant) { // 맛집 하나씩
    const button = createElement('button', 'restaurant-item', '', [ // 누를 수 있는 한 줄
      createElement('span', '', '', [ // 왼쪽 글자 묶음
        createElement('span', 'restaurant-name', restaurant.name), // 이름
        createElement('span', 'restaurant-category', restaurant.category.label), // 음식 종류
      ]), // 왼쪽 묶음 끝
      createElement('span', 'restaurant-distance', formatDistance(restaurant.distanceMeters)), // 오른쪽 거리
    ]); // 한 줄 끝
    button.type = 'button'; // 일반 버튼으로 지정
    button.addEventListener('click', function () { showRestaurantDetail(restaurant); }); // 누르면 상세 화면
    const item = createElement('li', '', '', [button]); // 목록 한 칸에 넣기
    list.appendChild(item); // 목록에 추가
  }); // 반복 끝
} // 맛집 목록 그리기 함수 끝


// ===== 8. 음식 종류 필터 (기능 3.1) =====

// 음식 종류 버튼들을 만드는 함수 ('전체' + FOOD_CATEGORIES)
function showCategoryButtons() { // 음식 종류 버튼 만들기 함수
  const allCategories = [{ id: 'all', label: '전체' }].concat(FOOD_CATEGORIES); // 맨 앞에 '전체' 추가
  allCategories.forEach(function (category) { // 종류 하나씩
    const button = createElement('button', 'category-button', category.label); // 버튼 만들기
    button.type = 'button'; // 일반 버튼으로 지정
    button.dataset.categoryId = category.id; // 버튼에 종류 id 기억시키기
    button.setAttribute('aria-pressed', category.id === appState.selectedCategoryId); // 선택 여부 표시
    button.addEventListener('click', function () { selectFoodCategory(category.id); }); // 누르면 종류 선택
    page.categoryButtonList.appendChild(button); // 버튼 줄에 넣기
  }); // 반복 끝
} // 음식 종류 버튼 만들기 함수 끝

// 음식 종류를 고르거나, 같은 버튼을 다시 눌러 해제하는 함수
function selectFoodCategory(categoryId) { // 음식 종류 선택 함수
  const isSameCategory = appState.selectedCategoryId === categoryId; // 이미 선택된 버튼을 또 눌렀는지
  appState.selectedCategoryId = isSameCategory ? 'all' : categoryId; // 또 누르면 해제(전체), 아니면 선택
  page.categoryButtonList.querySelectorAll('.category-button').forEach(function (button) { // 모든 버튼에 대해
    button.setAttribute('aria-pressed', button.dataset.categoryId === appState.selectedCategoryId); // 선택된 것만 강조
  }); // 반복 끝
  if (appState.currentLocation && page.restaurantSection.querySelector('.is-error') === null) { // 위치가 있고 오류 상태가 아니면
    showRestaurantList(); // 목록 다시 그리기 (다시 불러오지 않고 거르기만)
  } // 확인 끝
} // 음식 종류 선택 함수 끝


// ===== 9. 맛집 상세 화면 (기능 4.1 ~ 4.3) =====

// 선택한 맛집의 상세 화면을 보여주는 함수
function showRestaurantDetail(restaurant) { // 상세 화면 보이기 함수
  page.detailName.textContent = restaurant.name; // 이름
  page.detailCategory.textContent = '음식 종류: ' + restaurant.category.label; // 음식 종류
  page.detailDistance.textContent = '거리: ' + formatDistance(restaurant.distanceMeters); // 거리
  page.detailAddress.textContent = restaurant.address ? '주소: ' + restaurant.address : ''; // 주소 (있을 때만)
  page.detailAddress.hidden = !restaurant.address; // 주소가 없으면 줄 숨기기 (지어내지 않음)
  page.detailMap.src = buildSmallMapUrl(restaurant.latitude, restaurant.longitude); // 작은 지도 (기능 4.2)
  page.openMapLink.href = buildMapPageUrl(restaurant.latitude, restaurant.longitude); // 지도에서 위치 보기 (기능 4.2)
  page.openDirectionsLink.href = buildDirectionsUrl(restaurant.latitude, restaurant.longitude); // 길찾기 (기능 4.3)
  page.homeScreen.hidden = true; // 홈 화면 숨기기
  page.detailScreen.hidden = false; // 상세 화면 보이기
  window.scrollTo(0, 0); // 맨 위로 스크롤
} // 상세 화면 보이기 함수 끝

// 상세 화면을 닫고 홈 화면으로 돌아가는 함수
function showHomeScreen() { // 홈 화면 보이기 함수
  page.detailScreen.hidden = true; // 상세 화면 숨기기
  page.detailMap.src = 'about:blank'; // 지도 비우기 (데이터 절약)
  page.homeScreen.hidden = false; // 홈 화면 보이기
} // 홈 화면 보이기 함수 끝

// 상세 화면 안에 넣을 작은 지도 주소를 만드는 함수 (OpenStreetMap 지도)
function buildSmallMapUrl(latitude, longitude) { // 작은 지도 주소 함수
  const margin = 0.003; // 지도에 보일 범위 (약 300m)
  const box = [longitude - margin, latitude - margin, longitude + margin, latitude + margin].join(','); // 지도 네모 범위
  return 'https://www.openstreetmap.org/export/embed.html?bbox=' + box + '&layer=mapnik&marker=' + latitude + ',' + longitude; // 마커가 찍힌 지도 주소
} // 작은 지도 주소 함수 끝

// 큰 지도 페이지 주소를 만드는 함수
function buildMapPageUrl(latitude, longitude) { // 지도 페이지 주소 함수
  return 'https://www.openstreetmap.org/?mlat=' + latitude + '&mlon=' + longitude + '#map=18/' + latitude + '/' + longitude; // 마커가 찍힌 지도 페이지
} // 지도 페이지 주소 함수 끝

// 길찾기 주소를 만드는 함수 (휴대폰이면 구글 지도 앱이 열림)
function buildDirectionsUrl(latitude, longitude) { // 길찾기 주소 함수
  return 'https://www.google.com/maps/dir/?api=1&destination=' + latitude + ',' + longitude; // 목적지만 넣으면 현재 위치에서 길찾기
} // 길찾기 주소 함수 끝


// ===== 10. 영역 상태 표시 (로딩 / 오류 / 빈 결과 - 날씨와 맛집이 같이 씀) =====

// 영역에 '대기 중' 문구를 보여주는 함수
function showSectionWaiting(section, message) { // 대기 표시 함수
  setSectionStatus(section, [createElement('span', '', message)], false); // 문구만 표시
  section.querySelector('.section-content').replaceChildren(); // 내용 비우기
} // 대기 표시 함수 끝

// 영역에 로딩(빙글빙글) 표시를 보여주는 함수
function showSectionLoading(section, message) { // 로딩 표시 함수
  setSectionStatus(section, [createElement('span', 'loading-spinner'), createElement('span', '', message)], false); // 회전 표시 + 문구
} // 로딩 표시 함수 끝

// 영역에 오류와 '다시 시도' 버튼을 보여주는 함수
function showSectionError(section, message, retryFunction) { // 오류 표시 함수
  const retryButton = createElement('button', 'small-button', '다시 시도'); // 다시 시도 버튼
  retryButton.type = 'button'; // 일반 버튼으로 지정
  retryButton.addEventListener('click', retryFunction); // 누르면 다시 불러오기
  setSectionStatus(section, [createElement('div', '', '⚠️ ' + message), retryButton], true); // 오류 문구 + 버튼
} // 오류 표시 함수 끝

// 영역에 '결과 없음' 문구와 버튼을 보여주는 함수
function showSectionEmpty(section, message, buttonText, buttonFunction) { // 빈 결과 표시 함수
  const actionButton = createElement('button', 'small-button', buttonText); // 안내 버튼
  actionButton.type = 'button'; // 일반 버튼으로 지정
  actionButton.addEventListener('click', buttonFunction); // 누르면 할 일 연결
  setSectionStatus(section, [createElement('div', '', '🍽️ ' + message), actionButton], false); // 문구 + 버튼
} // 빈 결과 표시 함수 끝

// 영역의 안내 문구 자리를 실제로 바꾸는 함수 (위 함수들이 같이 사용)
function setSectionStatus(section, children, isError) { // 안내 문구 바꾸기 함수
  const status = section.querySelector('.section-status'); // 안내 문구 자리
  status.replaceChildren(...children); // 새 내용으로 바꾸기
  status.classList.toggle('is-error', isError); // 오류면 빨간 글자
} // 안내 문구 바꾸기 함수 끝

// 영역의 안내 문구를 지우는 함수
function clearSectionStatus(section) { // 안내 문구 지우기 함수
  setSectionStatus(section, [], false); // 빈 내용으로 바꾸기
} // 안내 문구 지우기 함수 끝


// ===== 11. 인터넷 연결 감시 (기능 5.1 예외) =====

// 인터넷이 끊기거나 다시 연결되는 것을 감시하는 함수
function watchInternetConnection() { // 인터넷 감시 함수
  page.offlineNotice.hidden = navigator.onLine; // 시작할 때 상태 반영
  window.addEventListener('offline', function () { page.offlineNotice.hidden = false; }); // 끊기면 안내 보이기
  window.addEventListener('online', function () { page.offlineNotice.hidden = true; }); // 다시 연결되면 안내 숨기기
} // 인터넷 감시 함수 끝


// ===== 12. 공통 도구 함수 =====

// 주소에서 JSON 데이터를 받아오는 함수 (실패하면 오류를 던짐)
async function fetchJson(url) { // JSON 받기 함수
  const response = await fetch(url, { signal: AbortSignal.timeout(APP_SETTINGS.requestTimeoutMs) }); // 요청 보내기 (너무 오래 걸리면 중단)
  if (!response.ok) throw new Error('요청 실패: ' + response.status); // 실패 코드면 오류
  return response.json(); // JSON으로 바꿔서 돌려주기
} // JSON 받기 함수 끝

// 화면 요소를 쉽게 만드는 함수 (글자는 textContent로 넣어 안전하게 처리)
function createElement(tagName, className, text, children) { // 요소 만들기 함수
  const element = document.createElement(tagName); // 요소 만들기
  if (className) element.className = className; // 클래스가 있으면 넣기
  if (text) element.textContent = text; // 글자가 있으면 넣기
  if (children) element.append(...children); // 자식 요소가 있으면 넣기
  return element; // 만든 요소 돌려주기
} // 요소 만들기 함수 끝

// 두 좌표 사이의 거리를 미터로 계산하는 함수 (하버사인 공식)
function calculateDistanceMeters(latitude1, longitude1, latitude2, longitude2) { // 거리 계산 함수
  const earthRadiusMeters = 6371000; // 지구 반지름 (미터)
  const toRadian = function (degree) { return degree * Math.PI / 180; }; // 도 → 라디안 변환
  const latitudeGap = toRadian(latitude2 - latitude1); // 위도 차이
  const longitudeGap = toRadian(longitude2 - longitude1); // 경도 차이
  const a = Math.sin(latitudeGap / 2) ** 2 // 공식 앞부분
    + Math.cos(toRadian(latitude1)) * Math.cos(toRadian(latitude2)) * Math.sin(longitudeGap / 2) ** 2; // 공식 뒷부분
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); // 최종 거리
} // 거리 계산 함수 끝

// 거리를 보기 좋은 글자로 바꾸는 함수 (예: 350m, 1.2km)
function formatDistance(meters) { // 거리 글자 함수
  if (meters < 1000) return Math.round(meters) + 'm'; // 1km 미만은 미터로
  return (meters / 1000).toFixed(1) + 'km'; // 1km 이상은 킬로미터로
} // 거리 글자 함수 끝


// ===== 13. 실행 =====
startApp(); // 앱 시작!
