// ===== 경기 여행 (경기도 관광지 홍보 페이지) =====
// VS Code 의 Open with Live Server 로 html/index.html 을 열면 동작함.
// .env 의 End Point 와 인증키(js/env.js 로 옮겨진 값)를 읽어서 한국관광공사 국문 관광정보 API 를 바로 호출함.
//   ldongCode2     : 법정동 코드 (경기도 코드와 시군 목록을 API 에서 직접 받아 옴 → 코드를 외워서 적지 않음)
//   areaBasedList2 : 경기도 관광지 목록 (관광타입 12 = 관광지)
//   detailCommon2  : 관광지 소개글·홈페이지 (카드를 누르면 나오는 팝업)

const PAGE_SIZE = 20;
let page = 1;
let total = null;
let items = [];
let regionCode = null;   // 경기도 법정동 시도 코드 (API 에서 찾음)

const statusEl = document.getElementById('status');
const listEl = document.getElementById('spotList');
const sigunguSelect = document.getElementById('sigunguSelect');
const searchInput = document.getElementById('searchInput');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const pageInfo = document.getElementById('pageInfo');

function showStatus(text, isError) {
    statusEl.textContent = text;
    statusEl.classList.toggle('error', !!isError);
}

// 인증키가 없을 때(온라인, GitHub Pages) 쓰는 중계 서버. 인증키는 Vercel 에만 있음 (mobile/home/api/tour.js)
const PROXY_URL = 'https://20240643-homepage.vercel.app/api/tour';

// .env 의 값 가져오기
// Live Server 는 .env 처럼 점(.)으로 시작하는 파일을 막아서, node make-env.js 로 만든 js/env.js(window.ENV)를 읽음
// js/env.js 가 없거나 키가 비어 있으면 null → 중계 서버 사용
function loadEnv() {
    const env = window.ENV;
    return env && env.TOUR_API_KEY ? env : null;
}

// 한국관광공사 국문 관광정보 API 호출 (필수: serviceKey, MobileOS, MobileApp / _type=json 이면 JSON 응답)
//   내 PC(키 있음) → API 를 바로 호출 / 온라인(키 없음) → 중계 서버가 키를 붙여서 대신 호출
async function callTourApi(operation, params) {
    const env = loadEnv();
    let url;
    if (env) {
        const base = (env.TOUR_API_ENDPOINT || 'https://apis.data.go.kr/B551011/KorService2').replace(/\/?$/, '/');
        const key = env.TOUR_API_KEY.includes('%') ? env.TOUR_API_KEY : encodeURIComponent(env.TOUR_API_KEY);
        const qs = new URLSearchParams({ MobileOS: 'ETC', MobileApp: 'GyeonggiTour', _type: 'json', ...params });
        url = base + operation + '?serviceKey=' + key + '&' + qs;
    } else {
        url = PROXY_URL + '?' + new URLSearchParams({ op: operation, ...params });
    }
    const res = await fetch(url);
    const text = await res.text();
    let data = null;
    try {
        data = JSON.parse(text);
    } catch (e) {
        // 인증키 오류 등은 XML 로 올 때가 있어서 메시지만 뽑아서 보여 줌
        const msg = (text.match(/<returnAuthMsg>([^<]*)/) || text.match(/<resultMsg>([^<]*)/) || [])[1];
        throw new Error('API 오류: ' + (msg || ('HTTP ' + res.status)));
    }
    if (data && data.error) throw new Error('API 오류: ' + data.error);   // 중계 서버가 보낸 오류
    return data;
}

// 응답에서 이름이 key 인 값 찾기 (응답 구조가 조금 달라도 동작하도록)
function findKey(obj, key) {
    if (!obj || typeof obj !== 'object') return undefined;
    if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
    for (const v of Object.values(obj)) {
        const found = findKey(v, key);
        if (found !== undefined) return found;
    }
    return undefined;
}

// 목록 꺼내기: item 이 1개면 배열이 아닐 수 있어서 배열로 맞춤
function itemsOf(data) {
    const it = findKey(data, 'item');
    if (!it) return [];
    return Array.isArray(it) ? it : [it];
}

// API 가 가끔 한 번씩 빈 목록이나 오류를 돌려줘서, 원하는 결과가 나올 때까지 몇 번 다시 시도
async function retry(task, isOk, times = 3) {
    let lastError = null;
    for (let i = 0; i < times; i++) {
        try {
            const result = await task();
            if (isOk(result)) return result;
        } catch (e) {
            lastError = e;
        }
        await new Promise(r => setTimeout(r, 600 * (i + 1)));   // 조금 기다렸다가 다시
    }
    if (lastError) throw lastError;
    return null;
}

