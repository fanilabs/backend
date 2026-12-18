import { randomUUID } from 'node:crypto';
import type {
  AdminUnitOfWork,
  AdminUser,
  AuditLogEntry,
  AuditLogRepository,
  AuthCacheInvalidator,
  DisputeAssignment,
  DisputeAssignmentRepository,
  DisputeReviewItem,
  DisputeReviewReader,
  SessionRevoker,
  TemporaryRoleGrant,
  TemporaryRoleGrantRepository,
  UserRoleRepository,
} from '../../domain/index.js';

export function createFakeDisputeReviewReader(): DisputeReviewReader & {
  seed(items: DisputeReviewItem[]): void;
} {
  let items: DisputeReviewItem[] = [];
  return {
    seed(value) {
      items = value;
    },
    async listOpenDisputes(filter) {
      const after = filter.after;
      const matching = after
        ? items.filter(
            (item) =>
              item.raisedAt > after.raisedAt ||
              (item.raisedAt.getTime() === after.raisedAt.getTime() &&
                item.chainDeliveryId > after.chainDeliveryId),
          )
        : items;
      return matching
        .slice()
        .sort(
          (a, b) =>
            a.raisedAt.getTime() - b.raisedAt.getTime() ||
            (a.chainDeliveryId < b.chainDeliveryId
              ? -1
              : a.chainDeliveryId > b.chainDeliveryId
                ? 1
                : 0),
        )
        .slice(0, filter.limit + 1);
    },
  };
}

export function createInMemoryUserRoleRepository(): UserRoleRepository & {
  seed(user: AdminUser): void;
  snapshot(): AdminUser[];
  restore(users: AdminUser[]): void;
} {
  const users = new Map<string, AdminUser>();
  return {
    seed(user) {
      users.set(user.id, user);
    },
    snapshot() {
      return [...users.values()].map((user) => ({ ...user }));
    },
    restore(saved) {
      users.clear();
      for (const user of saved) {
        users.set(user.id, { ...user });
      }
    },
    async findById(userId) {
      return users.get(userId) ?? null;
    },
    async updateRole(userId, role) {
      const existing = users.get(userId);
      if (!existing) return;
      users.set(userId, { ...existing, role });
    },
    async countByRole(role) {
      let count = 0;
      for (const user of users.values()) {
        if (user.role === role) count++;
      }
      return count;
    },
  };
}

export function createInMemoryAuditLogRepository(): AuditLogRepository & {
  all(): AuditLogEntry[];
  snapshot(): AuditLogEntry[];
  restore(entries: AuditLogEntry[]): void;
} {
  const entries: AuditLogEntry[] = [];
  return {
    all() {
      return entries;
    },
    snapshot() {
      return entries.map((entry) => ({ ...entry }));
    },
    restore(saved) {
      entries.length = 0;
      entries.push(...saved.map((entry) => ({ ...entry })));
    },
    async record(input) {
      entries.unshift({
        id: randomUUID(),
        actorId: input.actorId,
        actorLabel: input.actorLabel,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: input.metadata ?? null,
        createdAt: new Date(),
      });
    },
    async list(filter) {
      let ordered = [...entries].filter(
        (entry) =>
          (filter.actorId === undefined || entry.actorId === filter.actorId) &&
          (filter.action === undefined || entry.action === filter.action),
      );
      ordered = ordered.sort(
        (left, right) =>
          right.createdAt.getTime() - left.createdAt.getTime() || right.id.localeCompare(left.id),
      );
      const cursorIndex = filter.before
        ? ordered.findIndex((entry) => entry.id === filter.before)
        : -1;
      const start = filter.before ? cursorIndex + 1 : 0;
      return ordered.slice(start, start + filter.limit);
    },
    async count(filter) {
      return entries.filter(
        (entry) =>
          (filter.actorId === undefined || entry.actorId === filter.actorId) &&
          (filter.action === undefined || entry.action === filter.action),
      ).length;
    },
    async groupUnlinkedByActorLabel(limit) {
      const counts = new Map<string, number>();
      for (const entry of entries) {
        if (entry.actorId !== null) continue;
        counts.set(entry.actorLabel, (counts.get(entry.actorLabel) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([actorLabel, count]) => ({ actorLabel, count }))
        .sort(
          (a, b) =>
            b.count - a.count ||
            (a.actorLabel < b.actorLabel ? -1 : a.actorLabel > b.actorLabel ? 1 : 0),
        )
        .slice(0, limit);
    },
  };
}

export function buildDisputeReviewItem(
  overrides: Partial<DisputeReviewItem> = {},
): DisputeReviewItem {
  return {
    chainDeliveryId: 1n,
    status: 'OPEN',
    raisedBy: 'GRAISER',
    raisedAt: new Date('2026-01-01T00:00:00Z'),
    evidenceCount: 0,
    assigneeId: null,
    assignmentVersion: 0,
    reviewDueAt: null,
    ...overrides,
  };
}

export function buildAdminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: randomUUID(),
    email: 'user@example.com',
    role: 'CUSTOMER',
    ...overrides,
  };
}

export function createFakeSessionRevoker(): SessionRevoker & {
  wasCalledFor(userId: string): boolean;
  allRevoked(): string[];
  restore(revokedUserIds: string[]): void;
} {
  const revokedUserIds: string[] = [];
  return {
    wasCalledFor(userId) {
      return revokedUserIds.includes(userId);
    },
    allRevoked() {
      return revokedUserIds;
    },
    restore(saved) {
      revokedUserIds.length = 0;
      revokedUserIds.push(...saved);
    },
    async revokeAllForUser(userId) {
      if (!revokedUserIds.includes(userId)) {
        revokedUserIds.push(userId);
      }
    },
  };
}

