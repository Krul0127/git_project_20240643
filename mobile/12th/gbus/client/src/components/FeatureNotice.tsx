// 활용신청하지 않은 API 기능 안내 (미완성 기능을 완성된 것처럼 보이지 않게)
export function FeatureNotice({ apiName, features, envName }: { apiName: string; features: string; envName: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-100 p-5 text-sm text-slate-600">
      <p className="font-semibold text-slate-800">🔒 {features}은(는) 현재 사용할 수 없습니다</p>
      <p className="mt-1">
        공공데이터포털에서 <strong>{apiName}</strong> API 를 활용신청한 뒤, <code className="font-mono">server/.env</code> 의{' '}
        <code className="font-mono">{envName}=true</code> 로 바꾸면 사용할 수 있습니다.
      </p>
    </div>
  );
}

export const STATION_API = { apiName: '경기도_정류소 조회', envName: 'GBIS_ENABLE_STATION_API' };
export const ROUTE_API = { apiName: '경기도_버스노선 조회', envName: 'GBIS_ENABLE_ROUTE_API' };
