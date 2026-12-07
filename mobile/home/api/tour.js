// ===== 관광정보 중계 (Vercel 서버 함수) =====
// 주소: https://20240643-homepage.vercel.app/api/tour?op=areaBasedList2&...
// mobile/14th 페이지가 온라인(GitHub Pages)에서 열렸을 때 이 함수를 거쳐 한국관광공사 API 를 부름.
// 인증키는 Vercel 프로젝트 설정의 환경변수 TOUR_API_KEY 에만 있고 브라우저로는 보내지 않음.

const BASE = 'https://apis.data.go.kr/B551011/KorService2/';
const OPERATIONS = ['ldongCode2', 'areaBasedList2', 'detailCommon2'];   // 14th 에서 쓰는 기능만 허용
const PARAMS = ['numOfRows', 'pageNo', 'lDongRegnCd', 'lDongSignguCd', 'contentTypeId', 'arrange', 'contentId'];

function sendJson(res, status, obj) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(obj));
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }

    const key = (process.env.TOUR_API_KEY || '').trim();
    if (!key) return sendJson(res, 500, { error: '서버에 TOUR_API_KEY 가 설정되지 않았어요.' });

    const url = new URL(req.url, 'http://localhost');
    const op = url.searchParams.get('op');
    if (!OPERATIONS.includes(op)) return sendJson(res, 400, { error: '허용되지 않은 기능이에요.' });

    const qs = new URLSearchParams({ MobileOS: 'ETC', MobileApp: 'GyeonggiTour', _type: 'json' });
    PARAMS.forEach(p => {
        const v = url.searchParams.get(p);
        if (v !== null && v !== '') qs.set(p, v.slice(0, 20));
    });
    const serviceKey = key.includes('%') ? key : encodeURIComponent(key);

    try {
        const r = await fetch(BASE + op + '?serviceKey=' + serviceKey + '&' + qs, { signal: AbortSignal.timeout(10000) });
        const text = await r.text();
        res.statusCode = r.status;
        res.setHeader('Content-Type', r.headers.get('content-type') || 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');   // 같은 요청은 10분 동안 재사용 (호출 수 절약)
        res.end(text);
    } catch (e) {
        sendJson(res, 502, { error: '관광정보 API 에 연결하지 못했어요.' });
    }
};
