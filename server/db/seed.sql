-- 한강 교량 6개. 좌표는 교량 중앙 부근의 근사값이다.
-- 주의: ST_MakePoint는 (경도, 위도) 순서다. (x, y) 순서라서 흔히 말하는 '위도, 경도'와 반대다.
INSERT INTO sites (id, name, category, geom) VALUES
  ('mapo-bridge',    '마포대교',   'bridge', ST_SetSRID(ST_MakePoint(126.9365, 37.5335), 4326)::geography),
  ('hangang-bridge', '한강대교',   'bridge', ST_SetSRID(ST_MakePoint(126.9588, 37.5176), 4326)::geography),
  ('banpo-bridge',   '반포대교',   'bridge', ST_SetSRID(ST_MakePoint(126.9959, 37.5154), 4326)::geography),
  ('seongsu-bridge', '성수대교',   'bridge', ST_SetSRID(ST_MakePoint(127.0350, 37.5373), 4326)::geography),
  ('jamsil-bridge',  '잠실대교',   'bridge', ST_SetSRID(ST_MakePoint(127.0920, 37.5240), 4326)::geography),
  ('olympic-bridge', '올림픽대교', 'bridge', ST_SetSRID(ST_MakePoint(127.1035, 37.5335), 4326)::geography)
-- 다시 실행해도 중복 에러가 나지 않게 한다.
ON CONFLICT (id) DO NOTHING;