async function loadRegion() {
    // 1) 시도 목록에서 "경기도" 찾기
    const sido = await retry(
        async () => itemsOf(await callTourApi('ldongCode2', { numOfRows: 100, pageNo: 1 })),
        list => list.some(r => r.name === '경기도')
    );
    const gg = sido && sido.find(r => r.name === '경기도');
    if (!gg) throw new Error('관광정보 서버가 잠시 응답하지 않아요. 잠시 후 새로고침해 주세요.');
    regionCode = gg.code;

    // 2) 경기도 시군 목록으로 선택 상자 채우기
    const sigungu = await retry(
        async () => itemsOf(await callTourApi('ldongCode2', { numOfRows: 100, pageNo: 1, lDongRegnCd: regionCode })),
        list => list.length > 0
    ) || [];
    sigungu
        .map(r => ({ code: String(r.code || ''), name: String(r.name || '') }))   // 법정동 항목: code, name
        .filter(s => s.code && s.name)
        .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
        .forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.code;
            opt.textContent = s.name;
            sigunguSelect.appendChild(opt);
        });
}

function spotParams(extra) {
    return {
        contentTypeId: 12,      // 관광타입 12 = 관광지
        arrange: 'O',           // 대표이미지 있는 것 먼저, 제목순
        lDongRegnCd: regionCode,
        ...extra
    };
}

// 시군 하나의 관광지를 전부 받아 오기 (100개씩 여러 번)
async function loadAllOf(signguCode) {
    const all = [];
    for (let p = 1; ; p++) {
        const data = await retry(() => callTourApi('areaBasedList2', spotParams({ lDongSignguCd: signguCode, numOfRows: 100, pageNo: p })), d => findKey(d, 'totalCount') !== undefined);
        const got = itemsOf(data);
        all.push(...got);
        const count = Number(findKey(data, 'totalCount')) || 0;
        if (got.length === 0 || all.length >= count) return all;
    }
}

// localMode = true : 시군을 고른 경우. 그 시군 관광지를 전부 받아 와서 검색·페이지 나누기를 화면에서 함
// localMode = false: 경기도 전체. 양이 많아서(1,500곳 이상) 한 페이지씩 API 에서 받아 옴
let localMode = false;

async function loadSpots() {
    showStatus('불러오는 중...');
    prevBtn.disabled = nextBtn.disabled = true;
    try {
        const code = sigunguSelect.value;
        if (code) {
            // 수원시·고양시처럼 구가 있는 시는 관광지가 각 구에 등록돼 있어서, 시 + 그 시의 구를 모두 불러와 합침
            const name = sigunguSelect.options[sigunguSelect.selectedIndex].textContent;
            const codes = [...sigunguSelect.options]
                .filter(o => o.value && (o.value === code || o.textContent.startsWith(name + ' ')))
                .map(o => o.value);
            const lists = await Promise.all(codes.map(loadAllOf));
            const seen = new Set();
            items = lists.flat().filter(it => !seen.has(it.contentid) && seen.add(it.contentid));
            total = items.length;
            localMode = true;
        } else {
            const data = await retry(() => callTourApi('areaBasedList2', spotParams({ numOfRows: PAGE_SIZE, pageNo: page })), d => findKey(d, 'totalCount') !== undefined);
            items = itemsOf(data);
            const count = Number(findKey(data, 'totalCount'));
            total = Number.isFinite(count) ? count : null;
            localMode = false;
        }
        render();
    } catch (e) {
        items = [];
        render();
        showStatus(e.message, true);
    }
}

// 검색어에서 시군 이름 찾기
//   "가평군", "경기도 가평군 가평읍" → 가평군 (검색어 안에 시군 이름이 통째로 있으면 가장 긴 것)
//   "가평", "수원"                   → 가평군, 수원시 (앞부분이 같은 시군 중 가장 짧은 것)
// 찾으면 { code, name, rest } 를 돌려줌. rest = 시군 이름을 뺀 나머지 검색어 (이름·주소로 한 번 더 거름)
function findRegion(word) {
    const text = word.replace('경기도', '').trim();
    if (!text) return null;
    const regions = [...sigunguSelect.options].filter(o => o.value).map(o => ({ code: o.value, name: o.textContent }));

    const full = regions.filter(r => text.includes(r.name)).sort((a, b) => b.name.length - a.name.length)[0];
    if (full) return { ...full, rest: text.replace(full.name, '').trim() };

    const first = text.split(/\s+/)[0];
    if (first.length < 2) return null;
    const prefix = regions.filter(r => r.name.startsWith(first)).sort((a, b) => a.name.length - b.name.length)[0];
    if (prefix) return { ...prefix, rest: text.slice(first.length).trim() };
    return null;
}

