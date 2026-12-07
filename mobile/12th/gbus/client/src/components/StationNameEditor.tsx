// 정류장 이름 직접 붙이기 (도착정보 API 는 조회한 정류장의 이름을 주지 않음)
// 입력한 이름은 즐겨찾기에 함께 저장됨
import { useState, type FormEvent } from 'react';
import { useFavorites } from '../hooks/useFavorites';

export function StationNameEditor({ stationId, currentName, onClose }: { stationId: string; currentName?: string; onClose: () => void }) {
  const { isFavorite, add, rename } = useFavorites();
  const [name, setName] = useState(currentName ?? '');

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (isFavorite(stationId)) rename(stationId, trimmed);
    else add({ stationId, stationName: trimmed.slice(0, 40) });
    onClose();
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 flex gap-2">
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={40}
        autoFocus
        placeholder="예: 우리집 앞, 회사 앞"
        aria-label="정류장 이름"
        className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
      />
      <button type="submit" disabled={!name.trim()} className="shrink-0 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
        저장
      </button>
      <button type="button" onClick={onClose} className="shrink-0 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
        취소
      </button>
    </form>
  );
}
