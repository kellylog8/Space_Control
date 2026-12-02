import { useState } from "react";
import { type GeoPoint, type Site, useNearbySites, useSites } from "./api/sites";
import { SidePanel } from "./components/SidePanel";
import { SiteMap } from "./components/SiteMap";

// 선택 상태를 지도와 패널의 공통 부모에 둔다.
// 왜: 지도에서 고르든 패널 목록에서 고르든 양쪽이 같은 상태를 보게 된다.
export default function App() {
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [searchPoint, setSearchPoint] = useState<GeoPoint | null>(null);

  const sites = useSites();
  const nearby = useNearbySites(searchPoint);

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
          selectedSite={selectedSite}
          searchPoint={searchPoint}
          onSelectSite={selectSite}
          onSearchAround={searchAround}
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
      />
    </div>
  );
}
