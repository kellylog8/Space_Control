// 지도에서 직접 조정할 값은 모두 여기에 둔다.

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

export const MODEL = {
  scale: 1,
  minimumPixelSize: 64, // 멀리서도 최소 이 크기(px)로 보이게 한다.
};
