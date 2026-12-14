// ===== 참고 사이트에서 가져온 움직임 (모든 페이지 공통, css/modern.css 와 함께) =====
document.addEventListener('DOMContentLoaded', function () {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1) 마우스를 따라다니는 빛 (Brittany Chiang)
    const glow = document.createElement('div');
    glow.className = 'cursor_glow';
    document.body.prepend(glow);
    window.addEventListener('pointermove', e => {
        glow.style.setProperty('--mx', e.clientX + 'px');
        glow.style.setProperty('--my', e.clientY + 'px');
    });

    // 2) 스크롤하면 하나씩 나타남 (Awwwards)
    const io = new IntersectionObserver(entries => {
        entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('shown'); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    function watch(root) {
        root.querySelectorAll('.section, .skill_card, .project_card, .cert_item, .commit_list, .contact_box').forEach(el => {
            if (el.classList.contains('reveal')) return;
            el.classList.add('reveal');
            io.observe(el);
        });
    }
    if (!reduce) watch(document);

    // 3) 카드가 마우스 방향으로 기울어짐 (Bruno Simon)
    function tilt(card) {
        if (card.classList.contains('tilt')) return;
        card.classList.add('tilt');
        card.addEventListener('pointermove', e => {
            const r = card.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - 0.5;
            const y = (e.clientY - r.top) / r.height - 0.5;
            card.style.setProperty('--ry', (x * 8) + 'deg');
            card.style.setProperty('--rx', (-y * 8) + 'deg');
        });
        card.addEventListener('pointerleave', () => {
            card.style.setProperty('--ry', '0deg');
            card.style.setProperty('--rx', '0deg');
        });
    }
    if (!reduce) document.querySelectorAll('.project_card').forEach(tilt);

    // GitHub 에서 나중에 불러오는 카드에도 적용
    new MutationObserver(() => {
        if (reduce) return;
        watch(document);
        document.querySelectorAll('.project_card').forEach(tilt);
    }).observe(document.body, { childList: true, subtree: true });

    // 4) 지금 보는 섹션의 메뉴 강조 (Brittany Chiang)
    const links = [...document.querySelectorAll('.nav_link[href*="#"]')];
    if (links.length) {
        const spy = new IntersectionObserver(entries => {
            entries.forEach(en => {
                if (!en.isIntersecting) return;
                links.forEach(a => a.parentElement.classList.toggle('spy', a.hash === '#' + en.target.id));
            });
        }, { rootMargin: '-40% 0px -55% 0px' });
        links.forEach(a => { const s = document.querySelector(a.hash); if (s) spy.observe(s); });
    }
});
