import {
  Cartesian3,
  Cartographic,
  type Cesium3DTile,
  type Cesium3DTileContent,
  Cesium3DTileset,
  Color,
  EllipsoidTerrainProvider,
  Matrix4,
  sampleTerrainMostDetailed,
} from "cesium";
import { useEffect, useState } from "react";
import { useCesium } from "resium";
import type { Site } from "../api/sites";
import { LOD_DEBUG_COLORS } from "../config/map";

// LOD 단계별 Cesium 색. 컴포넌트 밖에서 한 번만 만든다(SiteMap.tsx와 같은 이유).
const LOD_COLORS = LOD_DEBUG_COLORS.map(({ color }) => Color.fromCssColorString(color));

// Cesium의 내장 디버그 옵션 debugColorizeTiles도 이 메서드로 타일 모델 전체의 색을 바꾼다.
// 공개 타입에는 빠져 있어(@private) 필요한 모양만 적어 둔다. 내장 옵션은 색을 무작위로 고르므로,
// 단계별로 정한 색을 쓰려고 직접 부른다.
type DebuggableContent = Cesium3DTileContent & {
  applyDebugSettings(enabled: boolean, color: Color): void;
};

// 타일의 깊이 = LOD 단계. 루트(가장 가벼운 모델)가 0이다.
function lodLevel(tile: Cesium3DTile) {
  let level = 0;
  for (let parent = tile.parent; parent; parent = parent.parent) level++;
  return level;
}

// 불러온 타일셋 → 사이트 id. 클릭한 대상이 어느 시설물의 타일셋인지 찾는 데 쓴다(SiteMap의 ClickHandler).
// WeakMap: 타일셋이 지워지면 이 표에서도 자동으로 사라진다.
export const TILESET_SITE_IDS = new WeakMap<Cesium3DTileset, string>();

// model_url이 tileset.json이면 glTF Entity 대신 3D Tiles로 불러온다.
export function isTilesetUrl(url: string) {
  return url.endsWith(".json");
}

type Props = {
  site: Site;
  url: string;
  debugLodColors: boolean; // true면 LOD 단계마다 다른 색으로 칠한다(패널의 디버그 토글).
};

// 3D Tiles 타일셋을 지도에 올린다. 화면에 직접 그리는 React 요소는 없다.
// 위치·방향·크기는 tileset.json의 transform에 이미 들어 있다(web/scripts/build-tileset.mjs).
export function SiteTileset({ site, url, debugLodColors }: Props) {
  const { viewer } = useCesium();
  const [tileset, setTileset] = useState<Cesium3DTileset | null>(null);

  // 1) 불러오기와 지우기
  useEffect(() => {
    if (!viewer) return;
    let cancelled = false;
    let loaded: Cesium3DTileset | null = null;

    Cesium3DTileset.fromUrl(url)
      .then((result) => {
        // 불러오는 동안 화면이 사라졌으면 늦게 온 결과를 버린다.
        if (cancelled) {
          result.destroy();
          return;
        }
        loaded = result;
        TILESET_SITE_IDS.set(result, site.id);
        viewer.scene.primitives.add(result);
        setTileset(result);
      })
      .catch((err) => console.error(`${site.name} 타일셋을 불러오지 못했습니다:`, err));

    return () => {
      cancelled = true;
      // primitives.remove는 타일셋을 destroy까지 한다.
      if (loaded && !viewer.isDestroyed()) viewer.scene.primitives.remove(loaded);
      setTileset(null);
    };
  }, [viewer, url, site.id, site.name]);

  // 2) 지형 높이 맞추기
  // glTF Entity는 HeightReference.RELATIVE_TO_TERRAIN으로 지형 위에 놓였지만, 3D Tiles에는 그 옵션이 없다.
  // 그래서 그 지점의 지형 높이를 구해 타일셋 전체를 그만큼 위(지표면의 수직 방향)로 옮긴다.
  // tileset.json의 transform은 높이 0(타원체 표면) 기준으로 만들어 두었다.
  useEffect(() => {
    if (!viewer || !tileset) return;
    const { scene } = viewer;
    let requestId = 0;

    async function placeOnTerrain() {
      const current = ++requestId;
      const provider = scene.terrainProvider;
      const point = Cartographic.fromDegrees(site.longitude, site.latitude);
      let height = 0;
      // 지형을 끄면 높이가 없는 매끈한 지구라서 0이다.
      if (!(provider instanceof EllipsoidTerrainProvider)) {
        try {
          // 가장 자세한 지형 타일에서 높이를 읽는다.
          const [sampled] = await sampleTerrainMostDetailed(provider, [point]);
          height = sampled.height ?? 0;
        } catch (err) {
          console.error("지형 높이를 읽지 못했습니다. 높이 0에 둡니다:", err);
        }
      }
      // 기다리는 동안 지형이 또 바뀌었거나 타일셋이 지워졌으면 이 결과를 버린다.
      if (current !== requestId || tileset!.isDestroyed()) return;

      const up = scene.ellipsoid.geodeticSurfaceNormalCartographic(point);
      tileset!.modelMatrix = Matrix4.fromTranslation(Cartesian3.multiplyByScalar(up, height, up));
    }

    placeOnTerrain();
    // 패널에서 지형을 켜고 끄면 terrainProvider가 바뀐다. 그때마다 다시 맞춘다.
    const removeListener = scene.terrainProviderChanged.addEventListener(placeOnTerrain);
    return () => {
      requestId++; // 진행 중인 계산의 결과를 버린다.
      removeListener();
    };
  }, [viewer, tileset, site.latitude, site.longitude]);

  // 3) 디버그: LOD 단계별 색
  // tileVisible은 매 프레임 화면에 보이는 타일마다 불린다. 타일을 새로 불러오거나 LOD가 바뀌어도
  // 보이는 순간 색이 칠해진다. 같은 색을 매 프레임 다시 칠하지 않도록 칠한 색을 기억해 둔다.
  useEffect(() => {
    if (!tileset) return;
    const painted = new WeakMap<Cesium3DTileContent, Color>();

    const paint = (tile: Cesium3DTile) => {
      const color = debugLodColors
        ? LOD_COLORS[Math.min(lodLevel(tile), LOD_COLORS.length - 1)]
        : Color.WHITE; // 흰색을 곱하면 원래 색 그대로다(끈 상태).
      if (painted.get(tile.content) === color) return;
      painted.set(tile.content, color);
      (tile.content as DebuggableContent).applyDebugSettings(true, color);
    };

    // 토글을 끄면 이 effect가 debugLodColors=false로 다시 실행되어, 보이는 타일부터 흰색으로 돌아간다.
    return tileset.tileVisible.addEventListener(paint);
  }, [tileset, debugLodColors]);

  return null;
}
