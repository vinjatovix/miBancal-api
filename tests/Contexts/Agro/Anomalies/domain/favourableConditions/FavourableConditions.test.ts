import {
  FavourableConditions,
  type FavourableConditionsChanges,
  type FavourableConditionsPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/index.js';
import { SOURCES_MAX } from '../../../../../../src/Contexts/Agro/shared/domain/citations/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { FavourableConditionsMother } from './FavourableConditionsMother.js';

const { complete, source } = FavourableConditionsMother;

const pathsRefusedBy = (build: () => unknown): string[] =>
  Object.keys(invalidArgumentErrorsOf(build));

const refusedNew = (changes: FavourableConditionsChanges): string[] =>
  pathsRefusedBy(() => FavourableConditions.fromChanges(changes));

const refused = (
  overrides: Partial<FavourableConditionsPrimitives>
): string[] => refusedNew(complete(overrides));

const building =
  (
    overrides: Partial<FavourableConditionsPrimitives>
  ): (() => FavourableConditions) =>
  () =>
    FavourableConditions.fromChanges(complete(overrides));

const created = (
  changes: FavourableConditionsChanges
): FavourableConditionsPrimitives =>
  FavourableConditions.fromChanges(changes).toPrimitives();

const updated = (
  stored: FavourableConditionsPrimitives,
  changes: FavourableConditionsChanges
): FavourableConditionsPrimitives =>
  FavourableConditions.fromPrimitives(stored).update(changes).toPrimitives();

const distinctSources = (count: number): string[] =>
  Array.from({ length: count }, (_value, index) => `Source ${index}`);

describe('FavourableConditions', () => {
  describe('new conditions', () => {
    it('keeps complete conditions as sent', () => {
      const conditions = FavourableConditionsMother.fullyStated();

      expect(created(conditions)).toStrictEqual(conditions);
    });

    it('requires a temperature range', () => {
      expect(
        refusedNew(FavourableConditionsMother.withoutTemperature())
      ).toEqual(['favourableConditions.temperature']);
    });

    it('requires the favourable days in a row', () => {
      expect(
        refusedNew(FavourableConditionsMother.withoutConsecutiveDays())
      ).toEqual(['favourableConditions.consecutiveDays']);
    });

    it('names the temperature range first when nothing is sent', () => {
      expect(refusedNew({})).toEqual(['favourableConditions.temperature']);
    });
  });

  describe('temperature range', () => {
    it.each([
      [-5, 10],
      [10, 50]
    ])('accepts a range from %d to %d °C', (min, max) => {
      expect(building({ temperature: { min, max } })).not.toThrow();
    });

    it.each([-5.1, Number.NaN, Number.NEGATIVE_INFINITY])(
      'refuses a minimum of %d naming it',
      (min) => {
        expect(refused({ temperature: { min, max: 20 } })).toEqual([
          'favourableConditions.temperature.min'
        ]);
      }
    );

    it.each([50.1, Number.NaN, Number.POSITIVE_INFINITY])(
      'refuses a maximum of %d naming it',
      (max) => {
        expect(refused({ temperature: { min: 10, max } })).toEqual([
          'favourableConditions.temperature.max'
        ]);
      }
    );

    it.each([
      [20, 20],
      [25, 15]
    ])(
      'refuses a minimum of %d not below a maximum of %d at the maximum',
      (min, max) => {
        expect(refused({ temperature: { min, max } })).toEqual([
          'favourableConditions.temperature.max'
        ]);
      }
    );
  });

  describe('humidity range', () => {
    it.each([
      ['a minimum alone', { min: 80 }],
      ['a maximum alone', { max: 50 }],
      ['both bounds at the limits', { min: 0, max: 100 }]
    ])('accepts %s', (_case, humidity) => {
      expect(building({ humidity })).not.toThrow();
    });

    it('refuses a range with no bound', () => {
      expect(refused({ humidity: {} })).toEqual([
        'favourableConditions.humidity'
      ]);
    });

    it.each([
      ['min', { min: -0.1 }],
      ['min', { min: Number.NaN }],
      ['max', { max: 100.1 }],
      ['max', { max: Number.POSITIVE_INFINITY }]
    ])('refuses a %s outside 0..100 %%', (bound, humidity) => {
      expect(refused({ humidity })).toEqual([
        `favourableConditions.humidity.${bound}`
      ]);
    });

    it.each([
      { min: 80, max: 80 },
      { min: 90, max: 60 }
    ])('refuses a minimum not below the maximum at the maximum', (humidity) => {
      expect(refused({ humidity })).toEqual([
        'favourableConditions.humidity.max'
      ]);
    });
  });

  describe('wet leaves', () => {
    it.each([0.5, 24])('accepts %d hours', (minHours) => {
      expect(building({ wetLeaves: { minHours } })).not.toThrow();
    });

    it.each([0, -1, 24.1, Number.NaN])('refuses %d hours', (minHours) => {
      expect(refused({ wetLeaves: { minHours } })).toEqual([
        'favourableConditions.wetLeaves.minHours'
      ]);
    });
  });

  describe('favourable days in a row', () => {
    it.each([1, 7])('accepts %d', (consecutiveDays) => {
      expect(building({ consecutiveDays })).not.toThrow();
    });

    it.each([0, 8, 2.5, Number.NaN])('refuses %d', (consecutiveDays) => {
      expect(refused({ consecutiveDays })).toEqual([
        'favourableConditions.consecutiveDays'
      ]);
    });
  });

  describe('sources', () => {
    it('names a blank citation', () => {
      expect(refused({ sources: [source, '   '] })).toEqual([
        'favourableConditions.sources.1'
      ]);
    });

    it('names a citation that is too long', () => {
      expect(refused({ sources: ['x'.repeat(2001)] })).toEqual([
        'favourableConditions.sources.0'
      ]);
    });

    it('refuses a citation repeated in another case', () => {
      expect(
        refused({ sources: [source, ` ${source.toUpperCase()} `] })
      ).toEqual(['favourableConditions.sources']);
    });

    it('accepts as many citations as the limit', () => {
      expect(building({ sources: distinctSources(SOURCES_MAX) })).not.toThrow();
    });

    it('refuses one citation past the limit', () => {
      expect(refused({ sources: distinctSources(SOURCES_MAX + 1) })).toEqual([
        'favourableConditions.sources'
      ]);
    });
  });

  describe('update', () => {
    const stored = FavourableConditionsMother.fullyStated();

    it('replaces the favourable days and keeps the omitted keys', () => {
      expect(updated(stored, { consecutiveDays: 3 })).toStrictEqual({
        ...stored,
        consecutiveDays: 3
      });
    });

    it('replaces the temperature range whole', () => {
      expect(
        updated(stored, { temperature: { min: 10, max: 20 } }).temperature
      ).toStrictEqual({ min: 10, max: 20 });
    });

    it('replaces the humidity range whole', () => {
      expect(
        updated(stored, FavourableConditionsMother.humidityOnly({ max: 95 }))
      ).toStrictEqual({ ...stored, humidity: { max: 95 } });
    });

    it('replaces the wet-leaves requirement whole', () => {
      expect(
        updated(stored, { wetLeaves: { minHours: 10 } }).wetLeaves
      ).toStrictEqual({ minHours: 10 });
    });

    it.each([
      ['humidity', FavourableConditionsMother.clearingHumidity()],
      ['wetLeaves', FavourableConditionsMother.clearingWetLeaves()],
      ['approximate', FavourableConditionsMother.clearingApproximate()],
      ['approximate', FavourableConditionsMother.notApproximate()],
      ['sources', FavourableConditionsMother.clearingSources()],
      ['sources', FavourableConditionsMother.noSources()]
    ])('removes %s', (key, changes) => {
      const result = updated(stored, changes);

      expect(result).not.toHaveProperty(key);
      expect(result).toStrictEqual(
        Object.fromEntries(
          Object.entries(stored).filter(([storedKey]) => storedKey !== key)
        )
      );
    });

    it('checks the resulting conditions as a whole', () => {
      expect(
        pathsRefusedBy(() =>
          updated(stored, { temperature: { min: 30, max: 12 } })
        )
      ).toEqual(['favourableConditions.temperature.max']);
    });

    it('refuses a humidity range left with no bound', () => {
      expect(pathsRefusedBy(() => updated(stored, { humidity: {} }))).toEqual([
        'favourableConditions.humidity'
      ]);
    });

    it('returns equal conditions for an empty change set', () => {
      expect(updated(stored, {})).toStrictEqual(stored);
    });

    it('leaves the conditions it starts from untouched', () => {
      const conditions = FavourableConditions.fromPrimitives(stored);

      conditions.update({ consecutiveDays: 5 });

      expect(conditions.toPrimitives()).toStrictEqual(stored);
    });
  });

  describe('stored form', () => {
    it('holds no null, no empty list and only a true approximate mark', () => {
      expect(
        created({
          temperature: { min: 15, max: 25 },
          humidity: null,
          wetLeaves: null,
          consecutiveDays: 2,
          approximate: false,
          sources: []
        })
      ).toStrictEqual({
        temperature: { min: 15, max: 25 },
        consecutiveDays: 2
      });
    });

    it('keeps a true approximate mark', () => {
      expect(created(FavourableConditionsMother.approximate())).toStrictEqual(
        FavourableConditionsMother.approximate()
      );
    });

    it('trims the sources', () => {
      expect(
        created(complete({ sources: [`  ${source}  `] })).sources
      ).toStrictEqual([source]);
    });
  });
});
