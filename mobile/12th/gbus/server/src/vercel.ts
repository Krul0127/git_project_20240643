// =====================================================================
// Vercel 서버 함수용 시작점 (홈페이지 Vercel 프로젝트의 /api/gbus 로 배포)
// - npm run build:vercel 로 mobile/home/api/gbus.js 한 파일로 묶음
// - 인증키는 Vercel 프로젝트 설정의 환경변수 GBIS_SERVICE_KEY 에만 있음
// - 화면(GitHub Pages 의 gbus/web)은 https://20240643-homepage.vercel.app/api/gbus/api/... 로 요청
// =====================================================================
import './vercelDefaults.js';   // config 보다 먼저 실행되어야 함 (기본 설정값)
import express from 'express';
import { apiErrorHandler, apiRouter } from './routes.js';

const app = express();
app.disable('x-powered-by');

// GitHub Pages 등 다른 주소에서 연 화면의 요청 허용 (조회만 가능, 키는 서버에만 있음)
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.setHeader('Access-Control-Allow-Headers', 'Accept');
    res.sendStatus(204);
    return;
  }
  next();
});

app.use('/api/gbus/api', apiRouter);
app.use('/api/gbus/api', apiErrorHandler);

export default app;
