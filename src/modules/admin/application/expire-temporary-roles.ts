import type { AdminUnitOfWork, AuthCacheInvalidator } from '../domain/index.js';

export interface ExpireTemporaryRolesDeps {
  unitOfWork: AdminUnitOfWork;
  /** See `UpdateUserRoleDeps.authCacheInvalidator` (#369). */
  authCacheInvalidator: AuthCacheInvalidator;
}

export interface ExpireTemporaryRolesInput {
  now?: Date;
  /** Max grants processed per run; the next run picks up the rest. */
  limit?: number;
}

export interface ExpireTemporaryRolesResult {
  expiredCount: number;
}

/** Audit actor label for scheduled, non-human role reverts. */
export const TEMPORARY_ROLE_EXPIRY_ACTOR_LABEL = 'system:temporary-role-expiry';

const DEFAULT_BATCH_SIZE = 100;

/**
 * Reverts every ACTIVE temporary grant whose `expiresAt` has passed.
 *
 * Each grant is handled in its own unit of work. Expiry only applies when
 * the user still holds the granted role *and* the grant is still ACTIVE.
 * Otherwise the grant is marked SUPERSEDED and the role is left alone, so a
 * manual change made after the grant is never undone. Each applied revert
 * revokes sessions (#12), writes an audit entry, and evicts the auth cache
 * after commit (#369).
 */
export function createExpireTemporaryRolesUseCase(deps: ExpireTemporaryRolesDeps) {
  return async function expireTemporaryRoles(
    input: ExpireTemporaryRolesInput = {},
  ): Promise<ExpireTemporaryRolesResult> {
    const now = input.now ?? new Date();
    const limit = input.limit ?? DEFAULT_BATCH_SIZE;

    const due = await deps.unitOfWork.run(({ temporaryRoleGrantRepository }) =>
      temporaryRoleGrantRepository.findDueActive(now, limit),
    );

    const revertedUserIds: string[] = [];
    for (const grant of due) {
      const reverted = await deps.unitOfWork.run(
        async ({
          userRoleRepository,
          auditLogRepository,
          sessionRevoker,
          temporaryRoleGrantRepository,
        }) => {
          const user = await userRoleRepository.findById(grant.userId);
          if (!user || user.role !== grant.role) {
            await temporaryRoleGrantRepository.endGrant(grant.id, 'SUPERSEDED', now);
            return false;
          }

          const claimed = await temporaryRoleGrantRepository.endGrant(grant.id, 'EXPIRED', now);
          if (!claimed) return false;

          await userRoleRepository.updateRole(grant.userId, grant.fallbackRole);
          await sessionRevoker.revokeAllForUser(grant.userId);
          await auditLogRepository.record({
            actorId: null,
            actorLabel: TEMPORARY_ROLE_EXPIRY_ACTOR_LABEL,
            action: 'user.temporary_role_expired',
            entityType: 'User',
            entityId: grant.userId,
            metadata: {
              grantId: grant.id,
              expiredRole: grant.role,
              restoredRole: grant.fallbackRole,
            },
          });
          return true;
        },
      );
      if (reverted) revertedUserIds.push(grant.userId);
    }

    for (const userId of revertedUserIds) {
      await deps.authCacheInvalidator.invalidateUser(userId);
    }

    return { expiredCount: revertedUserIds.length };
  };
}
