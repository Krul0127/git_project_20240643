import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RouteTypeBadge } from '../components/RouteTypeBadge';
import { stationPath } from '../components/StationListItem';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { useFeatures, useRoute, useRouteStations } from '../queries';
import { FeatureNotice, ROUTE_API } from '../components/FeatureNotice';
import { routeTypeInfo } from '../routeTypes';
import { clockText } from '../format';
import type { RouteDetail, RouteStation } from '../types';

const COLLAPSED_COUNT = 20;

function InfoRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null; // API 가 주지 않은 정보는 표시 안 함
  return (
    <div className="flex gap-3 py-2">
      <dt className="w-20 shrink-0 text-sm text-slate-500">{label}</dt>
      <dd className="text-sm font-medium text-slate-800">{value}</dd>
    </div>
  );
}

function timeRange(first?: string, last?: string) {
  const a = clockText(first);
  const b = clockText(last);
  return a || b ? `${a ?? '-'} ~ ${b ?? '-'}` : undefined;
}

function RouteInfo({ route }: { route: RouteDetail }) {
  const type = routeTypeInfo(route.routeTypeCd, route.routeTypeName);
  const interval =
    route.peekAlloc !== undefined || route.nPeekAlloc !== undefined
      ? [route.peekAlloc, route.nPeekAlloc].filter((v) => v !== undefined).join(' ~ ') + '분'
      : undefined;
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className={`text-3xl font-extrabold ${type.text}`}>{route.routeName}</h1>
        <RouteTypeBadge code={route.routeTypeCd} name={route.routeTypeName} />
      </div>
      {(route.startStationName || route.endStationName) && (
        <p className="mt-2 text-lg font-semibold text-slate-700">
          {route.startStationName ?? '?'} <span className="text-slate-400">↔</span> {route.endStationName ?? '?'}
        </p>
      )}
      <dl className="mt-3 divide-y divide-slate-100">
        <InfoRow label="지역" value={route.regionName} />
        <InfoRow label="기점 운행" value={timeRange(route.upFirstTime, route.upLastTime)} />
        <InfoRow label="종점 운행" value={timeRange(route.downFirstTime, route.downLastTime)} />
        <InfoRow label="배차 간격" value={interval} />
        <InfoRow label="운수사" value={[route.companyName, route.companyTel].filter(Boolean).join(' · ') || undefined} />
      </dl>
    </section>
  );
}

function StationTimeline({ stations }: { stations: RouteStation[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? stations : stations.slice(0, COLLAPSED_COUNT);
  const turnIndex = stations.findIndex((s) => s.turnYn);

  return (
    <>
      <ol className="relative ml-3 border-l-2 border-blue-200">
        {visible.map((station, index) => {
          const isEdge = index === 0 || index === stations.length - 1;
          const isTurn = station.turnYn;
          const afterTurn = turnIndex >= 0 && index > turnIndex;
          return (
            <li key={`${station.stationSeq ?? index}-${station.stationId}`} className="relative pl-5">
              <span
                className={`absolute -left-[7px] top-4 h-3 w-3 rounded-full ring-2 ring-white ${isTurn || isEdge ? 'bg-blue-700' : afterTurn ? 'bg-slate-400' : 'bg-blue-300'}`}
                aria-hidden
              />
              <Link to={stationPath(station)} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2.5 hover:bg-blue-50">
                <span className="min-w-0">
                  <span className={`block truncate ${isTurn || isEdge ? 'font-bold' : 'font-medium'}`}>
                    {station.stationName}
                    {isTurn && <span className="ml-2 rounded bg-blue-700 px-1.5 py-0.5 text-xs font-semibold text-white">회차</span>}
                  </span>
                  {(station.mobileNo || station.regionName) && (
                    <span className="block truncate text-xs text-slate-500">{[station.mobileNo, station.regionName].filter(Boolean).join(' · ')}</span>
                  )}
                </span>
                <span className="shrink-0 text-xs text-blue-700">도착정보 →</span>
              </Link>
            </li>
          );
        })}
      </ol>
      {stations.length > COLLAPSED_COUNT && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 w-full rounded-xl bg-white py-3 text-sm font-semibold text-blue-700 ring-1 ring-slate-200 hover:bg-blue-50"
        >
          {expanded ? '접기' : `전체 ${stations.length}개 정류장 보기`}
        </button>
      )}
    </>
  );
}

export function RouteDetailPage() {
  const { routeId = '' } = useParams();
  const features = useFeatures();
  const route = useRoute(routeId, features.routeApi);
  const stations = useRouteStations(routeId, features.routeApi);

  if (features.loaded && !features.routeApi) {
    return <FeatureNotice {...ROUTE_API} features="노선 정보" />;
  }

  if (!/^\d{1,15}$/.test(routeId)) {
    return <EmptyState icon="🚌" title="올바르지 않은 노선 주소입니다"><Link to="/routes" className="text-blue-700 underline">노선 검색으로 이동</Link></EmptyState>;
  }

  return (
    <>
      {route.isPending && <LoadingState message="노선 정보를 불러오는 중입니다…" rows={1} />}
      {route.isError && <ErrorState error={route.error} onRetry={() => route.refetch()} retrying={route.isFetching} />}
      {route.isSuccess && <RouteInfo route={route.data.data} />}

      <section className="mt-8" aria-labelledby="stations-title">
        <h2 id="stations-title" className="mb-3 text-lg font-bold">
          경유 정류장 {stations.isSuccess && <span className="text-sm font-normal text-slate-500">({stations.data.data.length}개)</span>}
        </h2>
        {stations.isPending && <LoadingState message="경유 정류장을 불러오는 중입니다…" />}
        {stations.isError && <ErrorState error={stations.error} onRetry={() => stations.refetch()} retrying={stations.isFetching} />}
        {stations.isSuccess &&
          (stations.data.data.length === 0 ? (
            <EmptyState icon="🚏" title="경유 정류장 정보가 없습니다" />
          ) : (
            <StationTimeline stations={stations.data.data} />
          ))}
      </section>
    </>
  );
}
