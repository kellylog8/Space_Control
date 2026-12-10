CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS sites (
  -- 숫자 대신 'banpo-bridge' 같은 문자열. WebSocket 상태의 siteId와 같은 값을 쓴다.
  id         text PRIMARY KEY,
  name       text NOT NULL,
  category   text NOT NULL,
  -- geography: 지구를 타원체로 보고 계산하므로 거리 단위가 '미터'다.
  -- geometry(4326)로 두면 거리가 '도(degree)'로 나와 반경 검색에 맞지 않는다.
  geom       geography(Point, 4326) NOT NULL,
  model_url  text, -- glTF 경로. 모델이 없으면 NULL
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 교량 속성. 공개 자료로 확인하지 못한 값은 NULL로 둔다(0이나 빈 문자열로 채우지 않는다).
-- CREATE TABLE IF NOT EXISTS는 이미 있는 테이블을 바꾸지 않으므로, 기존 DB에도 컬럼이 생기게 ALTER로 추가한다.
ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS completed_year integer CHECK (completed_year > 0),
  -- numeric은 pg 라이브러리가 문자열로 돌려주므로, JSON에서 숫자로 나오도록 double precision을 쓴다.
  ADD COLUMN IF NOT EXISTS length_m       double precision CHECK (length_m > 0),
  ADD COLUMN IF NOT EXISTS width_m        double precision CHECK (width_m > 0),
  ADD COLUMN IF NOT EXISTS bridge_type    text,
  ADD COLUMN IF NOT EXISTS manager        text;

-- 공간 인덱스. ST_DWithin이 모든 행의 거리를 계산하지 않고 후보만 먼저 추리게 해 준다.
CREATE INDEX IF NOT EXISTS sites_geom_idx ON sites USING GIST (geom);

-- 한강공원 나들목(접근시설). 데이터는 seed.sql이 아니라 data/scripts/load_access_points.py가 넣는다.
-- 왜: 원본이 서울시 공공데이터 CSV라서, 좌표 정리와 GDAL 적재 과정을 스크립트로 남겨 다시 실행할 수 있게 한다.
CREATE TABLE IF NOT EXISTS access_points (
  id            integer PRIMARY KEY,  -- 원본의 일련번호. 다시 적재해도 같은 나들목은 같은 id를 갖는다.
  name          text NOT NULL,        -- 시설명
  park          text NOT NULL,        -- 공원명 (예: 반포한강공원)
  district      text NOT NULL,        -- 구
  address       text,                 -- 지번주소
  location_note text,                 -- 위치특징
  status        text,                 -- 현상태 (운영중, 공사중)
  usage_period  text,                 -- 이용기간 (연중, 이용불가 등)
  base_date     date,                 -- 원본 자료의 기준일
  geom          geography(Point, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS access_points_geom_idx ON access_points USING GIST (geom);
