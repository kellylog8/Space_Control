# REST API 명세 (Space Control)

실시간 변경은 WebSocket(`docs/protocol.md`), 저장·조회는 REST로 역할을 나눈다.
DB는 PostgreSQL + PostGIS(`postgis/postgis` 이미지, `docker-compose.yml`로 실행).

## 엔드포인트

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/sites` | 공간(사이트) 목록: id, 이름, 종류, 위도, 경도, 교량 속성, 3D 모델 경로 |
| GET | `/api/sites/:id` | 사이트 1개 상세 |
| GET | `/api/sites.geojson` | 사이트 전체를 GeoJSON `FeatureCollection`으로 조회. PostGIS `ST_AsGeoJSON` 사용 |
| GET | `/api/sites/nearby?lat=&lon=&radius=` | 지점 기준 반경(m) 안의 사이트를 가까운 순으로 조회. PostGIS `ST_DWithin`·`ST_Distance` 사용, 거리(m) 포함 |
| GET | `/api/access-points` | 한강공원 나들목 목록: id, 이름, 공원, 구, 주소, 운영 상태, 위도, 경도 |
| GET | `/api/access-points.geojson` | 나들목 전체를 GeoJSON `FeatureCollection`으로 조회 |
| GET | `/tiles/...` | 3D Tiles 1.1 타일셋 정적 파일 (`tileset.json`, 타일 콘텐츠 `.glb`) |
| GET | `/api/presets` | 저장된 프리셋 목록 |
| POST | `/api/presets` | 현재 상태를 이름을 붙여 프리셋으로 저장 |
| POST | `/api/presets/:id/apply` | 프리셋 적용 → 서버 상태 변경 → WebSocket으로 모두에게 `state` 전파 |
| DELETE | `/api/presets/:id` | 프리셋 삭제 |
| GET | `/api/health` | 서버와 DB 상태 확인 |

### `GET /api/health` 응답

```jsonc
// 200: 서버와 DB 모두 정상
{ "status": "ok", "uptime": 12.3, "db": "ok" }

