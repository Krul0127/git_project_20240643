import { Link, useSearchParams } from 'react-router-dom';
import { SearchBox } from '../components/SearchBox';
import { StationListItem } from '../components/StationListItem';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { useFeatures, useStationSearch } from '../queries';
import { FeatureNotice, STATION_API } from '../components/FeatureNotice';

export function StationSearchPage() {
  const [params] = useSearchParams();
  const features = useFeatures();
  const keyword = (params.get('q') ?? '').trim();
  const search = useStationSearch(keyword, features.stationApi);
  const isIdLike = /^\d{6,15}$/.test(keyword);

  if (features.loaded && !features.stationApi) {
    return (
      <>
        <h1 className="mb-4 text-2xl font-bold">정류장 조회</h1>
        <SearchBox mode="station" autoFocus />
        <div className="mt-6 space-y-4">
          <div className="rounded-xl bg-white p-5 text-sm text-slate-600 ring-1 ring-slate-200">
            <p className="font-semibold text-slate-800">정류장 ID 로 실시간 도착정보를 조회합니다</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>정류장 ID 는 경기도 버스 API 에서 쓰는 숫자 번호입니다. (예: 200000078)</li>
              <li>정류장 표지판에 있는 5자리 정류장 번호와는 다릅니다.</li>
              <li>자주 가는 정류장은 ☆ 즐겨찾기에 이름을 붙여 저장해 두면 다음부터 바로 볼 수 있습니다.</li>
            </ul>
          </div>
          <FeatureNotice {...STATION_API} features="정류장 이름 검색과 자동완성" />
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">정류장 검색</h1>
      <SearchBox mode="station" initialValue={keyword} autoFocus={!keyword} />

      <div className="mt-6">
        {!keyword && (
          <EmptyState icon="🚏" title="정류장을 검색해 보세요">
            정류장 이름(예: 수원역), 정류장 표지판의 5자리 번호, 또는 정류장 ID 로 검색할 수 있습니다.
          </EmptyState>
        )}

        {keyword && isIdLike && (
          <Link to={`/stations/${keyword}`} className="mb-4 block rounded-xl bg-blue-50 px-4 py-3 font-medium text-blue-800 ring-1 ring-blue-200 hover:bg-blue-100">
            정류장 ID {keyword} 의 도착정보 바로 보기 →
          </Link>
        )}

        {keyword && search.isPending && <LoadingState message={`'${keyword}' 검색 중입니다…`} />}
        {keyword && search.isError && <ErrorState error={search.error} onRetry={() => search.refetch()} retrying={search.isFetching} />}
        {keyword && search.isSuccess && (
          search.data.data.length === 0 ? (
            <EmptyState title={`'${keyword}' 검색 결과가 없습니다`}>정류장 이름을 줄이거나 다른 이름으로 검색해 보세요.</EmptyState>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-500">
                <strong className="text-slate-800">{search.data.data.length}</strong>개의 정류장
              </p>
              <ul className="grid gap-2 md:grid-cols-2">
                {search.data.data.map((station) => (
                  <StationListItem key={station.stationId} station={station} />
                ))}
              </ul>
            </>
          )
        )}
      </div>
    </>
  );
}
