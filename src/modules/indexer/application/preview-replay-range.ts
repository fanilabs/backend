/** Read-only preview of the events a replay would touch. */
export interface ReplayableEvent { ledger: number; state: string }
export interface ReplayPreview {
  candidateCount: number;
  firstLedger: number | null;
  lastLedger: number | null;
}

export function previewReplayRange(
  events: readonly ReplayableEvent[],
  fromLedger: number,
  toLedger: number,
): ReplayPreview {
  const inRange = events.filter((e) => e.ledger >= fromLedger && e.ledger <= toLedger);
  const ledgers = inRange.map((e) => e.ledger);
  return {
    candidateCount: inRange.length,
    firstLedger: ledgers.length ? Math.min(...ledgers) : null,
    lastLedger: ledgers.length ? Math.max(...ledgers) : null,
  };
}
