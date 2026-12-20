/**
 * Records the first ledger at which each (contract, topic) signature was
 * observed. Repeated occurrences must never move the first-seen position.
 */
export interface TopicObservationInput {
  contractName: string;
  topic: string;
  ledgerSeq: number;
}

export interface TopicObservation {
  contractName: string;
  topic: string;
  firstLedger: number;
}

export function detectNewlyObservedTopics(
  events: readonly TopicObservationInput[],
  previouslyKnown: ReadonlySet<string> = new Set(),
): TopicObservation[] {
  const first = new Map<string, TopicObservation>();
  // Ascending ledger order guarantees the earliest observation wins.
  const ordered = [...events].sort((a, b) => a.ledgerSeq - b.ledgerSeq);
  for (const event of ordered) {
    const key = `${event.contractName}\u0000${event.topic}`;
    if (previouslyKnown.has(key) || first.has(key)) continue;
    first.set(key, {
      contractName: event.contractName,
      topic: event.topic,
      firstLedger: event.ledgerSeq,
    });
  }
  return [...first.values()];
}
