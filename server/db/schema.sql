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

-- 공간 인덱스. ST_DWithin이 모든 행의 거리를 계산하지 않고 후보만 먼저 추리게 해 준다.
CREATE INDEX IF NOT EXISTS sites_geom_idx ON sites USING GIST (geom);
