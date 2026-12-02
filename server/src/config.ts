// 환경변수는 여기서만 읽는다. 다른 파일은 process.env를 직접 보지 않고 이 객체만 쓴다.
// 왜: 어떤 설정이 필요한지 한눈에 보이고, 테스트에서 값을 바꾸기도 쉽다.

function readPort(name: string, fallback: number): number {
  const raw = process.env[name];
  const port = Number(raw ?? fallback);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`${name} 값이 올바르지 않습니다: ${raw}`);
  }
  return port;
}

// 기본값을 두면 안 되는 값(비밀번호 등). 없으면 서버를 켜지 않고 바로 알린다.
function readRequired(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} 환경변수가 없습니다. server/.env.example을 .env로 복사했는지 확인하세요`);
  }
  return value;
}

export function loadConfig() {
  return {
    port: readPort("PORT", 3000),
    db: {
      host: process.env.POSTGRES_HOST ?? "localhost",
      port: readPort("POSTGRES_PORT", 5432),
      user: readRequired("POSTGRES_USER"),
      password: readRequired("POSTGRES_PASSWORD"),
      database: readRequired("POSTGRES_DB"),
    },
  };
}

export type Config = ReturnType<typeof loadConfig>;
