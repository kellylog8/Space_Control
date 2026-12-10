import express, { type ErrorRequestHandler } from "express";
import type { Pool } from "pg";
import { createAccessPointsGeojsonRouter, createAccessPointsRouter } from "./routes/accessPoints.js";
import { createHealthRouter } from "./routes/health.js";
import { createSitesRouter } from "./routes/sites.js";
import { createSitesGeojsonRouter } from "./routes/sitesGeojson.js";

// 앱 "생성"과 포트 "열기"(index.ts)를 분리한다.
// 왜: 테스트에서 실제 포트를 열지 않고 createApp()을 supertest에 바로 넘길 수 있다.
// DB 풀도 밖에서 받는다. 테스트에서는 테스트용 DB의 풀을 넣는다.
export function createApp(pool: Pool) {
  const app = express();

  app.use(express.json());

  app.use("/api/health", createHealthRouter(pool));
  app.use("/api/sites", createSitesRouter(pool));
  app.use("/api/sites.geojson", createSitesGeojsonRouter(pool));
  app.use("/api/access-points", createAccessPointsRouter(pool));
  app.use("/api/access-points.geojson", createAccessPointsGeojsonRouter(pool));

  // 어떤 라우트에도 걸리지 않은 요청 → api.md의 에러 형식으로 404
  app.use((req, res) => {
    res.status(404).json({
      error: { code: "not_found", message: `${req.method} ${req.path} 경로가 없습니다` },
    });
  });

  // 처리 중 던져진 에러 → 500. Express 5는 async 핸들러의 에러도 여기로 넘겨 준다.
  // 내부 에러 내용(스택, SQL 등)은 클라이언트에 보내지 않고 서버 로그에만 남긴다.
  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({
      error: { code: "internal_error", message: "서버 내부 오류가 발생했습니다" },
    });
  };
  app.use(errorHandler);

  return app;
}
