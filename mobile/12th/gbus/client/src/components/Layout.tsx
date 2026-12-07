import { Link, NavLink, Outlet } from 'react-router-dom';
import { useFeatures, useHealth } from '../queries';

const ALL_NAV = [
  { to: '/', label: '홈', end: true },
  { to: '/stations', label: '정류장' },
  { to: '/routes', label: '노선', needsRouteApi: true },
  { to: '/favorites', label: '즐겨찾기' },
];

/** API 연동 상태 표시 (키가 없으면 실제 데이터 조회 불가를 명확히 알림) */
function ApiStatusBanner() {
  const health = useHealth();
  if (health.isError) {
    return (
      <div className="bg-red-600 px-4 py-2 text-center text-sm text-white">
        API 서버에 연결할 수 없습니다. 터미널에서 <code className="font-mono">mobile/12th/gbus</code> 폴더로 이동해 <code className="font-mono">npm run live</code> 를 실행해 주세요.
      </div>
    );
  }
  if (health.data && !health.data.keyConfigured) {
    return (
      <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
        API 미연동 상태입니다 — 서버의 <code className="font-mono">server/.env</code> 에 <code className="font-mono">GBIS_SERVICE_KEY</code> 를 설정해야 실제 버스 정보를 조회할 수 있습니다.
      </div>
    );
  }
  return null;
}

export function Layout() {
  const { routeApi } = useFeatures();
  const NAV = ALL_NAV.filter((item) => !item.needsRouteApi || routeApi); // 노선 API 가 없으면 메뉴 숨김
  return (
    <div className="flex min-h-dvh flex-col">
      <ApiStatusBanner />
      <header className="sticky top-0 z-30 border-b border-blue-800 bg-blue-700 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold">
            <img src={`${import.meta.env.BASE_URL}bus.svg`} alt="" className="h-7 w-7 rounded-md ring-2 ring-white/30" />
            경기 버스 도착정보
          </Link>
          <nav aria-label="주요 메뉴" className="hidden gap-1 sm:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-white text-blue-800' : 'text-blue-50 hover:bg-blue-600'}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:pb-10">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 py-5 pb-24 text-center text-xs text-slate-500 sm:pb-5">
        자료 출처: 경기도 버스정보시스템(GBIS) · 공공데이터포털 · 도착 정보는 교통 상황에 따라 실제와 다를 수 있습니다.
      </footer>

      {/* 모바일 하단 메뉴 */}
      <nav aria-label="하단 메뉴" className="fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-slate-200 bg-white sm:hidden">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `py-3 text-center text-sm font-medium ${isActive ? 'text-blue-700' : 'text-slate-500'}`}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
