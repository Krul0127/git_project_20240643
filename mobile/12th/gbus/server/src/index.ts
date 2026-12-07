// =====================================================================
// Express 서버 시작점
// - /api/* : 경기도 버스 API 중계 (인증키는 서버에만 존재)
// - 그 외   : 빌드된 React 앱 (npm run build 후)
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { apiErrorHandler, apiRouter } from './routes.js';

const app = express();
app.disable('x-powered-by');

// Live Server(127.0.0.1:5500 등) 처럼 내 컴퓨터의 다른 주소에서 연 화면의 요청 허용
// (인증키는 여전히 서버 안에만 있음, 외부 사이트 주소는 허용하지 않음)
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && LOCAL_ORIGIN.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.setHeader('Access-Control-Allow-Headers', 'Accept');
    res.sendStatus(204);
    return;
  }
  next();
});

// 한 사용자가 짧은 시간에 너무 많이 요청하지 못하게 (API 호출 한도 보호)
app.use(
  '/api',
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'TOO_MANY_REQUESTS', message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' } },
  }),
);
app.use('/api', apiRouter);
app.use('/api', apiErrorHandler);

// 배포 모드: 빌드된 React 앱 제공 (새로고침해도 페이지가 열리도록 index.html 로 연결)
const indexHtml = path.join(config.clientDistDir, 'index.html');
if (fs.existsSync(indexHtml)) {
  app.use(express.static(config.clientDistDir, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.sendFile(indexHtml);
  });
}

app.listen(config.port, () => {
  console.log(`[server] http://localhost:${config.port} 에서 실행 중`);
  if (!config.serviceKey) {
    console.warn('[server] ⚠ GBIS_SERVICE_KEY 가 설정되지 않았습니다. server/.env 파일을 확인하세요.');
  }
});
