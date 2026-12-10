import {
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Cesium3DTileFeature,
  Cesium3DTileset,
  Color,
  Entity as CesiumEntity,
  HeadingPitchRange,
  HeadingPitchRoll,
  HeightReference,
  Ion,
  LabelStyle,
  Math as CesiumMath,
  Matrix4,
  ScreenSpaceEventType,
  Transforms,
  VerticalOrigin,
} from "cesium";
import { memo, useEffect, useRef } from "react";
import {
  Entity,
  EllipseGraphics,
  LabelGraphics,
  ModelGraphics,
  PointGraphics,
  PolylineGraphics,
  ScreenSpaceEvent,
  ScreenSpaceEventHandler,
  useCesium,
  Viewer,
} from "resium";
import type { AccessPoint } from "../api/accessPoints";
import type { GeoPoint, Site } from "../api/sites";
import {
  COLORS,
  DEFAULT_MODEL_PLACEMENT,
  FOCUS_VIEW,
  INITIAL_VIEW,
  ION_TOKEN,
  type LayerState,
  MODEL_MINIMUM_PIXEL_SIZE,
  MODEL_PLACEMENTS,
  NEARBY_RADIUS,
} from "../config/map";
import { ACCESS_POINT_ID_PREFIX, AccessPointLayer } from "./AccessPointLayer";
import { MapLayers } from "./MapLayers";
import { isTilesetUrl, SiteTileset, TILESET_SITE_IDS } from "./SiteTileset";

// 비어 있어도 대입한다. 그러지 않으면 Cesium에 들어 있는 데모용 토큰이 쓰인다.
Ion.defaultAccessToken = ION_TOKEN;

// Cesium 객체는 컴포넌트 밖에서 한 번만 만든다.
// 왜: 렌더링할 때마다 새 객체를 넘기면 Resium이 값이 바뀐 줄 알고 다시 그린다.
const MARKER_COLOR = Color.fromCssColorString(COLORS.marker);
const SELECTED_COLOR = Color.fromCssColorString(COLORS.selectedMarker);
const SEARCH_COLOR = Color.fromCssColorString(COLORS.searchArea);
const SEARCH_FILL = SEARCH_COLOR.withAlpha(0.2);
const GLOBE_COLOR = Color.fromCssColorString(COLORS.globe);
const LABEL_OFFSET = new Cartesian2(0, -14);

type Props = {
  sites: Site[];
  accessPoints: AccessPoint[];
  selectedSite: Site | null;
  searchPoint: GeoPoint | null;
  onSelectSite: (site: Site) => void;
  onSearchAround: (point: GeoPoint) => void;
  layers: LayerState;
  debugLodColors: boolean;
  onLayerError: (layer: keyof LayerState, message: string | null) => void;
};

export function SiteMap(props: Props) {
  const { sites, selectedSite, searchPoint } = props;

  return (
    <>
      <Viewer
        style={{ position: "absolute", inset: 0 }}
        // 토큰이 없으면 ion 배경 지도를 요청하지 않는다(요청해도 401 에러만 난다).
        baseLayer={ION_TOKEN ? undefined : false}
        // 쓰지 않는 Cesium 기본 UI를 끈다. 정보 표시는 오른쪽 패널이 맡는다.
        animation={false}
        timeline={false}
        baseLayerPicker={false}
        geocoder={false}
        homeButton={false}
        sceneModePicker={false}
        navigationHelpButton={false}
        fullscreenButton={false}
        infoBox={false}
        selectionIndicator={false}
      >
        <MapLayers layers={props.layers} onError={props.onLayerError} />
        <CameraController selectedSite={selectedSite} />
        <ClickHandler {...props} />
        {/* 교량보다 먼저 그려서, 겹치면 교량 마커가 위에 보이게 한다. */}
        {props.layers.accessPoints && <AccessPointLayer points={props.accessPoints} />}
        {sites.map((site) => (
          <SiteMarker key={site.id} site={site} selected={site.id === selectedSite?.id} />
        ))}
        {/* model_url이 tileset.json인 시설물은 Entity가 아니라 3D Tiles로 모델을 올린다. */}
        {sites.map(
          (site) =>
            site.model_url &&
            isTilesetUrl(site.model_url) && (
              <SiteTileset
                key={site.id}
                site={site}
                url={site.model_url}
                debugLodColors={props.debugLodColors}
              />
            ),
        )}
        {searchPoint && <SearchArea point={searchPoint} />}
      </Viewer>

      {!ION_TOKEN && (
        <p className="absolute top-3 left-3 rounded bg-amber-950/90 px-3 py-2 text-sm text-amber-200">
          Cesium ion 토큰이 없어 배경 지도를 표시하지 않습니다. web/.env의 VITE_CESIUM_ION_TOKEN을
          설정하고 개발 서버를 다시 시작하세요.
        </p>
      )}
    </>
  );
}

