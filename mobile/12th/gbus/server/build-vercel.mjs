// Vercel 서버 함수 만들기: src/vercel.ts → mobile/home/api/gbus.js (한 파일로 묶음)
// 실행: mobile/12th/gbus 에서 npm run build:vercel
import { build } from 'esbuild';

await build({
  entryPoints: ['src/vercel.ts'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  format: 'cjs',
  outfile: '../../../home/api/gbus.js',
  define: { 'import.meta.url': '__import_meta_url' },
  banner: {
    js: [
      '// 자동 생성 파일: mobile/12th/gbus 에서 npm run build:vercel (직접 고치지 말 것)',
      "const __import_meta_url = require('url').pathToFileURL(__filename).href;",
    ].join('\n'),
  },
  footer: { js: 'module.exports = module.exports.default || module.exports;' },
  logLevel: 'info',
});
