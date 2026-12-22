/** Share of completed deliveries handled by the busiest drivers. */
export function driverWorkloadConcentration(
  completedDriverIds: readonly string[],
  topN = 5,
): { totalCompleted: number; topN: number; topNShare: number; topDriverShare: number } {
  const counts = new Map<string, number>();
  for (const id of completedDriverIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  // Deterministic ties: count desc, then driver id asc.
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = completedDriverIds.length;
  const topCount = ranked.slice(0, topN).reduce((sum, [, c]) => sum + c, 0);
  return {
    totalCompleted: total,
    topN,
    topNShare: total ? topCount / total : 0,
    topDriverShare: total ? (ranked[0]?.[1] ?? 0) / total : 0,
  };
}