let regionFromSearch = false;   // 시군 선택이 검색으로 바뀐 것인지 (검색어를 지우면 전체로 되돌림)
let searchTimer = null;

function onSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        const region = findRegion(searchInput.value.trim());
        let want = sigunguSelect.value;
        if (region) {
            want = region.code;
            regionFromSearch = true;
        } else if (regionFromSearch) {
            want = '';
            regionFromSearch = false;
        }
        if (want !== sigunguSelect.value) {
            sigunguSelect.value = want;
            page = 1;
            loadSpots();      // 다른 시군이면 API 에서 그 시군 목록을 새로 불러옴
        } else {
            page = 1;
            render();         // 같은 시군이면 지금 목록에서 이름·주소로만 거름
        }
    }, 300);
}

function render() {
    const typed = searchInput.value.trim();
    const region = findRegion(typed);
    const word = region ? region.rest : typed.replace('경기도', '').trim();
    const matched = word
        ? items.filter(it => String(it.title || '').includes(word) || String(it.addr1 || '').includes(word))
        : items;

    // 시군을 고른 경우엔 받아 온 전체 목록에서 이번 페이지 부분만 보여 줌
    let lastPage;
    if (localMode) {
        lastPage = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
        if (page > lastPage) page = lastPage;
    } else {
        lastPage = total !== null ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : null;
    }
    const list = localMode ? matched.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) : matched;

    listEl.innerHTML = '';
    list.forEach(it => {
        const li = document.createElement('li');
        li.className = 'spot_card';
        li.tabIndex = 0;
        li.addEventListener('click', () => openDetail(it));
        li.addEventListener('keydown', e => { if (e.key === 'Enter') openDetail(it); });

        const thumb = document.createElement('div');
        thumb.className = 'spot_thumb';
        if (it.firstimage) {
            const img = document.createElement('img');
            img.className = 'spot_img';
            img.src = it.firstimage;
            img.alt = it.title || '';
            img.loading = 'lazy';
            thumb.appendChild(img);
        } else {
            const no = document.createElement('div');
            no.className = 'spot_noimg';
            no.textContent = '이미지 없음';
            thumb.appendChild(no);
        }
        li.appendChild(thumb);

        const body = document.createElement('div');
        body.className = 'spot_body';
        const regionName = regionNames[it.lDongSignguCd];
        if (regionName) {
            const r = document.createElement('p');
            r.className = 'spot_region';
            r.textContent = regionName;
            body.appendChild(r);
        }
        const h = document.createElement('h3');
        h.className = 'spot_title';
        h.textContent = it.title || '';
        body.appendChild(h);
        if (it.addr1) {
            const p = document.createElement('p');
            p.className = 'spot_addr';
            p.textContent = it.addr1 + (it.addr2 ? ' ' + it.addr2 : '');
            body.appendChild(p);
        }
        if (it.tel) {
            const p = document.createElement('p');
            p.className = 'spot_tel';
            p.textContent = '☎ ' + it.tel;
            body.appendChild(p);
        }
        li.appendChild(body);
        listEl.appendChild(li);
    });

    const place = sigunguSelect.value ? sigunguSelect.options[sigunguSelect.selectedIndex].textContent : '경기도 전체';
    if (items.length === 0) {
        showStatus(place + ' · 관광지가 없습니다.');
    } else if (localMode) {
        showStatus(place + ' ' + total + '곳' + (word ? ' · "' + word + '" 검색 결과 ' + matched.length + '곳' : ''));
    } else {
        showStatus(place + (total !== null ? ' ' + total + '곳' : '') + ' · 이 페이지 ' + items.length + '곳' +
            (word ? ' · 이 페이지 검색 결과 ' + matched.length + '곳' : ''));
    }

    pageInfo.textContent = lastPage ? page + ' / ' + lastPage : String(page);
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = lastPage ? page >= lastPage : items.length < PAGE_SIZE;

    // 경기도 전체 관광지 수는 첫 화면 숫자에도 표시
    if (!sigunguSelect.value && !localMode && total !== null) {
        document.getElementById('statSpots').textContent = total.toLocaleString('ko-KR');
    }
    // 지역 버튼 중 지금 고른 시군 표시
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.code === sigunguSelect.value));
}

