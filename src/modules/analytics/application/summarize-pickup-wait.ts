/** Time awaiting pickup = transitStartedAt - createdAtChain, in seconds. */
export interface PickupWaitInput {
  createdAtChain?: string | null;
  transitStartedAt?: string | null;
}

export interface PickupWaitSummary {
  samples: number;
  excludedMissing: number;
  excludedReversed: number;
  averageSeconds: number;
  p50Seconds: number;
}

export function summarizePickupWait(rows: readonly PickupWaitInput[]): PickupWaitSummary {
  const durations: number[] = [];
  let excludedMissing = 0;
  let excludedReversed = 0;
  for (const row of rows) {
    if (!row.createdAtChain || !row.transitStartedAt) { excludedMissing += 1; continue; }
    const diff = (Date.parse(row.transitStartedAt) - Date.parse(row.createdAtChain)) / 1000;
    if (!Number.isFinite(diff) || diff < 0) { excludedReversed += 1; continue; }
    durations.push(diff);
  }
  durations.sort((a, b) => a - b);
  const total = durations.reduce((sum, d) => sum + d, 0);
  return {
    samples: durations.length,
    excludedMissing,
    excludedReversed,
    averageSeconds: durations.length ? total / durations.length : 0,
    p50Seconds: durations.length ? durations[Math.floor((durations.length - 1) / 2)] : 0,
  };
}
