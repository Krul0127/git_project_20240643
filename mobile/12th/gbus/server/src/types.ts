// 서버 → 클라이언트로 보내는 데이터 형식
// (client/src/types.ts 와 같은 내용을 유지해야 함)
// 값이 undefined 인 필드 = API 가 제공하지 않은 정보 → 화면에 표시하지 않음

export interface Station {
  stationId: string;
  stationName: string;
  mobileNo?: string; // 정류소 번호 (표지판의 5자리 번호)
  regionName?: string;
  districtCd?: string;
  centerYn?: boolean; // 중앙차로 정류소 여부
  distance?: number; // 주변 검색 시 거리(m)
  x?: number; // 경도
  y?: number; // 위도
}

export interface BusInfo {
  order: 1 | 2; // 첫 번째 / 두 번째 버스
  predictTimeMin?: number;
  predictTimeSec?: number;
  locationNo?: number; // 남은 정류장 수
  remainSeatCnt?: number;
  plateNo?: string;
  lowPlate?: boolean;
  crowded?: number; // 1 여유 ~ 4 매우혼잡
  currentStationName?: string;
}

export interface Arrival {
  routeId: string;
  routeName?: string;
  routeTypeCd?: string;
  routeDestName?: string; // 방향(종점)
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
  peekAlloc?: number; // 평일 최소 배차(분)
  nPeekAlloc?: number; // 평일 최대 배차(분)
  companyName?: string;
  companyTel?: string;
}

export interface RouteStation extends Station {
  stationSeq?: number;
  turnYn?: boolean; // 회차 정류소 여부
}

export interface ApiResponse<T> {
  data: T;
  meta: { fetchedAt: string; cached: boolean };
}
