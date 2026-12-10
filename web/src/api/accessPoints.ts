import { useQuery } from "@tanstack/react-query";
import { getJson } from "./sites";

// docs/api.md의 GET /api/access-points 응답 모양과 같다.
export type AccessPoint = {
  id: number;
  name: string;
  park: string;
  district: string;
  address: string | null;
  location_note: string | null;
  status: string | null;
  usage_period: string | null;
  base_date: string | null; // 'YYYY-MM-DD'
  latitude: number;
  longitude: number;
};

export function useAccessPoints() {
  return useQuery({
    queryKey: ["access-points"],
    queryFn: ({ signal }) => getJson<AccessPoint[]>("/api/access-points", signal),
  });
}
