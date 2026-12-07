import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { SearchBox, type SearchMode } from '../components/SearchBox';
import { StationListItem, stationPath } from '../components/StationListItem';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { useFavorites } from '../hooks/useFavorites';
import { useFeatures } from '../queries';

type GeoState = { status: 'idle' } | { status: 'locating' } | { status: 'error'; message: string } | { status: 'ready'; lat: number; lng: number };

const GEO_ERRORS: Record<number, string> = {
  1: '위치 권한이 거부되었습니다. 브라우저 설정에서 위치 접근을 허용해 주세요.',
  2: '현재 위치를 확인할 수 없습니다.',
  3: '위치 확인 시간이 초과되었습니다.',
};

function NearbyStations() {
  const [geo, setGeo] = useState<GeoState>({ status: 'idle' });
  const ready = geo.status === 'ready';
  const nearby = useQuery({
    queryKey: ['stations', 'around', ready ? geo.lat.toFixed(4) : '', ready ? geo.lng.toFixed(4) : ''],
    queryFn: ({ signal }) => (ready ? api.stationsAround(geo.lat, geo.lng, signal) : Promise.reject()),
    enabled: ready,
    staleTime: 60_000,
  });

  function locate() {
    if (!navigator.geolocation) return setGeo({ status: 'error', message: '이 브라우저는 위치 확인을 지원하지 않습니다.' });
    setGeo({ status: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ status: 'ready', lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => setGeo({ status: 'error', message: GEO_ERRORS[err.code] ?? '위치를 확인하지 못했습니다.' }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }

  return (
    <section aria-labelledby="nearby-title" className="mt-10">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="nearby-title" className="text-lg font-bold">내 주변 정류장</h2>
        <button
          type="button"
          onClick={locate}
          disabled={geo.status === 'locating' || nearby.isFetching}
          className="rounded-lg px-3 py-1.5 text-sm font-semibold text-blue-700 ring-1 ring-blue-300 hover:bg-blue-50 disabled:opacity-50"
        >
          📍 {geo.status === 'idle' ? '내 위치로 찾기' : '다시 찾기'}
        </button>
      </div>
      {geo.status === 'idle' && <p className="text-sm text-slate-500">버튼을 누르면 현재 위치 주변의 정류장을 보여줍니다. 위치 정보는 서버에 저장되지 않습니다.</p>}
      {geo.status === 'locating' && <LoadingState message="현재 위치를 확인하는 중입니다…" rows={1} />}
      {geo.status === 'error' && <ErrorState error={new Error(geo.message)} />}
      {ready && nearby.isPending && <LoadingState message="주변 정류장을 찾는 중입니다…" rows={2} />}
      {ready && nearby.isError && <ErrorState error={nearby.error} onRetry={() => nearby.refetch()} retrying={nearby.isFetching} />}
      {ready && nearby.isSuccess && nearby.data.data.length === 0 && <EmptyState icon="📍" title="주변에 정류장이 없습니다">정류장 이름으로 검색해 보세요.</EmptyState>}
      {ready && nearby.isSuccess && nearby.data.data.length > 0 && (
        <ul className="grid gap-2 md:grid-cols-2">
          {nearby.data.data.slice(0, 10).map((station) => (
            <StationListItem key={station.stationId} station={station} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function HomePage() {
  const [selectedMode, setMode] = useState<SearchMode>('station');
  const { favorites } = useFavorites();
  const features = useFeatures();
  const mode: SearchMode = features.routeApi ? selectedMode : 'station'; // 노선 API 가 없으면 정류장 조회만

  return (
    <>
      <section className="rounded-3xl bg-gradient-to-br from-blue-700 to-blue-900 px-5 py-8 text-white shadow-lg sm:px-10 sm:py-12">
        <h1 className="text-2xl font-bold sm:text-3xl">경기도 버스, 언제 올까요?</h1>
        <p className="mt-2 text-blue-100">
          {features.stationApi
            ? '정류장이나 버스 번호를 검색하면 실시간 도착 정보를 알려드립니다.'
            : '정류장 ID 를 입력하면 실시간 도착 정보를 알려드립니다.'}
        </p>

        <div role="tablist" aria-label="검색 종류" className={`mt-6 rounded-xl bg-blue-950/40 p-1 ${features.routeApi ? 'inline-flex' : 'hidden'}`}>
          {([['station', '정류장 검색'], ['route', '버스 번호 검색']] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${mode === value ? 'bg-white text-blue-800' : 'text-blue-100 hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-3 text-slate-900">
          <SearchBox key={mode} mode={mode} large autoFocus />
        </div>
      </section>

      <section aria-labelledby="fav-title" className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="fav-title" className="text-lg font-bold">⭐ 즐겨찾는 정류장</h2>
          {favorites.length > 0 && <Link to="/favorites" className="text-sm font-medium text-blue-700 hover:underline">전체 보기 / 편집</Link>}
        </div>
        {favorites.length === 0 ? (
          <EmptyState icon="☆" title="즐겨찾는 정류장이 없습니다">정류장 화면에서 ☆ 버튼을 누르면 여기에서 바로 도착정보를 볼 수 있습니다.</EmptyState>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {favorites.slice(0, 6).map((fav) => (
              <li key={fav.stationId}>
                <Link to={stationPath(fav)} className="block rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200 hover:ring-blue-400">
                  <p className="truncate font-semibold">{fav.stationName}</p>
                  <p className="mt-0.5 text-sm text-slate-500">{fav.mobileNo ? `정류장번호 ${fav.mobileNo}` : `ID ${fav.stationId}`} · 도착정보 보기 →</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {features.stationApi && <NearbyStations />}
    </>
  );
}
