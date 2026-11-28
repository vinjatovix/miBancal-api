import {
  PestEmergence,
  type EmergenceThresholdPrimitives,
  type PestEmergenceChanges,
  type PestEmergencePrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { PestEmergenceMother } from './PestEmergenceMother.js';

const { startAt, complete, source } = PestEmergenceMother;

const pathsRefusedBy = (build: () => unknown): string[] =>
  Object.keys(invalidArgumentErrorsOf(build));

const refusedNewModel = (changes: PestEmergenceChanges): string[] =>
  pathsRefusedBy(() => PestEmergence.fromChanges(changes));

const refusedModel = (overrides: Partial<PestEmergencePrimitives>): string[] =>
  refusedNewModel(complete(overrides));

const peakAt = (degreeDays: number): EmergenceThresholdPrimitives => ({
  point: 'peak',
  degreeDays
});

const endAt = (degreeDays: number): EmergenceThresholdPrimitives => ({
  point: 'end',
  degreeDays
});

const updated = (
  stored: PestEmergencePrimitives,
  changes: PestEmergenceChanges
): PestEmergencePrimitives =>
  PestEmergence.fromPrimitives(stored).update(changes).toPrimitives();

describe('PestEmergence', () => {
  describe('a new model', () => {
    it('keeps a complete model as sent', () => {
      const model = PestEmergenceMother.withAllPoints();

      expect(PestEmergence.fromChanges(model).toPrimitives()).toStrictEqual(
        model
      );
    });

    it.each(['baseTemperature', 'countFrom', 'thresholds'] as const)(
      'requires %s',
      (field) => {
        const { [field]: _omitted, ...incomplete } = complete();

        expect(refusedNewModel(incomplete)).toEqual([`emergence.${field}`]);
      }
    );

    it('names the base temperature first when nothing is sent', () => {
      expect(refusedNewModel({})).toEqual(['emergence.baseTemperature']);
    });

    it.each([
      ['none', []],
      ['four', [startAt(1), peakAt(2), endAt(3), endAt(4)]]
    ])('refuses %s thresholds', (_case, thresholds) => {
      expect(refusedModel({ thresholds })).toEqual(['emergence.thresholds']);
    });

    it('requires the first threshold to be the first adults', () => {
      expect(refusedModel({ thresholds: [peakAt(300)] })).toEqual([
        'emergence.thresholds.0.point'
      ]);
    });

    it.each([
      ['a repeated point', [startAt(1), startAt(2)], 1],
      ['a point out of order', [startAt(1), endAt(2), peakAt(3)], 2]
    ])('names %s', (_case, thresholds, index) => {
      expect(refusedModel({ thresholds })).toEqual([
        `emergence.thresholds.${index}.point`
      ]);
    });

    it.each([260, 200])(
      'refuses a second threshold at %d degree days after one at 260',
      (degreeDays) => {
        expect(
          refusedModel({ thresholds: [startAt(260), peakAt(degreeDays)] })
        ).toEqual(['emergence.thresholds.1.degreeDays']);
      }
    );

    it('refuses a base temperature outside the allowed range', () => {
      expect(refusedModel({ baseTemperature: 36 })).toEqual([
        'emergence.baseTemperature'
      ]);
    });

    it.each([5, 51])('refuses a cut-off of %d for a base of 5', (cutoff) => {
      expect(refusedModel({ upperCutoff: cutoff })).toEqual([
        'emergence.upperCutoff'
      ]);
    });

    it('names a blank source', () => {
      expect(refusedModel({ sources: [source, '  '] })).toEqual([
        'emergence.sources.1'
      ]);
    });

    it('refuses a repeated citation', () => {
      expect(
        refusedModel({ sources: [source, ` ${source.toUpperCase()} `] })
      ).toEqual(['emergence.sources']);
    });
  });

  describe('update', () => {
    const stored = PestEmergenceMother.withUpperCutoff(30);

    it('replaces the base temperature and keeps the omitted keys', () => {
      expect(updated(stored, { baseTemperature: 6 })).toStrictEqual({
        ...stored,
        baseTemperature: 6
      });
    });

    it('removes the cut-off with null', () => {
      expect(
        updated(stored, PestEmergenceMother.clearingUpperCutoff())
      ).toStrictEqual(complete());
    });

    it('replaces the count-from day whole', () => {
      expect(
        updated(stored, { countFrom: { month: 3, day: 1 } }).countFrom
      ).toStrictEqual({ month: 3, day: 1 });
    });

    it('replaces the thresholds whole', () => {
      const thresholds = [startAt(100)];

      expect(
        updated(PestEmergenceMother.withAllPoints(), { thresholds }).thresholds
      ).toStrictEqual(thresholds);
    });

    it.each([null, []])('removes the sources sent as %p', (sources) => {
      expect(updated(stored, { sources })).not.toHaveProperty('sources');
    });

    it('refuses a base raised to the stored cut-off', () => {
      expect(
        pathsRefusedBy(() => updated(stored, { baseTemperature: 30 }))
      ).toEqual(['emergence.upperCutoff']);
    });

    it('checks the resulting thresholds', () => {
      expect(
        pathsRefusedBy(() => updated(stored, { thresholds: [peakAt(10)] }))
      ).toEqual(['emergence.thresholds.0.point']);
    });

    it('returns an equal model for an empty change set', () => {
      expect(updated(stored, {})).toStrictEqual(stored);
    });

    it('leaves the model it starts from untouched', () => {
      const model = PestEmergence.fromPrimitives(stored);

      model.update({ baseTemperature: 8 });

      expect(model.toPrimitives()).toStrictEqual(stored);
    });
  });

  describe('stored form', () => {
    it('holds no null, no empty list and only a true approximate mark', () => {
      const model = PestEmergence.fromChanges({
        baseTemperature: 5,
        upperCutoff: null,
        countFrom: { month: 1, day: 1 },
        thresholds: [
          { ...startAt(), approximate: false, description: '  Adults  ' }
        ],
        sources: []
      });

      expect(model.toPrimitives()).toStrictEqual({
        baseTemperature: 5,
        countFrom: { month: 1, day: 1 },
        thresholds: [{ ...startAt(), description: 'Adults' }]
      });
    });

    it('trims the sources', () => {
      expect(
        PestEmergence.fromChanges(
          complete({ sources: [`  ${source}  `] })
        ).toPrimitives().sources
      ).toStrictEqual([source]);
    });
  });
});
