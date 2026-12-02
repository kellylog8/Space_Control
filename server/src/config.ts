// 환경변수는 여기서만 읽는다. 다른 파일은 process.env를 직접 보지 않고 이 객체만 쓴다.
// 왜: 어떤 설정이 필요한지 한눈에 보이고, 테스트에서 값을 바꾸기도 쉽다.

function readPort(raw: string | undefined): number {
  const port = Number(raw ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`PORT 값이 올바르지 않습니다: ${raw}`);
  }
  return port;
}

export function loadConfig() {
  return {
    port: readPort(process.env.PORT),
  };
}

export type Config = ReturnType<typeof loadConfig>;
