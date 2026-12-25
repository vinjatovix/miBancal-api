import {
  assertDatabaseHasContent,
  EmptyDatabaseException,
  InvalidRecordCountsException,
  RecordCounts
} from '../../../../src/Contexts/Backups/domain/index.js';
import { recordCounts } from '../__fixtures__/copies.js';

const countsOf = (
  overrides: Parameters<typeof recordCounts>[0] = {}
): RecordCounts => RecordCounts.fromPrimitives(recordCounts(overrides));

describe('RecordCounts', () => {
  it('keeps its values as the text metadata of a copy', () => {
    const counts = countsOf({ accounts: 3, plants: 0 });

    expect(counts.toTexts()).toEqual({
      accounts: '3',
      locations: '100',
      beds: '100',
      plants: '0'
    });
    expect(RecordCounts.fromTexts(counts.toTexts()).toPrimitives()).toEqual(
      counts.toPrimitives()
    );
  });

  it('ignores other metadata', () => {
    const texts = { ...countsOf().toTexts(), owner: 'someone' };

    expect(RecordCounts.fromTexts(texts).toPrimitives()).toEqual(
      recordCounts()
    );
  });

  it.each([undefined, '', ' 1', '-1', '1.5', '1e3', 'many', '9'.repeat(20)])(
    'refuses the text "%s" as a count',
    (beds) => {
      expect(() =>
        RecordCounts.fromTexts({ ...countsOf().toTexts(), beds })
      ).toThrow(InvalidRecordCountsException);
    }
  );

  it.each([-1, 1.5, Number.NaN])('refuses the count %s', (beds) => {
    expect(() => countsOf({ beds })).toThrow(InvalidRecordCountsException);
  });

  describe('sudden losses', () => {
    it.each([
      [100, 80, true],
      [100, 81, false],
      [100, 0, true],
      [100, 120, false],
      [5, 4, true],
      [6, 5, false],
      [1, 0, true],
      [0, 0, false]
    ])('from %i to %i beds: warns is %s', (previous, current, warns) => {
      const losses = countsOf({ beds: current }).lossesSince(
        countsOf({ beds: previous })
      );

      expect(losses).toEqual(
        warns
          ? [
              {
                recordKind: 'beds',
                previousCount: previous,
                currentCount: current
              }
            ]
          : []
      );
    });

    it('gives one loss per kind', () => {
      const losses = countsOf({ accounts: 1, plants: 2 }).lossesSince(
        countsOf()
      );

      expect(losses.map(({ recordKind }) => recordKind)).toEqual([
        'accounts',
        'plants'
      ]);
    });
  });
});

describe('content of a database', () => {
  it('accepts one with accounts and a catalog of plants', () => {
    expect(() =>
      assertDatabaseHasContent([
        { name: 'users', documents: 1 },
        { name: 'plants', documents: 1 }
      ])
    ).not.toThrow();
  });

  it.each([
    ['no accounts', [{ name: 'plants', documents: 1 }]],
    [
      'an empty catalog',
      [
        { name: 'users', documents: 1 },
        { name: 'plants', documents: 0 },
        { name: 'plant_instances', documents: 9 }
      ]
    ],
    ['nothing', []]
  ])('refuses one with %s', (_case, collections) => {
    expect(() => assertDatabaseHasContent(collections)).toThrow(
      EmptyDatabaseException
    );
  });
});
