import { Link } from 'react-router-dom';
import type { Arrival, BusInfo } from '../types';
import { arrivalText } from '../format';
import { CROWDED_LABEL, routeTypeInfo } from '../routeTypes';
import { RouteTypeBadge } from './RouteTypeBadge';

// 일반·마을·따복·농어촌 일반버스는 입석이라 API 가 빈자리를 0 으로 보냄 → 좌석형 노선에만 빈자리 표시
const STANDING_ROUTE_TYPES = new Set(['13', '15', '23', '30']);

function BusLine({ bus, primary, showSeats }: { bus: BusInfo; primary: boolean; showSeats: boolean }) {
  const time = arrivalText(bus.predictTimeMin);
  const soon = bus.predictTimeMin !== undefined && bus.predictTimeMin <= 3;
  const crowded = bus.crowded ? CROWDED_LABEL[bus.crowded] : undefined;

  return (
    <div className={primary ? '' : 'mt-3 border-t border-slate-100 pt-3'}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-xs font-medium text-slate-400">{primary ? '첫 번째' : '두 번째'}</span>
        <span className={`font-extrabold tabular-nums ${primary ? 'text-3xl' : 'text-xl'} ${soon ? 'text-red-600' : 'text-blue-700'}`}>
          {time ?? '정보 없음'}
        </span>
        {bus.locationNo !== undefined && <span className="text-sm font-medium text-slate-600">{bus.locationNo}정류장 전</span>}
      </div>
      <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
        {bus.currentStationName && <span className="text-slate-500">현재 {bus.currentStationName}</span>}
        {showSeats && bus.remainSeatCnt !== undefined && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">빈자리 {bus.remainSeatCnt}</span>}
        {crowded && <span className={`rounded px-1.5 py-0.5 ${crowded.className}`}>{crowded.text}</span>}
        {bus.lowPlate && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700">저상</span>}
        {bus.plateNo && <span className="text-slate-400">{bus.plateNo}</span>}
      </div>
    </div>
  );
}

export function ArrivalCard({ arrival, linkToRoute }: { arrival: Arrival; linkToRoute: boolean }) {
  const type = routeTypeInfo(arrival.routeTypeCd);
  const routeName = arrival.routeName ?? `노선 ID ${arrival.routeId}`;
  return (
    <li className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          {linkToRoute ? (
            <Link to={`/routes/${arrival.routeId}`} className={`text-xl font-bold hover:underline ${type.text}`}>
              {routeName}
            </Link>
          ) : (
            <span className={`text-xl font-bold ${type.text}`}>{routeName}</span>
          )}
          {arrival.routeDestName && <p className="mt-0.5 truncate text-sm text-slate-500">{arrival.routeDestName} 방면</p>}
        </div>
        <RouteTypeBadge code={arrival.routeTypeCd} />
      </div>
      {arrival.buses.length > 0 ? (
        arrival.buses.map((bus) => (
          <BusLine
            key={bus.order}
            bus={bus}
            primary={bus.order === 1}
            showSeats={!STANDING_ROUTE_TYPES.has(arrival.routeTypeCd ?? '')}
          />
        ))
      ) : (
        <p className="text-sm text-slate-500">도착 예정 정보 없음</p>
      )}
    </li>
  );
}
