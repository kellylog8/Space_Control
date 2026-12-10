import type { UseQueryResult } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef } from "react";
import type { GeoPoint, NearbySite, Site } from "../api/sites";
import { ION_TOKEN, type LayerState, LOD_DEBUG_COLORS, NEARBY_RADIUS } from "../config/map";
import { DIAMOND_IMAGE } from "./AccessPointLayer";
import { formatValue } from "./formatValue";
import { SiteList } from "./SiteList";

const CATEGORY_LABELS: Record<string, string> = { bridge: "교량" };

// needsIon: Cesium ion에서 받아 오는 레이어. 토큰이 없으면 끌 수도 켤 수도 없게 막는다.
const LAYER_LABELS: { key: keyof LayerState; label: string; needsIon: boolean }[] = [
  { key: "terrain", label: "지형", needsIon: true },
  { key: "buildings", label: "3D 건물", needsIon: true },
  { key: "accessPoints", label: "한강 나들목", needsIon: false },
];

type Props = {
  sites: UseQueryResult<Site[]>;
  nearby: UseQueryResult<NearbySite[]>;
  selectedSite: Site | null;
  searchPoint: GeoPoint | null;
  onSelectSite: (site: Site) => void;
  onCloseSite: () => void;
  onCloseSearch: () => void;
  layers: LayerState;
  layerErrors: Partial<Record<keyof LayerState, string | null>>;
  onToggleLayer: (layer: keyof LayerState) => void;
  accessPointCount: number | undefined; // 불러오기 전에는 undefined
  debugLodColors: boolean;
  onToggleDebugLodColors: () => void;
};