// 페이지 이동: 시군을 고른 경우엔 이미 받아 둔 목록이라 다시 부를 필요 없음
function goPage(n) {
    page = n;
    localMode ? render() : loadSpots();
    document.getElementById('spots').scrollIntoView({ behavior: 'smooth' });
}

// ===================== 홍보 화면 =====================

// 법정동 코드 → 시군 이름 (카드에 지역 이름 표시용)
const regionNames = {};

// 지역 버튼 만들기: 구가 아닌 시군만 (예: 수원시 O, 수원시 장안구 X)
function buildRegionChips() {
    const box = document.getElementById('regionChips');
    const opts = [...sigunguSelect.options].filter(o => o.value);
    opts.forEach(o => { regionNames[o.value] = o.textContent; });

    const top = opts.filter(o => !o.textContent.includes(' '));
    document.getElementById('statRegions').textContent = top.length;

    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'chip active';
    all.dataset.code = '';
    all.textContent = '경기도 전체';
    box.appendChild(all);

    top.forEach(o => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.dataset.code = o.value;
        b.textContent = o.textContent;
        box.appendChild(b);
    });

    box.addEventListener('click', e => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        searchInput.value = '';
        regionFromSearch = false;
        sigunguSelect.value = chip.dataset.code;
        page = 1;
        loadSpots();
        document.getElementById('spots').scrollIntoView({ behavior: 'smooth' });
    });
}

function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// 오늘의 여행지 + 첫 화면 배경: 사진이 있는 관광지 중에서 무작위로 고름
async function loadFeatured() {
    const data = await callTourApi('areaBasedList2', spotParams({ numOfRows: 100, pageNo: 1 }));
    const withImg = shuffle(itemsOf(data).filter(it => it.firstimage));
    if (withImg.length === 0) return;

    // 첫 화면 배경
    const hero = withImg[0];
    const bg = document.getElementById('heroBg');
    const pre = new Image();
    pre.onload = () => {
        bg.style.backgroundImage = 'url("' + hero.firstimage + '")';
        bg.classList.add('show');
        document.getElementById('heroCredit').textContent = '📷 ' + hero.title + ' · 사진 한국관광공사';
    };
    pre.src = hero.firstimage;

    // 오늘의 여행지 3곳
    const box = document.getElementById('featured');
    box.innerHTML = '';
    withImg.slice(1, 4).forEach((it, i) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'feature_card';
        card.addEventListener('click', () => openDetail(it));

        const img = document.createElement('img');
        img.src = it.firstimage;
        img.alt = it.title || '';
        card.appendChild(img);

        const text = document.createElement('div');
        text.className = 'feature_text';
        const tag = document.createElement('span');
        tag.textContent = i === 0 ? '오늘의 추천' : (regionNames[it.lDongSignguCd] || '경기도');
        const h = document.createElement('h3');
        h.textContent = it.title || '';
        const p = document.createElement('p');
        p.textContent = it.addr1 || '';
        text.append(tag, h, p);
        card.appendChild(text);
        box.appendChild(card);
    });
}

// ----- 상세 팝업 (공통정보조회 detailCommon2: 소개글 overview, 홈페이지 homepage) -----
const modal = document.getElementById('modal');

// API 글에 섞인 HTML 태그(<br>, <a> 등)를 글자만 남기기 (DOMParser 는 스크립트를 실행하지 않음)
function htmlToText(html) {
    const doc = new DOMParser().parseFromString(String(html).replace(/<br\s*\/?>/gi, '\n'), 'text/html');
    return doc.body.textContent.trim();
}

