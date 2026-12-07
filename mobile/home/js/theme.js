// ===== 다크 / 라이트 모드 (모든 페이지 공통) =====
// 헤더의 ☀️ 버튼을 누르면 라이트 모드, 🌙 버튼을 누르면 다시 다크 모드.
// 고른 테마는 localStorage 에 저장돼서 다른 페이지로 가도, 새로고침해도 그대로 유지됨.
// 색은 css/theme.css 에서 html.light 클래스가 있을 때 바뀜.
// 이 파일은 <head> 에서 불러와야 페이지가 그려지기 전에 테마가 정해져서 깜빡임이 없음.

if (localStorage.getItem('theme') === 'light') {
    document.documentElement.classList.add('light');
}

function isLight() {
    return document.documentElement.classList.contains('light');
}

function updateThemeButton() {
    const btn = document.getElementById('themeBtn');
    if (!btn) return;
    btn.textContent = isLight() ? '🌙' : '☀️';
    const label = isLight() ? '다크 모드로 보기 (Dark mode)' : '라이트 모드로 보기 (Light mode)';
    btn.setAttribute('aria-label', label);
    btn.title = label;
}

function toggleTheme() {
    document.documentElement.classList.toggle('light');
    localStorage.setItem('theme', isLight() ? 'light' : 'dark');
    updateThemeButton();
}

// 테마 버튼 만들기: 헤더가 있으면 오른쪽 버튼들 맨 앞에, 없으면(로그인·회원가입 페이지) 오른쪽 위에 고정
window.addEventListener('DOMContentLoaded', function () {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'themeBtn';
    btn.className = 'theme_btn';
    btn.addEventListener('click', toggleTheme);

    const headerEnd = document.querySelector('.header_end');
    if (headerEnd) {
        headerEnd.insertBefore(btn, headerEnd.firstChild);
    } else {
        btn.classList.add('floating');
        document.body.appendChild(btn);
    }
    updateThemeButton();
});
