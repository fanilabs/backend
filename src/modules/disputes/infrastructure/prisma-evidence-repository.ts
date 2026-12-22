import type { Evidence as PrismaEvidence, PrismaClient } from '@prisma/client';
import type { Evidence, EvidenceRepository } from '../domain/index.js';

function toDomain(record: PrismaEvidence): Evidence {
  return {
    id: record.id,
    disputeId: record.disputeId,
    hash: record.hash,
    storageUrl: record.storageUrl,
    contentType: record.contentType,
    caption: record.caption,
    uploadedBy: record.uploadedBy,
    uploadedByUserId: record.uploadedByUserId,
    collectedAt: record.collectedAt,
    reviewedAt: record.reviewedAt,
    reviewedByUserId: record.reviewedByUserId,
    createdAt: record.createdAt,
  };
}

export function createPrismaEvidenceRepository(prisma: PrismaClient): EvidenceRepository {
  return {
    async findById(id) {
      const record = await prisma.evidence.findUnique({ where: { id } });
      return record ? toDomain(record) : null;
    },

    async listByDisputeId(disputeId, order: 'asc' | 'desc' = 'asc') {
      const records = await prisma.evidence.findMany({
        where: { disputeId },
        orderBy: [{ createdAt: order }, { id: order }],
      });
      return records.map(toDomain);
    },

    async create(record) {
      const created = await prisma.evidence.create({
        data: {
          disputeId: record.disputeId,
          hash: record.hash,
          storageUrl: record.storageUrl,
          contentType: record.contentType,
          caption: record.caption,
          uploadedBy: record.uploadedBy,
          uploadedByUserId: record.uploadedByUserId,
          collectedAt: record.collectedAt,
          reviewedAt: record.reviewedAt,
          reviewedByUserId: record.reviewedByUserId,
        },
      });
      return toDomain(created);
    },

    async markReviewed({ evidenceId, reviewerId, reviewedAt }) {
      // Only mark when still pending; caller enforces assignment/permissions.
      const result = await prisma.evidence.updateMany({
        where: { id: evidenceId, reviewedAt: null },
        data: { reviewedAt, reviewedByUserId: reviewerId },
      });
      if (result.count === 0) {
        const existing = await prisma.evidence.findUnique({ where: { id: evidenceId } });
        return existing ? toDomain(existing) : null;
      }
      const record = await prisma.evidence.findUnique({ where: { id: evidenceId } });
      return record ? toDomain(record) : null;
    },
  };
}
