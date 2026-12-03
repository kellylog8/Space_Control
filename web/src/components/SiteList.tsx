import { useEffect, useRef, useState } from "react";
import type { Site } from "../api/sites";
import { formatValue } from "./formatValue";

type Props = {
  sites: Site[];
  selectedId: string | null;
  onSelectSite: (site: Site) => void;
};

// "반포 대교"로 입력해도 "반포대교"를 찾도록 공백을 없애고 비교한다.
const normalize = (text: string) => text.replace(/\s/g, "").toLowerCase();

export function SiteList({ sites, selectedId, onSelectSite }: Props) {
  const [keyword, setKeyword] = useState("");
  const selectedRef = useRef<HTMLButtonElement>(null);

  // 걸러 낸 결과는 상태로 저장하지 않고 매번 계산한다.
  // 왜: 원본 목록과 검색어만 있으면 구할 수 있는 값이라, 따로 저장하면 서로 어긋날 수 있다.
  const filtered = sites.filter((site) => normalize(site.name).includes(normalize(keyword)));

  // 지도에서 고른 교량이 목록의 보이지 않는 곳에 있으면 그 항목이 보일 만큼만 스크롤한다.
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  return (
    <section aria-label="시설물 목록" className="rounded-lg bg-slate-800 p-3">
      <input
        type="search"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        placeholder="이름 검색"
        aria-label="시설물 이름 검색"
        className="mb-2 w-full rounded bg-slate-900 px-3 py-1.5 text-sm placeholder:text-slate-500 focus:outline-2 focus:outline-sky-400"
      />

      {/* 높이를 제한하고 안에서만 스크롤한다. 시설물이 늘어도 아래의 상세 정보가 밀려나지 않는다. */}
      <ul className="max-h-[40vh] space-y-1 overflow-y-auto">
        {filtered.map((site) => {
          const selected = site.id === selectedId;
          return (
            <li key={site.id}>
              <button
                ref={selected ? selectedRef : null}
                type="button"
                aria-current={selected}
                onClick={() => onSelectSite(site)}
                className={`w-full rounded border-l-4 px-2 py-1.5 text-left text-sm ${
                  selected ? "border-orange-500 bg-slate-700" : "border-transparent hover:bg-slate-700/50"
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {site.name}
                  {site.model_url && (
                    <span
                      title="3D 모델 있음"
                      className="rounded bg-sky-900 px-1.5 text-xs font-normal text-sky-200"
                    >
                      3D
                    </span>
                  )}
                </span>
                <span className="flex justify-between gap-2 text-xs text-slate-400">
                  <span className="truncate">{formatValue(site.bridge_type)}</span>
                  <span className="shrink-0">{formatValue(site.length_m?.toLocaleString(), "m")}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {sites.length > 0 && filtered.length === 0 && (
        <p className="px-2 py-1 text-sm text-slate-400">이름이 일치하는 시설물이 없습니다.</p>
      )}
    </section>
  );
}
