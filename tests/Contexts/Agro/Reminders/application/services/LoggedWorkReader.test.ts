import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceProps } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstanceProps.js';
import {
  type LoggedWork,
  LoggedWorkReader
} from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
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
    it('loads that crop and covers the reminders of it alone', async () => {
      const crop = cropHere();
      const neighbour = cropHere();
      const alone = forCrops([crop]);
      const together = forCrops([crop, neighbour]);
      forCrops([neighbour]);
      forBed();

      const work = await readCropWatering(crop);

      expect(idsOf(work.crops)).toEqual([crop.id]);
      expect(idsOf(work.covered)).toEqual([alone.id]);
      expect(idsOf(work.pending)).toEqual(idsOf([alone, together]));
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
});
