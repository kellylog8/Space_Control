import { readFile } from "node:fs/promises";
import { createPool } from "../src/db.js";
import { createTestPool, loadDbConfig, TEST_DB_NAME } from "./testDb.js";

// 전체 테스트 전에 한 번 실행된다. 테스트 DB를 만들고 실제 schema.sql·seed.sql을 넣는다.
// 왜: 테스트가 통과하면 두 SQL 파일도 올바르다는 것이 함께 확인된다.
export default async function setup() {
  const adminPool = createPool(loadDbConfig());
  try {
    const { rowCount } = await adminPool.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      TEST_DB_NAME,
    ]);
    // DB 이름은 파라미터 바인딩이 안 되는 자리라 코드에 고정한 상수만 쓴다.
    if (rowCount === 0) await adminPool.query(`CREATE DATABASE ${TEST_DB_NAME}`);
  } catch (err) {
    throw new Error("테스트용 DB를 준비할 수 없습니다. 먼저 docker compose up -d를 실행하세요", {
      cause: err,
    });
  } finally {
    await adminPool.end();
  }

  const testPool = createTestPool();
  try {
    await testPool.query("DROP TABLE IF EXISTS sites, access_points"); // 매번 같은 상태에서 시작한다.
    await testPool.query(await readFile("db/schema.sql", "utf8"));
    await testPool.query(await readFile("db/seed.sql", "utf8"));
    await testPool.query(await readFile("test/fixtures/access_points.sql", "utf8"));
  } finally {
    await testPool.end();
  }
}
