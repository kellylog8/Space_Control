// 최적화한 교량 모델로 3D Tiles 1.1 타일셋(tileset.json + 타일 2개)을 만든다.
// 원본 glb는 읽기만 하고, 결과는 server/tiles/<사이트 id>/에 새로 만든다. 서버가 /tiles/...로 제공한다.
//
// 실행 (web 폴더, DB와 서버가 켜져 있어야 한다. 교량 좌표를 서버 API에서 읽는다):
//   npm run build:tiles
//
// 상세도(LOD) 2단계
//   lod0.glb: 삼각형을 줄인 가벼운 모델. 멀리서 보일 때 쓴다. (루트 타일)
//   lod1.glb: 지금 지도에 쓰는 bridge.optimized.glb를 그대로 복사한 모델. 가까이 가면 lod0을 대신한다. (자식 타일)
import { copyFile, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { getBounds, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  clearNodeTransform,
  compactPrimitive,
  dequantize,
  meshopt,
  prune,
} from "@gltf-transform/functions";
import { Axis, Cartesian3, HeadingPitchRoll, Math as CesiumMath, Matrix4, Transforms } from "cesium";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import placements from "../src/config/modelPlacements.json" with { type: "json" };

const SITE_ID = process.argv[2] ?? "banpo-bridge";
const API_BASE = process.env.API_BASE ?? "http://localhost:3000";
const SOURCE = fileURLToPath(new URL("../public/models/bridge.optimized.glb", import.meta.url));
const OUT_DIR = fileURLToPath(new URL(`../../server/tiles/${SITE_ID}/`, import.meta.url));

// lod0을 만들 때의 목표. 삼각형을 원본의 2%까지 줄인다.
// 왜 2%인가: 비율을 바꿔 가며 직접 잰 최대 오차(모델 단위)는 10%·5%·2%에서 모두 약 1.41m로 같았다.
// 상판 위 가로등 기둥(높이 약 1.41m, 지도에서는 약 20m)이 10%에서 이미 사라지기 때문이다.
// 오차가 같다면 가장 가벼운 쪽이 낫다. 다른 비율을 비교하려면: LOD0_RATIO=0.1 npm run build:tiles
// LOD0_MAX_ERROR는 안전장치다. 모델 크기의 5%(약 4m, 지도에서는 약 58m)를 넘는 오차가 생기기 전에 멈춘다.
const LOD0_TARGET_RATIO = Number(process.env.LOD0_RATIO ?? 0.02);
const LOD0_MAX_ERROR = 0.05;

// Cesium의 기본 maximumScreenSpaceError. 화면 오차가 이 픽셀 수보다 크면 더 자세한 타일로 바꾼다.
const DEFAULT_SSE = 16;

const placement = placements[SITE_ID];
if (!placement) throw new Error(`modelPlacements.json에 ${SITE_ID} 배치 값이 없습니다`);

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
  "meshopt.encoder": MeshoptEncoder,
});

// 1) 교량 좌표: DB의 값이 기준이다. 코드에 따로 적으면 seed.sql과 어긋날 수 있어서 API에서 읽는다.
const site = await fetchSite(SITE_ID);

// 2) 결과 폴더를 비우고 다시 만든다. 이전 실행에서 남은 파일이 섞이지 않게 한다.
await rm(OUT_DIR, { recursive: true, force: true });
await mkdir(OUT_DIR, { recursive: true });

// 3) lod1 = 지금 모델 그대로. 다시 저장하지 않고 바이트 그대로 복사해서 "지금 모델과 똑같다"를 보장한다.
const lod1Path = `${OUT_DIR}lod1.glb`;
await copyFile(SOURCE, lod1Path);

// 4) lod0 = 삼각형을 줄인 모델
const lod0Path = `${OUT_DIR}lod0.glb`;
const lod0Error = await writeSimplified(SOURCE, lod0Path); // 모델 단위(m, 배율 적용 전)

// 5) tileset.json
const bounds = getBounds((await io.read(SOURCE)).getRoot().listScenes()[0]); // 모델 좌표(m, y가 위)
const tileset = createTileset(site, bounds, lod0Error);
await writeFile(`${OUT_DIR}tileset.json`, `${JSON.stringify(tileset, null, 2)}\n`);

