import { useCallback, useState } from "react";
import { useAccessPoints } from "./api/accessPoints";
import { type GeoPoint, type Site, useNearbySites, useSites } from "./api/sites";
import { SidePanel } from "./components/SidePanel";
import { SiteMap } from "./components/SiteMap";
import { DEFAULT_LAYERS, ION_TOKEN, type LayerState } from "./config/map";

// 토큰이 없으면 지형과 건물을 불러올 수 없으므로 끈 상태로 시작한다.
// 나들목은 우리 서버 데이터라서 토큰과 상관없다.
const INITIAL_LAYERS: LayerState = ION_TOKEN
  ? DEFAULT_LAYERS
  : { ...DEFAULT_LAYERS, terrain: false, buildings: false };

// 선택 상태를 지도와 패널의 공통 부모에 둔다.
// 왜: 지도에서 고르든 패널 목록에서 고르든 양쪽이 같은 상태를 보게 된다.
export default function App() {
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [searchPoint, setSearchPoint] = useState<GeoPoint | null>(null);

  const [layers, setLayers] = useState(INITIAL_LAYERS);
  const [debugLodColors, setDebugLodColors] = useState(false); // 디버그 토글: 3D Tiles LOD 단계별 색
  const [layerErrors, setLayerErrors] = useState<Partial<Record<keyof LayerState, string | null>>>({});

  // useCallback: 함수가 렌더링마다 바뀌면 지도가 지형을 매번 다시 불러온다.
  const handleLayerError = useCallback((layer: keyof LayerState, message: string | null) => {
    setLayerErrors((prev) => ({ ...prev, [layer]: message }));
  }, []);

  const sites = useSites();
  const nearby = useNearbySites(searchPoint);
  const accessPoints = useAccessPoints();

  function selectSite(site: Site) {
    // 복사해서 새 객체로 만든다. 같은 시설물을 다시 눌러도 상태가 바뀌어 카메라가 다시 이동한다.
    setSelectedSite({ ...site });
  }

  function searchAround(point: GeoPoint) {
    setSelectedSite(null);
    setSearchPoint(point);
  }

  return (
    <div className="flex h-screen bg-slate-900 text-slate-100">
      <main className="relative min-w-0 flex-1">
        <SiteMap
          sites={sites.data ?? []}
          accessPoints={accessPoints.data ?? []}
          selectedSite={selectedSite}
          searchPoint={searchPoint}
          onSelectSite={selectSite}
          onSearchAround={searchAround}
          layers={layers}
          debugLodColors={debugLodColors}
          onLayerError={handleLayerError}
        />
      </main>
      <SidePanel
        sites={sites}
        nearby={nearby}
        selectedSite={selectedSite}
        searchPoint={searchPoint}
        onSelectSite={selectSite}
        onCloseSite={() => setSelectedSite(null)}
        onCloseSearch={() => setSearchPoint(null)}
        layers={layers}
        // 나들목은 불러오기 결과(TanStack Query)에서 에러를 바로 꺼낸다.
        layerErrors={{ ...layerErrors, accessPoints: accessPoints.error?.message ?? null }}
        accessPointCount={accessPoints.data?.length}
        onToggleLayer={(layer) => setLayers((prev) => ({ ...prev, [layer]: !prev[layer] }))}
        debugLodColors={debugLodColors}
        onToggleDebugLodColors={() => setDebugLodColors((prev) => !prev)}
      />
    </div>
  );
}
