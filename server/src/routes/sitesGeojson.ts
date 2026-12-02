import { Router } from "express";
import type { Pool } from "pg";

const GEOJSON_SQL = `
  SELECT jsonb_build_object(
    'type', 'FeatureCollection',
    -- jsonb_agg: 여러 행을 배열 하나로 모은다. 행이 없으면 NULL이 나오므로 빈 배열로 바꾼다.
    'features', COALESCE(jsonb_agg(
      jsonb_build_object(
        'type', 'Feature',
        'id', id,
        -- ST_AsGeoJSON은 geometry 부분만 '문자열'로 돌려준다.
        -- jsonb로 바꾸지 않으면 객체가 아니라 따옴표로 감싼 문자열로 들어간다.
        'geometry', ST_AsGeoJSON(geom)::jsonb,
        'properties', jsonb_build_object(
          'name', name,
          'category', category,
          'completed_year', completed_year,
          'length_m', length_m,
          'width_m', width_m,
          'bridge_type', bridge_type,
          'manager', manager,
          'model_url', model_url
        )
      ) ORDER BY name COLLATE "C"
    ), '[]'::jsonb)
  ) AS geojson
  FROM sites`;

// GET /api/sites.geojson — QGIS 같은 GIS 도구가 바로 읽을 수 있는 표준 형식(RFC 7946)
export function createSitesGeojsonRouter(pool: Pool) {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { rows } = await pool.query(GEOJSON_SQL);
    // GeoJSON의 정식 미디어 타입. 먼저 정해 두면 res.json이 application/json으로 덮어쓰지 않는다.
    res.type("application/geo+json").json(rows[0].geojson);
  });

  return router;
}