// 6) 결과 표 (저장된 파일을 다시 읽어서 센다)
const lod0 = await measure(lod0Path);
const lod1 = await measure(lod1Path);
console.log(`\n${SITE_ID}: (${site.latitude}, ${site.longitude}) → ${OUT_DIR}`);
console.table({
  "파일 크기(KB)": row(lod1.bytes / 1024, lod0.bytes / 1024),
  "삼각형 수": row(lod1.triangles, lod0.triangles),
  "정점 수": row(lod1.vertices, lod0.vertices),
});
const worldError = lod0Error * placement.scale; // 지도 위 실제 크기의 오차
const switchDistance = (worldError * 900) / (DEFAULT_SSE * 2 * Math.tan(CesiumMath.toRadians(30)));
console.log(
  `lod0 오차: 모델 ${lod0Error.toFixed(3)}m × 배율 ${placement.scale} = 지도 위 ${worldError.toFixed(2)}m` +
    ` → 화면 높이 900px에서 약 ${Math.round(switchDistance).toLocaleString()}m 안으로 들어오면 lod1로 바뀐다`,
);

async function fetchSite(id) {
  let res;
  try {
    res = await fetch(`${API_BASE}/api/sites/${id}`);
  } catch (err) {
    throw new Error(`서버(${API_BASE})에 접속할 수 없습니다. server 폴더에서 npm run dev를 먼저 실행하세요`, {
      cause: err,
    });
  }
  if (!res.ok) throw new Error(`사이트 ${id}를 읽지 못했습니다 (${res.status})`);
  return res.json();
}

// 삼각형을 줄여 저장하고, 줄이면서 생긴 오차를 모델 단위(m, 배율 적용 전)로 돌려준다.
async function writeSimplified(input, output) {
  const document = await io.read(input);
  const root = document.getRoot();

  // 지금 모델은 좌표를 정수로 양자화하고, 원래 크기로 되돌리는 배율을 노드 transform에 넣어 두었다.
  // 그대로 단순화하면 오차가 '양자화 단위'로 나오므로, 실수 좌표로 되돌리고 노드 배율을 정점에 반영한다.
  // 그래야 단순화 오차가 모델 단위(m)가 된다.
  await document.transform(dequantize());
  for (const node of root.listNodes()) if (node.getMesh()) clearNodeTransform(node);

  let maxError = 0; // 모델 단위(m)
  for (const primitive of root.listMeshes().flatMap((mesh) => mesh.listPrimitives())) {
    const positions = primitive.getAttribute("POSITION").getArray();
    const indexAccessor = primitive.getIndices();
    const indices = Uint32Array.from(indexAccessor.getArray());

    // 목표 인덱스 수는 3의 배수여야 한다(삼각형 하나 = 인덱스 3개).
    const targetIndexCount = Math.floor((indices.length * LOD0_TARGET_RATIO) / 3) * 3;
    // meshoptimizer의 단순화: 모서리를 접어(edge collapse) 삼각형을 줄인다.
    // 돌려주는 error는 모델 크기에 대한 비율이라, getScale(모델 크기)을 곱해 미터로 바꾼다.
    // Permissive: 위치는 같지만 법선이 달라 갈라진 정점(모서리)도 합칠 수 있게 한다.
    // 이 옵션이 없으면 갈라진 정점이 많은 이 모델은 오차 한도와 상관없이 63% 아래로 줄지 않았다.
    const [simplified, relativeError] = MeshoptSimplifier.simplify(
      indices,
      positions,
      3,
      targetIndexCount,
      LOD0_MAX_ERROR,
      ["Permissive"],
    );
    // meshoptimizer의 오차는 '남은 면이 원래 면에서 얼마나 벗어났는가'를 근사한 값이다.
    // 가로등 기둥처럼 가늘고 긴 부분이 통째로 없어지는 손실은 작게 나온다(이 모델에서 약 0.2m).
    // 그래서 원본의 모든 정점이 단순화한 면에서 얼마나 떨어져 있는지 직접 재고, 둘 중 큰 값을 쓴다.
    const meshoptError = relativeError * MeshoptSimplifier.getScale(positions, 3);
    const measuredError = maxDistanceToSurface(positions, indices, simplified);
    console.log(
      `lod0 오차(모델 단위): meshoptimizer ${meshoptError.toFixed(3)}m, 직접 잰 최대 거리 ${measuredError.toFixed(3)}m`,
    );
    maxError = Math.max(maxError, meshoptError, measuredError);

    indexAccessor.setArray(simplified);
    compactPrimitive(primitive); // 더 이상 쓰이지 않는 정점을 지운다.
  }

  // 지금 모델과 같은 방식으로 다시 압축한다(위치 16비트 양자화 + meshopt).
  await document.transform(
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16 }),
  );
  await io.write(output, document);

  return maxError;
}

