// =====================================================================
// 경기도 버스 API 호출기
// - 인증키 부착, 시간 초과, JSON/XML 응답 모두 처리 (XML 이면 JSON 으로 변환)
// - 같은 요청 동시 발생 시 하나로 합침 (중복 요청 방지)
// - 짧은 캐시 + 일일 호출 한도 관리 (API 호출 제한 준수)
// =====================================================================
import { XMLParser } from 'fast-xml-parser';
import { config, ENDPOINTS, type EndpointName } from './config.js';

/** 클라이언트에 그대로 전달할 수 있는 오류 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface GbisResult {
  /** msgBody 안의 목록 (항목이 1개여도 항상 배열) */
  items: Record<string, unknown>[];
  /** 실제로 API 에서 받아온 시각 (캐시된 경우 그때 시각) */
  fetchedAt: string;
  cached: boolean;
}

const xmlParser = new XMLParser({ parseTagValue: false, ignoreAttributes: true, trimValues: true });

const cache = new Map<string, { expiresAt: number; result: GbisResult }>();
const inFlight = new Map<string, Promise<GbisResult>>();
const usage = { day: '', counts: new Map<EndpointName, number>() };

/** 공공데이터포털 게이트웨이 오류 코드 → 사용자 안내 */
const GATEWAY_ERRORS: Record<string, [number, string]> = {
  '1': [502, '공공데이터포털 시스템 오류입니다. 잠시 후 다시 시도해 주세요.'],
  '12': [502, '해당 API 서비스가 없거나 폐기되었습니다. API 주소 설정을 확인해 주세요.'],
  '20': [503, '이 API 의 활용신청이 승인되지 않았습니다. 공공데이터포털에서 활용신청 상태를 확인해 주세요.'],
  '22': [429, '오늘 사용할 수 있는 API 호출 횟수를 모두 사용했습니다. 내일 다시 이용해 주세요.'],
  '30': [503, '이 API 를 사용할 수 없는 인증키입니다. 공공데이터포털에서 해당 API 활용신청 여부와 키를 확인해 주세요. (신청·발급 직후라면 반영까지 1~2시간 걸릴 수 있습니다)'],
  '31': [503, 'API 인증키 사용 기간이 만료되었습니다. 공공데이터포털에서 연장 신청해 주세요.'],
  '32': [503, '등록되지 않은 IP 에서 호출했습니다.'],
};

function today(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
}

/** 일일 호출 한도 확인 후 1회 차감 */
function consumeQuota(name: EndpointName): void {
  if (usage.day !== today()) {
    usage.day = today();
    usage.counts.clear();
  }
  const used = usage.counts.get(name) ?? 0;
  if (used >= config.dailyLimit) {
    throw new ApiError(429, 'DAILY_LIMIT', '오늘의 API 호출 한도에 도달했습니다. 내일 다시 이용해 주세요.');
  }
  usage.counts.set(name, used + 1);
}

export function getUsage(): Record<string, number> {
  return Object.fromEntries(usage.day === today() ? usage.counts : []);
}

function toList(value: unknown): Record<string, unknown>[] {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null);
}

/** 응답 본문(JSON 또는 XML 글자) → 객체 */
function parseBody(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  try {
    return trimmed.startsWith('<') ? xmlParser.parse(trimmed) : JSON.parse(trimmed);
  } catch {
    throw new ApiError(502, 'INVALID_RESPONSE', '버스 정보 서버의 응답을 해석할 수 없습니다.');
  }
}

/** 실제 HTTP 호출 1회 */
async function request(name: EndpointName, params: Record<string, string>): Promise<GbisResult> {
  const { path, listKey } = ENDPOINTS[name];
  const query = new URLSearchParams({ serviceKey: config.serviceKey, format: 'json', ...params });
  consumeQuota(name);

  let text: string;
  try {
    const response = await fetch(`${config.baseUrl}${path}?${query}`, {
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });
    text = await response.text();
    if (!text.trim()) throw new ApiError(502, 'EMPTY_RESPONSE', `버스 정보 서버가 빈 응답을 보냈습니다. (HTTP ${response.status})`);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new ApiError(504, 'TIMEOUT', '버스 정보 서버의 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.');
    }
    throw new ApiError(502, 'NETWORK', '버스 정보 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  }

  const parsed = parseBody(text);

  // 공공데이터포털 공통 오류 (인증키 오류, 트래픽 초과 등)
  const gateway = parsed.OpenAPI_ServiceResponse as { cmmMsgHeader?: Record<string, unknown> } | undefined;
  if (gateway) {
    const header = gateway.cmmMsgHeader ?? {};
    const code = String(header.returnReasonCode ?? '');
    const [status, message] = GATEWAY_ERRORS[code] ?? [502, `공공데이터포털 오류: ${String(header.returnAuthMsg ?? header.errMsg ?? '알 수 없음')}`];
    throw new ApiError(status, `GATEWAY_${code || 'UNKNOWN'}`, message);
  }

  // 경기도 버스 API 결과 코드 (0: 정상, 4: 결과 없음)
  const root = (parsed.response ?? parsed) as Record<string, unknown>;
  const header = (root.msgHeader ?? {}) as Record<string, unknown>;
  const resultCode = String(header.resultCode ?? '');
  const fetchedAt = new Date().toISOString();

  if (resultCode === '4') return { items: [], fetchedAt, cached: false };
  if (resultCode !== '0') {
    throw new ApiError(502, `GBIS_${resultCode || 'UNKNOWN'}`, `버스 정보 조회 실패: ${String(header.resultMessage ?? '알 수 없는 응답')}`);
  }

  const body = (root.msgBody ?? {}) as Record<string, unknown>;
  // 목록 이름이 명세와 다를 경우를 대비: msgBody 에 항목이 하나뿐이면 그것을 목록으로 사용
  const bodyKeys = Object.keys(body);
  const list = listKey in body ? body[listKey] : bodyKeys.length === 1 ? body[bodyKeys[0]] : undefined;
  return { items: toList(list), fetchedAt, cached: false };
}

/** 캐시 → 진행 중 요청 공유 → 실제 호출 순으로 처리 */
export async function callGbis(name: EndpointName, params: Record<string, string>): Promise<GbisResult> {
  if (!config.serviceKey) {
    throw new ApiError(503, 'NO_SERVICE_KEY', '서버에 API 인증키가 설정되지 않았습니다. server/.env 의 GBIS_SERVICE_KEY 를 설정해 주세요.');
  }

  const sortedParams = new URLSearchParams(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)));
  const key = `${name}?${sortedParams}`;

  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return { ...hit.result, cached: true };

  const pending = inFlight.get(key);
  if (pending) return pending;

  const promise = request(name, params)
    .then((result) => {
      cache.set(key, { expiresAt: Date.now() + config.cacheTtlMs[name], result });
      if (cache.size > 2000) cache.delete(cache.keys().next().value as string); // 메모리 보호
      return result;
    })
    .finally(() => inFlight.delete(key));

  inFlight.set(key, promise);
  return promise;
}
