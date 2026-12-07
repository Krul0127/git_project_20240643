// ===== 모든 페이지 공통: 사이드 메뉴, 헤더 검색창 =====
// 400px 이하(휴대폰)에서는 사이드 메뉴와 검색창이 처음에 숨겨져 있고, 햄버거·돋보기 버튼을 눌러서 엶.

const MOBILE_QUERY = '(max-width: 400px)';

function isMobile() {
    return window.matchMedia(MOBILE_QUERY).matches;
}

// 햄버거 버튼: 넓은 화면에서는 메뉴 숨기기(nav_hidden), 휴대폰에서는 메뉴 열기(nav_open)
function toggleNav() {
    const nav = document.getElementById('sideNav');
    if (!nav) return;
    nav.classList.toggle(isMobile() ? 'nav_open' : 'nav_hidden');
}

window.addEventListener('DOMContentLoaded', function () {
    const header = document.querySelector('.header');
    const nav = document.getElementById('sideNav');
    const hamburger = document.querySelector('.header_hambuger');
    const searchBtn = document.querySelector('.header_search');
    const form = document.querySelector('.header_form');
    const input = document.querySelector('.header_text_input');

    // 휴대폰: 열린 메뉴 바깥을 누르면 닫힘
    document.addEventListener('click', function (e) {
        if (!nav || !nav.classList.contains('nav_open')) return;
        if (nav.contains(e.target) || (hamburger && hamburger.contains(e.target))) return;
        nav.classList.remove('nav_open');
    });

    // 휴대폰: 돋보기를 누르면 헤더 아래에 검색창이 열리고 바로 입력할 수 있음
    if (header && searchBtn && input) {
        searchBtn.addEventListener('click', function () {
            if (header.classList.toggle('search_open')) input.focus();
        });
    }

    // 홈이 아닌 페이지: 검색하면 홈의 프로젝트 검색 결과로 이동 (홈은 exam01.html 안에서 바로 검색)
    if (form && input && !document.getElementById('searchInput')) {
        form.addEventListener('submit', function () {
            const keyword = input.value.trim();
            if (keyword) location.href = 'exam01.html?q=' + encodeURIComponent(keyword) + '#projects';
        });
    }

    // Esc를 누르면 열린 메뉴·검색창 닫기
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        if (nav) nav.classList.remove('nav_open');
        if (header) header.classList.remove('search_open');
    });
});
