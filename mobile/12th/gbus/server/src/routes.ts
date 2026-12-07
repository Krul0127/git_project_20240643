// =====================================================================
// /api 라우터 - 브라우저는 이 주소만 호출 (인증키는 서버 안에서만 사용)
// =====================================================================
import { Router, type Request, type Response, type NextFunction } from 'express';
import { ApiError, callGbis, getUsage, type GbisResult } from './gbisClient.js';
import { config, ENDPOINTS, type EndpointName } from './config.js';
import { normalizeList, toArrival, toRouteDetail, toRouteStation, toRouteSummary, toStation } from './normalize.js';

export const apiRouter = Router();

type Handler = (req: Request, res: Response) => Promise<void>;
const wrap = (handler: Handler) => (req: Request, res: Response, next: NextFunction) => handler(req, res).catch(next);

/** 검색어 검사: 1~30자, 위험한 글자 제거 */
function readKeyword(req: Request): string {
  const keyword = String(req.query.keyword ?? '').replace(/[<>"'`;\\]/g, '').trim();
  if (keyword.length < 1) throw new ApiError(400, 'INVALID_KEYWORD', '검색어를 입력해 주세요.');
  if (keyword.length > 30) throw new ApiError(400, 'INVALID_KEYWORD', '검색어는 30자 이하로 입력해 주세요.');
  return keyword;
}

/** 경로의 ID 검사: 숫자만 */
function readId(req: Request, name: string): string {
  const value = String(req.params[name] ?? '');
  if (!/^\d{1,15}$/.test(value)) throw new ApiError(400, 'INVALID_ID', '올바르지 않은 ID 입니다.');
  return value;
}

function readCoordinate(req: Request, name: string, min: number, max: number): string {
  const value = Number(req.query[name]);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ApiError(400, 'INVALID_LOCATION', '위치 정보가 올바르지 않습니다.');
  }
  return value.toFixed(6);
}

/** 활용신청하지 않은 API 기능이면 호출하지 않고 바로 안내 */
function requireFeature(feature: keyof typeof config.features, apiName: string): void {
  if (!config.features[feature]) {
    throw new ApiError(501, 'FEATURE_DISABLED', `이 기능은 공공데이터포털 '${apiName}' API 활용신청 후 사용할 수 있습니다.`);
  }
}
const needStationApi = () => requireFeature('stationApi', '경기도_정류소 조회');
const needRouteApi = () => requireFeature('routeApi', '경기도_버스노선 조회');

function send<T>(res: Response, result: GbisResult, data: T): void {
  res.json({ data, meta: { fetchedAt: result.fetchedAt, cached: result.cached } });
}

// 서버 상태 (API 연동 전/후 구분용 - 키 값 자체는 절대 내보내지 않음)
apiRouter.get('/health', (_req, res) => {
  res.json({
    keyConfigured: Boolean(config.serviceKey),
    features: config.features,
    dailyLimit: config.dailyLimit,
    usageToday: getUsage(),
    endpoints: Object.fromEntries(Object.entries(ENDPOINTS).map(([name, value]) => [name, value.path])),
  });
});

// 정류장 검색 (정류장명 / 정류장 번호)
apiRouter.get('/stations/search', wrap(async (req, res) => {
  needStationApi();
  const result = await callGbis('stationSearch', { keyword: readKeyword(req) });
  send(res, result, normalizeList(result.items, toStation, (s) => s.stationId));
}));

// 주변 정류장
apiRouter.get('/stations/around', wrap(async (req, res) => {
  needStationApi();
  const x = readCoordinate(req, 'lng', 124, 132);
  const y = readCoordinate(req, 'lat', 33, 39);
  const result = await callGbis('stationAround', { x, y });
  const stations = normalizeList(result.items, toStation, (s) => s.stationId);
  stations.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  send(res, result, stations);
}));

// 정류장 실시간 도착정보
apiRouter.get('/stations/:stationId/arrivals', wrap(async (req, res) => {
  const result = await callGbis('arrivals', { stationId: readId(req, 'stationId') });
  const arrivals = normalizeList(result.items, toArrival, (a) => `${a.routeId}-${a.staOrder ?? ''}`);
  const soonest = (a: (typeof arrivals)[number]) => a.buses[0]?.predictTimeMin ?? Infinity;
  arrivals.sort((a, b) => soonest(a) - soonest(b));
  send(res, result, arrivals);
}));

// 노선 검색 (버스 번호)
apiRouter.get('/routes/search', wrap(async (req, res) => {
  needRouteApi();
  const result = await callGbis('routeSearch', { keyword: readKeyword(req) });
  send(res, result, normalizeList(result.items, toRouteSummary, (r) => r.routeId));
}));

// 노선 상세
apiRouter.get('/routes/:routeId', wrap(async (req, res) => {
  needRouteApi();
  const result = await callGbis('routeInfo', { routeId: readId(req, 'routeId') });
  const route = result.items.map(toRouteDetail).find((item) => item !== null);
  if (!route) throw new ApiError(404, 'ROUTE_NOT_FOUND', '노선 정보를 찾을 수 없습니다.');
  send(res, result, route);
}));

// 노선 경유 정류장
apiRouter.get('/routes/:routeId/stations', wrap(async (req, res) => {
  needRouteApi();
  const result = await callGbis('routeStations', { routeId: readId(req, 'routeId') });
  const stations = normalizeList(result.items, toRouteStation, (s) => `${s.stationSeq ?? ''}-${s.stationId}`);
  stations.sort((a, b) => (a.stationSeq ?? 0) - (b.stationSeq ?? 0));
  send(res, result, stations);
}));

apiRouter.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: '존재하지 않는 API 입니다.' } });
});

/** 오류 → { error: { code, message } } */
export function apiErrorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  console.error('[api] 예상치 못한 오류', error);
  res.status(500).json({ error: { code: 'INTERNAL', message: '서버 내부 오류가 발생했습니다.' } });
}

export type { EndpointName };
