-- 한강 교량 6개. 좌표는 교량 중앙 부근의 근사값이다.
-- 주의: ST_MakePoint는 (경도, 위도) 순서다. (x, y) 순서라서 흔히 말하는 '위도, 경도'와 반대다.
-- model_url은 3D 모델 경로다. glTF(.glb, web/public 기준) 또는 3D Tiles(tileset.json, 서버의 /tiles 기준).
-- 모델이 없는 교량은 NULL로 둔다. 반포대교는 web/scripts/build-tileset.mjs로 만든 타일셋을 쓴다.
-- 속성 값의 출처와 NULL로 둔 이유는 docs/credits.md에 있다.
INSERT INTO sites
  (id, name, category, geom, model_url, completed_year, length_m, width_m, bridge_type, manager)
VALUES
  ('mapo-bridge', '마포대교', 'bridge',
   ST_SetSRID(ST_MakePoint(126.9365, 37.5335), 4326)::geography, NULL,
   2005, 1390, NULL, '강상자형교', '서울특별시 교량안전과'),
  ('hangang-bridge', '한강대교', 'bridge',
   ST_SetSRID(ST_MakePoint(126.9588, 37.5176), 4326)::geography, NULL,
   NULL, 840.9, NULL, '강판형교, 타이드 아치교', '서울특별시 교량안전과'),
  ('banpo-bridge', '반포대교', 'bridge',
   ST_SetSRID(ST_MakePoint(126.9959, 37.5154), 4326)::geography, '/tiles/banpo-bridge/tileset.json',
   1982, 1490, 25, '강상자형교', '서울특별시 교량안전과'),
  ('seongsu-bridge', '성수대교', 'bridge',
   ST_SetSRID(ST_MakePoint(127.0350, 37.5373), 4326)::geography, NULL,
   1997, 1160, 35, '게르버 트러스교, 강판형교', '서울특별시 교량안전과'),
  ('jamsil-bridge', '잠실대교', 'bridge',
   ST_SetSRID(ST_MakePoint(127.0920, 37.5240), 4326)::geography, NULL,
   2004, 1280, 35, '강판형교', '서울특별시 교량안전과'),
  ('olympic-bridge', '올림픽대교', 'bridge',
   ST_SetSRID(ST_MakePoint(127.1035, 37.5335), 4326)::geography, NULL,
   1990, NULL, 30, '사장교, PSC 상자형교', '서울특별시 교량안전과')
-- 이미 있는 행은 이 파일의 값으로 갱신한다(EXCLUDED = 넣으려던 새 값).
-- 왜: 좌표나 속성을 고친 뒤 DB를 지우지 않고 이 파일만 다시 실행하면 된다.
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  geom = EXCLUDED.geom,
  model_url = EXCLUDED.model_url,
  completed_year = EXCLUDED.completed_year,
  length_m = EXCLUDED.length_m,
  width_m = EXCLUDED.width_m,
  bridge_type = EXCLUDED.bridge_type,
  manager = EXCLUDED.manager;
