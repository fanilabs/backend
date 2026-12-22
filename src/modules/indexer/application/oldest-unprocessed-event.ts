export interface EventRow {
  network: string; contract: string; ledgerSeq: number; ingestedAt: string; processed: boolean;
}
export interface OldestEvent {
  network: string; contract: string; ledger: number; ingestedAt: string; ageMs: number;
}
export function oldestUnprocessedEvent(
  rows: readonly EventRow[], now: string,
): OldestEvent[] {
  const groups = new Map<string, EventRow[]>();
  for (const row of rows) {
    if (row.processed) continue;
    const key = `${row.network}\u0000${row.contract}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const nowMs = new Date(now).getTime();
  return [...groups.entries()].map(([key, list]) => {
    const oldest = list.reduce((a, b) => (a.ledgerSeq <= b.ledgerSeq ? a : b));
    const [network, contract] = key.split('\u0000');
    return {
      network, contract, ledger: oldest.ledgerSeq, ingestedAt: oldest.ingestedAt,
      ageMs: nowMs - new Date(oldest.ingestedAt).getTime(),
    };
  }).sort((a, b) => a.network.localeCompare(b.network) || a.contract.localeCompare(b.contract));
}
