import { DomainUnauthorizedException } from '../../../shared/domain/errors/index.js';

export const INVALID_SESSION_MESSAGE = 'Invalid token';

/**
 * The single answer to a session that cannot be used, so a client never learns
 * whether it was closed, expired or unknown.
 */
export class InvalidSessionException extends DomainUnauthorizedException {
  constructor() {
    super(INVALID_SESSION_MESSAGE);
  }
}
