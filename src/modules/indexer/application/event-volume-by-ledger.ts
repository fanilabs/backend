/** Per-ledger event counts over a bounded interval, including zero-count ledgers. */
export function eventVolumeByLedger(
  ledgersWithEvents: ReadonlyArray<{ ledger: number; count: number }>,
  fromLedger: number,
  toLedger: number,
): Array<{ ledger: number; count: number }> {
  const counts = new Map(ledgersWithEvents.map((x) => [x.ledger, x.count]));
  const result: Array<{ ledger: number; count: number }> = [];
  for (let ledger = fromLedger; ledger <= toLedger; ledger += 1) {
    result.push({ ledger, count: counts.get(ledger) ?? 0 });
  }
  return result;
}
