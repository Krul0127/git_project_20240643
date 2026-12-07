// 로딩 / 오류 / 결과 없음 상태 화면
import type { ReactNode } from 'react';
import { ApiClientError, errorMessage } from '../api';

export function LoadingState({ message = '불러오는 중입니다…', rows = 3 }: { message?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" aria-hidden />
        {message}
      </p>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-20 animate-pulse rounded-xl bg-white ring-1 ring-slate-200" aria-hidden />
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry, retrying }: { error: unknown; onRetry?: () => void; retrying?: boolean }) {
  const code = error instanceof ApiClientError ? error.code : '';
  const isKeyProblem = code === 'NO_SERVICE_KEY' || code.startsWith('GATEWAY_');
  const isLimit = code === 'DAILY_LIMIT' || code === 'GATEWAY_22' || code === 'TOO_MANY_REQUESTS';
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-center">
      <p className="text-3xl" aria-hidden>{isLimit ? '⏳' : isKeyProblem ? '🔑' : '⚠️'}</p>
      <p className="mt-2 font-semibold text-red-800">
        {isLimit ? '조회 한도 초과' : isKeyProblem ? 'API 연동 문제' : '정보를 불러오지 못했습니다'}
      </p>
      <p className="mt-1 text-sm text-red-700">{errorMessage(error)}</p>
      {onRetry && !isKeyProblem && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="mt-4 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-100 disabled:opacity-50"
        >
          {retrying ? '다시 시도 중…' : '다시 시도'}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon = '🔍', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <p className="text-3xl" aria-hidden>{icon}</p>
      <p className="mt-2 font-semibold text-slate-700">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  );
}
