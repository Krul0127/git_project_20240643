// ===== 영문 모드 (모든 페이지 공통) =====
// 헤더의 [EN] 버튼을 누르면 메뉴·버튼·제목 같은 화면 글자가 영어로 바뀌고, [KO]를 누르면 원래대로.
// 고른 언어는 localStorage 에 저장돼서 다른 페이지로 가도, 새로고침해도 그대로 유지됨.
//
// 번역 문구는 각 요소에 이미 적어 둔 data-swap 속성을 그대로 씀
//   <button data-swap="Search">검색</button>          → 영문 모드: Search
//   <span data-swap="조성민">ChoSungmin</span>         → 원래 영어라서 영문 모드에서도 ChoSungmin
//   <input placeholder="검색어" data-swap-placeholder="Search">  → 안내 문구도 바뀜
//   data-swap="auto"  → 아래 LANG_WORDS 사전에서 찾음 (로그인 ↔ 로그아웃처럼 글자가 바뀌는 버튼)
// 나중에 자바스크립트로 만든 요소(프로젝트 카드, 드롭다운 메뉴 등)도 자동으로 번역됨.

const LANG_WORDS = {
    '로그인': 'Log In',
    '로그아웃': 'Log Out',
    '중복확인': 'Check ID',
    '확인완료': 'Verified'
};

const LANG_TITLES = {
    '조성민 포트폴리오': 'Cho Sungmin Portfolio',
    '게시판 - ChoSungmin': 'Board - ChoSungmin',
    '갤러리 - ChoSungmin': 'Gallery - ChoSungmin',
    '아이디어 - ChoSungmin': 'Ideas - ChoSungmin',
    '로그인 - ChoSungmin': 'Log In - ChoSungmin',
    '자기소개 - ChoSungmin': 'About Me - ChoSungmin',
    '게임 소식 - ChoSungmin': 'Game News - ChoSungmin',
    '회원가입 - ChoSungmin': 'Sign Up - ChoSungmin',
    '경기도 숙박 정보 - ChoSungmin': 'Gyeonggi Stay Info - ChoSungmin'
};

const HANGUL = /[ㄱ-ㅎ가-힣]/;
let currentLang = localStorage.getItem('lang') === 'en' ? 'en' : 'ko';
let applying = false;   // 이 파일이 글자를 바꾸는 중에는 변화 감시(MutationObserver)를 무시

// 요소 하나의 영어 문구 찾기 (한글이 없는 쪽이 영어)
function englishOf(el, original) {
    const swap = el.getAttribute('data-swap');
    if (swap === 'auto') return LANG_WORDS[original.trim()] || original;
    if (!HANGUL.test(original)) return original;   // 원래 글자가 이미 영어
    return swap;
}

function translateText(el) {
    const now = el.textContent;
    // 처음 보거나, 다른 스크립트가 글자를 바꿨으면(중복확인 → 확인완료 등) 지금 글자를 원래 글자로 기억
    if (el.getAttribute('data-lang-shown') !== now) {
        el.setAttribute('data-lang-ko', now);
    }
    const ko = el.getAttribute('data-lang-ko');
    const text = currentLang === 'en' ? englishOf(el, ko) : ko;
    if (now !== text) el.textContent = text;
    el.setAttribute('data-lang-shown', text);
}

function translatePlaceholder(input) {
    if (!input.hasAttribute('data-lang-ko-placeholder')) {
        input.setAttribute('data-lang-ko-placeholder', input.placeholder);
    }
    input.placeholder = currentLang === 'en'
        ? input.getAttribute('data-swap-placeholder')
        : input.getAttribute('data-lang-ko-placeholder');
}

function translateIn(root) {
    if (!root.querySelectorAll) return;
    if (root.matches('[data-swap]')) translateText(root);
    if (root.matches('[data-swap-placeholder]')) translatePlaceholder(root);
    root.querySelectorAll('[data-swap]').forEach(translateText);
    root.querySelectorAll('[data-swap-placeholder]').forEach(translatePlaceholder);
}

function applyLang() {
    applying = true;
    document.documentElement.lang = currentLang;
    translateIn(document.body);

    if (!document.documentElement.hasAttribute('data-lang-ko-title')) {
        document.documentElement.setAttribute('data-lang-ko-title', document.title);
    }
    const koTitle = document.documentElement.getAttribute('data-lang-ko-title');
    document.title = currentLang === 'en' ? (LANG_TITLES[koTitle] || koTitle) : koTitle;

    const btn = document.getElementById('langBtn');
    if (btn) {
        btn.textContent = currentLang === 'en' ? 'KO' : 'EN';
        btn.setAttribute('aria-label', currentLang === 'en' ? '한국어로 보기' : 'View in English');
        btn.title = btn.getAttribute('aria-label');
    }
    applying = false;
}

function toggleLang() {
    currentLang = currentLang === 'en' ? 'ko' : 'en';
    localStorage.setItem('lang', currentLang);
    applyLang();
}

// 언어 버튼 만들기: 헤더가 있으면 로그인 버튼 앞에, 없으면(로그인·회원가입 페이지) 화면 오른쪽 위에 고정
function addLangButton() {
    const style = document.createElement('style');
    style.textContent =
        '.lang_btn{height:32px;min-width:40px;padding:0 10px;margin-right:8px;background:transparent;' +
        'border:1px solid var(--g-444444);border-radius:6px;color:var(--g-cccccc);font-size:0.8rem;font-weight:bold;cursor:pointer;' +
        'transition:border-color .2s,color .2s;}' +
        '.lang_btn:hover{border-color:#e67e22;color:#e67e22;}' +
        '.lang_btn.floating{position:fixed;top:14px;right:14px;margin:0;z-index:1000;background:var(--g-1a1a1a);}';
    document.head.appendChild(style);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'langBtn';
    btn.className = 'lang_btn';
    btn.addEventListener('click', toggleLang);

    const headerEnd = document.querySelector('.header_end');
    if (headerEnd) {
        headerEnd.insertBefore(btn, headerEnd.firstChild);
    } else {
        btn.classList.add('floating');
        document.body.appendChild(btn);
    }
}

// 나중에 추가되거나 다른 스크립트가 글자를 바꾼 요소도 번역
const langObserver = new MutationObserver(function (mutations) {
    if (applying) return;
    applying = true;
    mutations.forEach(function (m) {
        if (m.type === 'childList') {
            m.addedNodes.forEach(function (node) {
                if (node.nodeType === 1) translateIn(node);
            });
            const el = m.target.nodeType === 1 ? m.target.closest('[data-swap]') : null;
            if (el) translateText(el);
        } else if (m.type === 'characterData') {
            const el = m.target.parentElement && m.target.parentElement.closest('[data-swap]');
            if (el) translateText(el);
        }
    });
    applying = false;
});

function startLang() {
    addLangButton();
    applyLang();
    langObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startLang);
} else {
    startLang();
}
