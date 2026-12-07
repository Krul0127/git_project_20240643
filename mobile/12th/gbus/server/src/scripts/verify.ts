// =====================================================================
// 실제 API 응답 확인 스크립트:  npm run verify
// 인증키로 각 API 를 1번씩 호출해서 실제 응답 필드 이름을 출력하고,
// 앱이 사용하는 필드가 실제로 오는지 비교합니다. (총 6회 호출)
// =====================================================================
import { callGbis } from '../gbisClient.js';
import { config, type EndpointName } from '../config.js';

/** 앱이 화면에 쓰는 필드 (normalize.ts 기준) */
const EXPECTED: Record<EndpointName, string[]> = {
  stationSearch: ['stationId', 'stationName', 'mobileNo', 'regionName', 'x', 'y'],
  stationAround: ['stationId', 'stationName', 'mobileNo', 'distance', 'x', 'y'],
  arrivals: ['routeId', 'routeName', 'routeTypeCd', 'routeDestName', 'predictTime1', 'predictTime2', 'locationNo1', 'locationNo2', 'remainSeatCnt1', 'lowPlate1', 'plateNo1'],
  routeSearch: ['routeId', 'routeName', 'routeTypeCd', 'routeTypeName', 'regionName'],
  routeInfo: ['routeId', 'routeName', 'routeTypeCd', 'startStationName', 'endStationName', 'upFirstTime', 'upLastTime', 'peekAlloc', 'nPeekAlloc', 'companyName'],
  routeStations: ['stationId', 'stationName', 'stationSeq', 'turnYn'], // 실제 응답에 mobileNo 없음 (화면에서 생략)
};

async function check(name: EndpointName, params: Record<string, string>) {
  console.log(`\n━━ ${name} ${JSON.stringify(params)}`);
  try {
    const { items } = await callGbis(name, params);
    console.log(`  결과 ${items.length}건`);
    if (!items.length) return items;
    const keys = Object.keys(items[0]);
    console.log(`  실제 필드: ${keys.join(', ')}`);
    const missing = EXPECTED[name].filter((key) => !keys.includes(key));
    console.log(missing.length ? `  ⚠ 응답에 없는 필드: ${missing.join(', ')}` : '  ✔ 앱이 쓰는 필드 모두 있음');
    console.log('  첫 항목:', JSON.stringify(items[0]));
    return items;
  } catch (error) {
    console.log(`  ✖ 오류: ${(error as Error).message}`);
    return [];
  }
}

// 사용법: npm run verify -- [정류장ID 또는 검색어] [노선 검색어]
const keyword = process.argv[2] ?? (config.features.stationApi ? '수원역' : '200000078');
const routeKeyword = process.argv[3] ?? '7770';

if (config.features.stationApi) {
  const stations = await check('stationSearch', { keyword });
  const first = stations[0] as { stationId?: string; x?: string; y?: string } | undefined;
  if (first?.stationId) await check('arrivals', { stationId: String(first.stationId) });
  if (first?.x && first?.y) await check('stationAround', { x: String(first.x), y: String(first.y) });
} else {
  console.log('\n(정류소 조회 API 꺼짐 → 정류장 ID 로 도착정보만 확인)');
  await check('arrivals', { stationId: keyword });
}

if (config.features.routeApi) {
  const routes = await check('routeSearch', { keyword: routeKeyword });
  const route = routes[0] as { routeId?: string } | undefined;
  if (route?.routeId) {
    await check('routeInfo', { routeId: String(route.routeId) });
    await check('routeStations', { routeId: String(route.routeId) });
  }
} else {
  console.log('\n(버스노선 조회 API 꺼짐 → 건너뜀)');
}
