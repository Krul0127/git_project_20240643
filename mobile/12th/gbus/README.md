# 경기 버스 도착정보

경기도 공공데이터 API로 정류장 검색, 실시간 버스 도착정보, 노선정보를 보여주는 웹사이트입니다.
회원가입이나 로그인은 없고, 즐겨찾기는 브라우저의 LocalStorage에 저장됩니다.

- **client**: React, TypeScript, Tailwind CSS, React Query, Vite
- **server**: Node.js, Express. API 중계 서버이며 인증키는 서버 환경변수에만 둡니다.

## 1. 준비

### 공공데이터포털 활용신청

[공공데이터포털(data.go.kr)](https://www.data.go.kr)에서 아래 3개 API를 활용신청합니다. 개발계정이며, 하나의 인증키로 모두 사용합니다.

| API | 쓰는 곳 |
|---|---|
| 경기도_버스도착정보 조회 | 실시간 도착정보 |
| 경기도_정류소 조회 | 정류장 검색, 자동완성, 주변 정류장 |
| 경기도_버스노선 조회 | 노선 검색, 노선 상세, 경유 정류장 |

**버스도착정보 조회만 신청한 경우:** 정류장 ID(숫자)로 도착정보를 조회하고, 즐겨찾기에 이름을 붙여 쓸 수 있습니다.
나머지 API를 신청한 뒤에는 `server/.env`에서 아래 값을 `true`로 바꾸고 서버를 다시 시작하면 해당 기능이 켜집니다.

```
GBIS_ENABLE_STATION_API=true   # 정류장 이름 검색, 자동완성, 주변 정류장
GBIS_ENABLE_ROUTE_API=true     # 노선 검색, 노선 상세, 경유 정류장
```

### 인증키 설정

`server/.env` 파일의 `GBIS_SERVICE_KEY=` 뒤에 마이페이지의 **일반 인증키(Decoding)** 값을 붙여넣습니다.

- `.env` 파일은 `.gitignore`에 등록되어 있어 git에 올라가지 않습니다.
- 설정 항목은 `server/.env.example`에 정리되어 있습니다.
- 인증키 발급 직후에는 반영까지 1~2시간 걸릴 수 있습니다.

## 2. 실행

```bash
npm install          # 처음 한 번
npm run verify       # 실제 API 응답 확인 (선택, API 6회 호출)
npm run dev          # 개발 모드: http://localhost:5173
```

### VS Code Live Server로 열기

```bash
npm run live         # 화면 빌드 + API 서버(localhost:4000) 실행. 이 터미널은 켜 둔 채로 사용
```

그다음 `gbus/index.html`을 열고 **Go Live**를 누르면 빌드된 사이트(`client/dist`)로 이동합니다.

- Live Server는 화면 파일만 보여 줍니다. 버스 정보는 API 서버가 받아 오므로 `npm run live`를 실행한 터미널을 끄면 안 됩니다.
- 화면 코드를 고쳤다면 `npm run live`를 다시 실행해 다시 빌드해야 합니다.

### 배포

```bash
npm run build
npm start            # http://localhost:4000 (Express가 React 빌드 파일까지 제공)
```

## 3. 실제 API 응답 확인 (`npm run verify`)

인증키로 각 API를 1번씩 호출합니다. 그리고 실제 응답 필드와 앱이 쓰는 필드를 비교해 출력합니다.
`⚠ 응답에 없는 필드`가 나오면 `server/src/normalize.ts`에서 해당 필드 이름을 맞춰 주세요.

```bash
npm run verify -- 수원역 7770   # 정류장 검색어, 노선 검색어
```

## 4. 구조

```
server/src
  config.ts       환경변수, API 주소(.env로 바꿀 수 있음), 캐시 시간
  gbisClient.ts   API 호출: JSON/XML 파싱, 오류 변환, 중복 요청 합치기, 캐시, 일일 한도
  normalize.ts    응답 유효성 검사와 정리 (없는 값은 만들지 않음)
  routes.ts       /api 엔드포인트
  scripts/verify.ts
client/src
  pages/          홈, 정류장 검색/상세, 노선 검색/상세, 즐겨찾기
  components/     검색창(자동완성), 도착 카드, 로딩/오류/빈 상태 등
  queries.ts      React Query 훅 (도착정보 30초 자동 갱신)
  hooks/          즐겨찾기, 디바운스
```

### 서버 API

| 주소 | 설명 |
|---|---|
| `GET /api/health` | 인증키 설정 여부, 오늘 호출 수 (키 값은 내보내지 않음) |
| `GET /api/stations/search?keyword=` | 정류장 검색 |
| `GET /api/stations/around?lat=&lng=` | 주변 정류장 |
| `GET /api/stations/:stationId/arrivals` | 실시간 도착정보 |
| `GET /api/routes/search?keyword=` | 노선 검색 |
| `GET /api/routes/:routeId` | 노선 상세 |
| `GET /api/routes/:routeId/stations` | 경유 정류장 |

## 5. API 호출 제한 보호

- **서버 캐시**: 도착정보는 15초, 검색은 10분, 노선은 1시간 동안 같은 요청을 재사용합니다.
- **중복 요청 합치기**: 같은 요청이 동시에 들어오면 실제 API는 1번만 호출합니다.
- **일일 한도**: API별 하루 호출 수가 `GBIS_DAILY_LIMIT`(기본 1000)를 넘지 않게 막습니다.
- **자동 갱신 조건**: 도착정보 30초 자동 갱신은 화면을 보고 있을 때만 동작합니다. 다른 탭에 있으면 멈춥니다.
- **자동완성**: 2글자 이상 입력하고 0.3초 동안 입력이 멈춘 뒤에만 요청합니다.
- **사용자별 제한**: 한 사용자는 1분에 최대 120회까지 요청할 수 있습니다.
