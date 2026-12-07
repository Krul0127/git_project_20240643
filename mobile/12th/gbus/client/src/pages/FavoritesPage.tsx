import { useState } from 'react';
import { Link } from 'react-router-dom';
import { stationPath } from '../components/StationListItem';
import { StationNameEditor } from '../components/StationNameEditor';
import { EmptyState } from '../components/States';
import { useFavorites } from '../hooks/useFavorites';

export function FavoritesPage() {
  const { favorites, remove } = useFavorites();
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <>
      <h1 className="text-2xl font-bold">즐겨찾기</h1>
      <p className="mt-1 text-sm text-slate-500">이 브라우저에만 저장됩니다. (로그인 없음)</p>

      <div className="mt-6">
        {favorites.length === 0 ? (
          <EmptyState icon="☆" title="즐겨찾는 정류장이 없습니다">
            <Link to="/stations" className="text-blue-700 underline">정류장을 조회</Link>한 뒤 ☆ 버튼을 눌러 추가해 보세요.
          </EmptyState>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {favorites.map((fav) =>
              editingId === fav.stationId ? (
                <li key={fav.stationId} className="rounded-xl bg-white px-3 pb-3 pt-1 ring-1 ring-blue-400">
                  <StationNameEditor stationId={fav.stationId} currentName={fav.stationName} onClose={() => setEditingId(null)} />
                </li>
              ) : (
              <li key={fav.stationId} className="flex items-center gap-2 rounded-xl bg-white p-1 ring-1 ring-slate-200 hover:ring-blue-400">
                <Link to={stationPath(fav)} className="min-w-0 flex-1 rounded-lg px-3 py-2.5">
                  <p className="truncate font-semibold">{fav.stationName}</p>
                  <p className="mt-0.5 truncate text-sm text-slate-500">
                    {[fav.mobileNo && `정류장번호 ${fav.mobileNo}`, fav.regionName, `ID ${fav.stationId}`].filter(Boolean).join(' · ')}
                  </p>
                </Link>
                <Link to={stationPath(fav)} className="shrink-0 rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800">
                  도착정보
                </Link>
                <button
                  type="button"
                  onClick={() => setEditingId(fav.stationId)}
                  className="shrink-0 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
                  aria-label={`${fav.stationName} 이름 바꾸기`}
                >
                  이름
                </button>
                <button
                  type="button"
                  onClick={() => remove(fav.stationId)}
                  className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                  aria-label={`${fav.stationName} 즐겨찾기 삭제`}
                >
                  삭제
                </button>
              </li>
              ),
            )}
          </ul>
        )}
      </div>
    </>
  );
}
