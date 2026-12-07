// 서버(/api) 호출 함수 모음 - 인증키는 서버에만 있으므로 여기엔 없음
import type { ApiResponse, Arrival, HealthInfo, RouteDetail, RouteStation, RouteSummary, Station } from './types';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * API 서버 주소
 * - Vite 개발 서버(5173)나 Express(4000)에서 열면: 같은 주소의 /api 사용
 * - Live Server(5500) 등 다른 곳에서 열면: Express 서버(localhost:4000)로 직접 요청
 */
const SAME_ORIGIN_PORTS = ['5173', '4000'];
const API_BASE: string = import.meta.env.VITE_API_BASE ?? (SAME_ORIGIN_PORTS.includes(location.port) ? '' : 'http://localhost:4000');

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API_BASE + url, { signal, headers: { Accept: 'application/json' } });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiClientError(0, 'NETWORK', navigator.onLine ? '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.' : '인터넷 연결이 끊겼습니다. 연결 상태를 확인해 주세요.');
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiClientError(response.status, 'INVALID_RESPONSE', `서버 응답을 읽을 수 없습니다. (HTTP ${response.status})`);
  }

  if (!response.ok) {
    const error = (body as { error?: { code?: string; message?: string } }).error;
    throw new ApiClientError(response.status, error?.code ?? 'UNKNOWN', error?.message ?? '알 수 없는 오류가 발생했습니다.');
  }
  return body as T;
}

const q = (value: string) => encodeURIComponent(value);

export const api = {
  health: (signal?: AbortSignal) => getJson<HealthInfo>('/api/health', signal),
  searchStations: (keyword: string, signal?: AbortSignal) =>
    getJson<ApiResponse<Station[]>>(`/api/stations/search?keyword=${q(keyword)}`, signal),
  stationsAround: (lat: number, lng: number, signal?: AbortSignal) =>
    getJson<ApiResponse<Station[]>>(`/api/stations/around?lat=${lat}&lng=${lng}`, signal),
  arrivals: (stationId: string, signal?: AbortSignal) =>
    getJson<ApiResponse<Arrival[]>>(`/api/stations/${q(stationId)}/arrivals`, signal),
  searchRoutes: (keyword: string, signal?: AbortSignal) =>
    getJson<ApiResponse<RouteSummary[]>>(`/api/routes/search?keyword=${q(keyword)}`, signal),
  route: (routeId: string, signal?: AbortSignal) => getJson<ApiResponse<RouteDetail>>(`/api/routes/${q(routeId)}`, signal),
  routeStations: (routeId: string, signal?: AbortSignal) =>
    getJson<ApiResponse<RouteStation[]>>(`/api/routes/${q(routeId)}/stations`, signal),
};

/** 다시 시도해도 소용없는 오류인지 (입력 오류, 키 문제, 한도 초과) */
export function isPermanentError(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  return (error.status >= 400 && error.status < 500) || error.status === 503;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return '알 수 없는 오류가 발생했습니다.';
}
