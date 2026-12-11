# 한강 교량 시설물 웹 GIS 디지털트윈

> Space Control 프로젝트의 웹 GIS 단계입니다. 이후 실시간 제어 패널, Unity 연동으로 확장할 예정입니다.

한강 교량 6개의 위치와 속성을 PostGIS에 저장하고, 웹 브라우저의 3D 지형·건물 위에서 조회하는 개인 프로젝트입니다.

![반포대교로 이동한 뒤 3D 지형과 건물을 켜는 화면](docs/images/Bridge_demo.gif)

<sub>교량 선택 → 3D 모델 확인 → 지형 켜기 → 3D 건물 켜기. 카메라가 이동하는 앞부분은 2배속이고, 지형 로딩 장면 일부를 잘라냈습니다.</sub>

## 주요 기능

| 기능 | 화면 |
| --- | --- |
| **3D 지형·건물 위 시설물 시각화**<br>Cesium World Terrain과 OSM Buildings 위에 교량을 표시합니다. 지형과 건물은 패널에서 켜고 끌 수 있습니다.<br><br>**시설물 목록·검색**<br>이름으로 찾고, 목록이나 지도 어느 쪽에서 골라도 같은 교량이 선택됩니다. | <img src="docs/images/Bridge_overview.jpg" alt="한강 교량 6개가 표시된 전체 화면" width="520"> |
| **속성 정보**<br>준공연도, 총길이, 폭, 교량 형식, 관리기관을 보여 줍니다. 공개 자료로 확인하지 못한 값은 "정보 없음"으로 표시합니다.<br><br>**3D Tiles 교량 모델**<br>최적화한 glTF 모델을 상세도 2단계(LOD)의 3D Tiles 1.1 타일셋으로 바꿔, 반포대교 위치에 실제 방향과 길이에 맞춰 놓았습니다. 멀리서는 가벼운 모델을, 가까이 가면 원래 모델을 불러옵니다. | <img src="docs/images/Bridge_detail.jpg" alt="반포대교를 선택해 속성과 3D 모델을 보는 화면" width="520"> |
| **한강공원 나들목 레이어**<br>서울시 공공데이터 CSV를 Python과 GDAL로 정리해 PostGIS에 넣고, 나들목 70개를 초록색 마름모로 표시합니다. 패널에서 켜고 끌 수 있습니다. | <img src="docs/images/Bridge_access_points.jpg" alt="반포대교 주변 한강공원 나들목을 초록 마름모와 이름표로 표시한 화면" width="520"> |
| **반경 공간 검색**<br>지도의 빈 곳을 클릭하면 반경 3km 안의 교량을 가까운 순으로 조회합니다. 거리는 PostGIS가 계산합니다. | <img src="docs/images/Bridge_nearby.jpg" alt="클릭한 지점에서 반경 3km 안의 교량을 조회한 화면" width="520"> |

### GeoJSON API와 QGIS 연동

`GET /api/sites.geojson`은 시설물 전체를 GIS 표준 형식인 GeoJSON으로 돌려줍니다.
아래는 이 API를 **QGIS에서 바로 불러온 화면**입니다. 파일을 따로 변환하지 않아도 위치와 속성 테이블이 그대로 나타납니다.

![QGIS에서 GeoJSON API를 불러와 교량 6개와 속성 테이블을 표시한 화면](docs/images/Bridge_qgis.png)

## 공간데이터 처리 (Python · GDAL)

서울시 "한강공원 접근시설(나들목) 현황" CSV를 [load_access_points.py](data/scripts/load_access_points.py)로 PostGIS에 넣습니다.

