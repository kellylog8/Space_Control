# data — 공간데이터 원본과 처리 스크립트

| 폴더 | 내용 |
| --- | --- |
| `raw/` | 내려받은 원본. **수정하지 않는다.** 새 버전을 받으면 파일을 바꿔 넣기만 한다. |
| `processed/` | 스크립트가 만든 정리 결과. 직접 고치지 않고, 바꿀 일이 있으면 스크립트를 고쳐 다시 만든다. |
| `scripts/` | Python 처리 스크립트. 표준 라이브러리만 쓰고, GDAL은 Docker 컨테이너(`docker-compose.yml`의 `gdal` 서비스)로 실행한다. |

## 한강공원 나들목 → `access_points` 테이블

**준비물**: Python 3.10 이상, Docker. `server/.env`가 있어야 한다(DB 접속 정보를 여기서 읽는다).

```bash
docker compose up -d --wait               # DB 실행
python data/scripts/load_access_points.py # 저장소 맨 위 폴더에서 실행
```

처음 실행할 때 GDAL 이미지(`ghcr.io/osgeo/gdal:ubuntu-small-3.13.1`)를 내려받는다.

**처리 순서**

```mermaid
flowchart LR
  Raw["raw/*.csv<br/>UTF-8 BOM, X=위도·Y=경도"] -->|"Python: 검사·정리"| Processed["processed/access_points.csv<br/>UTF-8, longitude·latitude"]
  Processed -->|"ogr2ogr (GDAL)<br/>-s_srs / -t_srs EPSG:4326"| Staging[("access_points_staging")]
  Staging -->|"트랜잭션: 비우고 다시 채움"| Table[("access_points<br/>geography(Point, 4326)")]
```

1. **검사·정리 (Python)**: 원본을 `utf-8-sig`로 읽는다. 필수 값(일련번호, 시설명, 공원명, 구)과 일련번호 중복을 확인하고, 좌표X·좌표Y를 위도·경도로 바로잡는다. 좌표가 서울 한강 주변 범위를 벗어나면 도·분·초로 다시 읽어 보고, 그래도 범위 밖이면 제외한다. 보정하거나 제외한 행은 화면에 출력한다.
2. **적재 (GDAL)**: `ogr2ogr`가 정리한 CSV의 경도·위도 컬럼으로 Point를 만들고 좌표계를 지정해 임시 테이블에 넣는다. 원본이 이미 EPSG:4326이라 좌표값은 바뀌지 않는다. 다른 자료가 TM 좌표(예: EPSG:5186)로 오면 스크립트의 `SOURCE_SRS`만 바꾸면 GDAL이 변환한다.
3. **반영 (SQL)**: 한 트랜잭션에서 `access_points`를 비우고 임시 테이블 내용으로 다시 채운 뒤 임시 테이블을 지운다. 여러 번 실행해도 행이 늘지 않고, 원본에서 빠진 나들목은 DB에서도 빠진다.
4. **확인**: 적재 건수가 정리한 CSV의 행 수와 다르면 실패로 끝난다.

**한글 인코딩**
- 원본: BOM이 붙은 UTF-8. 다른 인코딩(CP949 등)이면 스크립트가 바로 멈춘다.
- 정리한 CSV: BOM 없는 UTF-8. GDAL CSV 드라이버의 기본값이다.
- DB 접속은 `PGCLIENTENCODING=UTF8`로 하고, Windows에서도 로그가 깨지지 않게 출력을 UTF-8로 맞췄다.

좌표계를 판단한 근거와 출처는 [docs/credits.md](../docs/credits.md#한강공원-나들목)에 있다.