export function createFakeAuthCacheInvalidator(): AuthCacheInvalidator & {
  wasCalledFor(userId: string): boolean;
  allInvalidated(): string[];
} {
  const invalidatedUserIds: string[] = [];
  return {
    wasCalledFor(userId) {
      return invalidatedUserIds.includes(userId);
    },
    allInvalidated() {
      return invalidatedUserIds;
    },
    async invalidateUser(userId) {
      invalidatedUserIds.push(userId);
    },
  };
}

export function createInMemoryDisputeAssignmentRepository(): DisputeAssignmentRepository & {
  seed(assignment: DisputeAssignment): void;
  snapshot(): DisputeAssignment[];
  restore(assignments: DisputeAssignment[]): void;
} {
  const assignments = new Map<bigint, DisputeAssignment>();
  return {
    seed(assignment) {
      assignments.set(assignment.chainDeliveryId, { ...assignment });
    },
    snapshot() {
      return [...assignments.values()].map((assignment) => ({ ...assignment }));
    },
    restore(saved) {
      assignments.clear();
      for (const assignment of saved) {
        assignments.set(assignment.chainDeliveryId, { ...assignment });
      }
    },
    async findByChainDeliveryId(chainDeliveryId) {
      const existing = assignments.get(chainDeliveryId);
      return existing ? { ...existing } : null;
    },
    async assign({ chainDeliveryId, assigneeId, expectedVersion }) {
      const existing = assignments.get(chainDeliveryId);
      if (!existing || existing.assignmentVersion !== expectedVersion) return false;
      assignments.set(chainDeliveryId, {
        chainDeliveryId,
        assigneeId,
        assignmentVersion: expectedVersion + 1,
      });
      return true;
    },
  };
}

export type InMemoryAdminScope = {
  userRoleRepository: ReturnType<typeof createInMemoryUserRoleRepository>;
  auditLogRepository: ReturnType<typeof createInMemoryAuditLogRepository>;
  sessionRevoker: ReturnType<typeof createFakeSessionRevoker>;
  temporaryRoleGrantRepository?: ReturnType<typeof createInMemoryTemporaryRoleGrantRepository>;
  disputeAssignmentRepository: ReturnType<typeof createInMemoryDisputeAssignmentRepository>;
};

export function createInMemoryTemporaryRoleGrantRepository(): TemporaryRoleGrantRepository & {
  all(): TemporaryRoleGrant[];
  snapshot(): TemporaryRoleGrant[];
  restore(grants: TemporaryRoleGrant[]): void;
} {
  const grants: TemporaryRoleGrant[] = [];
  return {
    all() {
      return grants;
    },
    snapshot() {
      return grants.map((grant) => ({ ...grant }));
    },
    restore(saved) {
      grants.length = 0;
      grants.push(...saved.map((grant) => ({ ...grant })));
    },
    async create(input) {
      const grant: TemporaryRoleGrant = {
        id: randomUUID(),
        userId: input.userId,
        role: input.role,
        fallbackRole: input.fallbackRole,
        expiresAt: input.expiresAt,
        status: 'ACTIVE',
        createdAt: new Date(),
        endedAt: null,
      };
      grants.push(grant);
      return { ...grant };
    },
    async supersedeActiveForUser(userId, endedAt) {
      for (const grant of grants) {
        if (grant.userId === userId && grant.status === 'ACTIVE') {
          grant.status = 'SUPERSEDED';
          grant.endedAt = endedAt;
        }
      }
    },
    async findDueActive(now, limit) {
      return grants
        .filter((grant) => grant.status === 'ACTIVE' && grant.expiresAt <= now)
        .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())
        .slice(0, limit)
        .map((grant) => ({ ...grant }));
    },
    async endGrant(grantId, status, endedAt) {
      const grant = grants.find((candidate) => candidate.id === grantId);
      if (!grant || grant.status !== 'ACTIVE') return false;
      grant.status = status;
      grant.endedAt = endedAt;
      return true;
    },
  };
}

/**
 * In-memory `AdminUnitOfWork` — snapshots the three in-memory adapters,
 * runs `work`, and restores their state if it throws, so a failure inside
 * the unit of work rolls back the same way Prisma's `$transaction` does
 * (#276). Lets the use-case spec assert atomicity without a database.
 */
export function createInMemoryAdminUnitOfWork(
  partial: Omit<InMemoryAdminScope, 'disputeAssignmentRepository'> &
    Partial<Pick<InMemoryAdminScope, 'disputeAssignmentRepository'>>,
): AdminUnitOfWork {
  const scope: InMemoryAdminScope = {
    disputeAssignmentRepository: createInMemoryDisputeAssignmentRepository(),
    ...partial,
    temporaryRoleGrantRepository:
      partial.temporaryRoleGrantRepository ?? createInMemoryTemporaryRoleGrantRepository(),
  };
  return {
    async run(work) {
      const usersBefore = scope.userRoleRepository.snapshot();
      const auditBefore = scope.auditLogRepository.snapshot();
      const revokedBefore = scope.sessionRevoker.allRevoked();
      const grantsBefore = scope.temporaryRoleGrantRepository.snapshot();
      const assignmentsBefore = scope.disputeAssignmentRepository.snapshot();
      try {
        return await work(scope);
      } catch (error) {
        scope.userRoleRepository.restore(usersBefore);
        scope.auditLogRepository.restore(auditBefore);
        scope.sessionRevoker.restore(revokedBefore);
        scope.temporaryRoleGrantRepository.restore(grantsBefore);
        scope.disputeAssignmentRepository.restore(assignmentsBefore);
        throw error;
      }
    },
  };
}