| 문제 | 처리 |
| --- | --- |
| 좌표계가 적혀 있지 않음 | 값의 범위(위도 37.5, 경도 127)와 실제 위치를 보고 WGS84 경위도(EPSG:4326)로 판단 |
| 좌표X에 위도, 좌표Y에 경도가 들어 있음 | 컬럼을 바로잡은 뒤 `ogr2ogr`에 경도·위도 컬럼을 지정해 Point 생성 |
| 1건이 화성 앞바다를 가리킴 | 도·분·초를 십진수처럼 적은 값으로 보고 변환(37.303031 → 37°30'30.31" → 37.50842) |
| 한글 인코딩 | 원본 UTF-8(BOM)을 명시해 읽고, 다른 인코딩이면 멈춤 |
| 여러 번 실행 | 임시 테이블에 적재한 뒤 한 트랜잭션에서 비우고 다시 채워 중복 없음 |

Windows에 GDAL을 설치하지 않고 Docker GDAL 이미지로 `ogr2ogr`를 실행합니다. 자세한 과정은 [data/README.md](data/README.md)에 있습니다.

## 아키텍처

```mermaid
flowchart LR
  Browser["브라우저<br/>React · Cesium"] -->|"/api · /tiles 요청"| Proxy["Vite 프록시<br/>개발 서버 :5173"]
  Proxy --> Server["Express 서버<br/>:3000"]
  QGIS["QGIS"] -->|"GET /api/sites.geojson"| Server
  Server -->|"SQL (pg)"| DB[("PostgreSQL<br/>+ PostGIS")]
  CSV["서울시 나들목 CSV"] -->|"Python + ogr2ogr"| DB
  Browser -->|"배경 지도 · 지형 · 건물"| Ion["Cesium ion"]
```

브라우저는 `/api`와 `/tiles`(3D Tiles 파일)를 웹과 같은 주소로 부르고, Vite가 Express 서버로 넘깁니다. 그래서 서버에 CORS 설정을 넣지 않았습니다.

## 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| 웹 | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query |
| 3D 지도 | CesiumJS, Resium |
| 서버 | Node.js 22, TypeScript, Express 5, zod |
| DB | PostgreSQL 17, PostGIS 3.5, `pg` (ORM 없이 SQL 직접 작성) |
| 3D 모델 | glTF, 3D Tiles 1.1, glTF Transform, meshoptimizer |
| 공간데이터 처리 | Python 3, GDAL(ogr2ogr, Docker 이미지) |
| 테스트·실행 환경 | Vitest, Supertest, Docker Compose |

서버 테스트 40개는 가짜 객체 대신 테스트용 PostGIS DB에 실제 쿼리를 보내 확인합니다.

## PostGIS 공간 쿼리

반경 검색의 핵심 부분입니다. 전체 코드는 [sites.ts](server/src/routes/sites.ts)에 있습니다.

```sql
WITH origin AS (
  SELECT ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography AS point  -- (경도, 위도) 순서
)
SELECT id, name, ST_Distance(geom, origin.point) AS distance
FROM sites, origin
WHERE ST_DWithin(geom, origin.point, $3)  -- $3 = 반경(m)
ORDER BY distance;
```

| 선택 | 이유 |
| --- | --- |
| `geography(Point, 4326)` | 지구를 타원체로 보고 계산해 거리 단위가 **미터**입니다. `geometry(4326)`이면 거리가 도(degree)로 나와 "반경 3km"를 바로 쓸 수 없습니다. |
| `ST_DWithin` + GIST 인덱스 | 인덱스로 후보를 먼저 추린 뒤 후보만 정확히 검사할 수 있습니다. `WHERE ST_Distance(...) <= 반경`은 결과가 같지만 인덱스를 쓰지 못해 모든 행의 거리를 계산합니다. |
| `ST_Distance` | 반경 안으로 걸러진 행에만 실제 거리를 계산해 정렬과 응답에 씁니다. |
| `ST_AsGeoJSON` | 좌표를 GeoJSON으로 바꿉니다. `jsonb_build_object`, `jsonb_agg`와 함께 써서 SQL 한 번으로 `FeatureCollection`을 만듭니다. |

지금은 데이터가 6건이라 인덱스에 따른 속도 차이를 측정하지는 않았습니다. 데이터가 늘어날 때를 고려한 구조입니다.

## 3D 모델 최적화

| 항목 | 최적화 전 | 최적화 후 | 변화 |
| --- | ---: | ---: | ---: |
| 파일 크기 | 3,883KB | 528KB | **-86.4%** |
| 메시 수 | 13 | 1 | **-92.3%** |
| 삼각형 수 | 57,456 | 57,456 | 0% |

삼각형을 줄이지 않고 파일 크기와 메시 수를 줄였습니다. [optimize-model.mjs](web/scripts/optimize-model.mjs)가 처리합니다.

- **메시 합치기**: 재질이 같은 메시 13개를 하나로 합쳐 그리기 명령(draw call)을 줄였습니다.
- **불필요한 데이터 제거**: 텍스처가 없는 모델이라 쓰이지 않는 UV 좌표를 지우고, 중복 정점을 합쳤습니다.
- **meshopt 압축**: 좌표를 16비트 정수로 바꾸고 `EXT_meshopt_compression`으로 압축했습니다.
- **원점 이동**: 모델의 바닥 중앙을 원점으로 옮겨 지도 좌표에 맞춰 놓고 회전할 수 있게 했습니다.

### 3D Tiles 타일셋 (상세도 2단계)

최적화한 모델을 [build-tileset.mjs](web/scripts/build-tileset.mjs)로 3D Tiles 1.1 타일셋으로 만들고, 서버가 `/tiles/banpo-bridge/`로 제공합니다.

| 항목 | lod1 (가까이, 지금 모델) | lod0 (멀리) | 변화 |
| --- | ---: | ---: | ---: |
| 파일 크기 | 528KB | 16KB | **-97.0%** |
| 삼각형 수 | 57,456 | 1,148 | **-98.0%** |
| 정점 수 | 105,200 | 1,735 | **-98.4%** |

- **LOD 전환 거리**: `geometricError`를 추측하지 않고 측정했습니다. 원본의 모든 정점이 단순화한 면에서 얼마나 떨어져 있는지 재면 최대 1.42m이고, 배율 14를 곱하면 지도 위에서 약 19.8m입니다. 이 오차가 화면에서 16px보다 커지는 거리, 화면 높이 900px 기준 약 970m 안으로 들어오면 원래 모델로 바뀝니다.
- **측정한 이유**: meshoptimizer가 알려 주는 오차는 0.21m였습니다. 하지만 화면을 비교해 보니 상판 위 가로등 기둥이 lod0에서 통째로 사라져 있었습니다. 이 값을 그대로 쓰면 lod1이 약 140m까지 다가가야 보입니다.
- **위치·방향·크기**: 지도 설정과 같은 값(`modelPlacements.json`)으로 타일셋의 `transform`을 만듭니다. glTF Entity와 3D Tiles는 축 보정 방식이 달라서(Entity는 glTF 2.0의 앞쪽 축 보정을 더 한다) 그 차이를 transform에 넣었습니다. Cesium 함수로 계산해 보면 두 방식의 월드 좌표 차이는 0m입니다.
- **지형 높이**: 3D Tiles에는 Entity의 "지형 기준 높이" 옵션이 없습니다. 그래서 불러온 뒤 그 지점의 지형 높이를 구해 타일셋을 그만큼 올리고, 지형을 켜고 끌 때마다 다시 맞춥니다.

## 데이터 출처와 기준

- 교량 속성은 **서울특별시 한강교량 통계자료(2025.12.31)** 를 기준으로 하고, 한국어 위키백과와 비교했습니다.
- 자료마다 값이 다르거나 하나로 정할 수 없으면 추정하지 않고 `NULL`로 두었습니다. 예를 들어 한강대교는 구교와 신교의 준공 시기가 달라 준공연도를 비웠습니다.
- 준공연도는 서울시 자료의 공사기간이 끝난 해입니다. 다시 짓거나 넓힌 교량은 처음 개통한 해와 다릅니다.
- 지도 좌표는 교량 중앙 부근의 근사값입니다.
- 나들목은 서울시 미래한강본부의 **한강공원 접근시설(나들목) 현황(기준일 2026-10-01)** 이며, 공공누리 제1유형(출처표시)입니다.
- 3D 모델은 ["Bridge"](https://sketchfab.com/3d-models/bridge-346220b3831141a19bd8911bdbb823f4) by Maxim Samsonkin, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)이며 최적화하고 원점을 옮겼습니다. 반포대교를 본뜬 모델이 아닌 일반 교량 모델이라 실제 모양과 다릅니다.

교량별 값, 나들목 좌표를 처리한 근거, 이용 조건은 [docs/credits.md](docs/credits.md)에 정리했습니다.

## 실행 방법

**준비물**: Node.js 22, Docker, [Cesium ion](https://ion.cesium.com/) 토큰(읽기 권한만 있는 것)

1. 환경변수 파일을 복사합니다.

   ```bash
   cp server/.env.example server/.env
   cp web/.env.example web/.env
   ```

   - `server/.env`: `POSTGRES_PASSWORD`를 원하는 값으로 바꿉니다.
   - `web/.env`: `VITE_CESIUM_ION_TOKEN`에 토큰을 넣습니다. 비워 두면 배경 지도, 지형, 건물 없이 실행됩니다.

2. DB를 실행합니다. 처음 실행할 때 테이블과 초기 데이터가 만들어집니다.

   ```bash
   docker compose up -d --wait
   ```

3. 나들목 데이터를 넣습니다. Python 3.10 이상이 필요하고, 처음에는 GDAL Docker 이미지를 내려받습니다. 여러 번 실행해도 됩니다.

   ```bash
   python data/scripts/load_access_points.py
   ```

4. 서버를 실행합니다. http://localhost:3000/api/health 에서 상태를 확인할 수 있습니다.

   ```bash
   cd server
   npm install
   npm run dev
   ```

5. 새 터미널에서 웹을 실행하고 http://localhost:5173 을 엽니다.

   ```bash
   cd web
   npm install
   npm run dev
   ```

서버 테스트는 DB를 켠 상태에서 `server` 폴더의 `npm test`로 실행합니다.

## API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 서버와 DB 상태 |
| GET | `/api/sites` | 시설물 목록 |
| GET | `/api/sites/:id` | 시설물 1개 상세 |
| GET | `/api/sites/nearby?lat=&lon=&radius=` | 반경(m) 안의 시설물을 가까운 순으로 조회 |
| GET | `/api/sites.geojson` | 시설물 전체를 GeoJSON으로 조회 |
| GET | `/api/access-points` | 한강공원 나들목 목록 |
| GET | `/api/access-points.geojson` | 나들목 전체를 GeoJSON으로 조회 |
| GET | `/tiles/...` | 3D Tiles 타일셋 정적 파일(`tileset.json`, `.glb`) |

응답 형식과 에러 규칙은 [docs/api.md](docs/api.md)에 있습니다. 이 문서의 프리셋 API는 다음 단계 설계이며 아직 구현하지 않았습니다.

## 폴더 구조

```text
├─ server/                 Express 서버
│  ├─ db/                  schema.sql(테이블·인덱스), seed.sql(교량 데이터)
│  ├─ src/routes/          API와 SQL
│  ├─ tiles/               3D Tiles 타일셋(스크립트가 만듦)
│  └─ test/                자동 테스트
├─ web/                    React 웹
│  ├─ public/models/       3D 모델(원본·최적화)
│  ├─ scripts/             모델 최적화, 3D Tiles 생성 스크립트
│  └─ src/
│     ├─ api/              서버 API 호출
│     ├─ components/       지도, 패널, 시설물 목록
│     └─ config/           카메라·색상 설정값(map.ts), 모델 배치 값(modelPlacements.json)
├─ data/                   공간데이터
│  ├─ raw/                 원본 CSV(수정하지 않음)
│  ├─ processed/           정리한 CSV(스크립트가 만듦)
│  └─ scripts/             Python 적재 스크립트
├─ docs/                   API 명세, 출처, 개발 기록, 화면 이미지
└─ docker-compose.yml      PostGIS 실행 설정, GDAL 도구
```

## 개발 기록

Claude Code(AI 코딩 도구)와 함께 개발했습니다. 단계별로 요청한 것, AI가 만든 것, 직접 확인한 것, 해결한 문제를 [docs/dev-log.md](docs/dev-log.md)에 정리했습니다.
