import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type {
  LoggedAction,
  WorkedCrop,
  WorkPlace
} from '../../../../../../src/Contexts/Agro/Reminders/domain/LoggedAction.js';
import { WorkCoverage } from '../../../../../../src/Contexts/Agro/Reminders/domain/services/WorkCoverage.js';
import type { ReminderTarget } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderMother } from '../mothers/ReminderMother.js';

const WORK_DAY = '2026-05-10';
const DAY = CalendarDate.parse(WORK_DAY, 'date');

const bedId = randomBedId();
const otherBedId = randomBedId();
const tomatoes = randomPlantId();
const basil = randomPlantId();

const tomato = (): PlantInstance =>
  PlantInstanceMother.create({ bedId, plantId: tomatoes });
const basilPlant = (): PlantInstance =>
  PlantInstanceMother.create({ bedId, plantId: basil });

const bedWork = (overrides: EntryOverrides = {}): LoggedAction =>
  CultivationLogEntryMother.of(
    { type: 'pruning', scope: 'bed' },
    { bedId, date: WORK_DAY, ...overrides },
    'minimum'
  );

const workOnSpecies = (plantId: string): LoggedAction => bedWork({ plantId });

const cropWork = (crop: WorkedCrop): LoggedAction =>
  CultivationLogEntryMother.forCrop({
    bedId: crop.bedId,
    plantInstanceId: crop.id,
    date: WORK_DAY
  });

const wholeBed = (id = bedId): ReminderTarget =>
  ReminderMother.forBed(id).target;

const setOf = (crops: readonly WorkedCrop[], plannedIn = bedId) =>
  ReminderMother.forCrops(
    plannedIn,
    crops.map(({ id }) => id)
  ).target;

