// 경기도 버스 노선유형 코드 (GBIS routeTypeCd) → 이름 / 색
// API 가 routeTypeName 을 주면 그 이름을 우선 사용
const ROUTE_TYPES: Record<string, { name: string; tone: Tone }> = {
  '11': { name: '직행좌석', tone: 'red' },
  '12': { name: '좌석', tone: 'blue' },
  '13': { name: '일반', tone: 'green' },
  '14': { name: '광역급행', tone: 'red' },
  '15': { name: '따복', tone: 'green' },
  '16': { name: '경기순환', tone: 'red' },
  '21': { name: '농어촌직행좌석', tone: 'red' },
  '22': { name: '농어촌좌석', tone: 'blue' },
  '23': { name: '농어촌', tone: 'green' },
  '30': { name: '마을', tone: 'yellow' },
  '41': { name: '고속', tone: 'slate' },
  '42': { name: '시외좌석', tone: 'slate' },
  '43': { name: '시외일반', tone: 'slate' },
  '51': { name: '공항리무진', tone: 'slate' },
  '52': { name: '공항좌석', tone: 'slate' },
  '53': { name: '공항일반', tone: 'slate' },
};

type Tone = 'red' | 'blue' | 'green' | 'yellow' | 'slate';

const TONE_CLASS: Record<Tone, { text: string; badge: string }> = {
  red: { text: 'text-red-600', badge: 'bg-red-600 text-white' },
  blue: { text: 'text-blue-700', badge: 'bg-blue-700 text-white' },
  green: { text: 'text-emerald-600', badge: 'bg-emerald-600 text-white' },
  yellow: { text: 'text-amber-600', badge: 'bg-amber-500 text-white' },
  slate: { text: 'text-slate-800', badge: 'bg-slate-500 text-white' },
};

export function routeTypeInfo(code?: string, apiName?: string) {
  const known = code ? ROUTE_TYPES[code] : undefined;
  const tone = known?.tone ?? 'slate';
  return { name: apiName ?? known?.name, ...TONE_CLASS[tone] };
}

export const CROWDED_LABEL: Record<number, { text: string; className: string }> = {
  1: { text: '여유', className: 'bg-emerald-50 text-emerald-700' },
  2: { text: '보통', className: 'bg-blue-50 text-blue-700' },
  3: { text: '혼잡', className: 'bg-orange-50 text-orange-700' },
  4: { text: '매우혼잡', className: 'bg-red-50 text-red-700' },
};
