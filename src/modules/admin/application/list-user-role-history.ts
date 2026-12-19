import type { AuditLogEntry, AuditLogRepository, ListAuditLogFilter } from '../domain/index.js';

export interface ListUserRoleHistoryDeps {
  auditLogRepository: AuditLogRepository;
}

export interface ListUserRoleHistoryInput {
  /** ID of the target user whose role-change history is requested. */
  userId: string;
  limit?: number;
  /** ID of the last row from the previous page, used as a stable cursor. */
  before?: string;
}

export interface ListUserRoleHistoryResult {
  items: AuditLogEntry[];
  nextCursor: string | null;
  /** Effective page size after clamping to `MAX_LIMIT`. */
  limit: number;
  /** Unpaged total number of role-change entries for the target user. */
  totalCount: number;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const ROLE_UPDATED_ACTION = 'user.role_updated';

/**
 * Lists role-change audit entries whose target (`entityId`) is the given user,
 * regardless of which administrator made the change. Scoping on the target
 * rather than the actor means actions the user performed on other accounts
 * are never included.
 */
export function createListUserRoleHistoryUseCase(deps: ListUserRoleHistoryDeps) {
  return async function listUserRoleHistory(
    input: ListUserRoleHistoryInput,
  ): Promise<ListUserRoleHistoryResult> {
    const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const { before } = input;

    const scope: ListAuditLogFilter = {
      entityType: 'User',
      entityId: input.userId,
      action: ROLE_UPDATED_ACTION,
    };

    // Ask for one extra row so we can detect a following page without a
    // separate count query; the cursor ties back to the last returned id.
    const rows = await deps.auditLogRepository.list({
      ...scope,
      limit: limit + 1,
      ...(before !== undefined && { before }),
    });

    const hasNextPage = rows.length > limit;
    const items = hasNextPage ? rows.slice(0, limit) : rows;
    const nextCursor = hasNextPage ? items[items.length - 1]?.id ?? null : null;

    const totalCount = await deps.auditLogRepository.count(scope);

    return { items, nextCursor, limit, totalCount };
  };
}
