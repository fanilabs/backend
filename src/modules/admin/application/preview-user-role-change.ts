import type { UserRole, UserRoleRepository } from '../domain/index.js';
import { AdminUserNotFoundError } from '../domain/index.js';
import { assertRoleChangeAllowed } from './role-change-guards.js';

export interface PreviewUserRoleChangeDeps {
  userRoleRepository: UserRoleRepository;
}

export interface PreviewUserRoleChangeInput {
  actorId: string;
  userId: string;
  role: UserRole;
}

export interface UserRoleChangePreview {
  userId: string;
  currentRole: UserRole;
  proposedRole: UserRole;
  roleChanged: boolean;
  /** `updateUserRole` revokes every session for the target on every call,
   * including no-op ones, so applying this change always invalidates the
   * target's access tokens. */
  invalidatesAccessTokens: boolean;
}

/**
 * Read-only counterpart to `updateUserRole`: reports the target's current
 * role and what applying `role` would do, without writing the role, revoking
 * sessions, or recording an audit-log entry. Runs the same guards as the
 * real change so a preview reports the same failures.
 */
export function createPreviewUserRoleChangeUseCase(deps: PreviewUserRoleChangeDeps) {
  return async function previewUserRoleChange(
    input: PreviewUserRoleChangeInput,
  ): Promise<UserRoleChangePreview> {
    const target = await deps.userRoleRepository.findById(input.userId);
    if (!target) throw new AdminUserNotFoundError();

    await assertRoleChangeAllowed(deps.userRoleRepository, {
      actorId: input.actorId,
      target,
      role: input.role,
    });

    return {
      userId: target.id,
      currentRole: target.role,
      proposedRole: input.role,
      roleChanged: target.role !== input.role,
      invalidatesAccessTokens: true,
    };
  };
}
