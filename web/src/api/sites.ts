import { useQuery } from "@tanstack/react-query";
import { NEARBY_RADIUS } from "../config/map";

// docs/api.md의 응답 모양과 같다.
export type Site = {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  // 공개 자료로 확인하지 못한 값은 null이다.
  completed_year: number | null;
  length_m: number | null;
  width_m: number | null;
  bridge_type: string | null;
  manager: string | null;
  model_url: string | null;
  created_at: string;
};

export type NearbySite = Site & { distance: number };

export type GeoPoint = { latitude: number; longitude: number };

export async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  // fetch는 400·500 응답에도 에러를 던지지 않으므로 직접 확인한다.
  if (!res.ok) {
    // 서버가 꺼져 있으면 프록시가 JSON이 아닌 응답을 주므로 파싱 실패도 대비한다.
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message ?? `서버 요청에 실패했습니다 (${res.status})`);
  }
  return res.json();
}

export function useSites() {
  return useQuery({
    queryKey: ["sites"],
    queryFn: ({ signal }) => getJson<Site[]>("/api/sites", signal),
  });
}

export function useNearbySites(point: GeoPoint | null) {
  return useQuery({
    // 좌표가 키에 들어 있어서, 빠르게 여러 곳을 클릭해도 늦게 온 이전 결과가 화면을 덮어쓰지 않는다.
    queryKey: ["sites", "nearby", point],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        lat: String(point!.latitude),
        lon: String(point!.longitude),
        radius: String(NEARBY_RADIUS),
      });
      return getJson<NearbySite[]>(`/api/sites/nearby?${params}`, signal);
    },
    enabled: point !== null, // 지점을 클릭하기 전에는 요청하지 않는다.
  });
}
