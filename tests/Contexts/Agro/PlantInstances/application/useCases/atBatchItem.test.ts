import { atBatchItem } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/atBatchItem.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';

const rejectionOf = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }

  return undefined;
};

describe('atBatchItem', () => {
  it('returns what the item step returns', () => {
    expect(atBatchItem(3, () => 'done')).toBe('done');
  });

  it('names the item in every field of a refused argument', () => {
    const rejection = rejectionOf(() =>
      atBatchItem(3, () => {
        throw new InvalidArgumentException('Refused', {
          endedAt: 'must not be in the future',
          reason: 'is required'
        });
      })
    );

    expect(rejection).toBeInstanceOf(InvalidArgumentException);
    expect((rejection as InvalidArgumentException).errors).toEqual({
      'items.3.endedAt': 'must not be in the future',
      'items.3.reason': 'is required'
    });
  });

  it('lets any other error through unchanged', () => {
    const conflict = new DomainConflictException('Already removed');

    expect(
      rejectionOf(() =>
        atBatchItem(0, () => {
          throw conflict;
        })
      )
    ).toBe(conflict);
  });

  it('lets a refused argument without fields through unchanged', () => {
    const refusal = new InvalidArgumentException('Refused');

    expect(
      rejectionOf(() =>
        atBatchItem(0, () => {
          throw refusal;
        })
      )
    ).toBe(refusal);
  });
});
