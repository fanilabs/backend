import type { PrismaClient, RecipientAddress as PrismaRecipientAddress } from '@prisma/client';
import type { RecipientAddressRecord, RecipientAddressRepository } from '../domain/index.js';

function toDomain(record: PrismaRecipientAddress): RecipientAddressRecord {
  return {
    id: record.id,
    userId: record.userId,
    label: record.label,
    address: record.address,
    createdAt: record.createdAt,
  };
}

export function createPrismaRecipientAddressRepository(
  prisma: PrismaClient,
): RecipientAddressRepository {
  return {
    async findByUserId(userId) {
      const records = await prisma.recipientAddress.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      return records.map(toDomain);
    },
    async create(input) {
      const record = await prisma.recipientAddress.create({
        data: {
          userId: input.userId,
          label: input.label,
          address: input.address,
        },
      });
      return toDomain(record);
    },
  };
}
