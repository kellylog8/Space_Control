import { Router } from "express";
import type { Pool } from "pg";

// 두 API가 같은 속성을 돌려주도록 컬럼을 한곳에 둔다. (사용자 입력이 들어가지 않는 고정 문자열)
// base_date는 date 타입인데, pg가 JS Date로 바꾸면 시간대 때문에 하루 밀린 시각 문자열이 될 수 있어
// DB에서 'YYYY-MM-DD' 문자열로 만들어 보낸다.
const PROPERTY_COLUMNS = `
  name, park, district, address, location_note, status, usage_period,
  to_char(base_date, 'YYYY-MM-DD') AS base_date`;

const LIST_SQL = `
  SELECT id, ${PROPERTY_COLUMNS},
    ST_Y(geom::geometry) AS latitude,
    ST_X(geom::geometry) AS longitude
  FROM access_points
  ORDER BY name COLLATE "C"`; // 한글 가나다순 (sites.ts와 같은 이유)

const GEOJSON_SQL = `
  SELECT jsonb_build_object(
    'type', 'FeatureCollection',
    'features', COALESCE(jsonb_agg(
      jsonb_build_object(
        'type', 'Feature',
        'id', id,
        'geometry', ST_AsGeoJSON(geom)::jsonb, -- [경도, 위도] 순서
        -- to_jsonb(p): 서브쿼리의 행 전체를 {컬럼: 값} 객체로 만든다. id와 geom은 바깥에 따로 넣으므로 뺀다.
        -- 왜: 속성 컬럼을 목록 API와 같은 PROPERTY_COLUMNS 하나로 관리할 수 있다.
        'properties', to_jsonb(p) - 'id' - 'geom'
      ) ORDER BY p.name COLLATE "C"
    ), '[]'::jsonb)
  ) AS geojson
  FROM (SELECT id, geom, ${PROPERTY_COLUMNS} FROM access_points) p`;

// GET /api/access-points — 한강공원 나들목 목록 (지도 표시용)
export function createAccessPointsRouter(pool: Pool) {
  const router = Router();
  router.get("/", async (_req, res) => {
    const { rows } = await pool.query(LIST_SQL);
    res.json(rows);
  });
  return router;
}

// GET /api/access-points.geojson — QGIS 같은 GIS 도구용 표준 형식(RFC 7946)
export function createAccessPointsGeojsonRouter(pool: Pool) {
  const router = Router();
  router.get("/", async (_req, res) => {
    const { rows } = await pool.query(GEOJSON_SQL);
    res.type("application/geo+json").json(rows[0].geojson);
  });
  return router;
}
