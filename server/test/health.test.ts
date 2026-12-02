import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createPool } from "../src/db.js";
import { createTestPool, loadDbConfig } from "./testDb.js";

// createApp()만 만들어 supertest에 넘긴다. 실제 서버 포트(3000)는 열지 않는다.
const pool = createTestPool();
const app = createApp(pool);

afterAll(() => pool.end());
afterEach(() => vi.restoreAllMocks());

describe("GET /api/health", () => {
  it("DB가 연결되면 200과 db: ok를 돌려준다", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", uptime: expect.any(Number), db: "ok" });
  });

  it("DB에 접속할 수 없으면 503과 db: error를 돌려준다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {}); // 의도한 에러 로그는 숨긴다.
    // 아무도 듣지 않는 포트로 접속하게 해서 DB가 꺼진 상황을 만든다.
    const deadPool = createPool({ ...loadDbConfig(), host: "127.0.0.1", port: 1 });

    const res = await request(createApp(deadPool)).get("/api/health");
    await deadPool.end();

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "error", uptime: expect.any(Number), db: "error" });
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
