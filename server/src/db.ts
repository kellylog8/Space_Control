import pg from "pg";
import type { Config } from "./config.js";

// 요청마다 새로 접속하면 느리므로, 연결을 미리 만들어 돌려쓰는 Pool을 쓴다.
export function createPool(db: Config["db"]): pg.Pool {
  const pool = new pg.Pool({
    ...db,
    // DB가 응답하지 않을 때 요청이 끝없이 기다리지 않게 한다.
    connectionTimeoutMillis: 3000,
  });

  // 쉬고 있던 연결이 끊기면(DB 재시작 등) 'error' 이벤트가 발생한다.
  // 받아 주지 않으면 Node 프로세스 전체가 종료되므로 로그만 남긴다. 다음 요청 때 Pool이 다시 연결한다.
  pool.on("error", (err) => {
    console.error("DB 연결이 끊겼습니다:", err.message);
  });

  return pool;
}
