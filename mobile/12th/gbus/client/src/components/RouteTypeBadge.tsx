import { routeTypeInfo } from '../routeTypes';

export function RouteTypeBadge({ code, name }: { code?: string; name?: string }) {
  const info = routeTypeInfo(code, name);
  if (!info.name) return null; // API 에 종류 정보가 없으면 표시 안 함
  return <span className={`inline-block shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold ${info.badge}`}>{info.name}</span>;
}
