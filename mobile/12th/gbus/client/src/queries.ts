// React Query 훅 모음 - 같은 키의 요청은 자동으로 합쳐져 중복 요청이 생기지 않음
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export const ARRIVAL_REFRESH_MS = 30_000;

export function useHealth() {
  return useQuery({ queryKey: ['health'], queryFn: ({ signal }) => api.health(signal), staleTime: 60_000, retry: 0 });
}

/** 서버에서 켜 둔 API 기능 (활용신청한 API 만 true). 서버 응답 전에는 모두 false */
export function useFeatures() {
  const health = useHealth();
  return {
    stationApi: health.data?.features.stationApi ?? false,
    routeApi: health.data?.features.routeApi ?? false,
    loaded: health.isSuccess,
  };
}

export function useStationSearch(keyword: string, enabled = true) {
  return useQuery({
    queryKey: ['stations', 'search', keyword],
    queryFn: ({ signal }) => api.searchStations(keyword, signal),
    enabled: enabled && keyword.length > 0,
    staleTime: 10 * 60_000,
  });
}

export function useRouteSearch(keyword: string, enabled = true) {
  return useQuery({
    queryKey: ['routes', 'search', keyword],
    queryFn: ({ signal }) => api.searchRoutes(keyword, signal),
    enabled: enabled && keyword.length > 0,
    staleTime: 10 * 60_000,
  });
}

export function useArrivals(stationId: string) {
  return useQuery({
    queryKey: ['arrivals', stationId],
    queryFn: ({ signal }) => api.arrivals(stationId, signal),
    staleTime: 10_000,
    refetchInterval: ARRIVAL_REFRESH_MS, // 30초 자동 새로고침
    refetchIntervalInBackground: false, // 다른 탭/앱으로 가 있으면 멈춤 (불필요한 요청 방지)
    refetchOnWindowFocus: true,
  });
}

export function useRoute(routeId: string, enabled = true) {
  return useQuery({ queryKey: ['route', routeId], queryFn: ({ signal }) => api.route(routeId, signal), enabled, staleTime: 60 * 60_000 });
}

export function useRouteStations(routeId: string, enabled = true) {
  return useQuery({
    queryKey: ['route', routeId, 'stations'],
    queryFn: ({ signal }) => api.routeStations(routeId, signal),
    enabled,
    staleTime: 60 * 60_000,
  });
}