// 원본 정점 중 단순화한 면에서 가장 멀리 떨어진 정점의 거리(단방향 하우스도르프 거리).
// "lod0을 그리면 원래 모양의 어느 점이 최대 몇 m 어긋나 보이는가"를 뜻해서 geometricError의 정의와 맞다.
// 정점마다 모든 삼각형을 보면 느리므로, 삼각형의 경계 상자까지 거리가 지금 최솟값보다 크면 건너뛴다.
function maxDistanceToSurface(positions, originalIndices, simplifiedIndices) {
  const triangles = [];
  for (let i = 0; i < simplifiedIndices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => {
      const v = simplifiedIndices[i + k] * 3;
      return [positions[v], positions[v + 1], positions[v + 2]];
    });
    const min = [0, 1, 2].map((k) => Math.min(a[k], b[k], c[k]));
    const max = [0, 1, 2].map((k) => Math.max(a[k], b[k], c[k]));
    triangles.push({ a, b, c, min, max });
  }

  const used = new Set(originalIndices); // 원본 삼각형이 실제로 쓰는 정점만 잰다.
  let worst = 0;
  for (const v of used) {
    const p = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
    let best = Infinity;
    for (const t of triangles) {
      // 경계 상자까지의 거리(제곱)는 삼각형까지의 거리보다 항상 작거나 같다. 이것도 best보다 크면 볼 필요가 없다.
      let boxDistance = 0;
      for (let k = 0; k < 3; k++) {
        const d = Math.max(t.min[k] - p[k], 0, p[k] - t.max[k]);
        boxDistance += d * d;
      }
      if (boxDistance >= best) continue;
      best = Math.min(best, squaredDistanceToTriangle(p, t.a, t.b, t.c));
      if (best === 0) break;
    }
    worst = Math.max(worst, best);
  }
  return Math.sqrt(worst);
}

