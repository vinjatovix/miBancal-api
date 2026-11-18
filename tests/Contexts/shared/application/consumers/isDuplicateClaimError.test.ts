import { isDuplicateClaimError } from '../../../../../src/Contexts/shared/application/consumers/index.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../src/Contexts/shared/domain/errors/index.js';

describe('isDuplicateClaimError', () => {
  it.each([
    ['a domain conflict', new DomainConflictException('Duplicate document')],
    ['a raw duplicate key code', { code: 11000 }],
    [
      'a driver error carrying the duplicate key code',
      Object.assign(new Error('E11000 duplicate key error'), { code: 11000 })
    ]
  ])('recognises %s as a lost claim', (_case, error) => {
    expect(isDuplicateClaimError(error)).toBe(true);
  });

  it.each([
    ['an unrelated failure', new Error('database connection lost')],
    ['another domain exception', new InvalidArgumentException('bad payload')],
    ['a different server code', { code: 112, message: 'WriteConflict' }],
    [
      'an error that only mentions a duplicate key',
      new Error('E11000 duplicate key error')
    ],
    ['an error that only mentions a duplicate', new Error('Duplicate entry')],
    ['a non-object value', 'E11000'],
    ['null', null]
  ])('does not mistake %s for a lost claim', (_case, error) => {
    expect(isDuplicateClaimError(error)).toBe(false);
  });
});
