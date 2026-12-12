import { describe, expect, it } from '@jest/globals';

import {
  ArchiveHorizon,
  WEATHER_MEASUREMENT_SET,
  type ArchiveChunk,
  type ArchiveMeasurements,
  type ArchiveWork,
  type WeatherCell
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { addCivilDays } from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { WeatherCellMother } from './WeatherCellMother.js';

const MS_PER_DAY = 86_400_000;
const NOW = new Date('2026-11-25T08:00:00.000Z');
const HORIZON = ArchiveHorizon.at(NOW);
const L = HORIZON.latestFinalized;
const CHUNK_DAYS = 90;
const COMPLETED_AT = new Date('2026-11-25T09:00:00.000Z');

const day = (offset: number): string => addCivilDays(L, offset);

const horizonDaysLater = (days: number): ArchiveHorizon =>
  ArchiveHorizon.at(new Date(NOW.getTime() + days * MS_PER_DAY));

const chunk = (
  work: ArchiveWork,
  from: string,
  to: string,
  measurements: ArchiveMeasurements = work === 'extension'
    ? 'base'
    : 'agronomic'
): ArchiveChunk => ({ work, from, to, measurements });

const completeNext = (
  cell: WeatherCell,
  work: ArchiveWork,
  horizon: ArchiveHorizon = HORIZON
): ArchiveChunk => {
  const next = cell.nextChunk(work, horizon, CHUNK_DAYS);
  if (next === undefined) {
    throw new TypeError(`no ${work} chunk pending`);
  }
  cell.completeChunk(next, COMPLETED_AT);
  return next;
};

const expectCoverageInvariants = (cell: WeatherCell): void => {
  const {
    coveredFrom = '',
    coveredTo = '',
    extendedFrom,
    recapturedFrom,
    measurementSet
  } = cell.toPrimitives();
  const temperaturesFrom = extendedFrom ?? coveredFrom;

  expect(temperaturesFrom <= coveredFrom).toBe(true);
  expect(coveredFrom <= coveredTo).toBe(true);
  expect(
    recapturedFrom === undefined ||
      (temperaturesFrom <= recapturedFrom && recapturedFrom <= coveredTo)
  ).toBe(true);
  expect(
    recapturedFrom === undefined ||
      (measurementSet ?? 1) < WEATHER_MEASUREMENT_SET
  ).toBe(true);
};

const walkUntilDone = (cell: WeatherCell): ArchiveChunk[] => {
  const walked: ArchiveChunk[] = [];
  let work = cell.pendingWork(HORIZON)[0];
  while (work !== undefined) {
    walked.push(completeNext(cell, work));
    expectCoverageInvariants(cell);
    work = cell.pendingWork(HORIZON)[0];
  }
  return walked;
};

describe('WeatherCell', () => {
  describe('pending work', () => {
    it.each([
      [
        'a cell never backfilled',
        ['firstYear'],
        () => WeatherCellMother.registered()
      ],
      [
        'a cell with part of its first year',
        ['firstYear'],
        () => WeatherCellMother.withPartialFirstYear(HORIZON, 90)
      ],
      [
        'a cell with its first year complete',
        ['extension'],
        () => WeatherCellMother.withCompleteFirstYear(HORIZON)
      ],
      [
        'a cell on a legacy measurement set',
        ['recapture', 'extension'],
        () => WeatherCellMother.withLegacyMeasurementSet(HORIZON)
      ],
      [
        'a cell half-way through its re-capture',
        ['recapture', 'extension'],
        () => WeatherCellMother.midRecapture(HORIZON, day(-100))
      ],
      [
        'a cell half-way through its extension',
        ['extension'],
        () => WeatherCellMother.midExtension(HORIZON, day(-800))
      ],
      [
        'a cell with five years of history',
        [],
        () => WeatherCellMother.withFiveYearHistory(HORIZON)
      ]
    ] as const)('for %s is %j', (_label, expected, build) => {
      expect(build().pendingWork(HORIZON)).toEqual(expected);
    });

    it('adds new days when the latest finalized day has moved past the coverage', () => {
      const cell = WeatherCellMother.withFiveYearHistory(HORIZON);

      expect(cell.pendingWork(horizonDaysLater(3))).toEqual(['newDays']);
      expect(cell.needs('newDays', horizonDaysLater(3))).toBe(true);
      expect(cell.needs('newDays', HORIZON)).toBe(false);
    });

    it('answers each kind of work on its own', () => {
      const cell = WeatherCellMother.withLegacyMeasurementSet(HORIZON);

      expect(cell.needs('newDays', HORIZON)).toBe(false);
      expect(cell.needs('firstYear', HORIZON)).toBe(false);
      expect(cell.needs('recapture', HORIZON)).toBe(true);
      expect(cell.needs('extension', HORIZON)).toBe(true);
    });
  });

  describe('next chunk', () => {
    it('starts a cell never backfilled with the chunk that ends at the latest finalized day', () => {
      const next = WeatherCellMother.registered().nextChunk(
        'firstYear',
        HORIZON,
        CHUNK_DAYS
      );

      expect(next).toEqual(chunk('firstYear', day(-89), L));
    });

    it('never reaches past one year on the first chunk, whatever the chunk length', () => {
      const next = WeatherCellMother.registered().nextChunk(
        'firstYear',
        HORIZON,
        366
      );

      expect(next).toEqual(chunk('firstYear', day(-364), L));
    });

    it('continues the first year backwards from the oldest agronomic day', () => {
      const next = WeatherCellMother.withPartialFirstYear(
        HORIZON,
        90
      ).nextChunk('firstYear', HORIZON, CHUNK_DAYS);

      expect(next).toEqual(chunk('firstYear', day(-179), day(-90)));
    });

    it('clips the last first-year chunk to one year', () => {
      const next = WeatherCellMother.withPartialFirstYear(
        HORIZON,
        360
      ).nextChunk('firstYear', HORIZON, CHUNK_DAYS);

      expect(next).toEqual(chunk('firstYear', day(-364), day(-360)));
    });

    it('asks for new days up to the latest finalized day', () => {
      const next = WeatherCellMother.withFiveYearHistory(HORIZON).nextChunk(
        'newDays',
        horizonDaysLater(3),
        CHUNK_DAYS
      );

      expect(next).toEqual(chunk('newDays', day(1), day(3)));
    });

    it('limits a long run of new days to one chunk', () => {
      const next = WeatherCellMother.withFiveYearHistory(HORIZON).nextChunk(
        'newDays',
        horizonDaysLater(200),
        CHUNK_DAYS
      );

      expect(next).toEqual(chunk('newDays', day(1), day(90)));
    });

    it('starts a re-capture at the newest covered day', () => {
      const next = WeatherCellMother.withLegacyMeasurementSet(
        HORIZON
      ).nextChunk('recapture', HORIZON, CHUNK_DAYS);

      expect(next).toEqual(chunk('recapture', day(-89), L));
    });

    it('resumes a re-capture backwards before the oldest re-captured day', () => {
      const next = WeatherCellMother.midRecapture(HORIZON, day(-100)).nextChunk(
        'recapture',
        HORIZON,
        CHUNK_DAYS
      );

      expect(next).toEqual(chunk('recapture', day(-190), day(-101)));
    });

    it('never lets a re-capture chunk cross the oldest agronomic day', () => {
      const next = WeatherCellMother.midRecapture(
        HORIZON,
        day(-300),
        day(-800)
      ).nextChunk('recapture', HORIZON, CHUNK_DAYS);

      expect(next).toEqual(chunk('recapture', day(-364), day(-301)));
    });

    it('re-captures the days before the agronomic window with base measurements', () => {
      const next = WeatherCellMother.midRecapture(
        HORIZON,
        day(-364),
        day(-800)
      ).nextChunk('recapture', HORIZON, CHUNK_DAYS);

      expect(next).toEqual(chunk('recapture', day(-454), day(-365), 'base'));
    });

    it('ends a re-capture at the oldest stored day', () => {
      const next = WeatherCellMother.midRecapture(
        HORIZON,
        day(-760),
        day(-800)
      ).nextChunk('recapture', HORIZON, CHUNK_DAYS);

      expect(next).toEqual(chunk('recapture', day(-800), day(-761), 'base'));
    });

    it('starts at the newest covered day of a cell whose coverage has grown', () => {
      const later = horizonDaysLater(30);
      const cell = WeatherCellMother.withLegacyMeasurementSet(HORIZON);
      completeNext(cell, 'newDays', later);

      const next = cell.nextChunk('recapture', later, CHUNK_DAYS);

      expect(next).toEqual(chunk('recapture', day(-59), day(30)));
    });

    it('ignores the forward cursor of an earlier re-capture', () => {
      const next = WeatherCellMother.withLegacyRecaptureCursor(
        HORIZON,
        day(-100)
      ).nextChunk('recapture', HORIZON, CHUNK_DAYS);

      expect(next).toEqual(chunk('recapture', day(-89), L));
    });

    it('extends backwards from the oldest agronomic day with base measurements', () => {
      const next = WeatherCellMother.withCompleteFirstYear(HORIZON).nextChunk(
        'extension',
        HORIZON,
        CHUNK_DAYS
      );

      expect(next).toEqual(chunk('extension', day(-454), day(-365)));
    });

    it('clips the last extension chunk to the five-year start', () => {
      const extendedFrom = addCivilDays(HORIZON.fiveYearStart, 50);
      const next = WeatherCellMother.midExtension(
        HORIZON,
        extendedFrom
      ).nextChunk('extension', HORIZON, CHUNK_DAYS);

      expect(next).toEqual(
        chunk(
          'extension',
          HORIZON.fiveYearStart,
          addCivilDays(HORIZON.fiveYearStart, 49)
        )
      );
    });

    it.each([
      [
        'newDays',
        'an up-to-date cell',
        () => WeatherCellMother.withFiveYearHistory(HORIZON)
      ],
      [
        'firstYear',
        'a complete first year',
        () => WeatherCellMother.withCompleteFirstYear(HORIZON)
      ],
      [
        'recapture',
        'a current measurement set',
        () => WeatherCellMother.withCompleteFirstYear(HORIZON)
      ],
      [
        'extension',
        'five years of history',
        () => WeatherCellMother.withFiveYearHistory(HORIZON)
      ],
      [
        'extension',
        'a cell never backfilled',
        () => WeatherCellMother.registered()
      ]
    ] as const)('gives no %s chunk for %s', (work, _label, build) => {
      expect(build().nextChunk(work, HORIZON, CHUNK_DAYS)).toBeUndefined();
    });
  });

  describe('completing a chunk', () => {
    it('sets the whole agronomic coverage on the first chunk of a new cell', () => {
      const cell = WeatherCellMother.registered();

      completeNext(cell, 'firstYear');

      expect(cell.toPrimitives()).toEqual(
        expect.objectContaining({
          coveredFrom: day(-89),
          coveredTo: L,
          measurementSet: 3,
          lastBackfillAt: COMPLETED_AT
        })
      );
    });

    it('moves only the oldest agronomic day on a later first-year chunk', () => {
      const cell = WeatherCellMother.withPartialFirstYear(HORIZON, 90);

      completeNext(cell, 'firstYear');

      expect(cell.toPrimitives()).toEqual(
        expect.objectContaining({
          coveredFrom: day(-179),
          coveredTo: L,
          lastBackfillAt: COMPLETED_AT
        })
      );
    });

    it('moves the newest covered day on a new-days chunk', () => {
      const cell = WeatherCellMother.withFiveYearHistory(HORIZON);

      completeNext(cell, 'newDays', horizonDaysLater(3));

      expect(cell.toPrimitives().coveredTo).toBe(day(3));
      expect(cell.toPrimitives().lastBackfillAt).toEqual(COMPLETED_AT);
    });

    it('keeps the old measurement set while a re-capture is in progress', () => {
      const cell = WeatherCellMother.withLegacyMeasurementSet(HORIZON);

      completeNext(cell, 'recapture');

      expect(cell.toPrimitives().recapturedFrom).toBe(day(-89));
      expect(cell.toPrimitives()).not.toHaveProperty('measurementSet');
      expect(cell.toPrimitives().lastBackfillAt).toEqual(COMPLETED_AT);
    });

    it('stamps the current measurement set and forgets the cursor at the oldest stored day', () => {
      const cell = WeatherCellMother.midRecapture(
        HORIZON,
        day(-760),
        day(-800)
      );

      completeNext(cell, 'recapture');

      expect(cell.toPrimitives().measurementSet).toBe(WEATHER_MEASUREMENT_SET);
      expect(cell.toPrimitives()).not.toHaveProperty('recapturedFrom');
      expect(cell.needs('recapture', HORIZON)).toBe(false);
    });

    it('moves the oldest stored day on an extension chunk', () => {
      const cell = WeatherCellMother.withCompleteFirstYear(HORIZON);

      completeNext(cell, 'extension');

      expect(cell.toPrimitives().extendedFrom).toBe(day(-454));
      expect(cell.toPrimitives().coveredFrom).toBe(day(-364));
      expect(cell.toPrimitives().lastBackfillAt).toEqual(COMPLETED_AT);
    });
  });

  describe('five-year history', () => {
    it('walks a new cell through its first year and its extension to five years', () => {
      const cell = WeatherCellMother.registered();

      const walked = walkUntilDone(cell);

      expect(walked.filter(({ work }) => work === 'firstYear')).toHaveLength(5);
      expect(walked.filter(({ work }) => work === 'extension')).toHaveLength(
        17
      );
      expect(walked.at(4)).toEqual(chunk('firstYear', day(-364), day(-360)));
      expect(walked.at(-1)?.from).toBe(HORIZON.fiveYearStart);
      expect(cell.hasFiveYearHistory(HORIZON)).toBe(true);
    });

    it('walks a cell on a legacy measurement set to the current set and five years', () => {
      const cell = WeatherCellMother.withLegacyMeasurementSet(HORIZON);

      walkUntilDone(cell);

      expect(cell.toPrimitives().measurementSet).toBe(WEATHER_MEASUREMENT_SET);
      expect(cell.toPrimitives()).not.toHaveProperty('recapturedFrom');
      expect(cell.hasFiveYearHistory(HORIZON)).toBe(true);
    });

    it('re-captures the whole five-year window of a cell on the previous set, newest first, each chunk in its scope', () => {
      const cell = WeatherCellMother.withPreviousMeasurementSet(
        HORIZON,
        HORIZON.fiveYearStart
      );

      const walked = walkUntilDone(cell);

      expect(walked.every(({ work }) => work === 'recapture')).toBe(true);
      expect(walked[0]).toEqual(chunk('recapture', day(-89), L));
      expect(walked.at(-1)?.from).toBe(HORIZON.fiveYearStart);
      expect(
        walked.every(({ from, to, measurements }) =>
          measurements === 'agronomic' ? from >= day(-364) : to < day(-364)
        )
      ).toBe(true);
      expect(cell.toPrimitives().measurementSet).toBe(WEATHER_MEASUREMENT_SET);
    });

    it.each([
      ['never backfilled', () => WeatherCellMother.registered()],
      [
        'with part of its first year',
        () => WeatherCellMother.withPartialFirstYear(HORIZON, 200)
      ],
      [
        'with only its first year',
        () => WeatherCellMother.withCompleteFirstYear(HORIZON)
      ],
      [
        'half-way through its extension',
        () => WeatherCellMother.midExtension(HORIZON, day(-800))
      ]
    ])('is missing for a cell %s', (_label, build) => {
      expect(build().hasFiveYearHistory(HORIZON)).toBe(false);
    });

    it('is missing while newly finalized days are not stored yet', () => {
      const cell = WeatherCellMother.withFiveYearHistory(HORIZON);

      expect(cell.hasFiveYearHistory(HORIZON)).toBe(true);
      expect(cell.hasFiveYearHistory(horizonDaysLater(1))).toBe(false);
    });
  });

  describe('a cell stored before this feature', () => {
    const horizonOfItsLastBackfill = ArchiveHorizon.at(
      new Date('2026-11-21T06:00:00.000Z')
    );

    it('needs only the five-year extension', () => {
      const cell = WeatherCellMother.storedBeforeThisFeature();

      expect(cell.pendingWork(horizonOfItsLastBackfill)).toEqual(['extension']);
    });

    it('also needs the days finalized since its last backfill', () => {
      const cell = WeatherCellMother.storedBeforeThisFeature();

      expect(cell.pendingWork(HORIZON)).toEqual(['newDays', 'extension']);
    });
  });
});
