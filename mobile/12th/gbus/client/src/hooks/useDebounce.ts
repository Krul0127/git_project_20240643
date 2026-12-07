import { useEffect, useState } from 'react';

/** 입력이 멈춘 뒤 delay 만큼 지나야 값이 바뀜 (자동완성 요청 수 줄이기) */
export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
