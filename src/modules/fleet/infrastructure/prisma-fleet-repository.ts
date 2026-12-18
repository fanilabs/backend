import type {
  Fleet as PrismaFleet,
  FleetDriver as PrismaFleetDriver,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import type {
  Fleet,
  FleetDriver,
  FleetPage,
  FleetRepository,
  FleetWithDrivers,
  OffsetPaginationOptions,
} from '../domain/index.js';

function toDriver(record: PrismaFleetDriver): FleetDriver {
  return {
    id: record.id,
    driverAddress: record.driverAddress,
    status: record.status,
    invitedAt: record.invitedAt,
    acceptedAt: record.acceptedAt,
    removedAt: record.removedAt,
  };
}

function toFleet(record: PrismaFleet): Fleet {
  return {
    id: record.id,
    chainFleetId: record.chainFleetId,
    ownerAddress: record.ownerAddress,
    treasuryAddress: record.treasuryAddress,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function toFleetWithDrivers(
  record: PrismaFleet & { drivers: PrismaFleetDriver[] },
  totalActiveDrivers: number,
): FleetWithDrivers {
  return {
    ...toFleet(record),
    drivers: record.drivers.map(toDriver),
    totalActiveDrivers,
  };
}

/**
 * `FleetDriver.fleetId` is the local `Fleet.id`, not the on-chain
 * `chainFleetId` every port method receives — driver-scoped methods resolve
 * the local fleet row first, same rationale as `FleetRepository`'s own
 * header comment in domain/ports.ts.
 *
 * The indexer starts at the chain tip with no backfill, so a fleet's
 * *subsequent* events arriving for an already-indexed (or, on replay,
 * already-processed) row is the common case, not the edge case. Every write
 * path here therefore follows one strategy for "the parent row may not
 * exist yet / may already exist": an idempotent upsert wherever the event
 * carries the full data needed to construct a correct row on its own
 * (`create`, `inviteDriver`, `acceptInvite`, `removeDriver` — the latter two
 * keyed on `(fleetId, driverAddress)`, the complete `FleetDriver` unique
 * key, so they no longer require a prior `driver_invited` to have been
 * observed first), or an explicit skip-with-log where it doesn't
 * (`updateTreasury`, and the fleet-not-found guards below) — never a bare
 * `create`/`update` that throws `P2002`/`P2025` on the out-of-order case.
 */
export function createPrismaFleetRepository(prisma: PrismaClient): FleetRepository {
  return {
    async findByChainFleetId(chainFleetId, options) {
      const includeRemoved = options?.includeRemoved ?? false;
      const driverLimit = options?.driverLimit ?? 100;

      const record = await prisma.fleet.findUnique({
        where: { chainFleetId },
        include: {
          // Filtered — and bounded — in the query itself, not in memory:
          // an unfiltered `include` returns every driver ever associated
          // with the fleet, unbounded by its churn history.
          drivers: {
            ...(!includeRemoved && { where: { removedAt: null } }),
            take: driverLimit,
            orderBy: { invitedAt: 'desc' },
          },
        },
      });
      if (!record) return null;

      // Always computed from the full, unfiltered membership — must stay
      // correct regardless of whether `drivers` above was filtered or
      // truncated for the response.
      const totalActiveDrivers = await prisma.fleetDriver.count({
        where: { fleetId: record.id, status: 'ACTIVE', removedAt: null },
      });

      return toFleetWithDrivers(record, totalActiveDrivers);
    },

    async listFleetsByOwner(ownerAddress, options) {
      const limit = options?.limit ?? 20;
      const page = options?.page ?? 1;
      const records = await prisma.fleet.findMany({
        where: { ownerAddress },
        orderBy: [{ createdAt: 'desc' }, { chainFleetId: 'desc' }],
        take: limit,
        skip: (page - 1) * limit,
      });
      return records.map(toFleet);
    },

    async listFleetsByTreasury(treasuryAddress, { page = 1, limit = 20 } = {}) {
      const records = await prisma.fleet.findMany({
        where: { treasuryAddress },
        orderBy: [{ createdAt: 'desc' }, { chainFleetId: 'desc' }],
        take: limit,
        skip: (page - 1) * limit,
      });
      return records.map(toFleet);
    },

    async findAcceptedInvitations(chainFleetId) {
      const fleet = await prisma.fleet.findUnique({
        where: { chainFleetId },
        select: {
          drivers: {
            where: { acceptedAt: { not: null } },
            select: { invitedAt: true, acceptedAt: true },
          },
        },
      });
      return fleet?.drivers.flatMap(({ invitedAt, acceptedAt }) =>
        acceptedAt === null ? [] : [{ invitedAt, acceptedAt }],
      ) ?? null;
    },

    async findMembershipRoster(chainFleetId) {
      const fleet = await prisma.fleet.findUnique({
        where: { chainFleetId },
        select: {
          drivers: {
            orderBy: { driverAddress: 'asc' },
            select: { driverAddress: true, status: true },
          },
        },
      });
      return fleet?.drivers ?? null;
    },

    async findActiveMemberAddresses(chainFleetId) {
      const fleet = await prisma.fleet.findUnique({
        where: { chainFleetId },
        select: { id: true },
      });
      if (!fleet) return null;

      const members = await prisma.fleetDriver.findMany({
        where: { fleetId: fleet.id, status: 'ACTIVE', removedAt: null },
        select: { driverAddress: true },
        orderBy: { driverAddress: 'asc' },
      });
      return members.map((member) => member.driverAddress);
    },

    async listFleetsWithoutActiveDrivers(options) {
      const limit = options.limit ?? 20;
      const offset = options.offset ?? 0;
      const where: Prisma.FleetWhereInput = {
        drivers: { none: { status: 'ACTIVE', removedAt: null } },
      };

      const [records, totalCount] = await Promise.all([
        prisma.fleet.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: limit,
          skip: offset,
        }),
        prisma.fleet.count({ where }),
      ]);
      return { fleets: records.map(toFleet), totalCount };
    },

    async listActiveMemberTiers(chainFleetId) {
      const fleet = await prisma.fleet.findUnique({
        where: { chainFleetId },
        select: { id: true },
      });
      if (!fleet) return null;

      const members = await prisma.fleetDriver.findMany({
        where: { fleetId: fleet.id, status: 'ACTIVE', removedAt: null },
        select: { driverAddress: true },
      });
      if (members.length === 0) return [];

      // `FleetDriver` and `DriverProfile` share only the address, with no
      // foreign key, so the tier is resolved with a second lookup.
      const profiles = await prisma.driverProfile.findMany({
        where: { address: { in: members.map((member) => member.driverAddress) } },
        select: { address: true, tier: true },
      });
      const tierByAddress = new Map(profiles.map((profile) => [profile.address, profile.tier]));
      return members.map((member) => tierByAddress.get(member.driverAddress) ?? null);
    },

    async listInvitationRecords(chainFleetId) {
      const fleet = await prisma.fleet.findUnique({
        where: { chainFleetId },
        select: { id: true },
      });
      if (!fleet) return null;

      // No `removedAt` filter: a removed driver's invitation still happened
      // and still belongs to its cohort.
      return prisma.fleetDriver.findMany({
        where: { fleetId: fleet.id },
        select: { invitedAt: true, acceptedAt: true },
        orderBy: { invitedAt: 'asc' },
      });
    },

    async create(record) {
      // `upsert`, not `create`: a replayed/redelivered `fleet_registered`
      // for a fleet this repository already indexed must not throw P2002 —
      // it settles the row to the (idempotent) values the event carries.
      const upserted = await prisma.fleet.upsert({
        where: { chainFleetId: record.chainFleetId },
        create: {
          chainFleetId: record.chainFleetId,
          ownerAddress: record.ownerAddress,
          treasuryAddress: record.treasuryAddress,
        },
        update: {
          ownerAddress: record.ownerAddress,
          treasuryAddress: record.treasuryAddress,
        },
      });
      return toFleet(upserted);
    },

    async updateTreasury(chainFleetId, treasuryAddress) {
      // `updateMany`, not `update`: a `fleet_treasury_updated` for a fleet
      // this repository hasn't indexed yet (the common case — the indexer
      // starts at the chain tip with no backfill) must not throw P2025.
      const result = await prisma.fleet.updateMany({
        where: { chainFleetId },
        data: { treasuryAddress },
      });
      if (result.count === 0) {
        console.debug(
          `[fleet] fleet_treasury_updated skipped — no indexed fleet for chainFleetId=${chainFleetId}.`,
        );
      }
    },

    async inviteDriver(chainFleetId, driverAddress, invitedAt) {
      const fleet = await prisma.fleet.findUnique({ where: { chainFleetId } });
      if (!fleet) {
        console.debug(
          `[fleet] driver_invited skipped — no indexed fleet for chainFleetId=${chainFleetId}.`,
        );
        return;
      }

      // `upsert`, not `create`: a driver removed from the fleet earlier keeps
      // its row (soft delete) under the same (fleetId, driverAddress) unique
      // key, so a later re-invite must reset that row rather than violate
      // the constraint trying to insert a duplicate. The `update` explicitly
      // clears `acceptedAt`/`removedAt` so a re-invited driver returns to a
      // clean PENDING state instead of keeping stale removal/acceptance data.
      await prisma.fleetDriver.upsert({
        where: { fleetId_driverAddress: { fleetId: fleet.id, driverAddress } },
        create: { fleetId: fleet.id, driverAddress, status: 'PENDING', invitedAt },
        update: { status: 'PENDING', invitedAt, acceptedAt: null, removedAt: null },
      });
    },

    async acceptInvite(chainFleetId, driverAddress, acceptedAt) {
      const fleet = await prisma.fleet.findUnique({ where: { chainFleetId } });
      if (!fleet) {
        console.debug(
          `[fleet] invite_accepted skipped — no indexed fleet for chainFleetId=${chainFleetId}.`,
        );
        return;
      }

      // `upsert`, not `update`: `invite_accepted` can be observed without
      // its preceding `driver_invited` ever having been indexed (this
      // repository's own header comment) — the event carries
      // `(fleetId, driverAddress)`, the complete `FleetDriver` unique key,
      // which is enough to construct a correct ACTIVE row on its own rather
      // than requiring a prior invite row to exist and throwing P2025 when
      // it doesn't. `invitedAt` is left to its schema default (`now()`) in
      // that out-of-order case — the true invite time was never observed.
      //
      // `removedAt: null` is set explicitly on both branches: a driver who
      // was previously removed (soft-deleted) and is now re-accepting an
      // invite must not keep a stale `removedAt`, otherwise the
      // `removedAt: null` filter in `findByChainFleetId`/`listFleetsByOwner`
      // would hide an otherwise-ACTIVE driver.
      await prisma.fleetDriver.upsert({
        where: { fleetId_driverAddress: { fleetId: fleet.id, driverAddress } },
        create: { fleetId: fleet.id, driverAddress, status: 'ACTIVE', acceptedAt, removedAt: null },
        update: { status: 'ACTIVE', acceptedAt, removedAt: null },
      });
    },

    async removeDriver(chainFleetId, driverAddress, removedAt) {
      const fleet = await prisma.fleet.findUnique({ where: { chainFleetId } });
      if (!fleet) {
        console.debug(
          `[fleet] driver_removed skipped — no indexed fleet fo

/* … truncated 630 chars — edit only what you need near the top … */
