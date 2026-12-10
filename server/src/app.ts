import { fileURLToPath } from "node:url";
import express, { type ErrorRequestHandler } from "express";
import type { Pool } from "pg";
import { createAccessPointsGeojsonRouter, createAccessPointsRouter } from "./routes/accessPoints.js";
import { createHealthRouter } from "./routes/health.js";
import { createSitesRouter } from "./routes/sites.js";
import { createSitesGeojsonRouter } from "./routes/sitesGeojson.js";

// 3D Tiles 타일셋 폴더(server/tiles). web/scripts/build-tileset.mjs가 만든다.
// 실행한 폴더(cwd)가 아니라 이 파일 위치를 기준으로 찾는다. 어디서 서버를 켜도 같은 폴더를 가리킨다.
export const TILES_DIR = fileURLToPath(new URL("../tiles", import.meta.url));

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

  // GET /tiles/... — 3D Tiles 정적 파일(tileset.json, .glb). DB를 거치지 않고 파일을 그대로 보낸다.
  // express.static은 '..'로 폴더 밖 파일을 요청하는 것을 막아 준다.
  // 없는 파일이면 다음 미들웨어로 넘어가 아래의 404(api.md 에러 형식)가 응답한다.
  app.use("/tiles", express.static(TILES_DIR));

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
