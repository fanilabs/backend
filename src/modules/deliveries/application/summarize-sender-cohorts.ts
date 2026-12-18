import type { DeliveryRepository } from '../domain/index.js';

export interface SummarizeSenderCohortsDeps {
  deliveryRepository: DeliveryRepository;
}

export interface SenderCohortMember {
  senderAddress: string;
  /**
   * Number of distinct calendar months after the sender's first shipment month
   * in which the sender shipped at least once. Several shipments in one month
   * count once.
   */
  subsequentActiveMonths: number;
}

export interface SenderCohort {
  /** The sender's first shipment month, UTC, as `YYYY-MM`. */
  firstShipmentMonth: string;
  senderCount: number;
  senders: SenderCohortMember[];
}

/** UTC calendar month of a timestamp, as `YYYY-MM`. */
function toMonthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/**
 * Creates a use case that groups senders by the month of their first shipment
 * and reports how many later calendar months each sender was active. This
 * separates repeat senders from one-off senders, which total shipment volume
 * cannot do on its own.
 */
export function createSummarizeSenderCohortsUseCase(deps: SummarizeSenderCohortsDeps) {
  return async function summarizeSenderCohorts(): Promise<SenderCohort[]> {
    const shipments = await deps.deliveryRepository.listSenderShipmentDates();

    // senderAddress -> set of YYYY-MM months in which the sender shipped.
    const activeMonthsBySender = new Map<string, Set<string>>();
    for (const shipment of shipments) {
      const months = activeMonthsBySender.get(shipment.senderAddress) ?? new Set<string>();
      months.add(toMonthKey(shipment.createdAtChain));
      activeMonthsBySender.set(shipment.senderAddress, months);
    }

    const cohortsByMonth = new Map<string, SenderCohortMember[]>();
    for (const [senderAddress, monthSet] of activeMonthsBySender) {
      const months = [...monthSet].sort();
      const firstShipmentMonth = months[0]!;
      const members = cohortsByMonth.get(firstShipmentMonth) ?? [];
      members.push({ senderAddress, subsequentActiveMonths: months.length - 1 });
      cohortsByMonth.set(firstShipmentMonth, members);
    }

    return [...cohortsByMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([firstShipmentMonth, members]) => ({
        firstShipmentMonth,
        senderCount: members.length,
        senders: members.sort((a, b) => a.senderAddress.localeCompare(b.senderAddress)),
      }));
  };
}