// React 상태(선택된 시설물)를 Cesium 카메라 이동으로 바꿔 준다.
function CameraController({ selectedSite }: { selectedSite: Site | null }) {
  const { viewer } = useCesium();
  const flyingRef = useRef(false); // 화면에 그릴 값이 아니라서 state 대신 ref를 쓴다.

  useEffect(() => {
    if (!viewer) return;
    viewer.scene.globe.baseColor = GLOBE_COLOR;
    viewer.camera.setView({
      destination: Cartesian3.fromDegrees(
        INITIAL_VIEW.longitude,
        INITIAL_VIEW.latitude,
        INITIAL_VIEW.height,
      ),
      orientation: { heading: 0, pitch: CesiumMath.toRadians(INITIAL_VIEW.pitch), roll: 0 },
    });
  }, [viewer]);

  useEffect(() => {
    if (!viewer || !selectedSite) return;
    // camera.flyTo는 "카메라가 있을 곳"을 받아서, 좌표를 그대로 넣으면 시설물이 화면 중앙에 오지 않는다.
    // flyToBoundingSphere는 "바라볼 대상"과 거리·각도를 받으므로 이 경우에 맞다.
    const { longitude, latitude } = selectedSite;
    // 지형 높이만큼 올려서 바라봐야 시설물이 화면 중앙에 온다. 아직 불러오지 않은 지형이면 0으로 본다.
    const groundHeight =
      viewer.scene.globe.getHeight(Cartographic.fromDegrees(longitude, latitude)) ?? 0;
    const target = Cartesian3.fromDegrees(longitude, latitude, groundHeight);
    const { camera } = viewer;
    // 시설물까지의 거리에서 도착했을 때의 거리를 뺀 값을 이동 거리로 본다.
    // 빼지 않으면 이미 도착한 시설물을 다시 눌렀을 때 제자리에서 올라갔다 내려온다.
    const distance = Math.max(
      Cartesian3.distance(camera.positionWC, target) - FOCUS_VIEW.range,
      0,
    );

    // 이동 중에 다른 시설물을 눌렀으면 지금 위치에서 새로 출발한다.
    // 이때 "천천히 출발"을 또 하면 화면이 한 번 멈칫하므로, 처음부터 속도가 있는 easing을 쓴다.
    const interrupted = flyingRef.current;
    camera.cancelFlight(); // 이전 이동의 cancel이 먼저 불려 flyingRef가 false가 된다.
    flyingRef.current = true;
    const handleEnd = () => {
      flyingRef.current = false;
    };

    camera.flyToBoundingSphere(new BoundingSphere(target, 0), {
      // heading을 0으로 두면 도착할 때 북쪽을 보려고 화면이 돈다. 지금 방향을 그대로 넘긴다.
      offset: new HeadingPitchRange(
        camera.heading,
        CesiumMath.toRadians(FOCUS_VIEW.pitch),
        FOCUS_VIEW.range,
      ),
      duration: CesiumMath.lerp(
        FOCUS_VIEW.minDuration,
        FOCUS_VIEW.maxDuration,
        Math.min(distance / FOCUS_VIEW.maxDurationDistance, 1),
      ),
      maximumHeight: getPeakHeight(camera.positionCartographic.height, distance),
      easingFunction: interrupted ? FOCUS_VIEW.interruptedEasing : FOCUS_VIEW.easing,
      complete: handleEnd,
      cancel: handleEnd,
    });
  }, [viewer, selectedSite]);

  return null;
}

