/** Bounded, ordered NDJSON export with full ledger precision. */
export interface ExportableEvent {
  network: string;
  contractName: string;
  ledgerSeq: number | bigint | string;
  topics: readonly string[];
  processedAt?: string;
}

export function exportEventsNdjson(
  events: readonly ExportableEvent[],
  limit = 1000,
): string {
  const bounded = events.slice(0, limit);
  const ordered = [...bounded].sort((a, b) => Number(a.ledgerSeq) - Number(b.ledgerSeq));
  return ordered
    .map((event) => JSON.stringify({
      ...event,
      ledgerSeq: event.ledgerSeq.toString(), // preserve precision beyond 2^53
      topics: [...event.topics],
    }))
    .join('\n');
}
