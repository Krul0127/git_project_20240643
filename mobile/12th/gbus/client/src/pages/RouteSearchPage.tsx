import { Link, useSearchParams } from 'react-router-dom';
import { RouteTypeBadge } from '../components/RouteTypeBadge';
import { SearchBox } from '../components/SearchBox';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { useFeatures, useRouteSearch } from '../queries';
import { routeTypeInfo } from '../routeTypes';
import { FeatureNotice, ROUTE_API } from '../components/FeatureNotice';

export function RouteSearchPage() {
  const [params] = useSearchParams();
  const features = useFeatures();
  const keyword = (params.get('q') ?? '').trim();
  const search = useRouteSearch(keyword, features.routeApi);

  if (features.loaded && !features.routeApi) {
    return (
      <>
        <h1 className="mb-4 text-2xl font-bold">노선 검색</h1>
        <FeatureNotice {...ROUTE_API} features="노선 검색과 노선 정보" />
      </>
    );
  }

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">노선 검색</h1>
      <SearchBox mode="route" initialValue={keyword} autoFocus={!keyword} />

      <div className="mt-6">
        {!keyword && <EmptyState icon="🚌" title="버스 번호를 검색해 보세요">노선의 기점·종점, 버스 종류, 경유 정류장을 확인할 수 있습니다.</EmptyState>}
        {keyword && search.isPending && <LoadingState message={`'${keyword}' 노선을 찾는 중입니다…`} />}
        {keyword && search.isError && <ErrorState error={search.error} onRetry={() => search.refetch()} retrying={search.isFetching} />}
        {keyword && search.isSuccess && (
          search.data.data.length === 0 ? (
            <EmptyState title={`'${keyword}' 노선이 없습니다`}>버스 번호를 다시 확인해 주세요.</EmptyState>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-500"><strong className="text-slate-800">{search.data.data.length}</strong>개의 노선</p>
              <ul className="grid gap-2 md:grid-cols-2">
                {search.data.data.map((route) => (
                  <li key={route.routeId}>
                    <Link to={`/routes/${route.routeId}`} className="block rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200 hover:ring-blue-400">
                      <div className="flex items-center gap-2">
                        <span className={`text-lg font-bold ${routeTypeInfo(route.routeTypeCd).text}`}>{route.routeName}</span>
                        <RouteTypeBadge code={route.routeTypeCd} name={route.routeTypeName} />
                      </div>
                      <p className="mt-0.5 truncate text-sm text-slate-500">
                        {[route.regionName, route.startStationName && route.endStationName && `${route.startStationName} ↔ ${route.endStationName}`].filter(Boolean).join(' · ') || `노선 ID ${route.routeId}`}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )
        )}
      </div>
    </>
  );
}
