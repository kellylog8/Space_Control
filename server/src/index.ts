import { existsSync } from "node:fs";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

// .env가 있으면 읽는다. Node 22 내장 기능이라 dotenv 패키지가 필요 없다.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const config = loadConfig();
const app = createApp();

app.listen(config.port, () => {
  console.log(`server listening on http://localhost:${config.port}`);
});
