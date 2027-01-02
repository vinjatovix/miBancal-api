import { v7 as uuidv7 } from 'uuid';
import type { Mocked } from 'vitest';

import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { UpdateRemindersOnWorkLoggedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/UpdateRemindersOnWorkLoggedConsumer.js';
import { LoggedWorkLedger } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import { LoggedWorkSettlement } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import { NextWateringPlanner } from '../../../../../../src/Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { ProcessedEventsRepositoryFake } from '../../../../shared/__mocks__/ProcessedEventsRepositoryFake.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { CultivationLogEntryRepositoryMock } from '../../../CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import {
  CultivationLogEntryMother,
  type EntryKind,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { PlantKnowledgeBuilder } from '../../../Plants/domain/mothers/PlantKnowledgeBuilder.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const CONSUMER_NAME = 'work-logged-reminder-update';
const {
  DEFAULT_DAY: TODAY,
  RECORDED_AT,
  ANOMALY_SLUG
} = CultivationLogEntryMother;
const IN_THREE_DAYS = '2026-12-13';
const IN_FIVE_DAYS = '2026-12-15';
const NOW = new Date('2026-12-10T18:20:05.000Z');
const OTHER_ANOMALY = 'powdery-mildew';

describe('UpdateRemindersOnWorkLoggedConsumer', () => {
  const ownerId = randomUserId();
  const bedId = randomBedId();

  let processedEventsRepository: ProcessedEventsRepositoryFake;
  let cultivationLogEntryRepository: CultivationLogEntryRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let reminderRepository: ReminderRepositoryMock;
  let bedRepository: BedRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let logger: Mocked<AppLogger>;
  let consumer: UpdateRemindersOnWorkLoggedConsumer;

  beforeEach(() => {
    processedEventsRepository = new ProcessedEventsRepositoryFake();
    cultivationLogEntryRepository = new CultivationLogEntryRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    reminderRepository = new ReminderRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn()
    };
    bedRepository = new BedRepositoryMock();
    plantRepository = new PlantRepositoryMock();
    const loggedWorkLedger = new LoggedWorkLedger({
      processedEventsRepository,
      clock: () => NOW
    });
    consumer = new UpdateRemindersOnWorkLoggedConsumer({
      processedEventsRepository,
      cultivationLogEntryRepository,
      reminderRepository,
      loggedWorkReader: new LoggedWorkReader({
        plantInstanceRepository,
        reminderRepository
      }),
      loggedWorkLedger,
      loggedWorkSettlement: new LoggedWorkSettlement({
        loggedWorkLedger,
        nextWateringPlanner: new NextWateringPlanner({
          bedRepository,
          plantRepository,
          reminderRepository,
          loggedWorkLedger,
          clock: () => NOW
        })
      }),
      unitOfWork,
      logger,
      clock: () => NOW
    });
  });

  const logged = (
    kind: EntryKind,
    overrides: EntryOverrides = {}
  ): CultivationLogEntry => {
    const entry = CultivationLogEntryMother.of(
      kind,
      { userId: ownerId, bedId, ...overrides },
      'minimum'
    );
    cultivationLogEntryRepository.addToStorage(entry);

    return entry;
  };

  const loggedOnBed = (
    type: EntryKind['type'],
    overrides: EntryOverrides = {}
  ): CultivationLogEntry => logged({ type, scope: 'bed' }, overrides);

  const treatmentAgainst = (
    anomalySlug: string,
    overrides: EntryOverrides = {}
  ): CultivationLogEntry =>
    loggedOnBed('treatment', {
      details: {
        ...CultivationLogEntryMother.detailsOf('treatment'),
        anomalySlug
      },
      ...overrides
    });

  const announced = (
    entry: CultivationLogEntry,
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope => ({
    eventId: uuidv7(),
    eventName: 'cultivation-log-entry.recorded',
    aggregateId: entry.id,
    occurredAt: entry.recordedAt.toISOString(),
    payload: { ownerId: entry.userId, ...payload }
  });

  const stored = (reminder: Reminder): Reminder => {
    reminderRepository.addToStorage(reminder);
    return reminder;
  };

  const forBed = (overrides: ReminderOverrides = {}): Reminder =>
    stored(
      ReminderMother.forBed(bedId, {
        userId: ownerId,
        scheduledDate: TODAY,
        ...overrides
      })
    );

  const grownCrop = (): PlantInstance => {
    const crop = PlantInstanceMother.create({ userId: ownerId, bedId });
    plantInstanceRepository.addToStorage(crop);

    return crop;
  };

  const statusOf = ({ id }: Reminder): string | undefined =>
    reminderRepository.getStored(id)?.status;

  const expectUnchanged = (reminder: Reminder): void => {
    expect(reminderRepository.getStored(reminder.id)?.toPrimitives()).toEqual(
      reminder.toPrimitives()
    );
  };

  const expectClosedBy = (
    { id, recordedAt }: CultivationLogEntry,
    reminders: readonly Reminder[]
  ): void => {
    expect(
      reminders.map(
        (reminder) =>
          reminderRepository.getStored(reminder.id)?.toPrimitives()
            .resolvedByEntry
      )
    ).toEqual(reminders.map(() => ({ id, recordedAt })));
  };

  it('declares a stable name and handles only recorded entries of the log', () => {
    expect(consumer.name).toBe(CONSUMER_NAME);
    expect([...consumer.eventNames]).toEqual([
      'cultivation-log-entry.recorded'
    ]);
  });

  describe('completing reminders', () => {
    it.each(
      CultivationLogEntryMother.REPORTABLE_KINDS.filter(
        ({ type }) => type !== 'recovery'
      )
    )(
      'completes a due reminder when its $type is logged with scope $scope',
      async ({ type, scope }) => {
        if (type === 'recovery') throw new TypeError('Not a kind of work');
        const crop = grownCrop();
        const reminder =
          scope === 'bed'
            ? forBed({ type })
            : stored(
                ReminderMother.forCrop(bedId, crop.id, {
                  userId: ownerId,
                  type,
                  scheduledDate: TODAY
                })
              );
        const before = reminder.toPrimitives();
        const entry = logged(
          { type, scope },
          {
            ...(scope === 'instance' && { plantInstanceId: crop.id }),
            ...(scope === 'crops' && { plantInstanceIds: [crop.id] }),
            ...(type === 'harvest' &&
              scope === 'bed' && { plantId: crop.plantId })
          }
        );

        await consumer.handle(announced(entry));

        expect(
          reminderRepository.getStored(reminder.id)?.toPrimitives()
        ).toEqual({
          ...before,
          status: 'completed',
          resolutionCode: 'actionLogged',
          resolvedAt: NOW,
          resolvedByEntry: { id: entry.id, recordedAt: entry.recordedAt },
          version: before.version + 1,
          metadata: { ...before.metadata, updatedBy: 'system', updatedAt: NOW }
        });
      }
    );

    it.each(['weeding', 'mulching', 'staking', 'soilPreparation'] as const)(
      'plans no next reminder after a %s',
      async (type) => {
        const due = forBed({ type });
        const { eventId, eventName, aggregateId, ...event } = announced(
          loggedOnBed(type)
        );

        await consumer.handle({ eventId, eventName, aggregateId, ...event });

        expect(statusOf(due)).toBe('completed');
        expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
          completedReminders: 1,
          eventId,
          eventName,
          aggregateId
        });
      }
    );

    it.each([
      ['weeding', 'mulching'],
      ['mulching', 'weeding'],
      ['soilPreparation', 'weeding']
    ] as const)(
      'leaves the %s pending when only a %s is logged',
      async (planned, done) => {
        const reminder = forBed({ type: planned });

        await consumer.handle(announced(loggedOnBed(done)));

        expectUnchanged(reminder);
      }
    );

    it.each(['weeding', 'mulching', 'staking', 'soilPreparation'] as const)(
      'leaves the future %s after a second entry of the same day',
      async (type) => {
        const due = forBed({ type });
        const next = forBed({ type, scheduledDate: IN_FIVE_DAYS });

        await consumer.handle(announced(loggedOnBed(type)));
        await consumer.handle(announced(loggedOnBed(type)));

        expect(statusOf(due)).toBe('completed');
        expectUnchanged(next);
      }
    );

    it('links every overdue watering that it completes to the entry', async () => {
      const overdue = [forBed(), forBed({ scheduledDate: '2026-12-01' })];
      const entry = loggedOnBed('watering');

      await consumer.handle(announced(entry));

      expectClosedBy(entry, overdue);
    });

    it('writes inside the claim unit and reports how many it completed', async () => {
      forBed();
      forBed({ scheduledDate: '2026-12-01' });
      const write = unitOfWork.trace(
        'complete',
        reminderRepository.updateWithDiff.bind(reminderRepository)
      );
      vi.spyOn(reminderRepository, 'updateWithDiff').mockImplementation(write);
      const envelope = announced(loggedOnBed('watering'));

      await consumer.handle(envelope);

      expect(unitOfWork.tracedCalls).toEqual([
        { name: 'complete', insideUnit: true, unit: 1 },
        { name: 'complete', insideUnit: true, unit: 1 }
      ]);
      expect(unitOfWork.runCount).toBe(1);
      expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
        completedReminders: 2,
        plannedReminders: 0,
        eventId: envelope.eventId,
        eventName: envelope.eventName,
        aggregateId: envelope.aggregateId
      });
    });

    it('leaves the reminders of other work, other beds and other gardeners as they are', async () => {
      const others = [
        forBed({ type: 'pruning' }),
        forBed({ userId: randomUserId() }),
        stored(ReminderMother.forBed(randomBedId(), { userId: ownerId }))
      ];

      await consumer.handle(announced(loggedOnBed('watering')));

      for (const reminder of others) expectUnchanged(reminder);
    });

    it('does not look for later work when the entry covers no reminder', async () => {
      await consumer.handle(announced(loggedOnBed('watering')));

      expect(cultivationLogEntryRepository.laterThanQueries).toEqual([]);
    });
  });

  describe('work that the log already holds for a later day', () => {
    it('keeps an earlier entry from completing a future reminder', async () => {
      const next = forBed({ scheduledDate: IN_FIVE_DAYS });
      loggedOnBed('watering', { date: IN_THREE_DAYS });

      await consumer.handle(announced(loggedOnBed('watering')));

      expectUnchanged(next);
      expect(cultivationLogEntryRepository.laterThanQueries).toEqual([
        { userId: ownerId, type: 'watering', day: TODAY }
      ]);
    });

    it('does not keep it from completing the ones already due', async () => {
      const due = forBed();
      loggedOnBed('watering', { date: IN_THREE_DAYS });

      await consumer.handle(announced(loggedOnBed('watering')));

      expect(statusOf(due)).toBe('completed');
    });

    it('does not count when it was done in another bed', async () => {
      const next = forBed({ scheduledDate: IN_FIVE_DAYS });
      loggedOnBed('watering', { date: IN_THREE_DAYS, bedId: randomBedId() });

      await consumer.handle(announced(loggedOnBed('watering')));

      expect(statusOf(next)).toBe('completed');
    });

    it.each([
      ['does not count', 'another anomaly', OTHER_ANOMALY, 'completed'],
      ['counts', 'the same anomaly', ANOMALY_SLUG, 'pending']
    ])(
      '%s for a treatment reminder when it was against %s',
      async (_verb, _case, laterSlug, expected) => {
        const next = forBed({
          type: 'treatment',
          anomalySlug: ANOMALY_SLUG,
          scheduledDate: IN_FIVE_DAYS
        });
        treatmentAgainst(laterSlug, { date: IN_THREE_DAYS });

        await consumer.handle(announced(treatmentAgainst(ANOMALY_SLUG)));

        expect(statusOf(next)).toBe(expected);
      }
    );
  });

  describe('a second entry of the same day', () => {
    const tomatoes = randomPlantId();

    it('completes what is due but no future reminder', async () => {
      const due = forBed({ type: 'fertilization' });
      const next = forBed({
        type: 'fertilization',
        scheduledDate: IN_FIVE_DAYS
      });

      await consumer.handle(announced(loggedOnBed('fertilization')));
      await consumer.handle(announced(loggedOnBed('fertilization')));

      expect(statusOf(due)).toBe('completed');
      expectUnchanged(next);
    });

    it('completes no future reminder even when the first one completed nothing and was deleted', async () => {
      const first = loggedOnBed('fertilization');
      await consumer.handle(announced(first));
      await cultivationLogEntryRepository.deleteOwned(first.id, ownerId);
      const next = forBed({
        type: 'fertilization',
        scheduledDate: IN_FIVE_DAYS
      });

      await consumer.handle(announced(loggedOnBed('fertilization')));

      expectUnchanged(next);
    });

    it.each([
      ['the same species', tomatoes, tomatoes],
      ['two species', tomatoes, randomPlantId()]
    ])(
      'completes no future harvest of a bed where nothing grows any more, with %s logged',
      async (_case, firstPlantId, secondPlantId) => {
        plantInstanceRepository.addToStorage(
          PlantInstanceMother.withGrowthStatus(CropGrowthStatus.HARVESTED, {
            userId: ownerId,
            bedId,
            plantId: tomatoes
          })
        );
        const due = forBed({ type: 'harvest' });
        const next = forBed({ type: 'harvest', scheduledDate: IN_FIVE_DAYS });

        await consumer.handle(
          announced(loggedOnBed('harvest', { plantId: firstPlantId }))
        );
        await consumer.handle(
          announced(loggedOnBed('harvest', { plantId: secondPlantId }))
        );

        expect(statusOf(due)).toBe('completed');
        expectUnchanged(next);
      }
    );

    it('completes a future treatment when the first one was against another anomaly', async () => {
      const next = forBed({
        type: 'treatment',
        anomalySlug: ANOMALY_SLUG,
        scheduledDate: IN_THREE_DAYS
      });

      await consumer.handle(announced(treatmentAgainst(OTHER_ANOMALY)));
      expectUnchanged(next);
      await consumer.handle(announced(treatmentAgainst(ANOMALY_SLUG)));

      expect(statusOf(next)).toBe('completed');
    });
  });

  describe('work on a set of crops', () => {
    const BEFORE_RECORDING = new Date(RECORDED_AT.getTime() - 60_000);
    const AFTER_RECORDING = new Date(RECORDED_AT.getTime() + 1000);
    const EARLIER_DAY = '2026-12-08';

    const threeCrops = (): [PlantInstance, PlantInstance, PlantInstance] => [
      grownCrop(),
      grownCrop(),
      grownCrop()
    ];

    const nowRemoved = (
      { id, plantId }: PlantInstance,
      removedAt: Date
    ): void => {
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.removedWith(CropEndReason.HARVESTED, TODAY, {
          id,
          plantId,
          userId: ownerId,
          bedId,
          removedAt
        })
      );
    };

    const nowDead = ({ id, plantId }: PlantInstance): void => {
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD, {
          id,
          plantId,
          userId: ownerId,
          bedId
        })
      );
    };

    const forCrops = (
      crops: readonly PlantInstance[],
      overrides: ReminderOverrides = {}
    ): Reminder =>
      stored(
        ReminderMother.forCrops(
          bedId,
          crops.map(({ id }) => id),
          { userId: ownerId, scheduledDate: TODAY, ...overrides }
        )
      );

    const loggedOn = (
      crops: readonly PlantInstance[],
      overrides: EntryOverrides = {},
      type: EntryKind['type'] = 'watering'
    ): CultivationLogEntry =>
      logged(
        { type, scope: 'crops' },
        { plantInstanceIds: crops.map(({ id }) => id), ...overrides }
      );

    const reactTo = (entry: CultivationLogEntry): Promise<void> =>
      consumer.handle(announced(entry));

    it('is never added up from entries of the same day', async () => {
      const [a, b] = threeCrops();
      const due = forCrops([a, b]);

      await reactTo(loggedOn([a]));
      await reactTo(loggedOn([b]));

      expectUnchanged(due);
    });

    it.each([
      ['before', 'completed', BEFORE_RECORDING],
      ['after', 'pending', AFTER_RECORDING]
    ])(
      'leaves out a crop removed %s it was recorded: the reminder that still holds it is then %s',
      async (_when, expected, removedAt) => {
        const [a, b, c] = threeCrops();
        const due = forCrops([a, b, c]);
        nowRemoved(c, removedAt);

        await reactTo(loggedOn([a, b]));

        expect(statusOf(due)).toBe(expected);
      }
    );

    it.each([
      ['before', 'completed', BEFORE_RECORDING],
      ['after', 'pending', AFTER_RECORDING]
    ])(
      'of an earlier day, when a crop of then was removed %s it was recorded, leaves the reminder of the bed %s',
      async (_when, expected, removedAt) => {
        const [a, b, c] = threeCrops();
        const due = forBed({ scheduledDate: EARLIER_DAY });
        nowRemoved(c, removedAt);

        await reactTo(loggedOn([a, b], { date: EARLIER_DAY }));

        expect(statusOf(due)).toBe(expected);
      }
    );

    it('completes the harvest of a bed with crops already removed when the one left is dead', async () => {
      const [a, b, c] = threeCrops();
      const due = forBed({ type: 'harvest' });
      nowRemoved(a, BEFORE_RECORDING);
      nowRemoved(b, BEFORE_RECORDING);
      nowDead(c);

      await reactTo(loggedOn([a, b], {}, 'harvest'));

      expect(statusOf(due)).toBe('completed');
    });

    it.each([
      ['that is due', 'completed', TODAY],
      ['due in three days', 'pending', IN_THREE_DAYS]
    ])(
      'recorded again once another crop was removed leaves a reminder of the bed %s %s',
      async (_case, expected, scheduledDate) => {
        const [a, b, c] = threeCrops();
        const ofTheBed = forBed({ scheduledDate });
        await reactTo(loggedOn([a, b]));
        expectUnchanged(ofTheBed);
        nowRemoved(c, AFTER_RECORDING);

        await reactTo(
          loggedOn([a, b], {
            recordedAt: new Date(AFTER_RECORDING.getTime() + 1000)
          })
        );

        expect(statusOf(ofTheBed)).toBe(expected);
      }
    );

    it.each([
      ['every crop of the reminder and one more', 'pending', 3],
      ['only one of them', 'completed', 1]
    ])(
      'of a later day on %s leaves a future reminder %s',
      async (_case, expected, count) => {
        const crops = threeCrops();
        const [a, b] = crops;
        const next = forCrops([a, b], { scheduledDate: IN_FIVE_DAYS });
        loggedOn(crops.slice(0, count), { date: IN_THREE_DAYS });

        await reactTo(loggedOn([a, b]));

        expect(statusOf(next)).toBe(expected);
      }
    );

    it('completes no future reminder when it corrects a deleted entry of more crops', async () => {
      const [a, b, c] = threeCrops();
      const wrong = loggedOn([a, b, c]);
      await reactTo(wrong);
      await cultivationLogEntryRepository.deleteOwned(wrong.id, ownerId);
      const next = forCrops([a, b], { scheduledDate: IN_THREE_DAYS });

      await reactTo(loggedOn([a, b]));

      expectUnchanged(next);
    });

    it('completes a future reminder although each crop had its own entry that day', async () => {
      const [a, b] = threeCrops();
      const next = forCrops([a, b], { scheduledDate: IN_THREE_DAYS });
      await reactTo(loggedOn([a]));
      await reactTo(loggedOn([b]));
      expectUnchanged(next);

      await reactTo(loggedOn([a, b]));

      expect(statusOf(next)).toBe('completed');
    });

    describe.each(['instance', 'crops'] as const)(
      'of one crop, with scope %s',
      (scope) => {
        const reactToWorkOn = (crop: PlantInstance): Promise<void> =>
          reactTo(
            scope === 'crops'
              ? loggedOn([crop])
              : logged(
                  { type: 'watering', scope },
                  { plantInstanceId: crop.id }
                )
          );

        it('completes the reminder of that crop and the one of its bed when nothing else grows there', async () => {
          const crop = grownCrop();
          const reminders = [forCrops([crop]), forBed()];

          await reactToWorkOn(crop);

          expect(reminders.map(statusOf)).toEqual(['completed', 'completed']);
        });

        it('completes the reminder that it shares with a dead crop, not with one that grows', async () => {
          const [crop, dead, growing] = threeCrops();
          nowDead(dead);
          const [withTheDead, withTheGrowing] = [
            forCrops([crop, dead]),
            forCrops([crop, growing])
          ];

          await reactToWorkOn(crop);

          expect(statusOf(withTheDead)).toBe('completed');
          expectUnchanged(withTheGrowing);
        });
      }
    );

    describe('that recovered', () => {
      const against = {
        type: 'treatment',
        anomalySlug: ANOMALY_SLUG
      } as const;

      it('dismisses the treatments of its crops, not the one that holds another', async () => {
        const [a, b, c] = threeCrops();
        const [ofBoth, ofOne] = [
          forCrops([a, b], against),
          forCrops([b], against)
        ];
        const [withAnother, ofTheBed] = [
          forCrops([a, c], against),
          forBed(against)
        ];

        await reactTo(loggedOn([a, b], {}, 'recovery'));

        expect([ofBoth, ofOne].map(statusOf)).toEqual([
          'dismissed',
          'dismissed'
        ]);
        expectUnchanged(withAnother);
        expectUnchanged(ofTheBed);
      });

      it('dismisses the treatment of the bed when it names every growing crop', async () => {
        const [a, b, c] = threeCrops();
        nowDead(c);
        const ofTheBed = forBed(against);

        await reactTo(loggedOn([a, b], {}, 'recovery'));

        expect(statusOf(ofTheBed)).toBe('dismissed');
      });
    });
  });

  describe('a recovery', () => {
    const treatment = (overrides: ReminderOverrides = {}): Reminder =>
      forBed({ type: 'treatment', anomalySlug: ANOMALY_SLUG, ...overrides });

    it('dismisses the treatments against its anomaly and says why', async () => {
      const overdue = treatment({ scheduledDate: '2026-12-01' });
      const nextMonth = treatment({ scheduledDate: '2027-01-10' });
      const unrelated = [
        treatment({ anomalySlug: OTHER_ANOMALY }),
        forBed({ type: 'treatment' }),
        stored(
          ReminderMother.forBed(randomBedId(), {
            userId: ownerId,
            type: 'treatment',
            anomalySlug: ANOMALY_SLUG
          })
        )
      ];
      const before = overdue.toPrimitives();

      const entry = loggedOnBed('recovery');

      await consumer.handle(announced(entry));

      expect(reminderRepository.getStored(overdue.id)?.toPrimitives()).toEqual({
        ...before,
        status: 'dismissed',
        resolutionCode: 'anomalyRecovered',
        resolvedAt: NOW,
        resolvedByEntry: { id: entry.id, recordedAt: entry.recordedAt },
        version: before.version + 1,
        metadata: { ...before.metadata, updatedBy: 'system', updatedAt: NOW }
      });
      expect(statusOf(nextMonth)).toBe('dismissed');
      for (const reminder of unrelated) expectUnchanged(reminder);
      expect(logger.info).toHaveBeenCalledWith(
        'Domain event applied',
        expect.objectContaining({ dismissedReminders: 2 })
      );
    });

    it('links the 3 treatments that it dismisses to the entry', async () => {
      const treatments = ['2026-12-01', TODAY, '2027-01-10'].map(
        (scheduledDate) => treatment({ scheduledDate })
      );
      const entry = loggedOnBed('recovery');

      await consumer.handle(announced(entry));

      expectClosedBy(entry, treatments);
    });

    it('looks for no later work and is not remembered as the work of its day', async () => {
      treatment();
      const envelope = announced(loggedOnBed('recovery'));

      await consumer.handle(envelope);

      expect(cultivationLogEntryRepository.laterThanQueries).toEqual([]);
      expect(processedEventsRepository.claimed()).toEqual([
        `${CONSUMER_NAME}#${envelope.eventId}`
      ]);
    });
  });

  describe('planning the next watering', () => {
    const weeklyCrop = (): PlantInstance => {
      const plant = PlantFactory.create({
        knowledge: PlantKnowledgeBuilder.wateredAs('weekly')
      });
      plantRepository.addToStorage(plant);
      bedRepository.addToStorage(
        BedFactory.create({ id: bedId, userId: ownerId })
      );
      const crop = PlantInstanceMother.create({
        userId: ownerId,
        bedId,
        plantId: plant.id
      });
      plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    const pendingDays = async (): Promise<string[]> =>
      (await reminderRepository.findPendingForBed(ownerId, bedId)).map(
        ({ scheduledDate }) => scheduledDate.toString()
      );

    it('follows a watering that completed a reminder', async () => {
      weeklyCrop();
      forBed();

      await consumer.handle(announced(loggedOnBed('watering')));

      expect(await pendingDays()).toEqual(['2026-12-17']);
      expect(logger.info).toHaveBeenCalledWith(
        'Domain event applied',
        expect.objectContaining({ completedReminders: 1, plannedReminders: 1 })
      );
    });

    it('does not follow a watering that completed nothing', async () => {
      weeklyCrop();

      await consumer.handle(announced(loggedOnBed('watering')));

      expect(await pendingDays()).toEqual([]);
    });

    it.each(['fertilization', 'pruning', 'treatment'] as const)(
      'does not follow a %s',
      async (type) => {
        weeklyCrop();
        const reminder = forBed({ type });

        await consumer.handle(announced(loggedOnBed(type)));

        expect(statusOf(reminder)).toBe('completed');
        expect(await pendingDays()).toEqual([]);
      }
    );

    it('leaves the next one as it is when the bed is watered again that day', async () => {
      weeklyCrop();
      forBed();
      await consumer.handle(announced(loggedOnBed('watering')));
      const afterPlanning = new Date(NOW.getTime() + 60_000);

      await consumer.handle(
        announced(loggedOnBed('watering', { recordedAt: afterPlanning }))
      );

      expect(await pendingDays()).toEqual(['2026-12-17']);
    });

    it('notes every watering, also one that completed nothing, and no other work', async () => {
      const watering = loggedOnBed('watering');
      const pruning = loggedOnBed('pruning');

      await consumer.handle(announced(watering));
      await consumer.handle(announced(pruning));

      const claims = processedEventsRepository.claimed().join();
      expect(claims).toContain(`${watering.id}@`);
      expect(claims).not.toContain(`${pruning.id}@`);
    });
  });

  describe('an announcement that no longer has its entry', () => {
    const expectSkipped = async (
      envelope: KafkaDomainEventEnvelope
    ): Promise<void> => {
      const reminder = forBed();

      await consumer.handle(envelope);

      expectUnchanged(reminder);
      expect(processedEventsRepository.claimed()).toEqual([
        `${CONSUMER_NAME}#${envelope.eventId}`
      ]);
      expect(logger.info).toHaveBeenCalledWith(
        'Domain event applied',
        expect.objectContaining({ skipped: 'entryDeleted' })
      );
    };

    it('is skipped when the entry was deleted', async () => {
      const entry = loggedOnBed('watering');
      await cultivationLogEntryRepository.deleteOwned(entry.id, ownerId);

      await expectSkipped(announced(entry));
    });

    it('is skipped when the id was recorded again after a deletion', async () => {
      const first = loggedOnBed('watering');
      loggedOnBed('watering', {
        id: first.id,
        recordedAt: new Date(RECORDED_AT.getTime() + 60_000)
      });

      await expectSkipped(announced(first));
    });

    it('is skipped when it names another owner', async () => {
      await expectSkipped(
        announced(loggedOnBed('watering'), { ownerId: randomUserId() })
      );
    });
  });

  it('acts once on an event delivered twice', async () => {
    const overdue = forBed();
    const envelope = announced(loggedOnBed('watering'));
    await consumer.handle(envelope);
    const reopened = forBed({ id: overdue.id });

    await consumer.handle(envelope);

    expectUnchanged(reopened);
    expect(unitOfWork.runCount).toBe(1);
  });

  it.each([
    ['without an owner', undefined],
    ['with an owner that is not a UUID', 'nobody']
  ])(
    'refuses a payload %s before it claims the event',
    async (_case, owner) => {
      const reminder = forBed();

      await expect(
        consumer.handle(announced(loggedOnBed('watering'), { ownerId: owner }))
      ).rejects.toBeInstanceOf(InvalidArgumentException);

      expectUnchanged(reminder);
      expect(await processedEventsRepository.count()).toBe(0);
    }
  );
});
