// 지도에서 직접 조정할 값은 모두 여기에 둔다.

// 값이 비어 있으면 ion 자료(배경 지도, 지형, 건물)를 쓰지 않는다. 값은 web/.env에서만 읽는다.
export const ION_TOKEN: string = import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() ?? "";

export type LayerState = { terrain: boolean; buildings: boolean };

// 처음 열었을 때 켤 레이어. 오른쪽 패널의 토글로 바꿀 수 있다.
export const DEFAULT_LAYERS: LayerState = {
  terrain: true, // Cesium World Terrain
  buildings: true, // Cesium OSM Buildings
};

// 처음 화면: 한강 교량 6개가 한눈에 들어오는 위치
export const INITIAL_VIEW = {
  longitude: 127.02,
  latitude: 37.4,
  height: 14_000, // 카메라 높이(m)
  pitch: -50, // 카메라 기울기(도). -90이면 수직으로 내려다본다.
};

// 시설물을 선택했을 때 카메라 위치
export const FOCUS_VIEW = {
  range: 1_800, // 시설물까지의 거리(m)
  pitch: -45,
  duration: 1.5, // 이동 시간(초)
};

export const NEARBY_RADIUS = 3_000; // 주변 조회 반경(m)

export const COLORS = {
  marker: "#38bdf8",
  selectedMarker: "#f97316",
  searchArea: "#facc15",
  globe: "#1e293b", // 배경 지도가 없을 때의 지구 색
};

export const MODEL_MINIMUM_PIXEL_SIZE = 64; // 멀리서도 모델이 최소 이 크기(px)로 보이게 한다.

export type ModelPlacement = {
  heading: number; // 회전 각도(도). 위에서 볼 때 시계 방향으로 돈다.
  scale: number; // 크기 배율. 1이면 모델 원래 크기
  height: number; // 그 지점의 지형에서 띄우는 높이(m). 음수면 내려간다.
};

// 아래 목록에 없는 사이트의 모델에 쓰는 값
export const DEFAULT_MODEL_PLACEMENT: ModelPlacement = { heading: 0, scale: 1, height: 0 };

// 사이트 id별 모델 배치. 다리마다 방향과 길이가 달라서 따로 둔다.
export const MODEL_PLACEMENTS: Record<string, ModelPlacement> = {
  // bridge.optimized.glb는 길이가 83m이고, heading 0일 때 남북으로 놓인다.
  // 위성 지도에서 잰 값: 실제 다리는 북쪽 끝이 서쪽으로 약 21.5도 기울었고, 강변도로 사이가 약 1,160m(83 x 14)다.
  "banpo-bridge": { heading: -21.5, scale: 14, height: 0 },
};
