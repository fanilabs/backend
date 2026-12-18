import type {
  RegistrationVerificationReader,
  RegistrationVerificationRecord,
} from '../domain/index.js';

export interface ListRegistrationVerificationLagDeps {
  registrationVerificationReader: RegistrationVerificationReader;
  clock: { now(): Date };
}

export interface ListRegistrationVerificationLagInput {
  /** Number of trailing days of signups to report on. */
  days?: number;
}

export interface RegistrationCohortLag {
  /** UTC calendar day the accounts were created (`YYYY-MM-DD`). */
  cohort: string;
  /** All accounts created in this cohort: `verified + outstanding`. */
  registered: number;
  /** Accounts that have verified their email; the only ones with a lag. */
  verified: number;
  /** Accounts still unverified. They count here and nowhere else. */
  outstanding: number;
  /** Seconds from account creation to email verification, over `verified`
   * accounts only. Both `null` when the cohort has no verified accounts. */
  verificationLagSeconds: { median: number | null; average: number | null };
}

export interface ListRegistrationVerificationLagResult {
  /** Cohorts with at least one signup, oldest first. */
  cohorts: RegistrationCohortLag[];
  /** Effective window after clamping to `MAX_DAYS`, echoed in the envelope. */
  days: number;
  asOf: Date;
}

const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

function summarizeLags(lagsSeconds: number[]): RegistrationCohortLag['verificationLagSeconds'] {
  if (lagsSeconds.length === 0) return { median: null, average: null };
  const sorted = [...lagsSeconds].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const sum = sorted.reduce((total, lag) => total + lag, 0);
  return { median: Math.round(median), average: Math.round(sum / sorted.length) };
}

/**
 * Creates the use case behind the admin registration verification-lag report:
 * for each signup cohort (UTC day of account creation) in the trailing window,
 * how many accounts have verified their email and how long that took.
 *
 * Unverified accounts contribute only to `outstanding`; they never enter the
 * lag statistics, so a backlog of never-verified signups can't skew the
 * median or average. `days` defaults to 30 and is clamped to 1–365.
 */
export function createListRegistrationVerificationLagUseCase(
  deps: ListRegistrationVerificationLagDeps,
) {
  return async function listRegistrationVerificationLag(
    input: ListRegistrationVerificationLagInput = {},
  ): Promise<ListRegistrationVerificationLagResult> {
    const days = Math.min(Math.max(input.days ?? DEFAULT_DAYS, 1), MAX_DAYS);
    const asOf = deps.clock.now();
    const since = new Date(asOf.getTime() - days * DAY_MS);

    const records: RegistrationVerificationRecord[] =
      await deps.registrationVerificationReader.listRegisteredSince(since);

    const buckets = new Map<string, { verified: number; outstanding: number; lags: number[] }>();
    for (const record of records) {
      const cohort = record.createdAt.toISOString().slice(0, 10);
      let bucket = buckets.get(cohort);
      if (!bucket) {
        bucket = { verified: 0, outstanding: 0, lags: [] };
        buckets.set(cohort, bucket);
      }
      if (record.emailVerifiedAt === null) {
        bucket.outstanding += 1;
        continue;
      }
      bucket.verified += 1;
      bucket.lags.push(
        Math.round((record.emailVerifiedAt.getTime() - record.createdAt.getTime()) / 1000),
      );
    }

    const cohorts: RegistrationCohortLag[] = [...buckets.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([cohort, bucket]) => ({
        cohort,
        registered: bucket.verified + bucket.outstanding,
        verified: bucket.verified,
        outstanding: bucket.outstanding,
        verificationLagSeconds: summarizeLags(bucket.lags),
      }));

    return { cohorts, days, asOf };
  };
}
