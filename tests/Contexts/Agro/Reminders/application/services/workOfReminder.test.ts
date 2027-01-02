import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { LoggedCrop } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/LoggedCrop.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { workOfReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/services/workOfReminder.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { LoggedCropMother } from '../../../CultivationLogs/domain/mothers/LoggedCropMother.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const MONDAY = '2026-12-07';
const TUESDAY = '2026-12-08';
const TOMATO = randomPlantId();
const BASIL = randomPlantId();

describe('workOfReminder', () => {
  const bedId = randomBedId();

  const cropsOf = (
    count: number,
    plantId = TOMATO,
    home: BedId = bedId
  ): PlantInstance[] =>
    Array.from({ length: count }, () =>
      PlantInstanceMother.create({ bedId: home, plantId })
    );

  const reminderOf = (
    crops: readonly LoggedCrop[],
    overrides: ReminderOverrides = {}
  ): Reminder =>
    ReminderMother.forCrops(
      bedId,
      crops.map(({ id }) => id),
      overrides
    );

  const errorKeysOf = (run: () => unknown): string[] =>
    Object.keys(invalidArgumentErrorsOf(run));

  describe('the target', () => {
    it('is the whole bed for a reminder of a bed', () => {
      expect(
        workOfReminder(
          ReminderMother.forBed(bedId),
          { type: 'watering', date: MONDAY, details: { amountLiters: 20 } },
          []
        )
      ).toEqual([
        {
          scope: 'bed',
          bedId,
          type: 'watering',
          date: MONDAY,
          details: { amountLiters: 20 }
        }
      ]);
    });

    it('is the same crops in one work for a set, also those dead in the bed', () => {
      const crops = [
        ...cropsOf(13),
        PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD, { bedId })
      ];

      expect(
        workOfReminder(
          reminderOf(crops),
          { type: 'watering', date: MONDAY },
          crops
        )
      ).toEqual([
        {
          scope: 'crops',
          bedId,
          plantInstanceIds: crops.map(({ id }) => id),
          type: 'watering',
          date: MONDAY
        }
      ]);
    });

    it('is the crop itself for a reminder of one crop', () => {
      const [crop] = cropsOf(1);

      expect(
        workOfReminder(reminderOf([crop!]), { type: 'pruning', date: MONDAY }, [
          crop!
        ])
      ).toEqual([
        {
          scope: 'instance',
          plantInstanceId: crop!.id,
          type: 'pruning',
          date: MONDAY
        }
      ]);
    });
  });

  describe('a harvest', () => {
    const harvestOfBed = ReminderMother.forBed(bedId, { type: 'harvest' });

    it('of a bed gives one work per species with its own weight', () => {
      expect(
        workOfReminder(
          harvestOfBed,
          {
            type: 'harvest',
            date: MONDAY,
            harvests: [
              { plantId: TOMATO, yieldGrams: 2000 },
              { plantId: BASIL }
            ]
          },
          []
        )
      ).toStrictEqual([
        {
          scope: 'bed',
          bedId,
          plantId: TOMATO,
          type: 'harvest',
          date: MONDAY,
          details: { yieldGrams: 2000 }
        },
        {
          scope: 'bed',
          bedId,
          plantId: BASIL,
          type: 'harvest',
          date: MONDAY
        }
      ]);
    });

    it('of a mixed set names only the crops of the species marked', () => {
      const tomatoes = cropsOf(3);
      const crops = [...cropsOf(2, BASIL), ...tomatoes];

      expect(
        workOfReminder(
          reminderOf(crops, { type: 'harvest' }),
          { type: 'harvest', date: MONDAY, harvests: [{ plantId: TOMATO }] },
          crops
        )
      ).toStrictEqual([
        {
          scope: 'crops',
          bedId,
          plantInstanceIds: tomatoes.map(({ id }) => id),
          type: 'harvest',
          date: MONDAY
        }
      ]);
    });

    it('of a species with one crop in the set names that crop', () => {
      const [tomato] = cropsOf(1);
      const crops = [...cropsOf(2, BASIL), tomato!];

      expect(
        workOfReminder(
          reminderOf(crops, { type: 'harvest' }),
          { type: 'harvest', date: MONDAY, harvests: [{ plantId: TOMATO }] },
          crops
        )
      ).toStrictEqual([
        {
          scope: 'instance',
          plantInstanceId: tomato!.id,
          type: 'harvest',
          date: MONDAY
        }
      ]);
    });

    it('accepts species that were in different beds on that day', () => {
      const otherBed = randomBedId();
      const crops = [...cropsOf(2), ...cropsOf(2, BASIL, otherBed)];

      const works = workOfReminder(
        reminderOf(crops, { type: 'harvest' }),
        {
          type: 'harvest',
          date: MONDAY,
          harvests: [{ plantId: BASIL }, { plantId: TOMATO }]
        },
        crops
      );

      expect(works.map((work) => work.bedId)).toEqual([otherBed, bedId]);
    });

    it('refuses a species that the set does not hold', () => {
      const crops = cropsOf(2);

      expect(
        errorKeysOf(() =>
          workOfReminder(
            reminderOf(crops, { type: 'harvest' }),
            { type: 'harvest', date: MONDAY, harvests: [{ plantId: BASIL }] },
            crops
          )
        )
      ).toEqual(['harvests.0.plantId']);
    });

    it('refuses a repeated species', () => {
      expect(
        errorKeysOf(() =>
          workOfReminder(
            harvestOfBed,
            {
              type: 'harvest',
              date: MONDAY,
              harvests: [{ plantId: TOMATO }, { plantId: TOMATO }]
            },
            []
          )
        )
      ).toEqual(['harvests.1.plantId']);
    });

    it('refuses to name no species', () => {
      expect(
        errorKeysOf(() =>
          workOfReminder(
            harvestOfBed,
            { type: 'harvest', date: MONDAY, harvests: [] },
            []
          )
        )
      ).toEqual(['harvests']);
    });
  });

  describe('the bed of the crops', () => {
    it('is the one where they were on that day', () => {
      const oldBed = randomBedId();
      const crops = [1, 2].map(() =>
        PlantInstanceMother.withTransplants([oldBed, bedId], [TUESDAY])
      );

      const [work] = workOfReminder(
        reminderOf(crops),
        { type: 'watering', date: MONDAY },
        crops
      );

      expect(work).toMatchObject({ scope: 'crops', bedId: oldBed });
    });

    it.each([
      [
        'they were in two beds',
        () => [...cropsOf(1), ...cropsOf(1, TOMATO, randomBedId())]
      ],
      ['one was in none', () => [...cropsOf(1), LoggedCropMother.inNoBed()]],
      ['the only one was in none', () => [LoggedCropMother.inNoBed()]]
    ])('refuses the day when %s', (_label, build) => {
      const crops = build();

      expect(
        errorKeysOf(() =>
          workOfReminder(
            reminderOf(crops),
            { type: 'watering', date: MONDAY },
            crops
          )
        )
      ).toEqual(['date']);
    });
  });

  describe('the anomaly of a treatment', () => {
    const againstAphid = ReminderMother.systemAnomalyRisk(
      'weatherRisk',
      'aphid'
    );
    const details = { target: 'pest', product: { name: 'Soap' } };

    it.each([
      ['left out', {}],
      ['the same', { anomalySlug: 'aphid' }]
    ])('is that of the reminder when it is %s', (_label, sent) => {
      const [work] = workOfReminder(
        againstAphid,
        { type: 'treatment', date: MONDAY, details: { ...details, ...sent } },
        []
      );

      expect(work?.details).toEqual({ ...details, anomalySlug: 'aphid' });
    });

    it('is refused when it is a different one', () => {
      expect(
        errorKeysOf(() =>
          workOfReminder(
            againstAphid,
            {
              type: 'treatment',
              date: MONDAY,
              details: { ...details, anomalySlug: 'downy-mildew' }
            },
            []
          )
        )
      ).toEqual(['details.anomalySlug']);
    });

    it('is the one sent when the reminder names none', () => {
      const [work] = workOfReminder(
        ReminderMother.forBed(bedId, { type: 'treatment' }),
        {
          type: 'treatment',
          date: MONDAY,
          details: { ...details, anomalySlug: 'downy-mildew' }
        },
        []
      );

      expect(work?.details).toMatchObject({ anomalySlug: 'downy-mildew' });
    });
  });

  it('puts the notes of the request in every work, never those of the reminder', () => {
    const reminder = ReminderMother.forBed(bedId, {
      type: 'harvest',
      notes: 'Bring the basket'
    });
    const harvests = [{ plantId: TOMATO }, { plantId: BASIL }];

    const withNotes = workOfReminder(
      reminder,
      { type: 'harvest', date: MONDAY, harvests, notes: 'Very ripe' },
      []
    );
    const withoutNotes = workOfReminder(
      reminder,
      { type: 'harvest', date: MONDAY, harvests },
      []
    );

    expect(withNotes.map(({ notes }) => notes)).toEqual([
      'Very ripe',
      'Very ripe'
    ]);
    expect(withoutNotes.map(({ notes }) => notes)).toEqual([
      undefined,
      undefined
    ]);
  });
});
