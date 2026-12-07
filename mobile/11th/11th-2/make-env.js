// ===== .env → js/env.js 만들기 (11th-2 영화 예매) =====
// Live Server 는 점(.)으로 시작하는 파일(.env)을 브라우저에 보내 주지 않아서,
// .env 의 값을 js/env.js 로 옮겨 적어 브라우저가 읽을 수 있게 함.
// .env 를 바꿨으면 14th 폴더에서 한 번 실행:  node make-env.js
// js/env.js 에도 인증키가 들어가므로 .gitignore 로 깃허브에 안 올라가게 막아 둠.

const fs = require('fs');
const path = require('path');

const env = {};
fs.readFileSync(path.join(__dirname, '.env'), 'utf-8').split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2];
});

fs.writeFileSync(
    path.join(__dirname, 'js', 'env.js'),
    '// node make-env.js 로 .env 에서 자동 생성된 파일 (직접 고치지 말고 .env 를 고친 뒤 다시 실행)\n' +
    'window.ENV = ' + JSON.stringify(env, null, 4) + ';\n'
);
console.log('js/env.js 를 만들었어요. 항목: ' + Object.keys(env).join(', '));
