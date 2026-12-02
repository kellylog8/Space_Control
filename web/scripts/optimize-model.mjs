// glTF 모델을 웹 지도용으로 최적화한다. 원본은 읽기만 하고 결과를 새 파일로 저장한다.
// 실행: npm run optimize:model
// 다른 모델: node scripts/optimize-model.mjs <원본.glb> <결과.glb>
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { center, dedup, flatten, join, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const input = process.argv[2] ?? "public/models/bridge.glb";
const output = process.argv[3] ?? "public/models/bridge.optimized.glb";
if (resolve(input) === resolve(output)) {
  throw new Error("원본을 덮어쓰지 않도록 결과 파일 이름을 다르게 지정하세요");
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
  "meshopt.encoder": MeshoptEncoder,
});

const document = await io.read(input);

await document.transform(
  // 모델의 바닥 중앙을 원점으로 옮긴다.
  // 왜: 지도에서는 원점이 사이트 좌표에 놓이고, 회전과 확대도 원점을 기준으로 일어난다.
  center({ pivot: "below" }),
  // 같은 내용의 재질·정점 데이터를 하나로 합친다.
  dedup(),
  // 쓰이지 않는 데이터를 지운다. 텍스처가 없는 모델이면 UV 좌표도 지워진다.
  // join보다 먼저 한다. UV가 있는 메시와 없는 메시는 정점 구조가 달라 합칠 수 없기 때문이다.
  prune({ keepAttributes: false }),
  // 노드 계층을 펴고, 재질이 같은 메시를 하나로 합친다.
  // 왜: 메시마다 그리기 명령(draw call)이 따로 나가므로, 합치면 GPU에 보내는 명령이 줄어든다.
  flatten(),
  join(),
  // 위치와 법선이 완전히 같은 정점을 하나로 합쳐 공유하게 한다. 모양은 변하지 않는다.
  weld(),
  // meshopt 형상 압축(EXT_meshopt_compression). Cesium이 지원하고, Draco보다 압축을 빨리 푼다.
  // 좌표를 정수로 바꿔 저장(양자화)하므로, 긴 다리에서도 오차가 작도록 위치는 16비트를 쓴다.
  meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16 }),
);

await io.write(output, document);

// 결과는 메모리의 값이 아니라 저장된 파일을 다시 읽어서 센다.
const before = await measure(input);
const after = await measure(output);
console.table({
  "파일 크기(KB)": row(before.bytes / 1024, after.bytes / 1024),
  "메시 수": row(before.meshes, after.meshes),
  "프리미티브 수(draw call)": row(before.primitives, after.primitives),
  "삼각형 수": row(before.triangles, after.triangles),
  "정점 수": row(before.vertices, after.vertices),
});

async function measure(path) {
  const root = (await io.read(path)).getRoot();
  const primitives = root.listMeshes().flatMap((mesh) => mesh.listPrimitives());
  const sum = (count) => primitives.reduce((total, primitive) => total + count(primitive), 0);
  const vertexCount = (primitive) => primitive.getAttribute("POSITION").getCount();
  return {
    bytes: (await stat(path)).size,
    meshes: root.listMeshes().length,
    primitives: primitives.length,
    // 인덱스가 있으면 인덱스 3개, 없으면 정점 3개가 삼각형 하나다.
    triangles: sum((p) => (p.getIndices()?.getCount() ?? vertexCount(p)) / 3),
    vertices: sum(vertexCount),
  };
}

function row(before, after) {
  return {
    "최적화 전": Math.round(before).toLocaleString(),
    "최적화 후": Math.round(after).toLocaleString(),
    변화: `${(((after - before) / before) * 100).toFixed(1)}%`,
  };
}
