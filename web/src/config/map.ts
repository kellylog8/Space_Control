import { EasingFunction } from "cesium";
import modelPlacements from "./modelPlacements.json";

// 지도에서 직접 조정할 값은 모두 여기에 둔다.

// 값이 비어 있으면 ion 자료(배경 지도, 지형, 건물)를 쓰지 않는다. 값은 web/.env에서만 읽는다.
export const ION_TOKEN: string = import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() ?? "";

export type LayerState = { terrain: boolean; buildings: boolean; accessPoints: boolean };

// 처음 열었을 때 켤 레이어. 오른쪽 패널의 토글로 바꿀 수 있다.
export const DEFAULT_LAYERS: LayerState = {
  terrain: true, // Cesium World Terrain
  buildings: true, // Cesium OSM Buildings
  accessPoints: true, // 한강공원 나들목 (우리 서버 데이터라서 토큰이 없어도 켤 수 있다)
};

// 처음 화면: 한강 교량 6개가 한눈에 들어오는 위치
export const INITIAL_VIEW = {
  longitude: 127.02,
  latitude: 37.4,
  height: 14_000, // 카메라 높이(m)
  pitch: -50, // 카메라 기울기(도). -90이면 수직으로 내려다본다.
};

// 시설물을 선택했을 때 카메라의 도착 위치와 이동 방식
export const FOCUS_VIEW = {
  // 도착 위치. 방향(heading)은 이동하기 전 카메라의 방향을 그대로 쓴다.
  range: 1_800, // 시설물까지의 거리(m)
  pitch: -45, // 카메라 기울기(도)

  // 이동 시간(초). 거리가 멀수록 minDuration에서 maxDuration까지 길어진다.
  minDuration: 2.5,
  maxDuration: 3,
  maxDurationDistance: 10_000, // 이동 거리(m)가 이 값 이상이면 maxDuration을 쓴다.

  // 이동 중 높이. 먼 곳일수록 높이 올라가되 maxHeight를 넘지 않는다.
  // 출발하는 곳이 이미 이보다 높으면 더 올라가지 않고 바로 내려간다.
  climbRatio: 0.2, // 이동 거리 1m마다 올라가는 높이(m). 0이면 올라가지 않는다.
  maxHeight: 2_000, // 최대 높이(m)

  // 가속·감속 방식. 이름에 IN이 있으면 천천히 출발하고, OUT이 있으면 천천히 멈춘다.
  // SINUSOIDAL → QUADRATIC → CUBIC → QUARTIC → QUINTIC 순으로 출발과 도착은 느려지고 중간은 빨라진다.
  easing: EasingFunction.SINUSOIDAL_IN_OUT,
  interruptedEasing: EasingFunction.SINUSOIDAL_OUT, // 이동 중에 다른 시설물을 눌렀을 때
};

export const NEARBY_RADIUS = 3_000; // 주변 조회 반경(m)

export const COLORS = {
  marker: "#38bdf8",
  selectedMarker: "#f97316",
  searchArea: "#facc15",
  globe: "#1e293b", // 배경 지도가 없을 때의 지구 색
  accessPoint: "#39ff14", // 나들목. 교량(하늘색 원)과 헷갈리지 않게 색과 모양(마름모)을 모두 다르게 한다.
};

// 나들목 마커. 위성 지도 위에서도 잘 보이게 교량 마커만큼 크게 그리고, 70개 이름이 겹치지 않게 이름표는 가까이 갔을 때만 보인다.
export const ACCESS_POINT_STYLE = {
  size: 18, // 마름모 크기(px). 교량 마커는 13px, 선택하면 18px
  labelMaxDistance: 4_500, // 카메라가 이 거리(m) 안에 있을 때만 이름을 표시한다.
};

// 디버그: 3D Tiles의 상세도(LOD) 단계마다 모델을 칠할 색. 패널의 "LOD 색 구분"을 켜면 쓴다.
// 순서는 타일의 깊이다(0 = 루트 타일). 단계가 이보다 많으면 마지막 색을 쓴다.
// 마커 색(하늘색·주황·초록·노랑)과 겹치지 않는 색으로 고른다.
export const LOD_DEBUG_COLORS = [
  { color: "#ef4444", label: "lod0 · 멀리" }, // 빨강: 가벼운 모델
  { color: "#a855f7", label: "lod1 · 가까이" }, // 보라: 원래 모델
];

export const MODEL_MINIMUM_PIXEL_SIZE = 64; // 멀리서도 모델이 최소 이 크기(px)로 보이게 한다.

export type ModelPlacement = {
  heading: number; // 회전 각도(도). 위에서 볼 때 시계 방향으로 돈다.
  scale: number; // 크기 배율. 1이면 모델 원래 크기
  height: number; // 그 지점의 지형에서 띄우는 높이(m). 음수면 내려간다.
};

// 아래 목록에 없는 사이트의 모델에 쓰는 값
export const DEFAULT_MODEL_PLACEMENT: ModelPlacement = { heading: 0, scale: 1, height: 0 };

// 사이트 id별 모델 배치. 다리마다 방향과 길이가 달라서 따로 둔다.
// 값은 modelPlacements.json에 있다. 왜: 3D Tiles 생성 스크립트(scripts/build-tileset.mjs)도 같은 값을 읽어
// 타일셋의 transform을 만들기 때문에, 한 파일에서만 고치게 한다. 값을 바꾸면 npm run build:tiles를 다시 실행한다.
// banpo-bridge: bridge.optimized.glb는 길이가 83m이고, heading 0일 때 남북으로 놓인다.
// 위성 지도에서 잰 값: 실제 다리는 북쪽 끝이 서쪽으로 약 21.5도 기울었고, 강변도로 사이가 약 1,160m(83 x 14)다.
export const MODEL_PLACEMENTS: Record<string, ModelPlacement> = modelPlacements;
