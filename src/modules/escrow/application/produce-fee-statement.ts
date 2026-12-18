import type {
  EscrowReconciliationReader,
  ReleasedEscrowFeeRange,
} from '../domain/index.js';

export interface ProduceFeeStatementDeps {
  reconciliationReader: EscrowReconciliationReader;
}

export interface FeeStatementRow {
  /** Release month in UTC, formatted `YYYY-MM`. */
  month: string;
  token: string;
  /** Sum of recorded platform fees, in the token's smallest unit. Excludes
   * missing observations. */
  recordedFeeTotal: bigint;
  /** Escrows whose fee was recorded, including recorded zero fees. */
  recordedFeeCount: number;
  /** Subset of `recordedFeeCount` whose recorded fee is exactly zero. */
  zeroFeeCount: number;
  /** Released escrows with no fee observation. Never counted as zero. */
  missingFeeCount: number;
}

/**
 * Aggregates released escrows' platform fees by release month and token.
 * Missing fee observations and recorded zero fees are reported separately so
 * monthly reconciliation can tell an unrecorded fee from a waived one.
 */
export function createProduceFeeStatementUseCase(deps: ProduceFeeStatementDeps) {
  return async function produceFeeStatement(
    range: ReleasedEscrowFeeRange = {},
  ): Promise<FeeStatementRow[]> {
    const observations = await deps.reconciliationReader.listReleasedFeeObservations(range);

    const rows = new Map<string, FeeStatementRow>();
    for (const observation of observations) {
      const month = observation.releasedAt.toISOString().slice(0, 7);
      const key = `${month}\u0000${observation.token}`;
      let row = rows.get(key);
      if (!row) {
        row = {
          month,
          token: observation.token,
          recordedFeeTotal: 0n,
          recordedFeeCount: 0,
          zeroFeeCount: 0,
          missingFeeCount: 0,
        };
        rows.set(key, row);
      }

      if (observation.platformFee === null) {
        row.missingFeeCount += 1;
      } else {
        row.recordedFeeCount += 1;
        row.recordedFeeTotal += observation.platformFee;
        if (observation.platformFee === 0n) {
          row.zeroFeeCount += 1;
        }
      }
    }

    return [...rows.values()].sort(
      (a, b) => a.month.localeCompare(b.month) || a.token.localeCompare(b.token),
    );
  };
}
