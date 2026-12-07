// 즐겨찾기 - 브라우저 LocalStorage 에 저장 (회원가입 없음)
// 여러 컴포넌트/탭에서 같은 목록을 보도록 useSyncExternalStore 사용
import { useCallback, useSyncExternalStore } from 'react';
import type { FavoriteStation } from '../types';

const STORAGE_KEY = 'gbus:favorites';
const listeners = new Set<() => void>();
let snapshot: FavoriteStation[] = read();

function read(): FavoriteStation[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FavoriteStation =>
        typeof item?.stationId === 'string' && /^\d+$/.test(item.stationId) && typeof item?.stationName === 'string',
    );
  } catch {
    return [];
  }
}

function write(next: FavoriteStation[]) {
  snapshot = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* 저장소를 쓸 수 없는 환경(사생활 보호 모드 등): 이번 방문 동안만 유지 */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      snapshot = read();
      listener();
    }
  };
  window.addEventListener('storage', onStorage); // 다른 탭에서 바꾼 것도 반영
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useFavorites() {
  const favorites = useSyncExternalStore(subscribe, () => snapshot);

  const isFavorite = useCallback((stationId: string) => favorites.some((f) => f.stationId === stationId), [favorites]);

  const add = useCallback((station: Omit<FavoriteStation, 'addedAt'>) => {
    if (snapshot.some((f) => f.stationId === station.stationId)) return;
    write([{ ...station, addedAt: Date.now() }, ...snapshot]);
  }, []);

  const remove = useCallback((stationId: string) => {
    write(snapshot.filter((f) => f.stationId !== stationId));
  }, []);

  /** 즐겨찾기 이름 바꾸기 (도착정보 API 는 정류장 이름을 주지 않으므로 사용자가 직접 붙임) */
  const rename = useCallback((stationId: string, stationName: string) => {
    const name = stationName.trim().slice(0, 40);
    if (!name) return;
    write(snapshot.map((f) => (f.stationId === stationId ? { ...f, stationName: name } : f)));
  }, []);

  return { favorites, isFavorite, add, remove, rename };
}
