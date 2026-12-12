export function gamePeriod(quarter: number) {
  if (quarter > 4) return quarter === 5 ? "OT" : `OT${quarter - 4}`;
  return quarter > 0 ? `Q${quarter}` : "";
}
