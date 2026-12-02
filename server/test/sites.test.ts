import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createTestPool } from "./testDb.js";

const pool = createTestPool();
const app = createApp(pool);

afterAll(() => pool.end());

describe("GET /api/sites", () => {
  it("교량 6개를 위도·경도와 함께 돌려준다", async () => {
    const res = await request(app).get("/api/sites");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(6);
    for (const site of res.body) {
      expect(site.category).toBe("bridge");
      // 서울 범위인지 확인한다. 위도와 경도를 뒤바꿔 저장하면 여기서 걸린다.
      expect(site.latitude).toBeGreaterThan(37.4);
      expect(site.latitude).toBeLessThan(37.7);
      expect(site.longitude).toBeGreaterThan(126.7);
      expect(site.longitude).toBeLessThan(127.3);
    }
  });

  it("이름을 가나다순으로 정렬한다", async () => {
    const res = await request(app).get("/api/sites");

    expect(res.body.map((site: { name: string }) => site.name)).toEqual([
      "마포대교",
      "반포대교",
      "성수대교",
      "올림픽대교",
      "잠실대교",
      "한강대교",
    ]);
  });
});

describe("GET /api/sites/:id", () => {
  it("사이트 1개를 돌려준다", async () => {
    const res = await request(app).get("/api/sites/banpo-bridge");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: "banpo-bridge",
      name: "반포대교",
      category: "bridge",
      latitude: expect.any(Number),
      longitude: expect.any(Number),
      model_url: "/models/bridge.optimized.glb",
      created_at: expect.any(String),
    });
  });

  it("없는 id면 404를 돌려준다", async () => {
    const res = await request(app).get("/api/sites/no-such-bridge");

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("site_not_found");
  });

  it("SQL 조각을 넣어도 값으로만 취급한다", async () => {
    const res = await request(app).get(`/api/sites/${encodeURIComponent("' OR '1'='1")}`);

    expect(res.status).toBe(404);
  });
});

describe("GET /api/sites/nearby", () => {
  // 시드 좌표를 조정해도 깨지지 않게, 기준점은 반포대교의 좌표를 조회해서 쓴다.
  async function nearBanpo(radius: number) {
    const { body: banpo } = await request(app).get("/api/sites/banpo-bridge");
    return request(app)
      .get("/api/sites/nearby")
      .query({ lat: banpo.latitude, lon: banpo.longitude, radius });
  }

  it("반경 안의 사이트만 돌려준다", async () => {
    const res = await nearBanpo(500);

    expect(res.status).toBe(200);
    expect(res.body.map((site: { id: string }) => site.id)).toEqual(["banpo-bridge"]);
    expect(res.body[0].distance).toBeCloseTo(0, 1);
  });

  it("가까운 순으로 정렬하고 거리를 미터로 돌려준다", async () => {
    const res = await nearBanpo(50_000);
    const distances: number[] = res.body.map((site: { distance: number }) => site.distance);

    expect(distances).toHaveLength(6);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    // 반포대교에서 한강대교까지는 약 3km다. 단위가 '도'였다면 0.03 정도가 나온다.
    const hangang = res.body.find((site: { id: string }) => site.id === "hangang-bridge");
    expect(hangang.distance).toBeGreaterThan(2_500);
    expect(hangang.distance).toBeLessThan(4_500);
  });

  it("반경 안에 아무것도 없으면 빈 배열을 돌려준다", async () => {
    const res = await request(app).get("/api/sites/nearby?lat=35.1&lon=129.0&radius=1000"); // 부산

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it.each([
    ["값이 없음", ""],
    ["숫자가 아님", "lat=abc&lon=127&radius=1000"],
    ["빈 값", "lat=&lon=127&radius=1000"],
    ["위도 범위 초과", "lat=91&lon=127&radius=1000"],
    ["경도 범위 초과", "lat=37&lon=181&radius=1000"],
    ["반경이 0", "lat=37&lon=127&radius=0"],
    ["반경이 너무 큼", "lat=37&lon=127&radius=100001"],
  ])("잘못된 요청이면 400을 돌려준다: %s", async (_name, query) => {
    const res = await request(app).get(`/api/sites/nearby?${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: "invalid_query", message: expect.any(String) },
    });
  });
});
