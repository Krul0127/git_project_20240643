import { Link } from 'react-router-dom';
import type { Station } from '../types';
import { distanceText, mapLink } from '../format';
import { FavoriteButton } from './FavoriteButton';

/** 정류장 상세 페이지 주소 (이름/번호를 같이 넘겨서 상세 화면에서 바로 표시) */
export function stationPath(station: Pick<Station, 'stationId' | 'stationName' | 'mobileNo' | 'regionName'>): string {
  const params = new URLSearchParams({ name: station.stationName });
  if (station.mobileNo) params.set('no', station.mobileNo);
  if (station.regionName) params.set('region', station.regionName);
  return `/stations/${station.stationId}?${params}`;
}

export function StationListItem({ station }: { station: Station }) {
  const map = mapLink(station.stationName, station.y, station.x);
  const details = [
    station.mobileNo && `정류장번호 ${station.mobileNo}`,
    station.regionName,
    station.centerYn && '중앙차로',
    distanceText(station.distance),
  ].filter(Boolean);

  return (
    <li className="flex items-center gap-2 rounded-xl bg-white p-1 ring-1 ring-slate-200 transition hover:ring-blue-400">
      <Link to={stationPath(station)} className="min-w-0 flex-1 rounded-lg px-3 py-2.5">
        <p className="truncate font-semibold text-slate-900">{station.stationName}</p>
        {details.length > 0 && <p className="mt-0.5 truncate text-sm text-slate-500">{details.join(' · ')}</p>}
        <p className="mt-0.5 text-xs text-slate-400">정류장 ID {station.stationId}</p>
      </Link>
      {map && (
        <a
          href={map}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-lg px-2 py-2 text-sm text-blue-700 hover:bg-blue-50"
          aria-label={`${station.stationName} 지도에서 보기 (새 창)`}
        >
          지도
        </a>
      )}
      <FavoriteButton compact station={station} />
    </li>
  );
}
