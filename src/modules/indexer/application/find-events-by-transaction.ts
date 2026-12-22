export interface IndexedEvent { id: string; network: string; txHash: string; ledgerSeq: number }
export interface EventRef { id: string; ledger: number }
export function findEventsByTransaction(
  events: readonly IndexedEvent[], network: string, txHash: string,
): EventRef[] {
  return events
    .filter((e) => e.network === network && e.txHash.toLowerCase() === txHash.toLowerCase())
    .sort((a, b) => a.ledgerSeq - b.ledgerSeq)
    .map((e) => ({ id: e.id, ledger: e.ledgerSeq }));
}
