# Space Control — 공간 연출 원격 제어 플랫폼

전시·매장 공간 운영자가 웹 패널이나 자연어로 3D 공간의 조명·날씨·연출을 바꾸고,
웹 3D 뷰와 Unity 화면이 동시에 같은 상태로 동기화되는 디지털트윈 포트폴리오 프로젝트다.
마감이 있는 개인 프로젝트이므로 단계(A → B → C) 순서대로 완성하고, 요청받지 않은 기능은 만들지 않는다.

- A단계(웹 디지털트윈): server + PostgreSQL/PostGIS + REST + web(Cesium 지도, 패널, R3F 3D 뷰)
  - **A단계 작업 순서 (마감 때문에 고정)**: A1 server 기본 → A2 PostGIS·REST(sites) → A3 Cesium 지도(사이트 표시·glTF 모델) → A4 README·화면 캡처 → 이후 패널, R3F 3D 뷰, WebSocket 실시간 동기화
  - A1~A4는 WebSocket 없이도 동작해야 한다.
- B단계: Unity 클라이언트, AI 자연어 명령
- C단계: AI 이미지 생성, MCP 서버, 클라우드 배포

## 구조
- `server/` — Node.js + TypeScript. Express(REST) + ws(WebSocket) + zod. 현재 상태의 유일한 기준(source of truth).
  command를 zod로 검증 → 상태 갱신 → 모든 클라이언트에 `state` 전송. 새 접속자에게는 `snapshot`.
  **실시간 변경은 WebSocket, 저장·조회는 REST**로 역할을 나눈다.
- DB — PostgreSQL + PostGIS(`postgis/postgis` 이미지). `docker-compose.yml`로 실행. 사이트(위치는 `geography(Point, 4326)`)와 프리셋 저장.
  스키마는 `server/db/schema.sql`, 초기 데이터는 `server/db/seed.sql`. 서버는 `pg` 라이브러리로 접속한다(ORM 사용 안 함, SQL을 직접 보여 주기 위해서).
- `web/` — Vite + React + TypeScript + Tailwind + shadcn/ui.
  실시간 상태는 WebSocket → Zustand, 프리셋·사이트는 REST → TanStack Query.
  3D 뷰는 React Three Fiber + drei, 지도는 CesiumJS + Resium.
  Cesium 지도: 사이트를 지도에 표시하고, 클릭하면 해당 위치로 카메라 이동 + 정보 패널 표시, `model_url`이 있으면 그 위치에 3D 모델 배치(`.json`이면 3D Tiles 타일셋, 그 밖에는 glTF Entity).
  Cesium ion 토큰은 `web/.env`의 `VITE_CESIUM_ION_TOKEN`에서 읽는다. 3D 모델 파일은 `web/public/models/`에 둔다.
  3D Tiles 타일셋은 `web/scripts/build-tileset.mjs`가 `server/tiles/<사이트 id>/`에 만들고, 서버가 `/tiles/...`로 제공한다(개발 중에는 Vite가 프록시).
  `server/tiles/`는 스크립트 결과물이라 손으로 고치지 않는다. 모델 배치 값(`web/src/config/modelPlacements.json`)이나 DB의 교량 좌표를 바꾸면 타일셋을 다시 만든다.
  `web/public/models/`의 원본·최적화 모델은 타일셋 스크립트가 읽기만 하고 수정하지 않는다.
- `unity/SpaceControl/` — Unity 6 (URP), C#, NativeWebSocket. (B단계)
- `mcp/` — MCP TypeScript SDK로 만든 MCP 서버. 내부에서 server의 REST·WebSocket을 호출한다. (C단계)
- `data/` — 공간데이터. `raw/`(내려받은 원본), `processed/`(스크립트가 만든 결과), `scripts/`(Python 처리 스크립트). 설명은 `data/README.md`.
- `docs/protocol.md` — WebSocket 메시지 규격. `docs/api.md` — REST API 명세.
  **모든 코드는 이 문서를 따른다.** 바꿔야 하면 먼저 제안하고 승인받은 뒤 문서와 코드를 함께 고친다.
- 규격은 엔진과 무관하게 유지한다. `hello.role`은 `panel | web3d | unity | unreal`. 특정 엔진 전용 값을 넣지 않는다.

## 작업 규칙
- 큰 작업은 코드를 쓰기 전에 계획을 먼저 보여 주고 승인을 받는다.
- 한 번에 한 기능만 작업한다. 끝나면 실행·테스트 방법을 알려 준다.
- 사용자는 코드를 직접 이해하고 면접(코딩 테스트 포함)에서 설명해야 한다. 핵심 로직에는 "왜 이렇게 했는지"를 짧은 한국어 주석으로 남긴다.
- 서버 로직과 REST API에는 자동 테스트를 함께 작성한다.
- 3D 조명 값, 프리셋 수치처럼 사용자가 직접 조정할 값은 설정 파일로 분리한다.
- 단계가 끝날 때 요청받으면 `docs/dev-log.md`에 정리한다: 요청한 것, AI가 만든 것, 사용자가 검증·수정한 것, 해결한 기술적 문제.

## 데이터·Python 스크립트 규칙
- `data/raw/`의 원본 파일은 수정·덮어쓰기·이름 변경을 하지 않는다. 고칠 값이 있으면 스크립트에서 처리하고, 처리 내용과 근거를 `docs/credits.md`에 적는다.
- `data/processed/`는 스크립트 결과물이다. 손으로 고치지 않는다.
- 스크립트는 저장소 맨 위 폴더에서 실행한다: `python data/scripts/load_access_points.py` (DB가 켜져 있어야 한다).
- Python은 표준 라이브러리만 쓴다. GDAL(`ogr2ogr`)은 `docker-compose.yml`의 `gdal` 서비스(`tools` 프로필)로 실행한다.
- 스크립트는 여러 번 실행해도 결과가 같아야 한다(임시 테이블 → 한 트랜잭션에서 교체).
- CSV는 인코딩을 명시해서 읽고(추측하지 않는다), 좌표계와 축 순서(X=경도인지)를 확인한 근거를 남긴다.
- DB 비밀번호는 `server/.env`에서 읽어 환경변수로만 넘긴다. 명령줄 인자나 로그에 넣지 않는다.

## 보안
- API 키와 DB 비밀번호는 `.env`에서만 읽는다. 코드·로그·클라이언트로 보내지 않는다. `.env`는 커밋하지 않고 `.env.example`을 둔다.
- AI 응답은 zod 검증을 통과한 patch만 상태에 적용한다. 실패하면 이유를 패널에 보낸다.

## Unity 관련 제한 (B단계)
- `Assets/Scripts/` 아래 C# 스크립트만 작성·수정한다.
- 씬(.unity), 프리팹(.prefab), 머티리얼, `.meta` 파일, ProjectSettings는 건드리지 않는다. 씬 구성·연결은 사용자가 에디터에서 직접 한다.
- NativeWebSocket 메시지는 `Update()`에서 `DispatchMessageQueue()`로 메인 스레드 처리한다.
- 네트워크(SpaceClient)와 연출(LightingController, WeatherController, DisplayController, CameraController)을 분리하고, 이벤트로 연결한다.

## 명령어 (생기면 여기에 채운다)
- 전체: `docker compose up`
- server: `npm run dev`, `npm test`
- web: `npm run dev`
- 나들목 적재: `python data/scripts/load_access_points.py`
- 3D Tiles 생성: `npm run build:tiles` (web 폴더, DB·서버가 켜져 있어야 한다)
