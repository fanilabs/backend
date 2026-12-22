import type {
  DisputeRepository,
  EvidenceExhibitItem,
  EvidenceExhibitRepository,
} from '../domain/index.js';
import {
  DisputeNotFoundError,
  EvidenceNotFoundError,
  ExhibitEvidenceCaseMismatchError,
} from '../domain/index.js';

export interface CaseExhibitsDeps {
  disputeRepository: DisputeRepository;
  evidenceExhibitRepository: EvidenceExhibitRepository;
}

export interface AssignEvidenceExhibitInput {
  chainDeliveryId: bigint;
  name: string;
  evidenceIds: string[];
}

export interface AssignEvidenceExhibitResult {
  disputeId: string;
  chainDeliveryId: bigint;
  name: string;
  evidenceIds: string[];
}

export interface CaseExhibitGroup {
  name: string;
  items: EvidenceExhibitItem[];
}

export interface ListCaseExhibitsResult {
  disputeId: string;
  chainDeliveryId: bigint;
  exhibits: CaseExhibitGroup[];
}

export function createAssignEvidenceExhibitUseCase(deps: CaseExhibitsDeps) {
  return async function assignEvidenceExhibit(
    input: AssignEvidenceExhibitInput,
  ): Promise<AssignEvidenceExhibitResult> {
    const dispute = await deps.disputeRepository.findByChainDeliveryId(input.chainDeliveryId);
    if (!dispute) {
      throw new DisputeNotFoundError();
    }

    const uniqueIds = Array.from(new Set(input.evidenceIds));
    const items = await deps.evidenceExhibitRepository.findItemsByIds(uniqueIds);
    if (items.length !== uniqueIds.length) {
      throw new EvidenceNotFoundError();
    }

    const hasForeignItem = items.some((item) => item.disputeId !== dispute.id);
    if (hasForeignItem) {
      throw new ExhibitEvidenceCaseMismatchError();
    }

    await deps.evidenceExhibitRepository.assignExhibit(uniqueIds, input.name);

    return {
      disputeId: dispute.id,
      chainDeliveryId: dispute.chainDeliveryId,
      name: input.name,
      evidenceIds: uniqueIds,
    };
  };
}

export function createListCaseExhibitsUseCase(deps: CaseExhibitsDeps) {
  return async function listCaseExhibits(input: {
    chainDeliveryId: bigint;
  }): Promise<ListCaseExhibitsResult> {
    const dispute = await deps.disputeRepository.findByChainDeliveryId(input.chainDeliveryId);
    if (!dispute) {
      throw new DisputeNotFoundError();
    }

    const items = await deps.evidenceExhibitRepository.listExhibitsByDisputeId(dispute.id);
    const byName = new Map<string, EvidenceExhibitItem[]>();

    for (const item of items) {
      if (item.exhibitName === null) continue;
      const group = byName.get(item.exhibitName) ?? [];
      group.push(item);
      byName.set(item.exhibitName, group);
    }

    const exhibits: CaseExhibitGroup[] = Array.from(byName.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, groupItems]) => ({
        name,
        items: groupItems.sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.evidenceId.localeCompare(b.evidenceId),
        ),
      }));

    return {
      disputeId: dispute.id,
      chainDeliveryId: dispute.chainDeliveryId,
      exhibits,
    };
  };
}
