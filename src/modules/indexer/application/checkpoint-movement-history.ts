/** Append-only checkpoint movement history; unchanged writes create no entry. */
export interface CheckpointMovement {
  ledger: number;
  recordedAt: string;
}

export function appendCheckpointMovement(
  history: readonly CheckpointMovement[],
  nextLedger: number,
  recordedAt: string,
): CheckpointMovement[] {
  const last = history[history.length - 1];
  if (last && last.ledger === nextLedger) return [...history];
  return [...history, { ledger: nextLedger, recordedAt }];
}
