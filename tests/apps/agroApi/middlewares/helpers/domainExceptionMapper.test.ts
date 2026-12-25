import httpStatus from 'http-status';

import { domainExceptionMapper } from '../../../../../src/apps/agroApi/middlewares/helpers/index.js';
import {
  DomainConflictException,
  DomainException,
  DomainForbiddenException,
  DomainNotFoundException,
  DomainTooManyRequestsException,
  InvalidArgumentException
} from '../../../../../src/Contexts/shared/domain/errors/index.js';

class UnknownDomainException extends DomainException {}

describe('domainExceptionMapper', () => {
  it.each([
    [new InvalidArgumentException('invalid'), httpStatus.BAD_REQUEST],
    [new DomainForbiddenException(), httpStatus.FORBIDDEN],
    [new DomainNotFoundException('missing'), httpStatus.NOT_FOUND],
    [new DomainConflictException(), httpStatus.CONFLICT],
    [new DomainTooManyRequestsException(), httpStatus.TOO_MANY_REQUESTS]
  ])('maps %s to its status', (error, status) => {
    expect(domainExceptionMapper(error)).toBe(status);
  });

  it('leaves an unmapped exception to the caller', () => {
    expect(
      domainExceptionMapper(new UnknownDomainException('unknown'))
    ).toBeUndefined();
  });
});
