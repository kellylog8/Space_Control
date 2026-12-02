import { Router } from "express";

// GET /api/health — 서버가 살아 있는지 확인한다.
// db는 A2에서 PostgreSQL을 붙이기 전까지 "not_configured"로 둔다.
// A2 이후에는 DB에 간단한 쿼리를 보내 "ok" / "error"를 돌려주고, 실패하면 503으로 바꾼다.
export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.json({
    status: "ok",
    uptime: process.uptime(), // 서버 프로세스가 켜진 뒤 지난 시간(초)
    db: "not_configured",
  });
});
