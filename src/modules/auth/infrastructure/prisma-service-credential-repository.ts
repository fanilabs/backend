import type { PrismaClient, ServiceCredential as PrismaServiceCredential } from '@prisma/client';
import type { ServiceCredentialRecord, ServiceCredentialRepository } from '../domain/index.js';

function toDomain(record: PrismaServiceCredential): ServiceCredentialRecord {
  return {
    id: record.id,
    name: record.name,
    tokenHash: record.tokenHash,
    scopes: record.scopes,
    expiresAt: record.expiresAt,
    revokedAt: record.revokedAt,
    createdById: record.createdById,
    createdAt: record.createdAt,
  };
}

export function createPrismaServiceCredentialRepository(
  prisma: PrismaClient,
): ServiceCredentialRepository {
  return {
    async create(input) {
      const record = await prisma.serviceCredential.create({
        data: {
          name: input.name,
          tokenHash: input.tokenHash,
          scopes: input.scopes,
          expiresAt: input.expiresAt,
          createdById: input.createdById,
        },
      });
      return toDomain(record);
    },
    async findById(id) {
      const record = await prisma.serviceCredential.findUnique({ where: { id } });
      return record ? toDomain(record) : null;
    },
    async findByTokenHash(tokenHash) {
      const record = await prisma.serviceCredential.findUnique({ where: { tokenHash } });
      return record ? toDomain(record) : null;
    },
    async revoke(id) {
      await prisma.serviceCredential.update({ where: { id }, data: { revokedAt: new Date() } });
    },
  };
}
