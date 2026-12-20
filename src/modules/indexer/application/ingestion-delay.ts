export interface DelayRow { contract: string; network: string; ledgerClosedAt: string; ingestedAt: string }
export interface DelaySummary {
  contract: string; network: string; samples: number;
  p50Ms: number; p95Ms: number; negativeCount: number;
}
export function measureIngestionDelay(rows: readonly DelayRow[]): DelaySummary[] {
  const groups = new Map<string, { positive: number[]; negative: number }>();
  for (const row of rows) {
    const key = `${row.network}\u0000${row.contract}`;
    const g = groups.get(key) ?? { positive: [], negative: 0 };
    const ms = new Date(row.ingestedAt).getTime() - new Date(row.ledgerClosedAt).getTime();
    if (ms < 0) g.negative += 1; else g.positive.push(ms);
    groups.set(key, g);
  }
  return [...groups.entries()].map(([key, g]) => {
    const [network, contract] = key.split('\u0000');
    const s = [...g.positive].sort((a, b) => a - b);
    return {
      network, contract, samples: s.length,
      p50Ms: s.length ? s[Math.floor((s.length - 1) / 2)] : 0,
      p95Ms: s.length ? s[Math.floor((s.length - 1) * 0.95)] : 0,
      negativeCount: g.negative,
    };
  });
}
