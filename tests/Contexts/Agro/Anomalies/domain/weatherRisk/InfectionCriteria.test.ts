import {
  InfectionCriteria,
  type InfectionCriteriaChanges,
  type InfectionCriteriaPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { InfectionCriteriaMother } from './InfectionCriteriaMother.js';

const refusedNew = (changes: InfectionCriteriaChanges): string[] =>
  Object.keys(
    invalidArgumentErrorsOf(() => InfectionCriteria.fromChanges(changes))
  );

const refused = (overrides: Partial<InfectionCriteriaPrimitives>): string[] =>
  refusedNew(InfectionCriteriaMother.hutton(overrides));

const created = (
  changes: InfectionCriteriaChanges
): InfectionCriteriaPrimitives =>
  InfectionCriteria.fromChanges(changes).toPrimitives();

const updated = (
  stored: InfectionCriteriaPrimitives,
  changes: InfectionCriteriaChanges
): InfectionCriteriaPrimitives =>
  InfectionCriteria.fromPrimitives(stored).update(changes).toPrimitives();

describe('InfectionCriteria', () => {
  describe('new criteria', () => {
    it('accepts the Hutton criteria as sent', () => {
      const hutton = {
        minimumTemperature: 10,
        humidHours: 6,
        consecutiveDays: 2
      };

      expect(created(hutton)).toStrictEqual(hutton);
    });

    it('keeps every requirement it is given', () => {
      const criteria = {
        ...InfectionCriteriaMother.withPrecipitation(2),
        meanTemperature: { min: 12, max: 24 },
        approximate: true as const
      };

      expect(created(criteria)).toStrictEqual(criteria);
    });

    it('requires humid hours or a minimum precipitation', () => {
      expect(
        refusedNew(InfectionCriteriaMother.withoutMoistureRequirement())
      ).toEqual(['infectionCriteria']);
    });

    it('accepts a rule on rain alone, with no humid hours', () => {
      const rainOnly = InfectionCriteriaMother.rainOnly();

      expect(created(rainOnly)).toStrictEqual(rainOnly);
      expect(created(rainOnly)).not.toHaveProperty('humidHours');
    });

    it('requires the days in a row', () => {
      expect(
        refusedNew(InfectionCriteriaMother.withoutConsecutiveDays())
      ).toEqual(['infectionCriteria.consecutiveDays']);
    });

    it('refuses criteria with no temperature requirement at the block', () => {
      expect(
        refusedNew(InfectionCriteriaMother.withoutTemperatureRequirement())
      ).toEqual(['infectionCriteria']);
    });

    it('accepts a mean temperature band instead of a minimum', () => {
      expect(created(InfectionCriteriaMother.withMeanBand())).toHaveProperty(
        'meanTemperature',
        { min: 15, max: 25 }
      );
    });
  });

  describe('open mean band', () => {
    it('accepts a mean band with a maximum only', () => {
      expect(
        created(InfectionCriteriaMother.withOpenMeanBand({ max: 25 }))
          .meanTemperature
      ).toStrictEqual({ max: 25 });
    });

    it('refuses a mean band with no bound at the band', () => {
      expect(refusedNew(InfectionCriteriaMother.withOpenMeanBand({}))).toEqual([
        'infectionCriteria.meanTemperature'
      ]);
    });
  });

  describe('bounds', () => {
    it.each([-5, 50])('accepts a minimum temperature of %d °C', (value) => {
      expect(
        created(InfectionCriteriaMother.hutton({ minimumTemperature: value }))
          .minimumTemperature
      ).toBe(value);
    });

    it.each([-5.1, 50.1, Number.NaN])(
      'refuses a minimum temperature of %d',
      (value) => {
        expect(refused({ minimumTemperature: value })).toEqual([
          'infectionCriteria.minimumTemperature'
        ]);
      }
    );

    it('refuses a mean band whose minimum is not below its maximum', () => {
      expect(refused({ meanTemperature: { min: 20, max: 18 } })).toEqual([
        'infectionCriteria.meanTemperature.max'
      ]);
    });

    it('refuses a mean band out of bounds', () => {
      expect(refused({ meanTemperature: { min: -9, max: 18 } })).toEqual([
        'infectionCriteria.meanTemperature.min'
      ]);
    });

    it.each([1, 24])('accepts %d humid hours', (hours) => {
      expect(
        created(InfectionCriteriaMother.hutton({ humidHours: hours }))
          .humidHours
      ).toBe(hours);
    });

    it.each([0, 25, 6.5])('refuses %d humid hours', (hours) => {
      expect(refused({ humidHours: hours })).toEqual([
        'infectionCriteria.humidHours'
      ]);
    });

    it.each([0.1, 100])('accepts a minimum precipitation of %d mm', (mm) => {
      expect(
        created(InfectionCriteriaMother.withPrecipitation(mm))
          .minimumPrecipitation
      ).toBe(mm);
    });

    it.each([0, -1, 100.1, Number.NaN])(
      'refuses a minimum precipitation of %d mm',
      (mm) => {
        expect(refused({ minimumPrecipitation: mm })).toEqual([
          'infectionCriteria.minimumPrecipitation'
        ]);
      }
    );

    it.each([1, 3])('accepts %d days in a row', (days) => {
      expect(
        created(InfectionCriteriaMother.hutton({ consecutiveDays: days }))
          .consecutiveDays
      ).toBe(days);
    });

    it.each([0, 4, 1.5])('refuses %d days in a row', (days) => {
      expect(refused({ consecutiveDays: days })).toEqual([
        'infectionCriteria.consecutiveDays'
      ]);
    });
  });

  describe('approximate flag and sources', () => {
    it('stores the approximate flag only when it is true', () => {
      expect(
        created({ ...InfectionCriteriaMother.hutton(), approximate: false })
      ).not.toHaveProperty('approximate');
    });

    it('leaves out an empty list of sources', () => {
      expect(
        created(InfectionCriteriaMother.hutton({ sources: [] }))
      ).not.toHaveProperty('sources');
    });

    it('refuses a blank citation at its position', () => {
      expect(refused({ sources: [''] })).toEqual([
        'infectionCriteria.sources.0'
      ]);
    });
  });

  describe('stored criteria', () => {
    it('refuses loading criteria with no moisture requirement', () => {
      const { humidHours: _omitted, ...withoutMoisture } =
        InfectionCriteriaMother.hutton();

      expect(
        Object.keys(
          invalidArgumentErrorsOf(() =>
            InfectionCriteria.fromPrimitives(withoutMoisture)
          )
        )
      ).toEqual(['infectionCriteria']);
    });
  });

  describe('update', () => {
    const stored = InfectionCriteriaMother.withPrecipitation(3);

    it('keeps the keys the change leaves out', () => {
      expect(updated(stored, {})).toStrictEqual(stored);
    });

    it('removes an optional requirement on null', () => {
      expect(
        updated(stored, { minimumPrecipitation: null })
      ).not.toHaveProperty('minimumPrecipitation');
    });

    it('replaces the required keys it is given', () => {
      expect(updated(stored, { humidHours: 10, consecutiveDays: 1 })).toEqual(
        expect.objectContaining({ humidHours: 10, consecutiveDays: 1 })
      );
    });

    it('refuses removing the only temperature requirement', () => {
      expect(
        Object.keys(
          invalidArgumentErrorsOf(() =>
            InfectionCriteria.fromPrimitives(stored).update({
              minimumTemperature: null
            })
          )
        )
      ).toEqual(['infectionCriteria']);
    });

    it('removes the humid hours on null when a minimum precipitation stays', () => {
      const withRain = InfectionCriteriaMother.withPrecipitation(2);
      const { humidHours: _removed, ...expected } = withRain;

      expect(updated(withRain, { humidHours: null })).toStrictEqual(expected);
    });

    it('refuses removing the humid hours when they are the only moisture requirement', () => {
      expect(
        Object.keys(
          invalidArgumentErrorsOf(() =>
            InfectionCriteria.fromPrimitives(
              InfectionCriteriaMother.hutton()
            ).update({ humidHours: null })
          )
        )
      ).toEqual(['infectionCriteria']);
    });

    it('accepts swapping the humid hours for a minimum precipitation in one change', () => {
      const swapped = updated(InfectionCriteriaMother.hutton(), {
        humidHours: null,
        minimumPrecipitation: 10
      });

      expect(swapped).not.toHaveProperty('humidHours');
      expect(swapped.minimumPrecipitation).toBe(10);
    });

    it('accepts swapping the minimum for a mean band in one change', () => {
      const swapped = updated(stored, {
        minimumTemperature: null,
        meanTemperature: { min: 14, max: 22 }
      });

      expect(swapped).not.toHaveProperty('minimumTemperature');
      expect(swapped.meanTemperature).toEqual({ min: 14, max: 22 });
    });
  });
});
