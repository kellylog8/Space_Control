import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  beforeEach(() => {
    vi.stubEnv("POSTGRES_USER", "user");
    vi.stubEnv("POSTGRES_PASSWORD", "password");
    vi.stubEnv("POSTGRES_DB", "db");
  });
  afterEach(() => vi.unstubAllEnvs()); // 바꾼 환경변수를 원래대로 되돌린다.

  it("PORT가 없으면 3000을 쓴다", () => {
    vi.stubEnv("PORT", undefined);
    expect(loadConfig().port).toBe(3000);
  });

  it("PORT 값을 숫자로 읽는다", () => {
    vi.stubEnv("PORT", "4000");
    expect(loadConfig().port).toBe(4000);
  });

  it("잘못된 PORT면 에러를 던진다", () => {
    vi.stubEnv("PORT", "abc");
    expect(() => loadConfig()).toThrow("PORT");
  });

  it("DB 비밀번호가 없으면 에러를 던진다", () => {
    vi.stubEnv("POSTGRES_PASSWORD", undefined);
    expect(() => loadConfig()).toThrow("POSTGRES_PASSWORD");
  });
});
