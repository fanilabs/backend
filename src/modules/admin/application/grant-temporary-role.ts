import type {
  AdminUnitOfWork,
  AdminUser,
  AuthCacheInvalidator,
  TemporaryRoleGrant,
  UserRole,
} from '../domain/index.js';
import {
  AdminUserNotFoundError,
  CannotChangeOwnRoleError,
  FallbackRoleMatchesRoleError,
  LastAdministratorError,
  TemporaryRoleExpiryInPastError,
} from '../domain/index.js';

export interface GrantTemporaryRoleDeps {
  unitOfWork: AdminUnitOfWork;
  /** See `UpdateUserRoleDeps.authCacheInvalidator` (#369). */
  authCacheInvalidator: AuthCacheInvalidator;
}

export interface GrantTemporaryRoleInput {
  actorId: string;
  userId: string;
  role: UserRole;
  fallbackRole: UserRole;
  expiresAt: Date;
}

export interface GrantTemporaryRoleResult {
  grant: TemporaryRoleGrant;
  user: AdminUser;
}

/**
 * Applies `role` now and schedules a revert to `fallbackRole` at `expiresAt`
 * (performed by `expireTemporaryRoles`). Replaces any ACTIVE grant the user
 * already has.
 *
 * Shares `updateUserRole`'s guarantees: the role write, session revocation,
 * grant write and audit entry commit as one unit (#276), and the auth cache
 * is evicted only after commit (#369). Every attempt that passes validation
 * is audited, same as a manual role change.
 */
export function createGrantTemporaryRoleUseCase(deps: GrantTemporaryRoleDeps) {
  return async function grantTemporaryRole(
    input: GrantTemporaryRoleInput,
  ): Promise<GrantTemporaryRoleResult> {
    const now = new Date();
    if (input.expiresAt.getTime() <= now.getTime()) {
      throw new TemporaryRoleExpiryInPastError();
    }
    if (input.role === input.fallbackRole) {
      throw new FallbackRoleMatchesRoleError();
    }

    const result = await deps.unitOfWork.run(
      async ({
        userRoleRepository,
        auditLogRepository,
        sessionRevoker,
        temporaryRoleGrantRepository,
      }) => {
        const target = await userRoleRepository.findById(input.userId);
        if (!target) throw new AdminUserNotFoundError();

        if (input.actorId === input.userId) {
          throw new CannotChangeOwnRoleError();
        }

        if (target.role === 'ADMIN' && input.role !== 'ADMIN') {
          const adminCount = await userRoleRepository.countByRole('ADMIN');
          if (adminCount <= 1) {
            throw new LastAdministratorError();
          }
        }

        await temporaryRoleGrantRepository.supersedeActiveForUser(input.userId, now);
        await userRoleRepository.updateRole(input.userId, input.role);
        const grant = await temporaryRoleGrantRepository.create({
          userId: input.userId,
          role: input.role,
          fallbackRole: input.fallbackRole,
          expiresAt: input.expiresAt,
        });

        // Security issue #12: privileges change immediately, so revoke sessions
        // exactly as a manual role change does.
        await sessionRevoker.revokeAllForUser(input.userId);

        const actor = await userRoleRepository.findById(input.actorId);
        await auditLogRepository.record({
          actorId: input.actorId,
          actorLabel: actor?.email ?? input.actorId,
          action: 'user.temporary_role_granted',
          entityType: 'User',
          entityId: input.userId,
          metadata: {
            grantId: grant.id,
            previousRole: target.role,
            newRole: input.role,
            fallbackRole: input.fallbackRole,
            expiresAt: input.expiresAt.toISOString(),
          },
        });

        return {
          grant,
          user: { ...target, role: input.role },
        };
      },
    );

    await deps.authCacheInvalidator.invalidateUser(input.userId);

    return result;
  };
}
