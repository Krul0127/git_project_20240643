// =====================================================================
// 서버 설정 - 모든 값은 환경변수(.env)에서 읽음
// API 인증키는 오직 서버에만 있고 브라우저로는 절대 보내지 않음
// =====================================================================
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** 환경변수 읽기 (비어 있으면 기본값) */
function env(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value ? value : fallback;
}

/** true/false 환경변수 */
function envBool(name: string, fallback: boolean): boolean {
  const value = process.env[name]?.trim().toLowerCase();
  if (value === 'true' || value === '1' || value === 'y') return true;
  if (value === 'false' || value === '0' || value === 'n') return false;
  return fallback;
}

/** Encoding 키(%2B 등 포함)를 넣어도 동작하도록 디코딩 키로 통일 (이중 인코딩 방지) */
function normalizeServiceKey(raw: string): string {
  const key = raw.trim();
  if (!key.includes('%')) return key;
  try {
    return decodeURIComponent(key);
  } catch {
    return key;
  }
}

/**
 * 경기도 버스 API 목록
 * - path: 공공데이터포털 API 주소 (환경변수로 교체 가능)
 * - listKey: 응답 msgBody 안의 목록/항목 이름
 * 주소는 모두 apis.data.go.kr 에 실제로 존재하는지 확인함 (없는 주소는 NO_OPENAPI_SERVICE_ERROR 응답)
 */
export const ENDPOINTS = {
  stationSearch: { // 경기도_정류소 조회: 정류소명/번호 검색 (파라미터 keyword)
    path: env('GBIS_PATH_STATION_SEARCH', '/busstationservice/v2/getBusStationListv2'),
    listKey: 'busStationList',
  },
  stationAround: { // 경기도_정류소 조회: 좌표 주변 정류소 (파라미터 x=경도, y=위도)
    path: env('GBIS_PATH_STATION_AROUND', '/busstationservice/v2/getBusStationAroundListv2'),
    listKey: 'busStationAroundList',
  },
  arrivals: { // 경기도_버스도착정보 조회: 정류소 도착 예정 목록 (파라미터 stationId)
    path: env('GBIS_PATH_ARRIVALS', '/busarrivalservice/v2/getBusArrivalListv2'),
    listKey: 'busArrivalList',
  },
  routeSearch: { // 경기도_버스노선 조회: 노선번호 검색 (파라미터 keyword)
    path: env('GBIS_PATH_ROUTE_SEARCH', '/busrouteservice/v2/getBusRouteListv2'),
    listKey: 'busRouteList',
  },
  routeInfo: { // 경기도_버스노선 조회: 노선 상세 (파라미터 routeId)
    path: env('GBIS_PATH_ROUTE_INFO', '/busrouteservice/v2/getBusRouteInfoItemv2'),
    listKey: 'busRouteInfoItem',
  },
  routeStations: { // 경기도_버스노선 조회: 노선 경유 정류소 (파라미터 routeId)
    path: env('GBIS_PATH_ROUTE_STATIONS', '/busrouteservice/v2/getBusRouteStationListv2'),
    listKey: 'busRouteStationList',
  },
} as const;

export type EndpointName = keyof typeof ENDPOINTS;

const serverDir = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: Number(env('PORT', '4000')),
  serviceKey: normalizeServiceKey(process.env.GBIS_SERVICE_KEY ?? ''),
  baseUrl: env('GBIS_BASE_URL', 'https://apis.data.go.kr/6410000').replace(/\/$/, ''),
  /**
   * 활용신청한 API 만 켬 (꺼진 기능은 API 를 호출하지 않고 화면에 "활용신청 필요" 표시)
   * - 버스도착정보 조회: 항상 사용
   * - 정류소 조회: 정류장 이름 검색, 자동완성, 주변 정류장
   * - 버스노선 조회: 노선 검색, 노선 상세, 경유 정류장
   */
  features: {
    stationApi: envBool('GBIS_ENABLE_STATION_API', false),
    routeApi: envBool('GBIS_ENABLE_ROUTE_API', false),
  },
  requestTimeoutMs: 10_000,
  /** API별 하루 최대 호출 수 (개발계정 트래픽 한도 보호) */
  dailyLimit: Number(env('GBIS_DAILY_LIMIT', '1000')),
  /** 같은 요청을 다시 API로 보내지 않고 재사용하는 시간 (호출 수 절약) */
  cacheTtlMs: {
    stationSearch: 10 * 60_000, // 정류소 정보는 거의 안 바뀜
    stationAround: 60_000,
    arrivals: 15_000, // 실시간 정보: 클라이언트 30초 갱신보다 짧게
    routeSearch: 10 * 60_000,
    routeInfo: 60 * 60_000,
    routeStations: 60 * 60_000,
  } satisfies Record<EndpointName, number>,
  /** 빌드된 React 파일 위치 (배포 시 Express 가 함께 제공) */
  clientDistDir: path.resolve(serverDir, '../../client/dist'),
};
