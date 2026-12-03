// 확인하지 못한 값(null)을 빈칸이나 0으로 보이지 않게 한다.
export function formatValue(value: string | number | null | undefined, unit = "") {
  return value == null ? <span className="text-slate-500">정보 없음</span> : `${value}${unit}`;
}