// 점 p에서 삼각형 abc 위의 가장 가까운 점까지 거리의 제곱.
// 가장 가까운 점이 꼭짓점·모서리·면 안쪽 중 어디인지 나눠 계산한다(Ericson, Real-Time Collision Detection 5.1.5).
function squaredDistanceToTriangle(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const along = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  const distance2 = (q) => dot(sub(p, q), sub(p, q));

  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return distance2(a);
  const bp = sub(p, b);
  const d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return distance2(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return distance2(along(a, ab, d1 / (d1 - d3)));
  const cp = sub(p, c);
  const d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return distance2(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return distance2(along(a, ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    return distance2(along(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, w = vc * denom;
  return distance2([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}

function createTileset(site, { min, max }, lod0GeometricError) {
  // --- 루트 transform: 지금 Entity와 똑같은 위치·방향·크기 ---
  // Entity와 같은 Cesium 함수를 써서, 사이트 좌표에서의 동서남북 기준 회전을 만든다.
  // 높이는 config의 height(지형 위로 띄우는 값)만 넣는다. 지형 높이는 지도에서 불러온 뒤 더한다(SiteTileset.tsx).
  const position = Cartesian3.fromDegrees(site.longitude, site.latitude, placement.height);
  const modelMatrix = Transforms.headingPitchRollToFixedFrame(
    position,
    new HeadingPitchRoll(CesiumMath.toRadians(placement.heading), 0, 0),
  );
  Matrix4.multiplyByUniformScale(modelMatrix, placement.scale, modelMatrix);

  // 축 보정: glTF는 y가 위, Cesium은 z가 위다.
  // - Entity(Model)는 glTF 2.0 규칙대로 "y→z(위)" + "z→x(앞)" 두 가지를 보정한다.
  // - 3D Tiles는 규격대로 "y→z(위)"만 보정한다.
  // 그대로 두면 타일셋이 Entity보다 90도 돌아가 있으므로, 빠진 "z→x(앞)" 보정을 transform에 넣는다.
  //   Entity 결과 = modelMatrix × Y_UP_TO_Z_UP × Z_UP_TO_X_UP × 정점
  //   타일셋 결과 = transform  × Y_UP_TO_Z_UP × 정점
  //   → transform = modelMatrix × Y_UP_TO_Z_UP × Z_UP_TO_X_UP × (Y_UP_TO_Z_UP)⁻¹
  const forwardFix = Matrix4.multiply(Axis.Y_UP_TO_Z_UP, Axis.Z_UP_TO_X_UP, new Matrix4());
  Matrix4.multiply(forwardFix, Matrix4.inverseTransformation(Axis.Y_UP_TO_Z_UP, new Matrix4()), forwardFix);
  const transform = Matrix4.multiply(modelMatrix, forwardFix, new Matrix4());

  // --- 경계 상자(boundingVolume.box) ---
  // 타일 좌표계(z가 위)로 적는다. glTF 좌표 (x, y, z)는 타일 좌표 (x, -z, y)가 된다.
  const center = [(min[0] + max[0]) / 2, -(min[2] + max[2]) / 2, (min[1] + max[1]) / 2];
  const half = [(max[0] - min[0]) / 2, (max[2] - min[2]) / 2, (max[1] - min[1]) / 2];
  // box = [중심 x, y, z, x축 반길이 벡터, y축 반길이 벡터, z축 반길이 벡터]
  const box = [...center, half[0], 0, 0, 0, half[1], 0, 0, 0, half[2]];

  // --- geometricError: "이 타일을 그리면 실제 모양과 최대 몇 m 다를 수 있는가" ---
  // 단위 주의: 배율을 곱하기 전, 모델 단위로 적는다.
  // Cesium은 transform에 들어 있는 배율(14)을 geometricError에 직접 곱한다(Cesium3DTile.updateGeometricErrorScale).
  // 미리 곱해 두면 14배가 두 번 들어가, lod1이 계산보다 14배 먼 거리(약 2km)에서 불러와졌다.
  // Cesium은 이 값을 화면 픽셀로 바꾼 값(화면 오차)이 16px보다 크면 자식(더 자세한 타일)으로 바꾼다.
  //   화면 오차(px) = geometricError × 화면 높이(px) ÷ (카메라 거리 × 2 × tan(시야각/2))
  // - lod1(자식): 원본 그대로라 오차가 없다 → 0. 더 자세한 타일이 없다는 뜻이기도 하다.
  // - lod0(루트): 단순화로 생긴 오차를 직접 잰 값(maxDistanceToSurface)을 쓴다. 임의로 정하지 않고 측정한 값이라,
  //   "몇 m 거리에서 바뀌는가"가 모델의 실제 손실과 맞게 정해진다. (값은 실행 결과에 출력된다)
  //   예: 모델 오차 약 1.42m × 배율 14 = 지도 위 약 19.8m. 화면 높이 900px, 시야각 60도이면
  //   19.8 × 900 ÷ (거리 × 1.155) = 16px → 거리 약 970m.
  //   970m보다 멀면 사라진 가로등 기둥이 16px보다 작게 보이므로 가벼운 lod0으로 충분하다는 뜻이다.
  //   (반포대교를 선택했을 때의 카메라 거리 1,800m에서는 lod0, 1km 안으로 다가가면 lod1이 보인다.)
  // - 타일셋 전체: 이 값의 화면 오차가 16px보다 작으면 타일셋을 아예 그리지 않는다.
  //   모델 대각선 길이(배율을 곱하면 다리 전체 길이 약 1.2km)로 두어,
  //   다리가 몇 px 크기로 보일 만큼 멀어지기 전에는 사라지지 않게 한다. 이 값도 Cesium이 배율을 곱한다.
  const diagonal = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const tilesetGeometricError = round(diagonal);

  return {
    asset: { version: "1.1", generator: "Space Control build-tileset.mjs" },
    geometricError: tilesetGeometricError,
    root: {
      transform: Array.from(transform), // 4x4 행렬, 열 우선(column-major) 순서
      boundingVolume: { box: box.map(round) },
      geometricError: round(lod0GeometricError),
      // REPLACE: 자식(lod1)을 그릴 때는 부모(lod0)를 지운다. 둘이 겹쳐 그려지지 않는다.
      refine: "REPLACE",
      content: { uri: "lod0.glb" },
      children: [
        {
          boundingVolume: { box: box.map(round) },
          geometricError: 0,
          content: { uri: "lod1.glb" },
        },
      ],
    },
  };
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

async function measure(path) {
  const root = (await io.read(path)).getRoot();
  const primitives = root.listMeshes().flatMap((mesh) => mesh.listPrimitives());
  const sum = (count) => primitives.reduce((total, primitive) => total + count(primitive), 0);
  const vertexCount = (primitive) => primitive.getAttribute("POSITION").getCount();
  return {
    bytes: (await stat(path)).size,
    triangles: sum((p) => (p.getIndices()?.getCount() ?? vertexCount(p)) / 3),
    vertices: sum(vertexCount),
  };
}

function row(high, low) {
  return {
    "lod1 (가까이)": Math.round(high).toLocaleString(),
    "lod0 (멀리)": Math.round(low).toLocaleString(),
    변화: `${(((low - high) / high) * 100).toFixed(1)}%`,
  };
}