// 이동 중 가장 높은 지점의 높이를 정한다.
// 왜: Cesium의 maximumHeight는 "넘지 말라"가 아니라 "그 높이까지 올라가라"는 뜻이다.
// 2,000m를 그대로 넣으면 바로 옆 교량으로 갈 때도 2,000m까지 올라간다.
function getPeakHeight(startHeight: number, distance: number) {
  return Math.min(startHeight + distance * FOCUS_VIEW.climbRatio, FOCUS_VIEW.maxHeight);
}

function ClickHandler({ sites, onSelectSite, onSearchAround }: Props) {
  const { viewer } = useCesium();

  function handleClick(event: { position: Cartesian2 } | object) {
    if (!viewer || !("position" in event)) return;

    // 1) 클릭한 곳에 시설물(마커·이름표·모델)이 있으면 선택한다.
    // pick은 맨 위 하나만 주므로 drillPick으로 겹친 것을 모두 받는다. 반경 원이 마커를 가려도 찾을 수 있다.
    // 건물이 빽빽한 곳에서 느려지지 않게 5개까지만 본다. 마커는 항상 맨 앞에 그려지므로 그 안에 들어온다.
    const pickedObjects = viewer.scene.drillPick(event.position, 5);
    for (const picked of pickedObjects) {
      // 마커·이름표·glTF 모델은 Entity라서 id로, 3D Tiles 모델은 타일셋(primitive)으로 사이트를 찾는다.
      const entityId =
        picked.id instanceof CesiumEntity
          ? picked.id.id
          : picked.primitive instanceof Cesium3DTileset
            ? TILESET_SITE_IDS.get(picked.primitive)
            : null;
      const site = sites.find((s) => s.id === entityId);
      if (site) {
        onSelectSite(site);
        return;
      }
      // 나들목을 누르면 아무것도 하지 않는다. 마커를 누른 것을 '빈 곳 클릭(주변 검색)'으로 처리하지 않기 위해서다.
      if (entityId?.startsWith(ACCESS_POINT_ID_PREFIX)) return;
    }

    // 2) 없으면 화면 좌표를 위도·경도로 바꿔 주변을 조회한다.
    // 카메라에서 클릭한 방향으로 선(ray)을 쏘아 지형과 만나는 점을 찾는다.
    // 높이 0인 타원체로 계산하면(pickEllipsoid) 지형 높이만큼 클릭한 곳과 어긋난다.
    const ray = viewer.camera.getPickRay(event.position);
    let position = ray && viewer.scene.globe.pick(ray, viewer.scene);
    // 건물을 클릭했다면 건물 뒤쪽 땅이 아니라 클릭한 건물 표면의 위치를 쓴다.
    if (pickedObjects[0] instanceof Cesium3DTileFeature && viewer.scene.pickPositionSupported) {
      position = viewer.scene.pickPosition(event.position) ?? position;
    }
    if (!position) return; // 하늘을 클릭한 경우
    const { latitude, longitude } = Cartographic.fromCartesian(position); // 라디안
    onSearchAround({
      latitude: CesiumMath.toDegrees(latitude),
      longitude: CesiumMath.toDegrees(longitude),
    });
  }

  return (
    <>
      <ScreenSpaceEventHandler>
        <ScreenSpaceEvent type={ScreenSpaceEventType.LEFT_CLICK} action={handleClick} />
      </ScreenSpaceEventHandler>
      {/* Cesium 기본 동작인 "더블클릭하면 카메라를 대상에 고정"을 끈다(action이 없으면 제거된다). */}
      <ScreenSpaceEventHandler useDefault>
        <ScreenSpaceEvent type={ScreenSpaceEventType.LEFT_DOUBLE_CLICK} />
      </ScreenSpaceEventHandler>
    </>
  );
}

