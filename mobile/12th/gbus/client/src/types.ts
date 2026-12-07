// 서버가 보내는 데이터 형식 (server/src/types.ts 와 같은 내용 유지)
// undefined 필드 = API 가 제공하지 않은 정보 → 화면에 표시하지 않음

export interface Station {
  stationId: string;
  stationName: string;
  mobileNo?: string;
  regionName?: string;
  districtCd?: string;
  centerYn?: boolean;
  distance?: number;
  x?: number;
  y?: number;
}

export interface BusInfo {
  order: 1 | 2;
  predictTimeMin?: number;
  predictTimeSec?: number;
  locationNo?: number;
  remainSeatCnt?: number;
  plateNo?: string;
  lowPlate?: boolean;
  crowded?: number;
  currentStationName?: string;
}

export interface Arrival {
  routeId: string;
  routeName?: string;
  routeTypeCd?: string;
  routeDestName?: string;
  staOrder?: number;
  flag?: string;
  buses: BusInfo[];
}

export interface RouteSummary {
  routeId: string;
  routeName: string;
  routeTypeCd?: string;
  routeTypeName?: string;
  regionName?: string;
  districtCd?: string;
  startStationName?: string;
  endStationName?: string;
}

export interface RouteDetail extends RouteSummary {
  startStationId?: string;
  endStationId?: string;
  startMobileNo?: string;
  endMobileNo?: string;
  upFirstTime?: string;
  upLastTime?: string;
  downFirstTime?: string;
  downLastTime?: string;
  peekAlloc?: number;
  nPeekAlloc?: number;
  companyName?: string;
  companyTel?: string;
}

export interface RouteStation extends Station {
  stationSeq?: number;
  turnYn?: boolean;
}

export interface ApiResponse<T> {
  data: T;
  meta: { fetchedAt: string; cached: boolean };
}

export interface HealthInfo {
  keyConfigured: boolean;
  features: { stationApi: boolean; routeApi: boolean };
  dailyLimit: number;
  usageToday: Record<string, number>;
  endpoints: Record<string, string>;
}

export interface FavoriteStation {
  stationId: string;
  stationName: string;
  mobileNo?: string;
  regionName?: string;
  addedAt: number;
}