// 503: DB에 접속할 수 없음
{ "status": "error", "uptime": 12.3, "db": "error" }
```

- `uptime`: 서버 프로세스가 켜진 뒤 지난 시간(초)

### `GET /api/sites`, `GET /api/sites/:id` 응답

목록은 아래 객체의 배열(이름순), 상세는 객체 1개를 돌려준다.

```jsonc
{
  "id": "banpo-bridge",        // WebSocket 상태의 siteId와 같은 값
  "name": "반포대교",
  "category": "bridge",
  "latitude": 37.5154,
  "longitude": 126.9959,
  "completed_year": 1982,      // 준공연도
  "length_m": 1490,            // 총길이(m)
  "width_m": 25,               // 폭(m)
  "bridge_type": "강상자형교", // 교량 형식
  "manager": "서울특별시 교량안전과", // 관리기관
  "model_url": "/tiles/banpo-bridge/tileset.json", // 3D 모델 경로, 없으면 null
  "created_at": "2026-12-02T00:00:00.000Z"
}
```

- `model_url`은 3D 모델 경로다. `.json`으로 끝나면 3D Tiles 타일셋(`/tiles/...`, 서버가 제공), 그 밖에는 glTF 파일(`.glb`, web/public 기준)이다. 웹은 확장자로 불러오는 방식을 고른다.
- 교량 속성 5개(`completed_year` ~ `manager`)는 공개 자료로 확인하지 못했으면 `null`이다. 출처는 [credits.md](credits.md)에 있다.
- 없는 id: 404 `site_not_found`

### `GET /api/sites.geojson` 응답

GIS 표준 형식인 GeoJSON(RFC 7946)이며, `Content-Type`은 `application/geo+json`이다. 이름순으로 정렬한다.

```jsonc
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "id": "banpo-bridge",
      "geometry": { "type": "Point", "coordinates": [126.9959, 37.5154] }, // [경도, 위도] 순서
      "properties": {
        "name": "반포대교",
        "category": "bridge",
        "completed_year": 1982,
        "length_m": 1490,
        "width_m": 25,
        "bridge_type": "강상자형교",
        "manager": "서울특별시 교량안전과",
        "model_url": "/tiles/banpo-bridge/tileset.json"
      }
    }
  ]
}
```

### `GET /api/sites/nearby` 응답

위 객체에 `distance`(기준 지점까지의 거리, m)를 더한 배열을 가까운 순으로 돌려준다. 없으면 빈 배열이다.

- `lat`: -90 ~ 90, `lon`: -180 ~ 180, `radius`: 0보다 크고 100000(100km) 이하. 모두 필수
- 값이 없거나 범위를 벗어남: 400 `invalid_query`

### `GET /api/access-points` 응답

아래 객체의 배열을 이름순으로 돌려준다. 데이터는 `data/scripts/load_access_points.py`가 서울시 공공데이터 CSV에서 넣는다. 출처는 [credits.md](credits.md)에 있다.

```jsonc
{
  "id": 9761,                         // 원본 CSV의 일련번호 (숫자)
  "name": "양화 노들길나들목 (보도, 당산역 방향)",
  "park": "양화한강공원",
  "district": "영등포구",
  "address": "당산동6가 91-43",        // 지번주소, 없으면 null
  "location_note": "2호선 당산역 4번 출구", // 위치특징, 없으면 null
  "status": "운영중",                  // 현상태 (운영중, 공사중)
  "usage_period": "연중",              // 이용기간 (연중, 이용불가 등)
  "base_date": "2026-10-01",          // 원본 자료의 기준일 (YYYY-MM-DD)
  "latitude": 37.53511935,
  "longitude": 126.9040975
}
```

### `GET /api/access-points.geojson` 응답

`Content-Type`은 `application/geo+json`이다. `geometry.coordinates`는 `[경도, 위도]` 순서이고, `properties`에는 위 객체에서 `id`·`latitude`·`longitude`를 뺀 속성이 들어 있다. 나들목이 없으면 `features`는 빈 배열이다.

```jsonc
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "id": 9761,
      "geometry": { "type": "Point", "coordinates": [126.9040975, 37.53511935] },
      "properties": { "name": "양화 노들길나들목 (보도, 당산역 방향)", "park": "양화한강공원", "...": "..." }
    }
  ]
}
```

### `GET /tiles/...` 응답

3D Tiles 타일셋 파일을 그대로 돌려준다(Express 정적 파일). 파일은 `server/tiles/`에 있고 `web/scripts/build-tileset.mjs`가 만든다.

| 경로 | Content-Type | 내용 |
| --- | --- | --- |
| `/tiles/banpo-bridge/tileset.json` | `application/json` | 타일셋 정의. `asset.version`은 `"1.1"`. 루트 타일에 위치·방향·크기(`transform`)가 들어 있다. |
| `/tiles/banpo-bridge/lod0.glb` | `model/gltf-binary` | 루트 타일. 삼각형을 2%로 줄인 가벼운 모델(멀리서 보일 때) |
| `/tiles/banpo-bridge/lod1.glb` | `model/gltf-binary` | 자식 타일. 지금 모델(`bridge.optimized.glb`)과 같은 파일(가까이 갔을 때) |

- 없는 파일, `..`로 폴더 밖을 가리키는 요청: 404 `not_found`

## 데이터 (초안, 구현 시 Claude Code가 설계 이유와 함께 확정)

- `sites`: id, name, category, geom(`geography(Point, 4326)`), completed_year, length_m, width_m, bridge_type, manager(확인하지 못하면 null), model_url(3D 모델 경로: glTF 또는 3D Tiles `tileset.json`, 없으면 null), created_at
  - 위도·경도는 응답할 때 `ST_Y`·`ST_X`로 꺼내서 `latitude`, `longitude`로 돌려준다.
  - geom에는 공간 인덱스(GIST)를 만든다.
  - 초기 데이터는 `server/db/seed.sql`로 넣는다 (실제 지명 기반 예시 사이트 5~8개).
- `access_points`: id(원본 일련번호), name, park, district, address, location_note, status, usage_period, base_date, geom(`geography(Point, 4326)`, GIST 인덱스)
  - 스키마는 `server/db/schema.sql`에 있고, 데이터는 `data/scripts/load_access_points.py`가 넣는다(seed.sql에 없음).
- `presets`: id, name, state(JSON), created_at

## 규칙
- SQL은 파라미터 바인딩으로만 작성한다 (문자열 이어 붙이기 금지).
- 요청 본문은 zod로 검증하고, 실패하면 400과 이유를 돌려준다.
- 에러 응답 형식은 `{ "error": { "code": "...", "message": "..." } }`로 통일한다.
- 이 명세를 바꿔야 하면 먼저 제안하고 승인받은 뒤, 이 문서와 코드를 함께 고친다.
