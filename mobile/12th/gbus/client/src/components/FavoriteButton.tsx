import { useFavorites } from '../hooks/useFavorites';
import type { FavoriteStation } from '../types';

export function FavoriteButton({ station, compact }: { station: Omit<FavoriteStation, 'addedAt'>; compact?: boolean }) {
  const { isFavorite, add, remove } = useFavorites();
  const on = isFavorite(station.stationId);
  const label = on ? '즐겨찾기 해제' : '즐겨찾기 추가';
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (on) remove(station.stationId);
        else add(station);
      }}
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg font-semibold transition ${
        compact ? 'p-2 text-xl' : 'px-3 py-2 text-sm ring-1'
      } ${on ? 'text-amber-500 ring-amber-300 bg-amber-50' : 'text-slate-400 ring-slate-300 hover:text-amber-500'}`}
    >
      <span aria-hidden>{on ? '★' : '☆'}</span>
      {!compact && <span className={on ? 'text-amber-700' : 'text-slate-600'}>{on ? '즐겨찾기됨' : '즐겨찾기'}</span>}
    </button>
  );
}