describe('WorkCoverage', () => {
  describe('work on a whole bed', () => {
    it('covers the reminder of that bed and of no other bed', () => {
      const coverage = new WorkCoverage([tomato(), basilPlant()]);

      expect(coverage.covers(bedWork(), wholeBed())).toBe(true);
      expect(coverage.covers(bedWork(), wholeBed(otherBedId))).toBe(false);
    });

    it('covers a set whose crops were all in the bed that day, wherever it was planned', () => {
      const crops = [tomato(), basilPlant()];

      expect(
        new WorkCoverage(crops).covers(bedWork(), setOf(crops, otherBedId))
      ).toBe(true);
    });

    it('does not cover a set with a crop that was in another bed or is not known', () => {
      const here = tomato();
      const elsewhere = PlantInstanceMother.create({ bedId: otherBedId });
      const coverage = new WorkCoverage([here, elsewhere]);

      expect(coverage.covers(bedWork(), setOf([here, elsewhere]))).toBe(false);
      expect(coverage.covers(bedWork(), setOf([here, tomato()]))).toBe(false);
    });

    it.each([
      ['before', '2026-05-09', false],
      ['on', WORK_DAY, false],
      ['after', '2026-05-11', true]
    ])(
      'looks at where a crop was that day when it moved away %s it',
      (_when, movedOn, covered) => {
        const moved = PlantInstanceMother.withTransplants(
          [bedId, otherBedId],
          [movedOn]
        );

        expect(
          new WorkCoverage([moved]).covers(bedWork(), setOf([moved]))
        ).toBe(covered);
      }
    );

    it('covers on the day of a move the crop that arrived that day', () => {
      const arrived = PlantInstanceMother.withTransplants(
        [otherBedId, bedId],
        [WORK_DAY]
      );

      expect(
        new WorkCoverage([arrived]).covers(bedWork(), setOf([arrived]))
      ).toBe(true);
    });
  });

  describe('work on one species of a bed', () => {
    it('covers the bed when no other species grew there that day', () => {
      const coverage = new WorkCoverage([tomato(), tomato()]);

      expect(coverage.covers(workOnSpecies(tomatoes), wholeBed())).toBe(true);
      expect(
        coverage.covers(workOnSpecies(tomatoes), wholeBed(otherBedId))
      ).toBe(false);
    });

    it('does not cover a mixed bed', () => {
      const coverage = new WorkCoverage([tomato(), basilPlant()]);

      expect(coverage.covers(workOnSpecies(tomatoes), wholeBed())).toBe(false);
    });

    it('covers the bed when the crops of the other species are already harvested', () => {
      const harvested = PlantInstanceMother.withGrowthStatus(
        CropGrowthStatus.HARVESTED,
        { bedId, plantId: basil }
      );

      expect(
        new WorkCoverage([tomato(), harvested]).covers(
          workOnSpecies(tomatoes),
          wholeBed()
        )
      ).toBe(true);
    });

    it('does not cover the bed when another species left it after that day', () => {
      const movedLater = PlantInstanceMother.withTransplants(
        [bedId, otherBedId],
        ['2026-05-11'],
        { plantId: basil }
      );

      expect(
        new WorkCoverage([tomato(), movedLater]).covers(
          workOnSpecies(tomatoes),
          wholeBed()
        )
      ).toBe(false);
    });

    it('covers a set only when all its crops are of that species', () => {
      const first = tomato();
      const second = tomato();
      const other = basilPlant();
      const coverage = new WorkCoverage([first, second, other]);

      expect(
        coverage.covers(workOnSpecies(tomatoes), setOf([first, second]))
      ).toBe(true);
      expect(
        coverage.covers(workOnSpecies(tomatoes), setOf([first, other]))
      ).toBe(false);
    });
  });

  describe('work on one crop', () => {
    it('covers the reminder of that crop alone, planned in any bed', () => {
      const crop = tomato();
      const coverage = new WorkCoverage([crop]);

      expect(coverage.covers(cropWork(crop), setOf([crop]))).toBe(true);
      expect(coverage.covers(cropWork(crop), setOf([crop], otherBedId))).toBe(
        true
      );
    });

    it('covers neither another crop, a set that holds more crops nor the bed', () => {
      const crop = tomato();
      const others = [tomato(), tomato()];
      const coverage = new WorkCoverage([crop, ...others]);

      expect(coverage.covers(cropWork(crop), setOf([tomato()]))).toBe(false);
      expect(coverage.covers(cropWork(crop), setOf([crop, ...others]))).toBe(
        false
      );
      expect(coverage.covers(cropWork(crop), wholeBed())).toBe(false);
    });
  });

  describe('the places whose work covers a target', () => {
    const actionAt = (place: WorkPlace): LoggedAction => {
      switch (place.scope) {
        case 'bed':
          return bedWork({
            bedId: place.bedId,
            ...(place.plantId !== undefined && { plantId: place.plantId })
          });
        case 'anySpeciesOfBed':
          return bedWork({ bedId: place.bedId, plantId: randomPlantId() });
        case 'instance':
          return CultivationLogEntryMother.forCrop({
            plantInstanceId: place.plantInstanceId,
            date: WORK_DAY
          });
      }
    };

    const first = tomato();
    const second = tomato();
    const other = basilPlant();
    const away = PlantInstanceMother.create({
      bedId: otherBedId,
      plantId: tomatoes
    });
    const harvested = PlantInstanceMother.withGrowthStatus(
      CropGrowthStatus.HARVESTED,
      { bedId, plantId: basil }
    );
    const unknown = randomPlantInstanceId();

    it.each([
      [
        'a bed with one species: the bed, and the bed with that species',
        [first, second],
        wholeBed(),
        [
          { scope: 'bed', bedId },
          { scope: 'bed', bedId, plantId: tomatoes }
        ]
      ],
      [
        'a mixed bed: the bed only',
        [first, other],
        wholeBed(),
        [{ scope: 'bed', bedId }]
      ],
      [
        'a bed without crops: the bed, and the bed with any species',
        [],
        wholeBed(),
        [
          { scope: 'bed', bedId },
          { scope: 'anySpeciesOfBed', bedId }
        ]
      ],
      [
        'a bed whose crops are all harvested: the bed, and the bed with any species',
        [harvested],
        wholeBed(),
        [
          { scope: 'bed', bedId },
          { scope: 'anySpeciesOfBed', bedId }
        ]
      ],
      [
        'a growing crop and a harvested one of another species: their bed only',
        [first, harvested],
        setOf([first, harvested]),
        [{ scope: 'bed', bedId }]
      ],
      [
        'several crops of one species: their bed, and their bed with that species',
        [first, second, other],
        setOf([first, second]),
        [
          { scope: 'bed', bedId },
          { scope: 'bed', bedId, plantId: tomatoes }
        ]
      ],
      [
        'crops of several species: their bed only',
        [first, other],
        setOf([first, other]),
        [{ scope: 'bed', bedId }]
      ],
      [
        'one crop: its bed, its bed with its species, and the crop',
        [first, other],
        setOf([first]),
        [
          { scope: 'bed', bedId },
          { scope: 'bed', bedId, plantId: tomatoes },
          { scope: 'instance', plantInstanceId: first.id }
        ]
      ],
      ['crops in several beds: none', [first, away], setOf([first, away]), []],
      [
        'a crop that is not known: the crop only',
        [],
        ReminderMother.forCrop(bedId, unknown).target,
        [{ scope: 'instance', plantInstanceId: unknown }]
      ]
    ])('for %s', (_label, crops, target, expected) => {
      const coverage = new WorkCoverage(crops);

      const places = coverage.placesCovering(target, DAY);

      expect(places).toEqual(expected);
      expect(
        places.every((place) => coverage.covers(actionAt(place), target))
      ).toBe(true);
    });
  });
});
