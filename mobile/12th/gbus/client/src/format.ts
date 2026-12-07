/** 도착 예정 시간 글자 */
export function arrivalText(minutes?: number): string | undefined {
  if (minutes === undefined) return undefined;
  if (minutes <= 1) return '곧 도착';
  return `${minutes}분`;
}

/** "HH:MM:SS" 형식 시각 */
export function timeText(iso: string | number): string {
  return new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** "0530" / "05:30" → "05:30" */
export function clockText(value?: string): string | undefined {
  if (!value) return undefined;
  const digits = value.replace(/\D/g, '');
  if (digits.length === 4) return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  return value;
}

export function distanceText(meters?: number): string | undefined {
  if (meters === undefined) return undefined;
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)}km` : `${Math.round(meters)}m`;
}

/** 카카오맵 위치 링크 (좌표가 있을 때만) */
export function mapLink(name: string, y?: number, x?: number): string | undefined {
  if (x === undefined || y === undefined) return undefined;
  return `https://map.kakao.com/link/map/${encodeURIComponent(name)},${y},${x}`;
}
