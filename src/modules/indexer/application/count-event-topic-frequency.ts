import type { EventTopicFrequency, EventTopicFrequencyReader } from '../domain/index.js';

export interface CountEventTopicFrequencyDeps {
  eventTopicFrequencyReader: EventTopicFrequencyReader;
}

export interface CountEventTopicFrequencyInput {
  network: string;
  /** Inclusive lower bound on `ledgerSeq`. */
  fromLedger: number;
  /** Inclusive upper bound on `ledgerSeq`; must be >= `fromLedger` (validated at the HTTP boundary). */
  toLedger: number;
}

/**
 * Counts stored events per `(contractName, primaryTopic)` within a ledger
 * interval, so operators can spot shifts in contract event composition across
 * ledger ranges. Events without a primary topic land in the `null` bucket.
 */
export function createCountEventTopicFrequencyUseCase(deps: CountEventTopicFrequencyDeps) {
  return async function countEventTopicFrequency(
    input: CountEventTopicFrequencyInput,
  ): Promise<EventTopicFrequency[]> {
    return deps.eventTopicFrequencyReader.countByPrimaryTopic({
      network: input.network,
      fromLedger: input.fromLedger,
      toLedger: input.toLedger,
    });
  };
}
