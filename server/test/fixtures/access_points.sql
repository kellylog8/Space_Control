-- 테스트용 나들목 3건. 실제 데이터는 data/scripts/load_access_points.py가 넣지만,
-- 테스트는 Docker·GDAL 없이 돌아야 하고 결과가 원본 갱신에 흔들리지 않아야 해서 고정 값을 쓴다.
-- 값은 원본 CSV에서 골랐다. ST_MakePoint는 (경도, 위도) 순서다.
INSERT INTO access_points
  (id, name, park, district, address, location_note, status, usage_period, base_date, geom)
VALUES
  (10093, '반포 세빛섬나들목 (보도)', '반포한강공원', '서초구', '반포동 115-11',
   '반포제2~3주차장 사이', '운영중', '연중', '2026-10-01',
   ST_SetSRID(ST_MakePoint(126.9951, 37.508419), 4326)::geography),
  (9761, '양화 노들길나들목 (보도, 당산역 방향)', '양화한강공원', '영등포구', '당산동6가 91-43',
   '2호선 당산역 4번 출구', '운영중', '연중', '2026-10-01',
   ST_SetSRID(ST_MakePoint(126.9040975, 37.53511935), 4326)::geography),
  -- 지번주소·위치특징이 비어 있는 경우를 확인하려고 NULL로 둔 행
  (9777, '잠실 종합운동장나들목 (보도)', '잠실한강공원', '송파구', NULL,
   NULL, '공사중', '이용불가', '2026-10-01',
   ST_SetSRID(ST_MakePoint(127.074629, 37.51820264), 4326)::geography);
