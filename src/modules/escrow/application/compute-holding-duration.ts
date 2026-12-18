import type {
  EscrowReconciliationReader,
  SettledEscrowTiming,
  SettledOutcome,
} from '../domain/index.js';

export interface ComputeHoldingDurationDeps {
  reconciliationReader: EscrowReconciliationReader;
}

export interface HoldingDurationStats {
  outcome: SettledOutcome;
  /** Number of settled escrows with this terminal outcome. */
  count: number;
  /** Shortest time from creation to settlement, in whole seconds, or `null` when `count` is 0. */
  minSeconds: number | null;
  /** Longest time from creation to settlement, in whole seconds, or `null` when `count` is 0. */
  maxSeconds: number | null;
  /** Mean time from creation to settlement, in seconds rounded to two decimals, or `null` when `count` is 0. */
  averageSeconds: number | null;
}

const OUTCOMES: readonly SettledOutcome[] = ['RELEASED', 'REFUNDED'];

/**
 * Measures how long principal stayed held, from escrow creation until release
 * or refund, grouped by terminal outcome. Still-open balances are excluded
 * upstream and never contribute to these statistics.
 */
export function createComputeHoldingDurationUseCase(deps: ComputeHoldingDurationDeps) {
  return async function computeHoldingDuration(): Promise<HoldingDurationStats[]> {
    const timings = await deps.reconciliationReader.listSettledEscrowTimings();

    const byOutcome = new Map<SettledOutcome, number[]>(OUTCOMES.map((outcome) => [outcome, []]));
    for (const timing of timings) {
      byOutcome.get(timing.outcome)?.push(durationSeconds(timing));
    }

    return OUTCOMES.map((outcome) => {
      const durations = byOutcome.get(outcome) ?? [];
      if (durations.length === 0) {
        return { outcome, count: 0, minSeconds: null, maxSeconds: null, averageSeconds: null };
      }
      const total = durations.reduce((sum, value) => sum + value, 0);
      return {
        outcome,
        count: durations.length,
        minSeconds: durations.reduce((min, value) => Math.min(min, value)),
        maxSeconds: durations.reduce((max, value) => Math.max(max, value)),
        averageSeconds: Math.round((total / durations.length) * 100) / 100,
      };
    });
  };
}

function durationSeconds(timing: SettledEscrowTiming): number {
  return Math.floor((timing.settledAt.getTime() - timing.createdAtChain.getTime()) / 1000);
}
