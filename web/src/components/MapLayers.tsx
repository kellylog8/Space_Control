import {
  type Cesium3DTileset,
  createOsmBuildingsAsync,
  createWorldTerrainAsync,
  EllipsoidTerrainProvider,
} from "cesium";
import { useEffect, useState } from "react";
import { useCesium } from "resium";
import type { LayerState } from "../config/map";

type Props = {
  layers: LayerState;
  // 불러오지 못하면 이유를, 다시 시도하면 null을 알린다. 매번 새 함수를 넘기면 다시 불러오므로 고정된 함수여야 한다.
  onError: (layer: keyof LayerState, message: string | null) => void;
};

// 화면에 직접 그리는 것은 없고, 토글 상태를 Cesium의 지형과 건물에 반영한다.
export function MapLayers({ layers, onError }: Props) {
  const { viewer } = useCesium();
  const [buildings, setBuildings] = useState<Cesium3DTileset | null>(null);

  // 지형: 끄면 높이가 없는 매끈한 지구로 바꾼다.
  useEffect(() => {
    if (!viewer) return;
    onError("terrain", null);
    // 지형이 있을 때만 산 뒤의 건물·모델을 가린다. 끄면 Cesium 기본값으로 둔다.
    viewer.scene.globe.depthTestAgainstTerrain = layers.terrain;

    if (!layers.terrain) {
      viewer.terrainProvider = new EllipsoidTerrainProvider();
      return;
    }

    // 불러오는 동안 토글을 끄거나 화면이 사라질 수 있다. 그때는 늦게 온 결과를 버린다.
    let cancelled = false;
    createWorldTerrainAsync()
      .then((provider) => {
        if (!cancelled) viewer.terrainProvider = provider;
      })
      .catch((err) => {
        console.error("지형을 불러오지 못했습니다:", err);
        if (!cancelled) onError("terrain", "지형을 불러오지 못했습니다. 토큰과 네트워크를 확인하세요.");
      });
    return () => {
      cancelled = true;
    };
  }, [viewer, layers.terrain, onError]);

  // 건물 불러오기: 처음 켤 때 한 번만 한다.
  useEffect(() => {
    if (!viewer || !layers.buildings || buildings) return;
    onError("buildings", null);

    let cancelled = false;
    createOsmBuildingsAsync()
      .then((tileset) => {
        if (cancelled) {
          tileset.destroy();
          return;
        }
        viewer.scene.primitives.add(tileset);
        setBuildings(tileset);
      })
      .catch((err) => {
        console.error("3D 건물을 불러오지 못했습니다:", err);
        if (!cancelled) onError("buildings", "3D 건물을 불러오지 못했습니다. 토큰과 네트워크를 확인하세요.");
      });
    return () => {
      cancelled = true;
    };
  }, [viewer, layers.buildings, buildings, onError]);

  // 건물 켜고 끄기: 지우지 않고 보이기만 바꾼다. 다시 켤 때 내려받지 않아도 된다.
  useEffect(() => {
    if (buildings) buildings.show = layers.buildings;
  }, [buildings, layers.buildings]);

  return null;
}
