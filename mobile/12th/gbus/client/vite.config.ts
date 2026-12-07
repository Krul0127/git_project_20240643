import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 상대 경로로 빌드 → Live Server 처럼 하위 폴더에서 열어도 파일을 찾을 수 있음
  base: './',
  server: {
    port: 5173,
    // 개발 중 /api 요청은 Express 서버로 전달 (인증키는 서버에만 있음)
    proxy: { '/api': 'http://localhost:4000' },
  },
});
