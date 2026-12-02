import { existsSync } from "node:fs";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db.js";

// 개발용 DB(space_control)의 데이터를 건드리지 않도록 테스트는 별도 DB를 쓴다.
export const TEST_DB_NAME = "space_control_test";

export function loadDbConfig() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  return loadConfig().db;
}

export function createTestPool() {
  return createPool({ ...loadDbConfig(), database: TEST_DB_NAME });
}
