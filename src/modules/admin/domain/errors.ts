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

export class TemporaryRoleExpiryInPastError extends ValidationError {
  constructor() {
    super('expiresAt must be in the future');
  }
}

export class FallbackRoleMatchesRoleError extends ValidationError {
  constructor() {
    super('fallbackRole must differ from role');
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
