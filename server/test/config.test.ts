import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  const original = process.env.PORT;
  afterEach(() => {
    if (original === undefined) delete process.env.PORT;
    else process.env.PORT = original;
  });

  it("PORT가 없으면 3000을 쓴다", () => {
    delete process.env.PORT;
    expect(loadConfig().port).toBe(3000);
  });

  it("PORT 값을 숫자로 읽는다", () => {
    process.env.PORT = "4000";
    expect(loadConfig().port).toBe(4000);
  });

  it("잘못된 PORT면 에러를 던진다", () => {
    process.env.PORT = "abc";
    expect(() => loadConfig()).toThrow();
  });
});
