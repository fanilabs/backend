import type { AdminUser, UserRole, UserRoleRepository } from '../domain/index.js';
import { CannotChangeOwnRoleError, LastAdministratorError } from '../domain/index.js';

export interface RoleChangeGuardInput {
  actorId: string;
  target: AdminUser;
  role: UserRole;
}

/**
 * Rules shared by `updateUserRole` and `previewUserRoleChange`, so a preview
 * fails for exactly the same reasons the real change would. Read-only: it
 * only calls `countByRole`.
 */
export async function assertRoleChangeAllowed(
  userRoleRepository: UserRoleRepository,
  input: RoleChangeGuardInput,
): Promise<void> {
  if (input.actorId === input.target.id) {
    throw new CannotChangeOwnRoleError();
  }

  if (input.target.role === 'ADMIN' && input.role !== 'ADMIN') {
    const adminCount = await userRoleRepository.countByRole('ADMIN');
    if (adminCount <= 1) {
      throw new LastAdministratorError();
    }
  }
}
