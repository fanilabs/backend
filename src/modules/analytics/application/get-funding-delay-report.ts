import type { AnalyticsReader } from '../domain/index.js';

export interface GetFundingDelayReportDeps {
  analyticsReader: AnalyticsReader;
}

export interface FundingDelayItem {
  chainDeliveryId: string;
  deliveryCreatedAt: string;
  escrowCreatedAt: string | null;
  fundingDelaySeconds: number | null;
  status: 'FUNDED' | 'UNFUNDED';
}

export interface FundingDelayReportResult {
  funded: FundingDelayItem[];
  unfunded: FundingDelayItem[];
  summary: {
    fundedCount: number;
    unfundedCount: number;
    averageFundingDelaySeconds: number | null;
    zeroDelayCount: number;
  };
}

/**
 * Measures elapsed time from delivery (shipment) chain creation to escrow creation (funding).
 * Unfunded shipments (no escrow) are reported separately from zero-delay funding.
 */
export function createGetFundingDelayReportUseCase(deps: GetFundingDelayReportDeps) {
  return async function getFundingDelayReport(): Promise<FundingDelayReportResult> {
    const rows = await deps.analyticsReader.getFundingDelayReport();
    const funded: FundingDelayItem[] = [];
    const unfunded: FundingDelayItem[] = [];
    let delaySum = 0;
    let zeroDelayCount = 0;

    for (const row of rows) {
      const base = {
        chainDeliveryId: row.chainDeliveryId.toString(),
        deliveryCreatedAt: row.deliveryCreatedAt.toISOString(),
        escrowCreatedAt: row.escrowCreatedAt ? row.escrowCreatedAt.toISOString() : null,
        fundingDelaySeconds: row.fundingDelaySeconds,
      };
      if (row.escrowCreatedAt === null) {
        unfunded.push({ ...base, status: 'UNFUNDED' });
      } else {
        funded.push({ ...base, status: 'FUNDED' });
        if (row.fundingDelaySeconds !== null) {
          delaySum += row.fundingDelaySeconds;
          if (row.fundingDelaySeconds === 0) zeroDelayCount += 1;
        }
      }
    }

    return {
      funded,
      unfunded,
      summary: {
        fundedCount: funded.length,
        unfundedCount: unfunded.length,
        averageFundingDelaySeconds: funded.length > 0 ? delaySum / funded.length : null,
        zeroDelayCount,
      },
    };
  };
}
