import type { DisputedBalanceRow, EscrowReportReader } from '../domain/index.js';

export interface GetDisputedBalancesDeps {
  escrowReportReader: EscrowReportReader;
}

/**
 * Summarises currently disputed principal grouped by `disputedBy` and token,
 * sorted deterministically (token, then initiating wallet; the `null`
 * bucket — dispute with no initiating wallet — sorts first).
 */
export function createGetDisputedBalancesUseCase(deps: GetDisputedBalancesDeps) {
  return async function getDisputedBalances(): Promise<DisputedBalanceRow[]> {
    const rows = await deps.escrowReportReader.getDisputedBalances();
    return rows.slice().sort((a, b) => {
      if (a.token !== b.token) return a.token < b.token ? -1 : 1;
      if (a.disputedBy === b.disputedBy) return 0;
      if (a.disputedBy === null) return -1;
      if (b.disputedBy === null) return 1;
      return a.disputedBy < b.disputedBy ? -1 : 1;
    });
  };
}
