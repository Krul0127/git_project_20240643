// ===== 영화정보 중계 (Vercel 서버 함수) =====
// 주소: https://20240643-homepage.vercel.app/api/tmdb?path=/movie/now_playing&language=ko-KR&...
// mobile/11th/11th-2 영화 예매 페이지가 온라인에서 열렸을 때 이 함수를 거쳐 TMDB API 를 부름.
// 인증키는 Vercel 프로젝트 설정의 환경변수 TMDB_API_KEY 에만 있고 브라우저로는 보내지 않음.

const BASE = 'https://api.themoviedb.org/3';
const ALLOWED_PATH = /^\/(movie|discover|search|genre)(\/[A-Za-z0-9_]+)*$/;   // 영화 정보 조회만 허용

function sendJson(res, status, obj) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(obj));
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }

    const key = (process.env.TMDB_API_KEY || '').trim();
    if (!key) return sendJson(res, 500, { error: '서버에 TMDB_API_KEY 가 설정되지 않았어요.' });

    const url = new URL(req.url, 'http://localhost');
    const path = url.searchParams.get('path') || '';
    if (!ALLOWED_PATH.test(path)) return sendJson(res, 400, { error: '허용되지 않은 주소예요.' });

    const qs = new URLSearchParams(url.searchParams);
    qs.delete('path');
    qs.delete('api_key');
    const headers = { accept: 'application/json' };
    if (key.length > 40) headers.Authorization = 'Bearer ' + key;   // 긴 키 = v4 읽기 토큰
    else qs.set('api_key', key);                                     // 짧은 키 = v3 API 키

    try {
        const r = await fetch(BASE + path + '?' + qs, { headers, signal: AbortSignal.timeout(10000) });
        const text = await r.text();
        res.statusCode = r.status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');   // 30분 동안 재사용
        res.end(text);
    } catch (e) {
        sendJson(res, 502, { error: 'TMDB 에 연결하지 못했어요.' });
    }
};
