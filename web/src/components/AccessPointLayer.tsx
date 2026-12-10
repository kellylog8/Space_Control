import {
  Cartesian2,
  Cartesian3,
  Color,
  DistanceDisplayCondition,
  HeightReference,
  LabelStyle,
  VerticalOrigin,
} from "cesium";
import { memo } from "react";
import { BillboardGraphics, Entity, LabelGraphics } from "resium";
import type { AccessPoint } from "../api/accessPoints";
import { ACCESS_POINT_STYLE, COLORS } from "../config/map";

// 나들목 Entity id 앞에 붙인다. 교량 id('banpo-bridge')와 겹치지 않고, 클릭했을 때 나들목인지 알 수 있다.
export const ACCESS_POINT_ID_PREFIX = "access-point-";

// 교량은 PointGraphics(원)라서, 나들목은 마름모 그림(SVG)을 Billboard로 붙여 모양부터 다르게 한다.
// 색을 config에서 바꿀 수 있게 SVG 문자열을 코드에서 만든다.
export const DIAMOND_IMAGE =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">` +
      `<path d="M10 1.5 18.5 10 10 18.5 1.5 10Z" fill="${COLORS.accessPoint}" stroke="white" stroke-width="2"/>` +
      `</svg>`,
  );

// Cesium 객체는 한 번만 만든다(SiteMap.tsx와 같은 이유).
const LABEL_COLOR = Color.fromCssColorString(COLORS.accessPoint).brighten(0.5, new Color());
const LABEL_OFFSET = new Cartesian2(0, -12);
const LABEL_DISTANCE = new DistanceDisplayCondition(0, ACCESS_POINT_STYLE.labelMaxDistance);

// memo: 교량 선택처럼 관계없는 상태가 바뀔 때 70개를 다시 그리지 않게 한다.
export const AccessPointLayer = memo(function AccessPointLayer({ points }: { points: AccessPoint[] }) {
  return points.map((point) => (
    <Entity
      key={point.id}
      id={`${ACCESS_POINT_ID_PREFIX}${point.id}`}
      name={point.name}
      position={Cartesian3.fromDegrees(point.longitude, point.latitude)}
    >
      <BillboardGraphics
        image={DIAMOND_IMAGE}
        width={ACCESS_POINT_STYLE.size}
        height={ACCESS_POINT_STYLE.size}
        heightReference={HeightReference.CLAMP_TO_GROUND} // 지형을 켜고 끄는 것과 상관없이 땅에 붙인다.
        disableDepthTestDistance={Number.POSITIVE_INFINITY} // 건물·지형에 가려지지 않게 한다.
      />
      <LabelGraphics
        text={point.name}
        font="500 12px sans-serif"
        style={LabelStyle.FILL_AND_OUTLINE}
        fillColor={LABEL_COLOR}
        outlineColor={Color.BLACK}
        outlineWidth={3}
        verticalOrigin={VerticalOrigin.BOTTOM}
        pixelOffset={LABEL_OFFSET}
        heightReference={HeightReference.CLAMP_TO_GROUND}
        // 멀리서 70개 이름이 겹쳐 지도를 덮지 않도록, 가까이 갔을 때만 보이게 한다.
        distanceDisplayCondition={LABEL_DISTANCE}
        disableDepthTestDistance={Number.POSITIVE_INFINITY}
      />
    </Entity>
  ));
});
