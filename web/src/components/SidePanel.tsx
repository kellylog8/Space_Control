import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { GeoPoint, NearbySite, Site } from "../api/sites";
import { NEARBY_RADIUS } from "../config/map";

const CATEGORY_LABELS: Record<string, string> = { bridge: "교량" };

type Props = {
  sites: UseQueryResult<Site[]>;
  nearby: UseQueryResult<NearbySite[]>;
  selectedSite: Site | null;
  searchPoint: GeoPoint | null;
  onSelectSite: (site: Site) => void;
  onCloseSite: () => void;
  onCloseSearch: () => void;
};

export function SidePanel(props: Props) {
  const { sites, nearby, selectedSite, searchPoint, onSelectSite } = props;

  return (
    <aside className="w-80 shrink-0 space-y-4 overflow-y-auto border-l border-slate-700 p-4">
      <header>
        <h1 className="text-lg font-bold">한강 교량 디지털트윈</h1>
        <p className="text-sm text-slate-400">
          {sites.isPending && "시설물을 불러오는 중…"}
          {sites.data && `시설물 ${sites.data.length}개`}
        </p>
      </header>

      {sites.isError && <ErrorMessage error={sites.error} />}

      {selectedSite && (
        <Section title={selectedSite.name} onClose={props.onCloseSite}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <Field label="ID">{selectedSite.id}</Field>
            <Field label="종류">
              {CATEGORY_LABELS[selectedSite.category] ?? selectedSite.category}
            </Field>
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
          {nearby.isError && <ErrorMessage error={nearby.error} />}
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
          마커를 클릭하면 시설물 정보를, 지도의 빈 곳을 클릭하면 주변 시설물을 볼 수 있습니다.
        </p>
      )}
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

function ErrorMessage({ error }: { error: Error }) {
  return (
    <p role="alert" className="rounded bg-red-950 p-2 text-sm text-red-300">
      {error.message}
    </p>
  );
}

function formatDistance(meters: number) {
  return meters < 1000 ? `${Math.round(meters)}m` : `${(meters / 1000).toFixed(2)}km`;
}
