import {
  PestEmergence,
  type EmergenceThresholdPrimitives,
  type PestEmergenceChanges,
  type PestEmergencePrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { PestEmergenceMother } from './PestEmergenceMother.js';

const { startAt, peakAt, endAt, closedFlight, singleFlight, complete, source } =
  PestEmergenceMother;

const pathsRefusedBy = (build: () => unknown): string[] =>
  Object.keys(invalidArgumentErrorsOf(build));

const refusedNewModel = (changes: PestEmergenceChanges): string[] =>
  pathsRefusedBy(() => PestEmergence.fromChanges(changes));

const refusedModel = (overrides: Partial<PestEmergencePrimitives>): string[] =>
  refusedNewModel(complete(overrides));

const refusedThresholds = (
  thresholds: EmergenceThresholdPrimitives[]
): string[] => refusedModel({ flights: singleFlight(thresholds) });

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

    it('keeps several flights in season order', () => {
      const flights = [
        closedFlight(100, 150, 200),
        closedFlight(300, 350, 400)
      ];

      expect(
        PestEmergence.fromChanges(complete({ flights })).toPrimitives().flights
      ).toStrictEqual(flights);
    });

    it.each(['baseTemperature', 'countFrom', 'flights'] as const)(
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
    ])('refuses %s thresholds in a flight', (_case, thresholds) => {
      expect(refusedThresholds(thresholds)).toEqual([
        'emergence.flights.0.thresholds'
      ]);
    });

    it('requires the first threshold to be the first adults', () => {
      expect(refusedThresholds([peakAt(300), endAt(400)])).toEqual([
        'emergence.flights.0.thresholds.0.point'
      ]);
    });

    it.each([
      ['a repeated point', [startAt(1), startAt(2), endAt(3)], 1],
      ['a point out of order', [startAt(1), endAt(2), peakAt(3)], 2]
    ])('names %s', (_case, thresholds, index) => {
      expect(refusedThresholds(thresholds)).toEqual([
        `emergence.flights.0.thresholds.${index}.point`
      ]);
    });

    it.each([260, 200])(
      'refuses a second threshold at %d degree days after one at 260',
      (degreeDays) => {
        expect(refusedThresholds([startAt(260), endAt(degreeDays)])).toEqual([
          'emergence.flights.0.thresholds.1.degreeDays'
        ]);
      }
    );

    it.each([
      ['with only a start', [startAt(260)]],
      ['ending at its peak', [startAt(260), peakAt(360)]]
    ])('refuses a last flight %s', (_case, thresholds) => {
      expect(refusedThresholds(thresholds)).toEqual([
        'emergence.flights.0.thresholds'
      ]);
    });

    it('refuses a last flight without an end after a closed one', () => {
      expect(
        refusedModel({
          flights: [closedFlight(100, 150, 200), { thresholds: [startAt(300)] }]
        })
      ).toEqual(['emergence.flights.1.thresholds']);
    });

    it('accepts an earlier flight without an end when the last one has an end', () => {
      const flights = [
        { thresholds: [startAt(100)] },
        closedFlight(300, 350, 400)
      ];

      expect(() =>
        PestEmergence.fromChanges(complete({ flights }))
      ).not.toThrow();
    });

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

    it('replaces the flights whole and keeps the rest of the model', () => {
      const flights = [
        closedFlight(100, 150, 200),
        closedFlight(300, 350, 400)
      ];

      expect(updated(stored, { flights })).toStrictEqual({
        ...stored,
        flights
      });
    });

    it('keeps the stored flights when none are sent', () => {
      expect(updated(stored, { sources: [source] }).flights).toStrictEqual(
        stored.flights
      );
    });

    it('refuses new flights whose last one has no end', () => {
      expect(
        pathsRefusedBy(() =>
          updated(stored, { flights: singleFlight([startAt(100)]) })
        )
      ).toEqual(['emergence.flights.0.thresholds']);
    });

    it.each([null, []])('removes the sources sent as %p', (sources) => {
      expect(updated(stored, { sources })).not.toHaveProperty('sources');
    });

    it('refuses a base raised to the stored cut-off', () => {
      expect(
        pathsRefusedBy(() => updated(stored, { baseTemperature: 30 }))
      ).toEqual(['emergence.upperCutoff']);
    });

    it('checks the resulting flights', () => {
      expect(
        pathsRefusedBy(() =>
          updated(stored, { flights: singleFlight([peakAt(10), endAt(20)]) })
        )
      ).toEqual(['emergence.flights.0.thresholds.0.point']);
    });

    it('returns an equal model for an empty change set', () => {
      expect(updated(stored, {})).toStrictEqual(stored);
    });

    it('leaves the model it starts from untouched', () => {
      const model = PestEmergence.fromPrimitives(stored);

      model.update({ baseTemperature: 8 });

      expect(model.toPrimitives()).toStrictEqual(stored);
    });

    describe('of a stored model whose last flight has no end', () => {
      const open = PestEmergenceMother.openSeason();

      it('still reads it', () => {
        expect(PestEmergence.fromPrimitives(open).toPrimitives()).toStrictEqual(
          open
        );
      });

      it.each<[string, PestEmergenceChanges]>([
        ['an empty change set', {}],
        ['new sources', { sources: [source] }]
      ])('refuses %s that keeps that flight', (_case, changes) => {
        expect(pathsRefusedBy(() => updated(open, changes))).toEqual([
          'emergence.flights.0.thresholds'
        ]);
      });

      it('accepts a change that closes the season', () => {
        const flights = [closedFlight()];

        expect(updated(open, { flights }).flights).toStrictEqual(flights);
      });
    });
  });

  describe('stored form', () => {
    it('holds no null, no empty list and only a true approximate mark', () => {
      const model = PestEmergence.fromChanges({
        baseTemperature: 5,
        upperCutoff: null,
        countFrom: { month: 1, day: 1 },
        flights: singleFlight([
          { ...startAt(), approximate: false, description: '  Adults  ' },
          endAt(560)
        ]),
        sources: []
      });

      expect(model.toPrimitives()).toStrictEqual({
        baseTemperature: 5,
        countFrom: { month: 1, day: 1 },
        flights: singleFlight([
          { ...startAt(), description: 'Adults' },
          endAt(560)
        ])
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
