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

    async listAwaitingFirstDelivery({ after, limit }) {
      // Keyset pagination over (registeredAt, address): resolve the cursor's registration time first.
      const anchor = after
        ? await prisma.driverProfile.findUnique({ where: { address: after }, select: { registeredAt: true } })
        : null;
      if (after && !anchor) return [];

      const rows = await prisma.driverProfile.findMany({
        where: {
          deliveriesCompleted: 0,
          ...(anchor && {
            OR: [
              { registeredAt: { gt: anchor.registeredAt } },
              { registeredAt: anchor.registeredAt, address: { gt: after } },
            ],
          }),
        },
        orderBy: [{ registeredAt: 'asc' }, { address: 'asc' }],
        take: limit,
      });
      return rows.map(toDomain);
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
