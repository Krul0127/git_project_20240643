import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrivalCard } from '../components/ArrivalCard';
import { FavoriteButton } from '../components/FavoriteButton';
import { StationNameEditor } from '../components/StationNameEditor';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { useFavorites } from '../hooks/useFavorites';
import { ARRIVAL_REFRESH_MS, useArrivals, useFeatures } from '../queries';
import { timeText } from '../format';

export function StationDetailPage() {
  const { stationId = '' } = useParams();
  const [params] = useSearchParams();
  const { favorites } = useFavorites();
  const features = useFeatures();
  const [editingName, setEditingName] = useState(false);
  const saved = favorites.find((f) => f.stationId === stationId);

  // 도착정보 API 는 정류장 이름을 주지 않음 → 즐겨찾기에 붙인 이름 또는 검색 결과에서 받은 이름 사용
  const stationName = saved?.stationName ?? params.get('name') ?? undefined;
  const mobileNo = saved?.mobileNo ?? params.get('no') ?? undefined;
  const regionName = saved?.regionName ?? params.get('region') ?? undefined;

  const arrivals = useArrivals(stationId);
  const validId = /^\d{1,15}$/.test(stationId);

  if (!validId) {
    return <EmptyState icon="🚏" title="올바르지 않은 정류장 주소입니다"><Link to="/stations" className="text-blue-700 underline">정류장 조회로 이동</Link></EmptyState>;
  }

  return (
    <>
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-blue-700">정류장</p>
            <h1 className="mt-0.5 text-2xl font-bold">{stationName ?? `정류장 ID ${stationId}`}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {[mobileNo && `정류장번호 ${mobileNo}`, regionName, stationName && `ID ${stationId}`].filter(Boolean).join(' · ')}
            </p>
            {!editingName && (
              <button type="button" onClick={() => setEditingName(true)} className="mt-2 text-sm font-medium text-blue-700 hover:underline">
                ✏️ {stationName ? '이름 바꾸기' : '이 정류장에 이름 붙이기'}
              </button>
            )}
          </div>
          <FavoriteButton station={{ stationId, stationName: stationName ?? `정류장 ${stationId}`, mobileNo, regionName }} />
        </div>
        {editingName && <StationNameEditor stationId={stationId} currentName={stationName} onClose={() => setEditingName(false)} />}
      </section>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">실시간 도착정보</h2>
        <div className="flex items-center gap-3">
          <p className="text-sm text-slate-500" aria-live="polite">
            {arrivals.data ? <>마지막 갱신 <strong className="tabular-nums text-slate-700">{timeText(arrivals.data.meta.fetchedAt)}</strong></> : '　'}
            <span className="ml-1 hidden sm:inline">· {ARRIVAL_REFRESH_MS / 1000}초마다 자동 갱신</span>
          </p>
          <button
            type="button"
            onClick={() => arrivals.refetch()}
            disabled={arrivals.isFetching}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            <span className={arrivals.isFetching ? 'animate-spin' : ''} aria-hidden>↻</span>
            {arrivals.isFetching ? '갱신 중' : '새로고침'}
          </button>
        </div>
      </div>

      <div className="mt-4">
        {arrivals.isPending && <LoadingState message="도착 정보를 불러오는 중입니다…" />}
        {arrivals.isError && !arrivals.data && <ErrorState error={arrivals.error} onRetry={() => arrivals.refetch()} retrying={arrivals.isFetching} />}
        {arrivals.isError && arrivals.data && (
          <p role="alert" className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            최신 정보로 갱신하지 못해 이전 정보를 표시하고 있습니다. ({timeText(arrivals.data.meta.fetchedAt)} 기준)
          </p>
        )}
        {arrivals.data && (
          arrivals.data.data.length === 0 ? (
            <EmptyState icon="🚌" title="도착 예정인 버스가 없습니다">
              운행 시간이 아니거나 버스가 아직 출발하지 않았을 수 있습니다. 정류장 ID 가 맞는지도 확인해 주세요.
            </EmptyState>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {arrivals.data.data.map((arrival) => (
                <ArrivalCard key={`${arrival.routeId}-${arrival.staOrder ?? ''}`} arrival={arrival} linkToRoute={features.routeApi} />
              ))}
            </ul>
          )
        )}
      </div>
    </>
  );
}
