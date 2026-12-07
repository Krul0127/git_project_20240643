// =====================================================================
// API 응답 유효성 검사 + 정리
// - 필수 값(ID 등)이 없는 항목은 버림
// - 값이 없거나 형식이 틀린 필드는 undefined (임의 값으로 채우지 않음)
// =====================================================================
import type { Arrival, BusInfo, RouteDetail, RouteStation, RouteSummary, Station } from './types.js';

type Raw = Record<string, unknown>;

/** 글자 값 (빈칸이면 undefined) */
function str(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).trim();
  return text === '' ? undefined : text;
}

/** 숫자 값 (숫자가 아니면 undefined) */
function num(value: unknown): number | undefined {
  const text = str(value);
  if (text === undefined) return undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
}

/** Y/N, 1/0 값 */
function flag(value: unknown): boolean | undefined {
  const text = str(value)?.toUpperCase();
  if (text === 'Y' || text === '1') return true;
  if (text === 'N' || text === '0') return false;
  return undefined;
}

/** 0 이상의 정수 ID 만 허용 */
function id(value: unknown): string | undefined {
  const text = str(value);
  return text && /^\d{1,15}$/.test(text) ? text : undefined;
}

/** 좌표: 한국 범위 밖이면 버림 */
function coordinate(x: unknown, y: unknown): { x?: number; y?: number } {
  const lng = num(x);
  const lat = num(y);
  if (lng === undefined || lat === undefined) return {};
  if (lng < 124 || lng > 132 || lat < 33 || lat > 39) return {};
  return { x: lng, y: lat };
}

export function toStation(raw: Raw): Station | null {
  const stationId = id(raw.stationId);
  const stationName = str(raw.stationName);
  if (!stationId || !stationName) return null;
  return {
    stationId,
    stationName,
    mobileNo: str(raw.mobileNo),
    regionName: str(raw.regionName),
    districtCd: str(raw.districtCd),
    centerYn: flag(raw.centerYn),
    distance: num(raw.distance),
    ...coordinate(raw.x, raw.y),
  };
}

function toBus(raw: Raw, order: 1 | 2): BusInfo | null {
  const predictTime = num(raw[`predictTime${order}`]);
  const locationNo = num(raw[`locationNo${order}`]);
  if (predictTime === undefined && locationNo === undefined) return null; // 해당 순번 버스 없음
  const seats = num(raw[`remainSeatCnt${order}`]);
  const crowded = num(raw[`crowded${order}`]);
  return {
    order,
    predictTimeMin: predictTime,
    predictTimeSec: num(raw[`predictTimeSec${order}`]),
    locationNo,
    remainSeatCnt: seats !== undefined && seats >= 0 ? seats : undefined, // -1 = 정보 없음
    plateNo: str(raw[`plateNo${order}`]),
    lowPlate: flag(raw[`lowPlate${order}`]),
    crowded: crowded !== undefined && crowded >= 1 && crowded <= 4 ? crowded : undefined,
    currentStationName: str(raw[`stationNm${order}`]),
  };
}

export function toArrival(raw: Raw): Arrival | null {
  const routeId = id(raw.routeId);
  if (!routeId) return null;
  const buses = [toBus(raw, 1), toBus(raw, 2)].filter((bus): bus is BusInfo => bus !== null);
  return {
    routeId,
    routeName: str(raw.routeName),
    routeTypeCd: str(raw.routeTypeCd),
    routeDestName: str(raw.routeDestName),
    staOrder: num(raw.staOrder),
    flag: str(raw.flag),
    buses,
  };
}

export function toRouteSummary(raw: Raw): RouteSummary | null {
  const routeId = id(raw.routeId);
  const routeName = str(raw.routeName);
  if (!routeId || !routeName) return null;
  return {
    routeId,
    routeName,
    routeTypeCd: str(raw.routeTypeCd),
    routeTypeName: str(raw.routeTypeName),
    regionName: str(raw.regionName),
    districtCd: str(raw.districtCd),
    startStationName: str(raw.startStationName),
    endStationName: str(raw.endStationName),
  };
}

export function toRouteDetail(raw: Raw): RouteDetail | null {
  const summary = toRouteSummary(raw);
  if (!summary) return null;
  return {
    ...summary,
    startStationId: id(raw.startStationId),
    endStationId: id(raw.endStationId),
    startMobileNo: str(raw.startMobileNo),
    endMobileNo: str(raw.endMobileNo),
    upFirstTime: str(raw.upFirstTime),
    upLastTime: str(raw.upLastTime),
    downFirstTime: str(raw.downFirstTime),
    downLastTime: str(raw.downLastTime),
    peekAlloc: num(raw.peekAlloc),
    nPeekAlloc: num(raw.nPeekAlloc),
    companyName: str(raw.companyName),
    companyTel: str(raw.companyTel),
  };
}

export function toRouteStation(raw: Raw): RouteStation | null {
  const station = toStation(raw);
  if (!station) return null;
  return {
    ...station,
    stationSeq: num(raw.stationSeq),
    turnYn: flag(raw.turnYn),
  };
}

/** 목록 정리: 잘못된 항목 제거 + 같은 ID 중복 제거 */
export function normalizeList<T>(items: Raw[], convert: (raw: Raw) => T | null, keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const raw of items) {
    const item = convert(raw);
    if (!item) continue;
    const key = keyOf(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}
