// Vercel 배포용 기본 설정: 활용신청한 정류소·노선 API 사용 (Vercel 환경변수로 따로 넣으면 그 값이 우선)
process.env.GBIS_ENABLE_STATION_API ??= 'true';
process.env.GBIS_ENABLE_ROUTE_API ??= 'true';

export {};
