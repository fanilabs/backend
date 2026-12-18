import type { PrismaClient, WalletLinkEvent as PrismaWalletLinkEvent } from '@prisma/client';
import type { WalletLinkEventRecord, WalletLinkHistoryReader } from '../domain/index.js';

function toDomain(record: PrismaWalletLinkEvent): WalletLinkEventRecord {
  return {
    id: record.id,
    userId: record.userId,
    walletId: record.walletId,
    address: record.address,
    action: record.action,
    occurredAt: record.createdAt,
  };
}

export function createPrismaWalletLinkHistoryReader(prisma: PrismaClient): WalletLinkHistoryReader {
  return {
    async findByUserId(userId) {
      const records = await prisma.walletLinkEvent.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      return records.map(toDomain);
    },
  };
}