// homepage 값에서 주소만 꺼내기 (보통 <a href="..."> 형태로 옴)
function firstUrl(html) {
    const m = String(html).match(/https?:\/\/[^\s"'<>]+/);
    return m ? m[0] : null;
}

function addLink(box, text, href, sub) {
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    if (sub) a.className = 'sub';
    box.appendChild(a);
    return a;
}

// ----- 카카오맵 길찾기 주소 (카카오맵 URL: API 키 필요 없음) -----
//   도착지만:      https://map.kakao.com/link/to/이름,위도,경도
//   대중교통 경로: https://map.kakao.com/link/by/traffic/출발이름,위도,경도/도착이름,위도,경도
function kakaoPlace(name, lat, lng) {
    return encodeURIComponent(String(name || '').replace(/,/g, ' ')) + ',' + lat + ',' + lng;
}
function kakaoRouteUrl(name, lat, lng, from) {
    if (from) return 'https://map.kakao.com/link/by/traffic/' + kakaoPlace('내 위치', from.lat, from.lng) + '/' + kakaoPlace(name, lat, lng);
    return 'https://map.kakao.com/link/to/' + kakaoPlace(name, lat, lng);
}

// 누르면 내 위치를 구해서 대중교통(버스) 경로로 열기. 위치를 못 구하면 도착지만 넣은 길찾기로 열기
function openKakaoBusRoute(e, it) {
    if (!navigator.geolocation) return;   // 위치 기능이 없으면 기본 링크(도착지만)로 열림
    e.preventDefault();
    const win = window.open('about:blank', '_blank');   // 팝업 차단을 피하려고 먼저 창을 엶
    const go = url => { if (win) win.location.href = url; else location.href = url; };
    navigator.geolocation.getCurrentPosition(
        pos => go(kakaoRouteUrl(it.title, it.mapy, it.mapx, { lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) })),
        () => go(kakaoRouteUrl(it.title, it.mapy, it.mapx)),
        { timeout: 8000, maximumAge: 300000 }
    );
}

async function openDetail(it) {
    const imgBox = document.getElementById('modalImg');
    imgBox.innerHTML = '';
    if (it.firstimage) {
        const img = document.createElement('img');
        img.src = it.firstimage;
        img.alt = it.title || '';
        imgBox.appendChild(img);
    }
    imgBox.hidden = !it.firstimage;
    document.getElementById('modalRegion').textContent = regionNames[it.lDongSignguCd] || '경기도';
    document.getElementById('modalTitle').textContent = it.title || '';
    document.getElementById('modalAddr').textContent = (it.addr1 || '') + (it.addr2 ? ' ' + it.addr2 : '') + (it.tel ? '  ·  ☎ ' + it.tel : '');
    const overview = document.getElementById('modalOverview');
    overview.textContent = '소개글을 불러오는 중...';
    const links = document.getElementById('modalLinks');
    links.innerHTML = '';
    if (it.mapy && it.mapx) {
        // 카카오맵 대중교통 길찾기: 출발지 = 지금 내 위치, 도착지 = 관광지 → 버스 노선·경로가 나옴
        const bus = addLink(links, '🚌 카카오맵 버스 경로', kakaoRouteUrl(it.title, it.mapy, it.mapx));
        bus.addEventListener('click', e => openKakaoBusRoute(e, it));
    }

    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    try {
        const d = itemsOf(await callTourApi('detailCommon2', { contentId: it.contentid }))[0] || {};
        overview.textContent = d.overview ? htmlToText(d.overview) : '등록된 소개글이 없어요.';
        const home = d.homepage ? firstUrl(d.homepage) : null;
        if (home) addLink(links, '🌐 홈페이지', home, true);
    } catch (e) {
        overview.textContent = '소개글을 불러오지 못했어요. (' + e.message + ')';
    }
}

function closeDetail() {
    modal.hidden = true;
    document.body.style.overflow = '';
}
document.getElementById('modalClose').addEventListener('click', closeDetail);
modal.addEventListener('click', e => { if (e.target === modal) closeDetail(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeDetail(); });

// ----- 첫 화면 검색 → 아래 목록 검색창으로 넘겨서 검색 -----
document.getElementById('heroSearch').addEventListener('submit', e => {
    e.preventDefault();
    searchInput.value = document.getElementById('heroInput').value;
    onSearch();
    document.getElementById('spots').scrollIntoView({ behavior: 'smooth' });
});

// ----- 스크롤하면 상단 메뉴를 흰 배경으로 -----
const topnav = document.getElementById('topnav');
window.addEventListener('scroll', () => topnav.classList.toggle('scrolled', window.scrollY > 60));

searchInput.addEventListener('input', onSearch);
sigunguSelect.addEventListener('change', () => { regionFromSearch = false; page = 1; loadSpots(); });
prevBtn.addEventListener('click', () => { if (page > 1) goPage(page - 1); });
nextBtn.addEventListener('click', () => { if (!nextBtn.disabled) goPage(page + 1); });

loadRegion()
    .then(() => {
        buildRegionChips();
        loadFeatured().catch(() => {});   // 추천이 실패해도 목록은 보여 줌
        return loadSpots();
    })
    .catch(e => showStatus(e.message, true));
