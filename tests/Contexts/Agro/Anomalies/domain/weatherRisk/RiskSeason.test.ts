import {
  RiskSeason,
  type RiskSeasonChanges,
  type RiskSeasonPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { RiskSeasonMother } from './RiskSeasonMother.js';

const refusedNew = (changes: RiskSeasonChanges): string[] =>
  Object.keys(invalidArgumentErrorsOf(() => RiskSeason.fromChanges(changes)));

const refused = (overrides: Partial<RiskSeasonPrimitives>): string[] =>
  refusedNew(RiskSeasonMother.summer(overrides));

const created = (changes: RiskSeasonChanges): RiskSeasonPrimitives =>
  RiskSeason.fromChanges(changes).toPrimitives();

const updated = (
  stored: RiskSeasonPrimitives,
  changes: RiskSeasonChanges
): RiskSeasonPrimitives =>
  RiskSeason.fromPrimitives(stored).update(changes).toPrimitives();

describe('RiskSeason', () => {
  describe('a new season', () => {
    it('keeps a complete season as sent', () => {
      const season = RiskSeasonMother.approximate();

      expect(created(season)).toStrictEqual(season);
    });

    it('requires the months', () => {
      expect(refusedNew(RiskSeasonMother.withoutMonths())).toEqual([
        'riskSeason.months'
      ]);
    });

    it('requires the band of the daily mean temperature', () => {
      expect(refusedNew(RiskSeasonMother.withoutMeanTemperature())).toEqual([
        'riskSeason.meanTemperature'
      ]);
    });
  });

  describe('months', () => {
    it('stores the months in ascending order', () => {
      expect(
        created(RiskSeasonMother.summer({ months: [10, 1, 4] })).months
      ).toEqual([1, 4, 10]);
    });

    it.each([[[7]], [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]]])(
      'accepts the months %j',
      (months) => {
        expect(created(RiskSeasonMother.summer({ months })).months).toEqual(
          months
        );
      }
    );

    it('refuses an empty list of months', () => {
      expect(refused({ months: [] })).toEqual(['riskSeason.months']);
    });

    it('refuses more than twelve months', () => {
      expect(
        refused({ months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1] })
      ).toEqual(['riskSeason.months']);
    });

    it('refuses a repeated month at its position', () => {
      expect(refused({ months: [5, 6, 5] })).toEqual(['riskSeason.months.2']);
    });

    it.each([0, 13, 6.5, Number.NaN])(
      'refuses the month %d at its position',
      (month) => {
        expect(refused({ months: [4, month] })).toEqual([
          'riskSeason.months.1'
        ]);
      }
    );

    it('compares equal for the same months sent in another order', () => {
      expect(created(RiskSeasonMother.summer({ months: [9, 5, 7] }))).toEqual(
        created(RiskSeasonMother.summer({ months: [5, 7, 9] }))
      );
    });
  });

  describe('band of the daily mean temperature', () => {
    it('refuses a band outside the bounds at its limit', () => {
      expect(refused({ meanTemperature: { min: -6, max: 20 } })).toEqual([
        'riskSeason.meanTemperature.min'
      ]);
    });

    it('refuses a minimum that is not below the maximum', () => {
      expect(refused({ meanTemperature: { min: 25, max: 25 } })).toEqual([
        'riskSeason.meanTemperature.max'
      ]);
    });

    it('keeps a band with a minimum only', () => {
      const season = created(RiskSeasonMother.withMinimumOnly(12.8));

      expect(season.meanTemperature).toStrictEqual({ min: 12.8 });
    });

    it('loads a stored band with a maximum only', () => {
      const stored = RiskSeasonMother.withMaximumOnly(20);

      expect(RiskSeason.fromPrimitives(stored).toPrimitives()).toStrictEqual(
        stored
      );
    });

    it('refuses a band with no bound at the band', () => {
      expect(refused({ meanTemperature: {} })).toEqual([
        'riskSeason.meanTemperature'
      ]);
    });
  });

  describe('approximate flag and sources', () => {
    it('stores the approximate flag only when it is true', () => {
      expect(
        created({ ...RiskSeasonMother.summer(), approximate: false })
      ).not.toHaveProperty('approximate');
    });

    it('trims the sources', () => {
      expect(
        created(RiskSeasonMother.summer({ sources: ['  Areeiro, 2023  '] }))
          .sources
      ).toEqual(['Areeiro, 2023']);
    });

    it('leaves out an empty list of sources', () => {
      expect(
        created(RiskSeasonMother.summer({ sources: [] }))
      ).not.toHaveProperty('sources');
    });

    it('refuses a citation repeated ignoring case', () => {
      expect(
        Object.keys(
          invalidArgumentErrorsOf(() =>
            RiskSeason.fromChanges(
              RiskSeasonMother.summer({ sources: ['Areeiro', 'areeiro'] })
            )
          )
        )[0]
      ).toMatch(/^riskSeason\.sources/);
    });

    it('refuses a blank citation at its position', () => {
      expect(refused({ sources: ['Areeiro', '  '] })).toEqual([
        'riskSeason.sources.1'
      ]);
    });
  });

  describe('update', () => {
    const stored = RiskSeasonMother.approximate();

    it('keeps the keys the change leaves out', () => {
      expect(updated(stored, {})).toStrictEqual(stored);
    });

    it('replaces the months and the band whole', () => {
      expect(
        updated(stored, { months: [3], meanTemperature: { min: 5, max: 9 } })
      ).toStrictEqual({
        ...stored,
        months: [3],
        meanTemperature: { min: 5, max: 9 }
      });
    });

    it('replaces a closed band whole with a band of one bound', () => {
      const closed = RiskSeasonMother.withBand(10, 25);

      expect(
        updated(closed, { meanTemperature: { min: 12 } }).meanTemperature
      ).toStrictEqual({ min: 12 });
    });

    it('removes the approximate flag and the sources on null', () => {
      expect(
        updated(stored, { approximate: null, sources: null })
      ).toStrictEqual({
        months: stored.months,
        meanTemperature: stored.meanTemperature
      });
    });

    it('validates the resulting season', () => {
      expect(
        Object.keys(
          invalidArgumentErrorsOf(() =>
            RiskSeason.fromPrimitives(stored).update({ months: [2, 2] })
          )
        )
      ).toEqual(['riskSeason.months.1']);
    });

    it('never holds null, false or an empty list', () => {
      const season = updated(stored, {
        approximate: false,
        sources: []
      });

      expect(JSON.stringify(season)).not.toMatch(/null|false|\[\]/);
    });
  });
});
