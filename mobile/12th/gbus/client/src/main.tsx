import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// HashRouter: 주소가 /#/stations/... 형태 → Live Server 등 어떤 정적 서버에서 새로고침해도 동작
import { HashRouter, Link, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { isPermanentError } from './api';
import { Layout } from './components/Layout';
import { EmptyState } from './components/States';
import { HomePage } from './pages/HomePage';
import { StationSearchPage } from './pages/StationSearchPage';
import { StationDetailPage } from './pages/StationDetailPage';
import { RouteSearchPage } from './pages/RouteSearchPage';
import { RouteDetailPage } from './pages/RouteDetailPage';
import { FavoritesPage } from './pages/FavoritesPage';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 입력 오류·키 문제·한도 초과는 재시도하지 않음 (API 호출 낭비 방지), 일시적 오류만 1번 재시도
      retry: (failureCount, error) => !isPermanentError(error) && failureCount < 1,
      refetchOnWindowFocus: false,
    },
  },
});

function NotFound() {
  return (
    <EmptyState icon="🧭" title="페이지를 찾을 수 없습니다">
      <Link to="/" className="text-blue-700 underline">홈으로 이동</Link>
    </EmptyState>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="stations" element={<StationSearchPage />} />
            <Route path="stations/:stationId" element={<StationDetailPage />} />
            <Route path="routes" element={<RouteSearchPage />} />
            <Route path="routes/:routeId" element={<RouteDetailPage />} />
            <Route path="favorites" element={<FavoritesPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </QueryClientProvider>
  </StrictMode>,
);
