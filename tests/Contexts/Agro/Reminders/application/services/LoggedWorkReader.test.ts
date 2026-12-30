import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceProps } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstanceProps.js';
import {
  type LoggedWork,
  LoggedWorkReader
} from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const WORK_DAY = '2026-05-10';
const RECORDED_AT = CultivationLogEntryMother.RECORDED_AT;

const idsOf = (items: readonly { id: string }[]): string[] =>
  items.map(({ id }) => id).sort((a, b) => a.localeCompare(b));

describe('LoggedWorkReader', () => {
  const userId = randomUserId();
  const bedId = randomBedId();
  const otherBedId = randomBedId();

  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let reminderRepository: ReminderRepositoryMock;
  let reader: LoggedWorkReader;

  beforeEach(() => {
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    reminderRepository = new ReminderRepositoryMock();
    reader = new LoggedWorkReader({
      plantInstanceRepository,
      reminderRepository
    });
  });

  const stored = (reminder: Reminder): Reminder => {
    reminderRepository.addToStorage(reminder);
    return reminder;
  };

  const grown = (crop: PlantInstance): PlantInstance => {
    plantInstanceRepository.addToStorage(crop);
    return crop;
  };

  const cropHere = (overrides: Partial<PlantInstanceProps> = {}) =>
    grown(PlantInstanceMother.create({ userId, bedId, ...overrides }));

  const forBed = (overrides: ReminderOverrides = {}): Reminder =>
    stored(ReminderMother.forBed(bedId, { userId, ...overrides }));

  const forCrops = (
    crops: readonly PlantInstance[],
    overrides: ReminderOverrides = {}
  ): Reminder =>
    stored(
      ReminderMother.forCrops(
        bedId,
        crops.map(({ id }) => id),
        { userId, ...overrides }
      )
    );

  const readBedWatering = (): Promise<LoggedWork> =>
    reader.read(
      CultivationLogEntryMother.forBed({ userId, bedId, date: WORK_DAY }),
      userId
    );

  const readCropWatering = (crop: PlantInstance): Promise<LoggedWork> =>
    reader.read(
      CultivationLogEntryMother.of(
        { type: 'watering', scope: 'instance' },
        {
          userId,
          bedId: crop.bedId,
          plantInstanceId: crop.id,
          date: WORK_DAY
        }
      ),
      userId
    );

  describe('for work on a bed', () => {
    it('loads each crop that was ever in the bed once', async () => {
      const backAgain = grown(
        PlantInstanceMother.withTransplants(
          [bedId, otherBedId, bedId],
          ['2026-04-01', '2026-04-20'],
          { userId }
        )
      );
      const here = cropHere();
      const left = grown(
        PlantInstanceMother.withTransplants(
          [bedId, otherBedId],
          ['2026-06-01'],
          { userId }
        )
      );
      const ended = Object.values(CropEndReason).map((reason) =>
        grown(
          PlantInstanceMother.removedWith(reason, undefined, { userId, bedId })
        )
      );
      grown(PlantInstanceMother.create({ userId, bedId: otherBedId }));
      grown(PlantInstanceMother.create({ bedId }));

      const { crops } = await readBedWatering();

      expect(idsOf(crops)).toEqual(idsOf([backAgain, here, left, ...ended]));
    });

    it('covers the reminders of the bed and of the crops that were there that day', async () => {
      const here = cropHere();
      const leftLater = grown(
        PlantInstanceMother.withTransplants(
          [bedId, otherBedId],
          ['2026-05-11'],
          { userId }
        )
      );
      const arrivedLater = grown(
        PlantInstanceMother.withTransplants(
          [otherBedId, bedId],
          ['2026-05-11'],
          { userId }
        )
      );
      const covered = [forBed(), forCrops([here]), forCrops([here, leftLater])];
      const halfCovered = forCrops([here, arrivedLater]);
      forCrops([arrivedLater]);

      const work = await readBedWatering();

      expect(idsOf(work.covered)).toEqual(idsOf(covered));
      expect(idsOf(work.pending)).toEqual(idsOf([...covered, halfCovered]));
    });

    it('looks for crop reminders only among the crops that were there that day', async () => {
      const here = cropHere();
      grown(
        PlantInstanceMother.withTransplants(
          [bedId, otherBedId],
          ['2026-05-09'],
          { userId }
        )
      );

      await readBedWatering();

      reminderRepository.assertFindPendingForCropsHasBeenCalledWith(userId, [
        here.id
      ]);
    });

    it.each([
      ['of another type', { type: 'pruning' }],
      [
        'planned at the instant the work was recorded',
        { createdAt: RECORDED_AT }
      ],
      [
        'planned after the work was recorded',
        { createdAt: new Date(RECORDED_AT.getTime() + 1) }
      ]
    ] as const)(
      'gives a reminder %s as pending but not as covered',
      async (_case, overrides) => {
        const reminder = forBed(overrides);

        const work = await readBedWatering();

        expect(work.covered).toEqual([]);
        expect(idsOf(work.pending)).toEqual([reminder.id]);
      }
    );

    it('leaves out the reminders of another gardener and the resolved ones', async () => {
      forBed({ userId: randomUserId() });
      forBed({
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT
      });

      expect((await readBedWatering()).pending).toEqual([]);
    });
  });

  describe('for a recovery', () => {
    const { ANOMALY_SLUG } = CultivationLogEntryMother;
    const treatment = (overrides: ReminderOverrides = {}): Reminder =>
      forBed({ type: 'treatment', anomalySlug: ANOMALY_SLUG, ...overrides });

    it('covers every treatment of the bed against its anomaly, whatever its day', async () => {
      const covered = [
        treatment({ scheduledDate: '2026-01-01' }),
        treatment({ scheduledDate: '2027-12-31' })
      ];
      treatment({ anomalySlug: 'powdery-mildew' });
      forBed({ type: 'treatment' });
      forBed();
      treatment({ createdAt: RECORDED_AT });

      const work = await reader.read(
        CultivationLogEntryMother.of(
          { type: 'recovery', scope: 'bed' },
          { userId, bedId, date: WORK_DAY }
        ),
        userId
      );

      expect(idsOf(work.covered)).toEqual(idsOf(covered));
    });
  });

  describe('for work on a crop', () => {
    it('reads the reminders that hold it and those of its bed, and covers the ones of it alone', async () => {
      const crop = cropHere();
      const neighbour = cropHere();
      const alone = forCrops([crop]);
      const together = forCrops([crop, neighbour]);
      forCrops([neighbour]);
      const ofTheBed = forBed();

      const work = await readCropWatering(crop);

      expect(idsOf(work.crops)).toEqual(idsOf([crop, neighbour]));
      expect(idsOf(work.covered)).toEqual([alone.id]);
      expect(idsOf(work.pending)).toEqual(idsOf([alone, together, ofTheBed]));
    });

    it('covers the reminder of its bed when nothing else grows there', async () => {
      const crop = cropHere();
      cropHere({ growthStatus: CropGrowthStatus.DEAD });
      const ofTheBed = forBed();

      expect(idsOf((await readCropWatering(crop)).covered)).toEqual([
        ofTheBed.id
      ]);
    });

    it('covers nothing when the crop is missing or belongs to another gardener', async () => {
      const missing = PlantInstanceMother.create({ userId, bedId });
      const foreign = grown(PlantInstanceMother.create({ bedId }));
      forCrops([missing]);
      forCrops([foreign]);

      for (const crop of [missing, foreign]) {
        const work = await readCropWatering(crop);

        expect(work.crops).toEqual([]);
        expect(work.covered).toEqual([]);
      }
    });
  });

  describe('for work on a set of crops', () => {
    const readSet = (
      crops: readonly PlantInstance[],
      overrides: EntryOverrides = {}
    ): Promise<LoggedWork> =>
      reader.read(
        CultivationLogEntryMother.forCrops({
          userId,
          bedId,
          date: WORK_DAY,
          plantInstanceIds: crops.map(({ id }) => id),
          ...overrides
        }),
        userId
      );

    it('reads once each reminder that holds any of its crops, and those of the bed', async () => {
      const [first, second, third] = [cropHere(), cropHere(), cropHere()];
      const covered = [forCrops([first, second]), forCrops([second])];
      const pending = [forCrops([second, third]), forBed()];
      forCrops([third]);
      stored(ReminderMother.forBed(otherBedId, { userId }));

      const work = await readSet([first, second]);

      expect(idsOf(work.covered)).toEqual(idsOf(covered));
      expect(idsOf(work.pending)).toEqual(idsOf([...covered, ...pending]));
    });

    it('covers the reminder of the bed when it names every crop there', async () => {
      const crops = [cropHere(), cropHere()];
      const ofTheBed = forBed();

      expect(idsOf((await readSet(crops)).covered)).toEqual([ofTheBed.id]);
      expect((await readSet(crops.slice(1))).covered).toEqual([]);
    });

    it('reads the crops of the bed only when the bed has a pending reminder', async () => {
      const [named, neighbour] = [cropHere(), cropHere()];
      const inTheBed = jest.spyOn(
        plantInstanceRepository,
        'findActiveByBedIds'
      );

      expect(idsOf((await readSet([named])).crops)).toEqual([named.id]);
      expect(inTheBed).not.toHaveBeenCalled();

      forBed();
      expect(idsOf((await readSet([named])).crops)).toEqual(
        idsOf([named, neighbour])
      );
      expect(inTheBed).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        'transplant',
        (crop: PlantInstance) =>
          CultivationLogEntryMother.of(
            { type: 'transplant', scope: 'instance' },
            { userId, bedId, plantInstanceId: crop.id, date: WORK_DAY }
          )
      ],
      [
        'prickingOut',
        (crop: PlantInstance) =>
          CultivationLogEntryMother.of(
            { type: 'prickingOut', scope: 'crops' },
            { userId, bedId, plantInstanceIds: [crop.id], date: WORK_DAY }
          )
      ]
    ] as const)(
      'does not read the reminders of the bed for a %s',
      async (type, entryFor) => {
        const crop = cropHere();
        forBed({ type });
        const ofTheCrop = forCrops([crop], { type });

        const work = await reader.read(entryFor(crop), userId);

        expect(idsOf(work.pending)).toEqual([ofTheCrop.id]);
        expect(idsOf(work.crops)).toEqual([crop.id]);
      }
    );

    it.each(['a set', 'a bed'] as const)(
      'reads in one query the other crops that the reminders hold, for %s',
      async (target) => {
        const named = cropHere();
        const dead = [1, 2].map(() =>
          grown(
            PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD, {
              userId,
              bedId: otherBedId
            })
          )
        );
        const reminders = dead.map((crop) => forCrops([named, crop]));
        const reads = jest.spyOn(plantInstanceRepository, 'findOwnedByIds');

        const work = await (target === 'a set'
          ? readSet([named])
          : readBedWatering());

        expect(idsOf(work.crops)).toEqual(idsOf([named, ...dead]));
        expect(idsOf(work.covered)).toEqual(idsOf(reminders));
        expect(
          reads.mock.calls.filter(([ids]) => !ids.includes(named.id))
        ).toHaveLength(1);
      }
    );

    it('covers nothing when its crops are missing or belong to another gardener', async () => {
      const missing = PlantInstanceMother.create({ userId, bedId });
      const foreign = grown(PlantInstanceMother.create({ bedId }));
      forCrops([missing, foreign]);
      forBed();

      const work = await readSet([missing, foreign]);

      expect(work).toMatchObject({ crops: [], pending: [], covered: [] });
    });
  });
});
