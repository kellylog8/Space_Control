# 외부 자료 출처

## 교량 속성 정보

`server/db/seed.sql`의 준공연도, 총길이, 폭, 교량 형식, 관리기관에 쓴 자료다. 2026-12-02에 확인했다.

| 구분 | 자료 |
| --- | --- |
| 기준 자료 | 서울특별시, [한강상 교량 현황](https://news.seoul.go.kr/safe/archives/29950) 첨부 "한강교량 통계자료(2025.12.31)" |
| 비교 자료 | 한국어 위키백과 [마포대교](https://ko.wikipedia.org/wiki/마포대교), [한강대교](https://ko.wikipedia.org/wiki/한강대교), [반포대교](https://ko.wikipedia.org/wiki/반포대교), [성수대교](https://ko.wikipedia.org/wiki/성수대교), [잠실대교](https://ko.wikipedia.org/wiki/잠실대교), [올림픽대교](https://ko.wikipedia.org/wiki/올림픽대교) |

서울시 자료의 이용 조건은 공공누리 제4유형(출처표시, 상업적 이용금지, 변경금지)이다.
원본 파일과 표는 저장소에 넣지 않았고 필요한 수치만 옮겼다. 위키백과는 CC BY-SA 4.0이며, 문장을 옮기지 않고 수치를 비교하는 데만 썼다.

**값을 정한 기준**
- 서울시 자료를 우선한다. 기준이 애매하거나 하나의 값으로 정할 수 없으면 `NULL`로 둔다.
- 준공연도는 서울시 자료의 공사기간이 끝난 해다. 다시 짓거나 넓힌 다리는 **처음 준공한 해와 다르다.**
- 교량 형식은 서울시 자료의 약어를 우리말로 옮겼다. (S.T BOX GIR = 강상자형교, S.T PL GIR = 강판형교, PSC BOX GIR = PSC 상자형교, GERBER TRUSS = 게르버 트러스교, TIED ARCH = 타이드 아치교)
- 관리기관은 서울시 자료에 "교량안전과"로 적혀 있어 "서울특별시 교량안전과"로 썼다.

| 교량 | 준공연도 | 총길이(m) | 폭(m) | 참고 |
| --- | --- | --- | --- | --- |
| 마포대교 | 2005 | 1,390 | NULL | 1970년에 처음 개통했고, 상·하류 다리를 1996~2005년에 다시 지었다. 폭은 다리마다 22.75m로 따로 적혀 있고 전체 폭은 없다. |
| 한강대교 | NULL | 840.9 | NULL | 구교(1930, 1937)와 신교(1982)의 공사기간이 따로 있어 한 해로 정할 수 없다. 길이는 구교 840.9m, 신교 840m이고 위키백과는 1,005m다. 폭은 다리마다 20.95~23.7m이고 전체 폭은 없다. |
| 반포대교 | 1982 | 1,490 | 25 | 서울시 자료의 1,070m에 접속교 420m를 더한 값이며, 위키백과의 1,490m와 같다. |
| 성수대교 | 1997 | 1,160 | 35 | 1979년 준공한 다리가 1994년 붕괴해 다시 지은 해다. 폭은 28~35m 중 최댓값이며 위키백과의 35m와 같다. |
| 잠실대교 | 2004 | 1,280 | 35 | 1972년에 처음 준공했고, 2004년은 확장 공사가 끝난 해다. 위키백과의 폭은 25m다. |
| 올림픽대교 | 1990 | NULL | 30 | 길이가 서울시 자료는 "1,470m(접240)", 위키백과는 1,225m·1,470m·1,770m다. 접속교 포함 여부가 분명하지 않아 비웠다. 위키백과의 준공은 1989년이다. |

## 한강공원 나들목

`access_points` 테이블(지도의 초록색 마름모)에 쓴 자료다. 2026-12-09에 확인했다.

| 항목 | 내용 |
| --- | --- |
| 자료 | 서울특별시, [서울시 한강공원 접근시설(나들목) 현황](https://data.seoul.go.kr/dataList/OA-23135/S/1/datasetView.do) (서울 열린데이터광장 OA-23135). 공공데이터포털에도 [같은 자료](https://www.data.go.kr/data/15177958/fileData.do)가 있다. |
| 제공 기관 | 서울특별시 미래한강본부 치수과 |
| 기준일 | 2026-10-01 (CSV의 기준일 컬럼) |
| 이용 조건 | 공공누리 제1유형(출처표시) |
| 원본 파일 | `data/raw/한강공원 접근시설(나들목) 현황.csv` (수정하지 않음) |
| 처리 결과 | `data/processed/access_points.csv`, DB `access_points` 테이블 |

**처리한 내용** (`data/scripts/load_access_points.py`)
- 원본에 좌표계가 적혀 있지 않다. 값이 위도 37.5, 경도 126.8~127.2 범위라서 TM 좌표(미터)가 아닌 경위도(도)이고, 역 출구처럼 위치가 분명한 지점이 WGS84 지도와 맞아서 **WGS84(EPSG:4326)** 로 판단했다. (구 Bessel 경위도였다면 서울에서 약 300m 어긋난다.)
- 원본은 **좌표X에 위도, 좌표Y에 경도**가 들어 있다. GIS의 보통 관례(X=경도)와 반대라서 컬럼 이름을 바로잡았다.
- 일련번호 10093(반포 세빛섬나들목)은 좌표가 `37.303031, 126.594236`으로 화성 앞바다를 가리킨다. 도·분·초(37°30'30.31", 126°59'42.36")를 십진수처럼 적은 것으로 보고 `37.508419, 126.995100`으로 바꿨다. 바꾼 위치는 세빛섬 부근 반포한강공원이다.
- 문의처, 운영업체 등 지도에 쓰지 않는 컬럼은 넣지 않았다. 겹친 공백은 하나로 줄였다.

## 3D 모델

### Bridge

| 항목 | 내용 |
| --- | --- |
| 제목 | Bridge |
| 제작자 | [Maxim Samsonkin](https://sketchfab.com/Maximus159) |
| 원본 | https://sketchfab.com/3d-models/bridge-346220b3831141a19bd8911bdbb823f4 |
| 라이선스 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 원본 파일 | `web/public/models/bridge.glb` (수정하지 않음) |
| 수정한 파일 | `web/public/models/bridge.optimized.glb` |
| 3D Tiles | `server/tiles/banpo-bridge/` (`lod0.glb`, `lod1.glb`, `tileset.json`) |
| 사용한 곳 | Cesium 지도의 반포대교 위치 (3D Tiles 타일셋으로 불러옴) |

**변경한 내용** (`web/scripts/optimize-model.mjs`로 처리)
- 모델의 바닥 중앙을 원점으로 이동
- 쓰이지 않는 UV 좌표 제거, 중복 정점 합치기
- 메시 13개를 1개로 합치기
- 정점 좌표 양자화와 meshopt 압축(`EXT_meshopt_compression`)

**3D Tiles로 바꾸면서 변경한 내용** (`web/scripts/build-tileset.mjs`로 처리)
- `lod1.glb`: `bridge.optimized.glb`를 바이트 그대로 복사했다(변경 없음).
- `lod0.glb`: meshoptimizer로 삼각형을 57,456개에서 1,148개(2%)로 줄였다. 상판 위 가로등 기둥 같은 가는 부분은 사라진다. 멀리서만 쓰는 모델이다.
- `tileset.json`: 위치·방향·크기를 타일셋의 transform으로 넣었다. 모델 파일 자체는 회전하거나 확대하지 않았다.

지도에서는 실제 다리에 맞춰 회전하고 확대해서 표시한다(`web/src/config/modelPlacements.json`).
반포대교를 본뜬 모델이 아니라 일반 교량 모델이므로 실제 모양과는 다르다.

**표시 문구** (화면이나 발표 자료에 쓸 때)

> "Bridge" by Maxim Samsonkin, licensed under CC BY 4.0. Modified (optimized, recentered, simplified for level of detail, and converted to 3D Tiles).
