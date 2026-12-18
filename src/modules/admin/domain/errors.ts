import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors/app-error.js';

export class AdminUserNotFoundError extends NotFoundError {
  constructor() {
    super('User not found');
  }
}

export class CannotChangeOwnRoleError extends ForbiddenError {
  constructor() {
    super('Cannot change your own role');
  }
}

export class LastAdministratorError extends ConflictError {
  constructor() {
    super('Cannot demote the last administrator');
  }
}

export class DisputeNotFoundError extends NotFoundError {
  constructor() {
    super('Dispute not found');
  }
}

export class InvalidDisputeAssigneeError extends ValidationError {
  constructor() {
    super('Assignee must be an administrator');
  }
}

/** Raised when the `expectedVersion` a client sends no longer matches the
 * dispute's `assignmentVersion`: someone else changed the assignment since
 * the client read it, so the client must reload before retrying. */
export class DisputeAssignmentConflictError extends ConflictError {
  constructor() {
    super('Dispute assignment was changed by another request; reload and retry');
  }
}
