import type { DriverProfile as PrismaDriverProfile, PrismaClient } from '@prisma/client';
import type {
  DriverProfile,
  DriverProfileRepository,
  DriverRegistrationMonth,
} from '../domain/index.js';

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

    async countRegistrationsByMonth() {
      // `registered_at` is TIMESTAMP(3) holding UTC wall-clock values, so
      // truncating it yields the UTC month directly.
      return prisma.$queryRaw<DriverRegistrationMonth[]>`
        SELECT
          to_char(date_trunc('month', registered_at), 'YYYY-MM') AS month,
          count(*)::integer AS count
        FROM driver_profiles
        GROUP BY date_trunc('month', registered_at)
        ORDER BY date_trunc('month', registered_at) ASC
      `;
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