export function SidePanel(props: Props) {
  const { sites, nearby, selectedSite, searchPoint, onSelectSite } = props;
  const detailRef = useRef<HTMLDivElement>(null);

  // 새로 선택하면 아래 영역을 맨 위로 올린다. 반경 검색 결과를 보던 중이어도 상세 정보가 바로 보인다.
  useEffect(() => {
    detailRef.current?.scrollTo({ top: 0 });
  }, [selectedSite, searchPoint]);

  return (
    // 위(제목·토글·목록)는 고정하고 아래(상세·반경 검색)만 따로 스크롤한다.
    // 화면이 낮아 아래 영역의 최소 높이도 안 나오면 패널 전체가 스크롤된다.
    <aside className="scheme-dark flex w-80 shrink-0 flex-col gap-3 overflow-y-auto border-l border-slate-700 p-4">
      <header className="shrink-0">
        <h1 className="text-lg font-bold">한강 교량 디지털트윈</h1>
        <p className="text-sm text-slate-400">
          {sites.isPending && "시설물을 불러오는 중…"}
          {sites.data && `시설물 ${sites.data.length}개`}
        </p>
      </header>

      <fieldset className="shrink-0 rounded-lg bg-slate-800 px-4 py-2">
        <legend className="sr-only">지도 레이어</legend>
        <div className="flex flex-wrap gap-x-6">
          {LAYER_LABELS.map(({ key, label, needsIon }) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2 py-1 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-50"
            >
              <input
                type="checkbox"
                className="size-4 accent-sky-400"
                checked={props.layers[key]}
                disabled={needsIon && !ION_TOKEN}
                onChange={() => props.onToggleLayer(key)}
              />
              {/* 지도와 같은 마름모를 범례처럼 보여 준다. */}
              {key === "accessPoints" && <img src={DIAMOND_IMAGE} alt="" className="size-3.5" />}
              {label}
              {key === "accessPoints" && props.accessPointCount !== undefined && (
                <span className="text-slate-400">{props.accessPointCount}</span>
              )}
            </label>
          ))}
        </div>
        {LAYER_LABELS.map(
          ({ key }) =>
            props.layerErrors[key] && <ErrorMessage key={key} message={props.layerErrors[key]} />,
        )}
        {!ION_TOKEN && (
          <p className="mt-1 text-xs text-slate-400">지형과 3D 건물은 Cesium ion 토큰이 필요합니다.</p>
        )}
      </fieldset>

      {/* 디버그: 3D Tiles 모델을 LOD 단계마다 다른 색으로 칠해, 거리에 따라 어떤 모델이 그려지는지 보여 준다. */}
      <fieldset className="shrink-0 rounded-lg bg-slate-800 px-4 py-2">
        <legend className="sr-only">디버그</legend>
        <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-sky-400"
            checked={props.debugLodColors}
            onChange={props.onToggleDebugLodColors}
          />
          LOD 색 구분 <span className="text-xs text-slate-400">디버그</span>
        </label>
        {props.debugLodColors && (
          <ul className="mt-1 flex gap-4 text-xs text-slate-300">
            {LOD_DEBUG_COLORS.map(({ color, label }) => (
              <li key={label} className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm" style={{ backgroundColor: color }} />
                {label}
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <div className="shrink-0">
        {sites.isError && <ErrorMessage message={sites.error.message} />}
        {sites.data && (
          <SiteList
            sites={sites.data}
            selectedId={selectedSite?.id ?? null}
            onSelectSite={onSelectSite}
          />
        )}
      </div>

      <div ref={detailRef} className="min-h-56 flex-1 space-y-3 overflow-y-auto">
        {selectedSite && (
          <Section title={selectedSite.name} onClose={props.onCloseSite}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <Field label="ID">{selectedSite.id}</Field>
              <Field label="종류">
                {CATEGORY_LABELS[selectedSite.category] ?? selectedSite.category}
              </Field>
              <Field label="준공연도">{formatValue(selectedSite.completed_year, "년")}</Field>
              <Field label="총길이">{formatValue(selectedSite.length_m?.toLocaleString(), "m")}</Field>
              <Field label="폭">{formatValue(selectedSite.width_m?.toLocaleString(), "m")}</Field>
              <Field label="교량 형식">{formatValue(selectedSite.bridge_type)}</Field>
              <Field label="관리기관">{formatValue(selectedSite.manager)}</Field>
              <Field label="위도">{selectedSite.latitude.toFixed(5)}</Field>
              <Field label="경도">{selectedSite.longitude.toFixed(5)}</Field>
              <Field label="3D 모델">{selectedSite.model_url ?? "없음"}</Field>
            </dl>
          </Section>
        )}

        {searchPoint && (
          <Section title={`반경 ${NEARBY_RADIUS / 1000}km 안의 시설물`} onClose={props.onCloseSearch}>
            <p className="mb-2 text-xs text-slate-400">
              기준 지점 {searchPoint.latitude.toFixed(5)}, {searchPoint.longitude.toFixed(5)}
            </p>
            {nearby.isPending && <p className="text-sm text-slate-400">조회 중…</p>}
            {nearby.isError && <ErrorMessage message={nearby.error.message} />}
            {nearby.data?.length === 0 && (
              <p className="text-sm text-slate-400">반경 안에 시설물이 없습니다.</p>
            )}
            <ul className="space-y-1">
              {nearby.data?.map((site) => (
                <li key={site.id}>
                  <button
                    type="button"
                    onClick={() => onSelectSite(site)}
                    className="flex w-full justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-slate-700"
                  >
                    <span>{site.name}</span>
                    <span className="text-slate-400">{formatDistance(site.distance)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {!selectedSite && !searchPoint && (
          <p className="text-sm text-slate-400">
            목록이나 마커를 클릭하면 시설물 정보를, 지도의 빈 곳을 클릭하면 주변 시설물을 볼 수 있습니다.
          </p>
        )}
      </div>
    </aside>
  );
}

function Section(props: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <section className="rounded-lg bg-slate-800 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">{props.title}</h2>
        <button
          type="button"
          aria-label={`${props.title} 닫기`}
          onClick={props.onClose}
          className="rounded px-2 text-slate-400 hover:bg-slate-700 hover:text-slate-100"
        >
          ✕
        </button>
      </div>
      {props.children}
    </section>
  );
}

function Field(props: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-slate-400">{props.label}</dt>
      <dd className="break-all">{props.children}</dd>
    </>
  );
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded bg-red-950 p-2 text-sm text-red-300">
      {message}
    </p>
  );
}

function formatDistance(meters: number) {
  return meters < 1000 ? `${Math.round(meters)}m` : `${(meters / 1000).toFixed(2)}km`;
}
