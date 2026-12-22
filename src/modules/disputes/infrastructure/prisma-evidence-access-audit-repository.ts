import type { PrismaClient } from '@prisma/client';
import type {
  EvidenceAccessAuditEntry,
  EvidenceAccessAuditPort,
  RecordEvidenceAccessInput,
} from '../domain/index.js';

const EVIDENCE_DOWNLOADED_ACTION = 'evidence.downloaded';
const EVIDENCE_ENTITY_TYPE = 'evidence';

export function createPrismaEvidenceAccessAuditRepository(
  prisma: PrismaClient,
): EvidenceAccessAuditPort {
  return {
    async recordAccess(input: RecordEvidenceAccessInput): Promise<void> {
      const actor = await prisma.user.findUnique({
        where: { id: input.actorId },
        select: { email: true },
      });
      await prisma.auditLog.create({
        data: {
          actorId: input.actorId,
          actorLabel: actor?.email ?? input.actorId,
          action: EVIDENCE_DOWNLOADED_ACTION,
          entityType: EVIDENCE_ENTITY_TYPE,
          entityId: input.evidenceId,
          metadata: {
            disputeId: input.disputeId,
            chainDeliveryId: input.chainDeliveryId.toString(),
            actorRole: input.actorRole,
          },
        },
      });
    },

    async listAccessesByEvidenceId(evidenceId: string): Promise<EvidenceAccessAuditEntry[]> {
      const rows = await prisma.auditLog.findMany({
        where: {
          action: EVIDENCE_DOWNLOADED_ACTION,
          entityType: EVIDENCE_ENTITY_TYPE,
          entityId: evidenceId,
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });

      return rows.map((row) => {
        const meta =
          row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
            ? (row.metadata as Record<string, unknown>)
            : null;
        const actorRole = typeof meta?.actorRole === 'string' ? meta.actorRole : null;
        return {
          id: row.id,
          evidenceId: row.entityId,
          actorId: row.actorId,
          actorLabel: row.actorLabel,
          actorRole,
          accessedAt: row.createdAt,
        };
      });
    },
  };
}
