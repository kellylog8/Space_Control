import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createTestPool } from "./testDb.js";

const pool = createTestPool();
const app = createApp(pool);

afterAll(() => pool.end());

describe("GET /api/access-points", () => {
  it("나들목을 가나다순으로, 한글이 깨지지 않게 돌려준다", async () => {
    const res = await request(app).get("/api/access-points");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/charset=utf-8/);
    expect(res.body.map((point: { name: string }) => point.name)).toEqual([
      "반포 세빛섬나들목 (보도)",
      "양화 노들길나들목 (보도, 당산역 방향)",
      "잠실 종합운동장나들목 (보도)",
    ]);
  });

  it("속성과 위도·경도를 돌려준다", async () => {
    const res = await request(app).get("/api/access-points");
    const dangsan = res.body.find((point: { id: number }) => point.id === 9761);

    expect(dangsan).toEqual({
      id: 9761,
      name: "양화 노들길나들목 (보도, 당산역 방향)",
      park: "양화한강공원",
      district: "영등포구",
      address: "당산동6가 91-43",
      location_note: "2호선 당산역 4번 출구",
      status: "운영중",
      usage_period: "연중",
      base_date: "2026-10-01", // 시간대 때문에 하루 밀린 '...T15:00:00.000Z' 형태가 아니어야 한다.
      latitude: 37.53511935,
      longitude: 126.9040975,
    });
  });

  it("모든 좌표가 서울 범위다 (위도·경도를 뒤바꿔 저장하면 실패한다)", async () => {
    const res = await request(app).get("/api/access-points");

    for (const point of res.body) {
      expect(point.latitude).toBeGreaterThan(37.4);
      expect(point.latitude).toBeLessThan(37.7);
      expect(point.longitude).toBeGreaterThan(126.7);
      expect(point.longitude).toBeLessThan(127.3);
    }
  });

  it("비어 있는 값은 null로 돌려준다", async () => {
    const res = await request(app).get("/api/access-points");
    const jamsil = res.body.find((point: { id: number }) => point.id === 9777);

    expect(jamsil.address).toBeNull();
    expect(jamsil.location_note).toBeNull();
  });
});

describe("GET /api/access-points.geojson", () => {
  it("FeatureCollection을 GeoJSON 미디어 타입으로 돌려준다", async () => {
    const res = await request(app).get("/api/access-points.geojson");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/geo\+json/);
    expect(res.body.type).toBe("FeatureCollection");
    expect(res.body.features).toHaveLength(3);
  });

  it("좌표는 [경도, 위도] 순서이고, properties에는 id·geom 없이 속성만 들어 있다", async () => {
    const res = await request(app).get("/api/access-points.geojson");
    const sebit = res.body.features.find((f: { id: number }) => f.id === 10093);

    expect(sebit).toEqual({
      type: "Feature",
      id: 10093,
      geometry: { type: "Point", coordinates: [126.9951, 37.508419] },
      properties: {
        name: "반포 세빛섬나들목 (보도)",
        park: "반포한강공원",
        district: "서초구",
        address: "반포동 115-11",
        location_note: "반포제2~3주차장 사이",
        status: "운영중",
        usage_period: "연중",
        base_date: "2026-10-01",
      },
    });
  });

  it("나들목이 없으면 빈 features 배열을 돌려준다", async () => {
    // 트랜잭션 안에서만 지우고 되돌려서 다른 테스트에 영향을 주지 않는다.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM access_points");
      const emptyApp = createApp(client as unknown as typeof pool);
      const res = await request(emptyApp).get("/api/access-points.geojson");

      expect(res.body).toEqual({ type: "FeatureCollection", features: [] });
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  });
});
