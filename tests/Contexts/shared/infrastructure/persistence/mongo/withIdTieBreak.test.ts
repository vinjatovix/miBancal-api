import { withIdTieBreak } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/withIdTieBreak.js';

describe('withIdTieBreak', () => {
  const FALLBACK = { createdAt: 'desc', id: 'asc' } as const;

  it.each([
    ['no sort', undefined],
    ['an empty sort', {}]
  ])('should use the fallback order for %s', (_label, sort) => {
    expect(withIdTieBreak(sort, FALLBACK)).toEqual(FALLBACK);
  });

  it('should keep the requested keys in order and end with id ascending', () => {
    const sort = withIdTieBreak({ strength: 'desc', type: 'asc' }, FALLBACK);

    expect(Object.entries(sort)).toEqual([
      ['strength', 'desc'],
      ['type', 'asc'],
      ['id', 'asc']
    ]);
  });

  it('should leave a sort that already names id unchanged', () => {
    const requested = { id: 'desc', name: 'asc' } as const;

    expect(Object.entries(withIdTieBreak(requested, FALLBACK))).toEqual(
      Object.entries(requested)
    );
  });
});
