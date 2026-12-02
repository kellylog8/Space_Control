import { Router } from "express";
import type { Pool } from "pg";

// GET /api/health — 서버와 DB가 살아 있는지 확인한다.
export function createHealthRouter(pool: Pool) {
  const router = Router();

  router.get("/", async (_req, res) => {
    let dbOk = true;
    try {
      // 테이블과 상관없이 "접속해서 쿼리가 되는지"만 보는 가장 가벼운 쿼리.
      await pool.query("SELECT 1");
    } catch (err) {
      console.error("health: DB 확인 실패:", err);
      dbOk = false;
    }

    // DB가 죽으면 503. 왜: 모니터링 도구는 본문보다 상태 코드로 정상 여부를 판단한다.
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? "ok" : "error",
      uptime: process.uptime(), // 서버 프로세스가 켜진 뒤 지난 시간(초)
      db: dbOk ? "ok" : "error",
    });
  });

  return router;
}
