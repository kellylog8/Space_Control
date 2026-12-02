import { Router } from "express";
import type { Pool } from "pg";
import { z } from "zod";

// 세 API가 같은 모양으로 응답하도록 SELECT 컬럼을 한곳에 둔다. (사용자 입력이 들어가지 않는 고정 문자열)
// ST_Y = 위도, ST_X = 경도. 이 함수들은 geometry만 받으므로 geography를 변환해서 넘긴다.
const SITE_COLUMNS = `
  id, name, category,
  ST_Y(geom::geometry) AS latitude,
  ST_X(geom::geometry) AS longitude,
  completed_year, length_m, width_m, bridge_type, manager,
  model_url, created_at`;

// 쿼리스트링은 항상 문자열로 온다. 빈 값("")은 Number("")가 0이 되어 통과해 버리므로 먼저 막는다.
const numberParam = z.string().trim().min(1, "값이 비어 있습니다").pipe(z.coerce.number());

const nearbyQuery = z.object({
  lat: numberParam.pipe(z.number().min(-90).max(90)),
  lon: numberParam.pipe(z.number().min(-180).max(180)),
  radius: numberParam.pipe(z.number().positive().max(100_000)), // 미터. 실수로 전 세계를 조회하지 않게 100km로 제한
});

const NEARBY_SQL = `
  -- $1 = 경도, $2 = 위도, $3 = 반경(m). ST_MakePoint는 (x, y) = (경도, 위도) 순서다.
  WITH origin AS (
    SELECT ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography AS point
  )
  SELECT ${SITE_COLUMNS},
    -- ST_Distance: 실제 거리를 계산한다. 양쪽이 geography라서 결과가 '미터'다.
    -- 반경 안으로 걸러진 행에만 계산하고, 응답 값과 정렬에 함께 쓴다.
    ST_Distance(geom, origin.point) AS distance
  FROM sites, origin
  -- ST_DWithin: 반경 안에 있는지 판단한다. GIST 인덱스로 후보를 먼저 추린 뒤 후보만 정확히 검사한다.
  -- WHERE ST_Distance(...) <= $3 로 써도 결과는 같지만,
  -- 인덱스를 못 써서 모든 행의 거리를 계산하므로 데이터가 많아질수록 느려진다.
  WHERE ST_DWithin(geom, origin.point, $3)
  ORDER BY distance`;

export function createSitesRouter(pool: Pool) {
  const router = Router();

  router.get("/", async (_req, res) => {
    // COLLATE "C": 유니코드 코드 순서로 정렬한다. 한글 음절은 코드 순서가 곧 가나다순이다.
    // DB 기본 정렬 규칙(en_US)은 한글을 가나다순으로 정렬해 주지 않는다.
    const { rows } = await pool.query(`SELECT ${SITE_COLUMNS} FROM sites ORDER BY name COLLATE "C"`);
    res.json(rows);
  });

  // 반드시 "/:id"보다 먼저 등록한다. Express는 등록 순서대로 찾으므로,
  // 뒤에 두면 "nearby"가 id로 해석된다.
  router.get("/nearby", async (req, res) => {
    const parsed = nearbyQuery.safeParse(req.query);
    if (!parsed.success) {
      const message = parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join(", ");
      res.status(400).json({ error: { code: "invalid_query", message } });
      return;
    }

    const { lat, lon, radius } = parsed.data;
    const { rows } = await pool.query(NEARBY_SQL, [lon, lat, radius]);
    res.json(rows);
  });

  router.get("/:id", async (req, res) => {
    // 값은 $1로 따로 보낸다(파라미터 바인딩). 입력이 SQL 문장으로 해석되지 않아 SQL 인젝션을 막는다.
    const { rows } = await pool.query(`SELECT ${SITE_COLUMNS} FROM sites WHERE id = $1`, [
      req.params.id,
    ]);
    if (rows.length === 0) {
      res.status(404).json({
        error: { code: "site_not_found", message: `사이트를 찾을 수 없습니다: ${req.params.id}` },
      });
      return;
    }
    res.json(rows[0]);
  });

  return router;
}
