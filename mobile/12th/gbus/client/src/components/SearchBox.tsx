// 검색창 + 자동완성 (정류장 / 버스 번호)
import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDebounce } from '../hooks/useDebounce';
import { useFeatures, useRouteSearch, useStationSearch } from '../queries';
import { RouteTypeBadge } from './RouteTypeBadge';
import { stationPath } from './StationListItem';

export type SearchMode = 'station' | 'route';

interface Suggestion {
  key: string;
  to: string;
  title: string;
  sub?: string;
  badge?: { code?: string; name?: string };
}

const MIN_AUTOCOMPLETE_LENGTH = 2;
const MAX_SUGGESTIONS = 8;

export function SearchBox({ mode, initialValue = '', autoFocus, large }: { mode: SearchMode; initialValue?: string; autoFocus?: boolean; large?: boolean }) {
  const navigate = useNavigate();
  const listId = useId();
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [hint, setHint] = useState('');
  const features = useFeatures();
  // 정류소 조회 API 가 없으면 정류장 ID(숫자)로만 조회 가능
  const idOnly = mode === 'station' && !features.stationApi;
  const apiAvailable = mode === 'station' ? features.stationApi : features.routeApi;

  useEffect(() => setValue(initialValue), [initialValue]);

  const keyword = useDebounce(value.trim(), 300);
  const autocompleteOn = apiAvailable && open && keyword.length >= MIN_AUTOCOMPLETE_LENGTH;
  const stationQuery = useStationSearch(keyword, autocompleteOn && mode === 'station');
  const routeQuery = useRouteSearch(keyword, autocompleteOn && mode === 'route');
  const query = mode === 'station' ? stationQuery : routeQuery;

  const suggestions: Suggestion[] = [];
  if (mode === 'station' && /^\d{6,15}$/.test(value.trim())) {
    // 정류장 ID(숫자)로 바로 도착정보 조회
    suggestions.push({ key: 'id', to: `/stations/${value.trim()}`, title: `정류장 ID ${value.trim()} 도착정보 바로 보기` });
  }
  if (autocompleteOn && mode === 'station') {
    for (const s of stationQuery.data?.data.slice(0, MAX_SUGGESTIONS) ?? []) {
      suggestions.push({ key: s.stationId, to: stationPath(s), title: s.stationName, sub: [s.mobileNo, s.regionName].filter(Boolean).join(' · ') });
    }
  }
  if (autocompleteOn && mode === 'route') {
    for (const r of routeQuery.data?.data.slice(0, MAX_SUGGESTIONS) ?? []) {
      suggestions.push({
        key: r.routeId,
        to: `/routes/${r.routeId}`,
        title: r.routeName,
        sub: [r.regionName, r.startStationName && r.endStationName && `${r.startStationName} ↔ ${r.endStationName}`].filter(Boolean).join(' · '),
        badge: { code: r.routeTypeCd, name: r.routeTypeName },
      });
    }
  }

  const showPanel = open && value.trim().length > 0 && (suggestions.length > 0 || autocompleteOn);

  function go(to: string) {
    setOpen(false);
    setActive(-1);
    navigate(to);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = value.trim();
    if (!text) return;
    if (active >= 0 && suggestions[active]) return go(suggestions[active].to);
    if (idOnly) {
      if (/^\d{1,15}$/.test(text)) return go(`/stations/${text}`);
      setHint('정류장 이름 검색은 아직 사용할 수 없습니다. 숫자로 된 정류장 ID 를 입력해 주세요.');
      return;
    }
    go(`${mode === 'station' ? '/stations' : '/routes'}?q=${encodeURIComponent(text)}`);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, -1));
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  }

  const placeholder = idOnly
    ? '정류장 ID 숫자 입력 (예: 200000078)'
    : mode === 'station'
      ? '정류장 이름, 정류장 번호 또는 ID'
      : '버스 번호 (예: 7770, 1550)';

  return (
    <form role="search" onSubmit={onSubmit} className="relative">
      <div className="flex gap-2">
        <input
          type="search"
          value={value}
          autoFocus={autoFocus}
          maxLength={30}
          enterKeyHint="search"
          inputMode={idOnly ? 'numeric' : undefined}
          placeholder={placeholder}
          aria-label={mode === 'station' ? '정류장 검색' : '버스 번호 검색'}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setHint('');
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className={`min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-100 ${
            large ? 'py-4 text-lg' : 'py-3 text-base'
          }`}
        />
        <button type="submit" className={`shrink-0 rounded-xl bg-blue-700 font-semibold text-white shadow-sm hover:bg-blue-800 active:bg-blue-900 ${large ? 'px-6 text-lg' : 'px-5'}`}>
          {idOnly ? '조회' : '검색'}
        </button>
      </div>
      {hint && <p role="alert" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{hint}</p>}

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200">
          <ul id={listId} role="listbox" aria-label="검색어 자동완성">
            {suggestions.map((s, i) => (
              <li
                key={s.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(event) => event.preventDefault()} // 입력칸 blur 로 목록이 먼저 닫히는 것 방지
                onClick={() => go(s.to)}
                className={`flex cursor-pointer items-center gap-2 px-4 py-2.5 ${i === active ? 'bg-blue-50' : 'hover:bg-slate-50'}`}
              >
                {s.badge && <RouteTypeBadge {...s.badge} />}
                <span className="min-w-0">
                  <span className="block truncate font-medium">{s.title}</span>
                  {s.sub && <span className="block truncate text-xs text-slate-500">{s.sub}</span>}
                </span>
              </li>
            ))}
          </ul>
          {autocompleteOn && query.isFetching && <p className="px-4 py-2 text-sm text-slate-500">검색 중…</p>}
          {autocompleteOn && query.isError && <p className="px-4 py-2 text-sm text-red-600">자동완성을 불러오지 못했습니다. 검색 버튼을 눌러 주세요.</p>}
          {autocompleteOn && query.isSuccess && !query.isFetching && query.data.data.length === 0 && (
            <p className="px-4 py-2 text-sm text-slate-500">일치하는 {mode === 'station' ? '정류장' : '노선'}이 없습니다.</p>
          )}
        </div>
      )}
    </form>
  );
}