// memo: 다른 시설물을 선택했을 때 관계없는 마커까지 다시 그리지 않게 한다.
const SiteMarker = memo(function SiteMarker({ site, selected }: { site: Site; selected: boolean }) {
  const placement = MODEL_PLACEMENTS[site.id] ?? DEFAULT_MODEL_PLACEMENT;
  const position = Cartesian3.fromDegrees(site.longitude, site.latitude, placement.height);
  // Cesium의 좌표축은 지구 중심 기준이라, 회전값을 그대로 쓰면 다리가 땅에 비스듬히 놓인다.
  // 이 함수는 그 지점의 동서남북을 기준으로 한 회전으로 바꿔 준다.
  const orientation = Transforms.headingPitchRollQuaternion(
    position,
    new HeadingPitchRoll(CesiumMath.toRadians(placement.heading), 0, 0),
  );

  return (
    // Entity의 id를 사이트 id와 같게 둔다. 클릭했을 때 어떤 시설물인지 찾는 데 쓴다.
    <Entity
      id={site.id}
      name={site.name}
      position={position}
      orientation={orientation}
    >
      <PointGraphics
        pixelSize={selected ? 18 : 13}
        color={selected ? SELECTED_COLOR : MARKER_COLOR}
        outlineColor={Color.WHITE}
        outlineWidth={2}
        heightReference={HeightReference.CLAMP_TO_TERRAIN} // 높이 값과 상관없이 지형 표면에 붙인다.
        disableDepthTestDistance={Number.POSITIVE_INFINITY} // 지형, 건물, 모델에 가려지지 않게 한다.
      />
      <LabelGraphics
        text={site.name}
        font="600 15px sans-serif"
        style={LabelStyle.FILL_AND_OUTLINE}
        fillColor={Color.WHITE}
        outlineColor={Color.BLACK}
        outlineWidth={4}
        verticalOrigin={VerticalOrigin.BOTTOM}
        pixelOffset={LABEL_OFFSET}
        heightReference={HeightReference.CLAMP_TO_TERRAIN}
        disableDepthTestDistance={Number.POSITIVE_INFINITY}
      />
      {/* tileset.json이면 SiteTileset이 따로 그린다. 여기서는 glTF 파일만 Entity 모델로 올린다. */}
      {site.model_url && !isTilesetUrl(site.model_url) && (
        <ModelGraphics
          uri={site.model_url}
          scale={placement.scale}
          heightReference={HeightReference.RELATIVE_TO_TERRAIN} // position의 높이를 지형 기준으로 본다.
          minimumPixelSize={MODEL_MINIMUM_PIXEL_SIZE}
        />
      )}
    </Entity>
  );
});

// 중심에서 반지름만큼 떨어진 점들을 이어 원 둘레를 만든다.
function createCirclePositions(center: Cartesian3, radius: number) {
  // 중심점에서 동쪽이 x, 북쪽이 y인 미터 단위 좌표를 지구 좌표로 바꾸는 행렬
  const toWorld = Transforms.eastNorthUpToFixedFrame(center);
  const segments = 90;
  return Array.from({ length: segments + 1 }, (_, i) => {
    const angle = (i / segments) * CesiumMath.TWO_PI;
    const local = new Cartesian3(radius * Math.cos(angle), radius * Math.sin(angle), 0);
    return Matrix4.multiplyByPoint(toWorld, local, new Cartesian3());
  });
}

// memo: 토글처럼 관계없는 상태가 바뀔 때 원을 다시 계산하지 않게 한다.
const SearchArea = memo(function SearchArea({ point }: { point: GeoPoint }) {
  const center = Cartesian3.fromDegrees(point.longitude, point.latitude);

  return (
    <Entity position={center}>
      <PointGraphics
        pixelSize={8}
        color={SEARCH_COLOR}
        heightReference={HeightReference.CLAMP_TO_TERRAIN}
        disableDepthTestDistance={Number.POSITIVE_INFINITY}
      />
      {/* 긴 반지름과 짧은 반지름이 같은 타원 = 원. 단위는 미터라서 nearby의 radius와 같은 값을 쓴다. */}
      <EllipseGraphics
        semiMajorAxis={NEARBY_RADIUS}
        semiMinorAxis={NEARBY_RADIUS}
        // height를 정하지 않으면 지형과 건물 표면에 입혀져서 묻히지 않는다.
        material={SEARCH_FILL}
      />
      {/* 표면에 입힌 타원은 테두리(outline)를 지원하지 않아서, 지면을 따라가는 선으로 따로 그린다. */}
      <PolylineGraphics
        positions={createCirclePositions(center, NEARBY_RADIUS)}
        width={3}
        material={SEARCH_COLOR}
        clampToGround
      />
    </Entity>
  );
});
