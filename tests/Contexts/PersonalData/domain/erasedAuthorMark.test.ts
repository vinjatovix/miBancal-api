import { Username } from '../../../../src/Contexts/Auth/domain/value-objects/Username.js';
import { ERASED_AUTHOR_MARK } from '../../../../src/Contexts/PersonalData/domain/erasedAuthorMark.js';
import { InvalidArgumentException } from '../../../../src/Contexts/shared/domain/errors/index.js';

describe('the mark of an erased author', () => {
  it('cannot be registered as a username', () => {
    expect(ERASED_AUTHOR_MARK).toBe('deleted-account-holder');
    expect(() => new Username(ERASED_AUTHOR_MARK)).toThrow(
      InvalidArgumentException
    );
  });
});
