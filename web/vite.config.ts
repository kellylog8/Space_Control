import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

// Cesium은 실행 중에 Web Worker, 이미지 같은 파일을 URL로 따로 내려받는다.
// 이 파일들은 import로 연결되어 있지 않아 Vite가 번들에 넣지 못하므로, 그대로 복사해서 제공한다.
const CESIUM_SOURCE = "node_modules/cesium/Build/Cesium";
const CESIUM_BASE_URL = "cesium";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: ["Workers", "ThirdParty", "Assets", "Widgets"].map((folder) => ({
        src: `${CESIUM_SOURCE}/${folder}/**/*`,
        dest: CESIUM_BASE_URL,
        rename: { stripBase: 4 }, // 앞의 node_modules/cesium/Build/Cesium 4단계를 떼어 낸다.
      })),
    }),
  ],
  define: {
    // Cesium이 위 파일들을 어디서 내려받을지 알려 주는 전역 상수.
    CESIUM_BASE_URL: JSON.stringify(`/${CESIUM_BASE_URL}/`),
  },
  server: {
    proxy: {
      // 브라우저는 /api를 같은 주소(5173)로 부르고, Vite가 서버(3000)로 넘긴다.
      // 왜: 브라우저 입장에서 출처가 같으므로 서버에 CORS 설정을 추가하지 않아도 된다.
      // 개발 서버에서만 동작한다. 배포할 때는 nginx 같은 곳에서 같은 역할을 해야 한다.
      "/api": "http://localhost:3000",
      // 3D Tiles 정적 파일(tileset.json, .glb)도 서버가 제공한다. 같은 이유로 프록시를 거친다.
      "/tiles": "http://localhost:3000",
    },
  },
  build: {
    chunkSizeWarningLimit: 6000, // Cesium 자체가 커서 나오는 경고를 끈다.
  },
});
