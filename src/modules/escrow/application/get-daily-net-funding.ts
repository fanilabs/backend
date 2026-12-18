import type { EscrowReportReader } from '../domain/index.js';

export interface GetDailyNetFundingDeps {
  escrowReportReader: EscrowReportReader;
}

export interface GetDailyNetFundingInput {
  /** `YYYY-MM-DD`, inclusive. */
  from: string;
  /** `YYYY-MM-DD`, inclusive. */
  to: string;
  token?: string;
}

export interface DailyNetFundingRow {
  date: string;
  token: string;
  enteredAmount: bigint;
  exitedAmount: bigint;
  /** entered − exited; negative when more principal left escrow than entered. */
  netAmount: bigint;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Daily principal entering escrow minus principal released or refunded, per
 * token. A same-day funding and full refund therefore net to zero. Only days
 * with activity appear in the result, sorted by date then token.
 */
export function createGetDailyNetFundingUseCase(deps: GetDailyNetFundingDeps) {
  return async function getDailyNetFunding(
    input: GetDailyNetFundingInput,
  ): Promise<DailyNetFundingRow[]> {
    const from = new Date(`${input.from}T00:00:00.000Z`);
    const toExclusive = new Date(new Date(`${input.to}T00:00:00.000Z`).getTime() + DAY_MS);
    const movements = await deps.escrowReportReader.getPrincipalMovementsByDay({
      from,
      toExclusive,
      ...(input.token !== undefined && { token: input.token }),
    });

    const buckets = new Map<string, { date: string; token: string; entered: bigint; exited: bigint }>();
    for (const movement of movements) {
      const key = `${movement.day}\u0000${movement.token}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { date: movement.day, token: movement.token, entered: 0n, exited: 0n };
        buckets.set(key, bucket);
      }
      if (movement.direction === 'IN') bucket.entered += movement.amount;
      else bucket.exited += movement.amount;
    }

    return [...buckets.values()]
      .sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return a.token < b.token ? -1 : a.token > b.token ? 1 : 0;
      })
      .map((bucket) => ({
        date: bucket.date,
        token: bucket.token,
        enteredAmount: bucket.entered,
        exitedAmount: bucket.exited,
        netAmount: bucket.entered - bucket.exited,
      }));
  };
}
