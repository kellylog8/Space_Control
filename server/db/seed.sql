-- 한강 교량 6개. 좌표는 교량 중앙 부근의 근사값이다.
-- 주의: ST_MakePoint는 (경도, 위도) 순서다. (x, y) 순서라서 흔히 말하는 '위도, 경도'와 반대다.
-- model_url은 web/public 기준 경로다. 모델이 없는 교량은 NULL로 둔다.
INSERT INTO sites (id, name, category, geom, model_url) VALUES
  ('mapo-bridge',    '마포대교',   'bridge', ST_SetSRID(ST_MakePoint(126.9365, 37.5335), 4326)::geography, NULL),
  ('hangang-bridge', '한강대교',   'bridge', ST_SetSRID(ST_MakePoint(126.9588, 37.5176), 4326)::geography, NULL),
  ('banpo-bridge',   '반포대교',   'bridge', ST_SetSRID(ST_MakePoint(126.9959, 37.5154), 4326)::geography, '/models/bridge.optimized.glb'),
  ('seongsu-bridge', '성수대교',   'bridge', ST_SetSRID(ST_MakePoint(127.0350, 37.5373), 4326)::geography, NULL),
  ('jamsil-bridge',  '잠실대교',   'bridge', ST_SetSRID(ST_MakePoint(127.0920, 37.5240), 4326)::geography, NULL),
  ('olympic-bridge', '올림픽대교', 'bridge', ST_SetSRID(ST_MakePoint(127.1035, 37.5335), 4326)::geography, NULL)
-- 이미 있는 행은 이 파일의 값으로 갱신한다(EXCLUDED = 넣으려던 새 값).
-- 왜: 좌표나 model_url을 고친 뒤 DB를 지우지 않고 이 파일만 다시 실행하면 된다.
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  geom = EXCLUDED.geom,
  model_url = EXCLUDED.model_url;
