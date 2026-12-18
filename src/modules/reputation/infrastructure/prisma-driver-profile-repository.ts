import type { DriverProfile as PrismaDriverProfile, PrismaClient } from '@prisma/client';
import type { DriverProfile, DriverProfileRepository } from '../domain/index.js';

function toDomain(record: PrismaDriverProfile): DriverProfile {
  return {
    id: record.id,
    address: record.address,
    reputationScore: record.reputationScore,
    tier: record.tier,
    kycVerified: record.kycVerified,
    deliveriesCompleted: record.deliveriesCompleted,
    legacyDeliveriesCompleted: record.legacyDeliveriesCompleted,
    registeredAt: record.registeredAt,
    createdAt: record.createdAt,
  };
}

export function createPrismaDriverProfileRepository(prisma: PrismaClient): DriverProfileRepository {
  return {
    async findByAddress(address) {
      const record = await prisma.driverProfile.findUnique({ where: { address } });
      return record ? toDomain(record) : null;
    },

    async list({ after, limit, tier }) {
      const rows = await prisma.driverProfile.findMany({
        where: { ...(after && { address: { gt: after } }), ...(tier && { tier }) },
        orderBy: { address: 'asc' },
        take: limit,
      });
      return rows.map(toDomain);
    },

    async countAll() {
      return prisma.driverProfile.count();
    },

    async countWithScoreAtOrBelow(reputationScore) {
      return prisma.driverProfile.count({ where: { reputationScore: { lte: reputationScore } } });
    },

    async upsert(address, fields) {
      const data = {
        reputationScore: fields.reputationScore,
        tier: fields.tier,
        kycVerified: fields.kycVerified,
        deliveriesCompleted: fields.deliveriesCompleted,
        registeredAt: fields.registeredAt,
        ...(fields.legacyDeliveriesCompleted !== undefined && {
          legacyDeliveriesCompleted: fields.legacyDeliveriesCompleted,
        }),
      };
      await prisma.driverProfile.upsert({
        where: { address },
        create: { address, ...data },
        update: data,
      });
    },
  };
}
