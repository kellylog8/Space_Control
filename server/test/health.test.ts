import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

// createApp()만 만들어 supertest에 넘긴다. 실제 포트는 열지 않는다.
const app = createApp();

describe("GET /api/health", () => {
  it("200과 서버 상태를 돌려준다", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body.status).toBe("ok");
    expect(typeof res.body.uptime).toBe("number");
    expect(res.body.db).toBe("not_configured");
  });
});

describe("없는 경로", () => {
  it("404와 api.md의 에러 형식을 돌려준다", async () => {
    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: "not_found", message: expect.any(String) },
    });
  });
});
