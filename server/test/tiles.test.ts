import { readFile } from "node:fs/promises";
import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp, TILES_DIR } from "../src/app.js";
import { createTestPool } from "./testDb.js";

// 정적 파일 제공만 확인하므로 DB 쿼리는 일어나지 않지만, createApp이 풀을 받으므로 테스트용 풀을 넘긴다.
const pool = createTestPool();
const app = createApp(pool);

afterAll(() => pool.end());

// supertest는 응답 본문을 기본으로 Buffer로 모으지 않으므로, 바이너리 비교용으로 직접 모은다.
function binaryParser(res: NodeJS.ReadableStream, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on("data", (chunk: Buffer) => chunks.push(chunk));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
}

describe("GET /tiles/...", () => {
  it("tileset.json을 3D Tiles 1.1 JSON으로 돌려준다", async () => {
    const res = await request(app).get("/tiles/banpo-bridge/tileset.json");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    expect(res.body.asset.version).toBe("1.1");
    expect(res.body.root.transform).toHaveLength(16);
  });

  it("LOD 2단계: 루트는 가벼운 lod0, 자식은 지금 모델 lod1이다", async () => {
    const { body } = await request(app).get("/tiles/banpo-bridge/tileset.json");
    const { root } = body;

    expect(root.content.uri).toBe("lod0.glb");
    expect(root.refine).toBe("REPLACE");
    expect(root.children).toHaveLength(1);
    expect(root.children[0].content.uri).toBe("lod1.glb");
    // 자세할수록 오차가 작아야 한다: 타일셋 > lod0 > lod1(0)
    expect(body.geometricError).toBeGreaterThan(root.geometricError);
    expect(root.geometricError).toBeGreaterThan(0);
    expect(root.children[0].geometricError).toBe(0);
  });

  it.each(["lod0.glb", "lod1.glb"])("타일 콘텐츠 %s를 glTF 바이너리로 돌려준다", async (file) => {
    const res = await request(app).get(`/tiles/banpo-bridge/${file}`).buffer(true).parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("model/gltf-binary");
    // 디스크의 파일과 바이트가 같은지 확인한다. GLB 파일은 'glTF' 4글자로 시작한다.
    const onDisk = await readFile(`${TILES_DIR}/banpo-bridge/${file}`);
    expect(res.body.subarray(0, 4).toString("ascii")).toBe("glTF");
    expect(Buffer.compare(res.body, onDisk)).toBe(0);
  });

  it("없는 파일이면 api.md 에러 형식으로 404를 돌려준다", async () => {
    const res = await request(app).get("/tiles/banpo-bridge/no-such-file.glb");

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  it("'..'로 tiles 폴더 밖의 파일을 읽을 수 없다", async () => {
    // %2e%2e = '..'. 그대로 쓰면 요청을 보내기 전에 경로가 정리되므로 인코딩해서 보낸다.
    const res = await request(app).get("/tiles/%2e%2e/package.json");

    expect(res.status).toBe(404);
    expect(res.text).not.toContain("space-control-server");
  });
});
