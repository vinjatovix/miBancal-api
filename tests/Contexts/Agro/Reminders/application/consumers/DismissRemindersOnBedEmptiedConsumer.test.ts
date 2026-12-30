import { v7 as uuidv7 } from 'uuid';

import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  PlantInstanceRemoved,
  PlantInstanceTransplanted
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { DismissRemindersOnBedEmptiedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedEmptiedConsumer.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderType } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import {
  DomainConcurrentModificationException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { ProcessedEventsRepository } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const CONSUMER_NAME = 'bed-emptied-reminder-dismissal';
const LEFT_AT = new Date('2026-12-08T10:15:30.000Z');
const NOW = new Date('2026-12-08T10:15:31.000Z');

describe('DismissRemindersOnBedEmptiedConsumer', () => {
  const claim = jest.fn<Promise<void>, [string, string, Date?]>();
  const has = jest.fn<Promise<boolean>, [string, string]>();
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  let bedRepository: BedRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let reminderRepository: ReminderRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let consumer: DismissRemindersOnBedEmptiedConsumer;

  const ownerId = randomUserId();
  const bedId = randomBedId();

  beforeEach(() => {
    jest.clearAllMocks();
    claim.mockResolvedValue(undefined);
    has.mockResolvedValue(false);
    bedRepository = new BedRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    reminderRepository = new ReminderRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    bedRepository.addToStorage(
      BedFactory.create({ id: bedId, userId: ownerId })
    );

    const processedEventsRepository: ProcessedEventsRepository = {
      claim,
      has,
      count: jest.fn().mockResolvedValue(0),
      claimAll: jest.fn(),
      hasAll: jest.fn(),
      findClaimed: jest.fn(),
      claimTtlSeconds: jest.fn()
    };

    consumer = new DismissRemindersOnBedEmptiedConsumer({
      processedEventsRepository,
      bedRepository,
      plantInstanceRepository,
      reminderRepository,
      unitOfWork,
      logger,
      clock: () => NOW
    });
  });

  const asEnvelope = (
    event: PlantInstanceRemoved | PlantInstanceTransplanted,
    payload: Record<string, unknown>
  ): KafkaDomainEventEnvelope => ({
    ...event.toPrimitives(),
    eventId: uuidv7(),
    payload: { ...event.payload, ...payload }
  });

  const cropRemovedEnvelope = (
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope =>
    asEnvelope(
      new PlantInstanceRemoved(
        {
          plantInstanceId: randomPlantInstanceId(),
          ownerId,
          bedId,
          reason: CropEndReason.HARVESTED,
          removedAt: LEFT_AT.toISOString(),
          removedBy: 'gardener'
        },
        LEFT_AT
      ),
      payload
    );

  const cropMovedOutEnvelope = (
    payload: Record<string, unknown> = {}
  ): KafkaDomainEventEnvelope =>
    asEnvelope(
      new PlantInstanceTransplanted(
        {
          plantInstanceId: randomPlantInstanceId(),
          ownerId,
          fromBedId: bedId,
          toBedId: randomBedId(),
          transplantedAt: '2026-12-08',
          transplantedBy: 'gardener',
          toSeedbed: false
        },
        LEFT_AT
      ),
      payload
    );

  const storedBedReminder = (overrides: ReminderOverrides): Reminder => {
    const reminder = ReminderMother.forBed(bedId, {
      userId: ownerId,
      ...overrides
    });
    reminderRepository.addToStorage(reminder);

    return reminder;
  };

  const bedReminderOfType = (type: ReminderType): Reminder =>
    storedBedReminder({ type });

  const statusOf = (reminder: Reminder): string | undefined =>
    reminderRepository.getStored(reminder.id)?.status;

  it('declares a stable name and handles crops leaving a bed', () => {
    expect(consumer.name).toBe(CONSUMER_NAME);
    expect([...consumer.eventNames]).toEqual([
      'plant-instance.removed',
      'plant-instance.transplanted'
    ]);
  });

  it.each([
    ['its last crop is removed', cropRemovedEnvelope],
    ['its last crop is moved out', cropMovedOutEnvelope]
  ])(
    'dismisses the crop-dependent reminders of the bed when %s',
    async (_case, envelopeOf) => {
      const pruning = bedReminderOfType('pruning');
      const seeded = pruning.toPrimitives();

      await consumer.handle(envelopeOf());

      expect(reminderRepository.getStored(pruning.id)?.toPrimitives()).toEqual({
        ...seeded,
        status: 'dismissed',
        resolutionCode: 'bedEmptied',
        resolvedAt: NOW,
        version: seeded.version + 1,
        metadata: { ...seeded.metadata, updatedBy: 'system', updatedAt: NOW }
      });
    }
  );

  it('dismisses only the reminders that need a crop and keeps the care of the soil', async () => {
    const needCrops = (
      ['pruning', 'treatment', 'harvest', 'staking'] as const
    ).map(bedReminderOfType);
    const soilCare = (
      [
        'watering',
        'fertilization',
        'rotation',
        'transplant',
        'weeding',
        'mulching',
        'soilPreparation',
        'sowing',
        'prickingOut'
      ] as const
    ).map(bedReminderOfType);

    await consumer.handle(cropRemovedEnvelope());

    expect(needCrops.map(statusOf)).toEqual(needCrops.map(() => 'dismissed'));
    expect(soilCare.map(statusOf)).toEqual(soilCare.map(() => 'pending'));
  });

  it('reads the bed and the reminders of the owner and bed the crop left', async () => {
    await consumer.handle(cropMovedOutEnvelope());

    bedRepository.assertFindOwnedActiveByIdHasBeenCalledWith(bedId, ownerId);
    reminderRepository.assertFindPendingForBedHasBeenCalledWith(ownerId, bedId);
  });

  it('writes inside the claim unit and reports how many it dismissed', async () => {
    bedReminderOfType('pruning');
    bedReminderOfType('fertilization');
    const envelope = cropRemovedEnvelope();

    await consumer.handle(envelope);

    expect(unitOfWork.runCount).toBe(1);
    expect(claim).toHaveBeenCalledWith(CONSUMER_NAME, envelope.eventId);
    expect(logger.info).toHaveBeenCalledWith('Domain event applied', {
      dismissedReminders: 1,
      eventId: envelope.eventId,
      eventName: envelope.eventName,
      aggregateId: envelope.aggregateId
    });
  });

  it('writes nothing for a bed with only watering and preparation reminders', async () => {
    bedReminderOfType('watering');
    bedReminderOfType('fertilization');
    const write = jest.spyOn(reminderRepository, 'updateWithDiff');

    await consumer.handle(cropRemovedEnvelope());

    expect(write).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      'Domain event applied',
      expect.objectContaining({ dismissedReminders: 0 })
    );
  });

  it.each([
    ['removal', cropRemovedEnvelope],
    ['move', cropMovedOutEnvelope]
  ])(
    'keeps a reminder created after the bed was emptied when the %s arrives late',
    async (_case, envelopeOf) => {
      const earlier = storedBedReminder({
        type: 'pruning',
        createdAt: new Date(LEFT_AT.getTime() - 1)
      });
      const later = storedBedReminder({
        type: 'pruning',
        createdAt: new Date(LEFT_AT.getTime() + 1)
      });

      await consumer.handle(envelopeOf());

      expect(statusOf(earlier)).toBe('dismissed');
      expect(statusOf(later)).toBe('pending');
    }
  );

  it('dismisses no reminder of a replanted bed when the event arrives late', async () => {
    const earlier = storedBedReminder({
      type: 'pruning',
      createdAt: new Date(LEFT_AT.getTime() - 1)
    });
    const later = storedBedReminder({
      type: 'pruning',
      createdAt: new Date(LEFT_AT.getTime() + 1)
    });
    plantInstanceRepository.addToStorage(
      PlantInstanceMother.create({ userId: ownerId, bedId })
    );

    await consumer.handle(cropRemovedEnvelope());

    expect([earlier, later].map(statusOf)).toEqual(['pending', 'pending']);
  });

  it('leaves the reminders of a bed that still holds a crop', async () => {
    const pruning = bedReminderOfType('pruning');
    plantInstanceRepository.addToStorage(
      PlantInstanceMother.create({ userId: ownerId, bedId })
    );

    await consumer.handle(cropRemovedEnvelope());

    expect(statusOf(pruning)).toBe('pending');
    expect(logger.info).toHaveBeenCalledWith(
      'Domain event applied',
      expect.objectContaining({ skipped: 'bedHoldsCrops' })
    );
  });

  it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
    'counts a crop only marked %s as still holding the bed',
    async (growthStatus) => {
      const pruning = bedReminderOfType('pruning');
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.withGrowthStatus(growthStatus, {
          userId: ownerId,
          bedId
        })
      );

      await consumer.handle(cropRemovedEnvelope());

      expect(statusOf(pruning)).toBe('pending');
    }
  );

  it('leaves the reminders of a bed that was deleted to the bed deletion', async () => {
    const pruning = bedReminderOfType('pruning');
    bedRepository.addToStorage(
      BedFactory.create({
        id: bedId,
        userId: ownerId,
        deleted: true,
        deletedAt: LEFT_AT
      })
    );

    await consumer.handle(cropRemovedEnvelope());

    expect(statusOf(pruning)).toBe('pending');
    reminderRepository.assertFindPendingForBedNotCalled();
    expect(logger.info).toHaveBeenCalledWith(
      'Domain event applied',
      expect.objectContaining({ skipped: 'bedDeleted' })
    );
  });

  it("leaves another gardener's bed alone", async () => {
    const pruning = bedReminderOfType('pruning');

    await consumer.handle(cropRemovedEnvelope({ ownerId: randomUserId() }));

    expect(statusOf(pruning)).toBe('pending');
  });

  it('never touches the reminders of crop sets', async () => {
    const cropReminder = ReminderMother.forCrops(
      bedId,
      [randomPlantInstanceId(), randomPlantInstanceId()],
      { userId: ownerId, type: 'pruning' }
    );
    reminderRepository.addToStorage(cropReminder);

    await consumer.handle(cropRemovedEnvelope());

    expect(statusOf(cropReminder)).toBe('pending');
  });

  it('does not apply an event it already processed', async () => {
    const pruning = bedReminderOfType('pruning');
    has.mockResolvedValue(true);

    await consumer.handle(cropRemovedEnvelope());

    expect(unitOfWork.runCount).toBe(0);
    expect(statusOf(pruning)).toBe('pending');
  });

  it('leaves a concurrent change to be retried', async () => {
    bedReminderOfType('pruning');
    jest
      .spyOn(reminderRepository, 'updateWithDiff')
      .mockRejectedValue(new DomainConcurrentModificationException());

    await expect(consumer.handle(cropRemovedEnvelope())).rejects.toBeInstanceOf(
      DomainConcurrentModificationException
    );
  });

  it.each([
    [
      'a removal without an owner',
      () => cropRemovedEnvelope({ ownerId: undefined })
    ],
    [
      'a removal produced before it named the bed',
      () => cropRemovedEnvelope({ bedId: undefined })
    ],
    [
      'a move without an owner',
      () => cropMovedOutEnvelope({ ownerId: 'nobody' })
    ],
    [
      'a move without the bed it left',
      () => cropMovedOutEnvelope({ fromBedId: undefined })
    ]
  ])(
    'rejects %s with an invalid argument exception',
    async (_case, envelopeOf) => {
      const pruning = bedReminderOfType('pruning');

      await expect(consumer.handle(envelopeOf())).rejects.toBeInstanceOf(
        InvalidArgumentException
      );

      expect(unitOfWork.runCount).toBe(0);
      expect(statusOf(pruning)).toBe('pending');
    }
  );

  describe('thinning reminder for an emptied bed (Decision 12)', () => {
    const MONDAY = new Date('2026-12-07T10:00:00.000Z');
    const TUESDAY = new Date('2026-12-08T10:00:00.000Z');

    const thinningEnvelope = (
      occurredAt: Date = TUESDAY
    ): KafkaDomainEventEnvelope =>
      asEnvelope(
        new PlantInstanceRemoved(
          {
            plantInstanceId: randomPlantInstanceId(),
            ownerId,
            bedId,
            reason: CropEndReason.THINNED,
            removedAt: occurredAt.toISOString(),
            removedBy: 'gardener'
          },
          occurredAt
        ),
        {}
      );

    const harvestEnvelope = (
      occurredAt: Date = MONDAY
    ): KafkaDomainEventEnvelope =>
      asEnvelope(
        new PlantInstanceRemoved(
          {
            plantInstanceId: randomPlantInstanceId(),
            ownerId,
            bedId,
            reason: CropEndReason.HARVESTED,
            removedAt: occurredAt.toISOString(),
            removedBy: 'gardener'
          },
          occurredAt
        ),
        {}
      );

    const deadEnvelope = (
      occurredAt: Date = TUESDAY
    ): KafkaDomainEventEnvelope =>
      asEnvelope(
        new PlantInstanceRemoved(
          {
            plantInstanceId: randomPlantInstanceId(),
            ownerId,
            bedId,
            reason: CropEndReason.DEAD,
            removedAt: occurredAt.toISOString(),
            removedBy: 'gardener'
          },
          occurredAt
        ),
        {}
      );

    const transplantEnvelope = (
      occurredAt: Date = TUESDAY
    ): KafkaDomainEventEnvelope =>
      asEnvelope(
        new PlantInstanceTransplanted(
          {
            plantInstanceId: randomPlantInstanceId(),
            ownerId,
            fromBedId: bedId,
            toBedId: randomBedId(),
            transplantedAt: occurredAt.toISOString().slice(0, 10),
            transplantedBy: 'gardener',
            toSeedbed: false
          },
          occurredAt
        ),
        {}
      );

    it.each([
      [
        'harvest then thinning',
        [harvestEnvelope(MONDAY), thinningEnvelope(TUESDAY)]
      ],
      [
        'thinning then late harvest',
        [thinningEnvelope(TUESDAY), harvestEnvelope(MONDAY)]
      ],
      [
        'repeated arrivals',
        [
          harvestEnvelope(MONDAY),
          thinningEnvelope(TUESDAY),
          harvestEnvelope(MONDAY)
        ]
      ]
    ])(
      'row 1: keeps thinning pending when harvested on Monday and last thinned on Tuesday (%s)',
      async (_order, envelopes) => {
        const thinning = storedBedReminder({
          type: 'thinning',
          createdAt: new Date(MONDAY.getTime() - 1000)
        });
        plantInstanceRepository.addToStorage(
          PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-08', {
            userId: ownerId,
            bedId,
            removedAt: TUESDAY
          })
        );

        for (const envelope of envelopes) {
          await consumer.handle(envelope);
        }

        expect(statusOf(thinning)).toBe('pending');
      }
    );

    it.each([
      [
        'thinning then transplant',
        [thinningEnvelope(MONDAY), transplantEnvelope(TUESDAY)]
      ],
      [
        'transplant then thinning',
        [transplantEnvelope(TUESDAY), thinningEnvelope(MONDAY)]
      ],
      [
        'repeated arrivals',
        [
          transplantEnvelope(TUESDAY),
          thinningEnvelope(MONDAY),
          transplantEnvelope(TUESDAY)
        ]
      ]
    ])(
      'row 2: dismisses thinning when thinned on Monday and last transplanted out on Tuesday (%s)',
      async (_order, envelopes) => {
        const thinning = storedBedReminder({
          type: 'thinning',
          createdAt: new Date(MONDAY.getTime() - 1000)
        });
        plantInstanceRepository.addToStorage(
          PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-07', {
            userId: ownerId,
            bedId,
            removedAt: MONDAY
          })
        );

        for (const envelope of envelopes) {
          await consumer.handle(envelope);
        }

        expect(statusOf(thinning)).toBe('dismissed');
      }
    );

    it.each([
      ['dead then thinned', [deadEnvelope(TUESDAY), thinningEnvelope(TUESDAY)]],
      ['thinned then dead', [thinningEnvelope(TUESDAY), deadEnvelope(TUESDAY)]],
      [
        'repeated arrivals',
        [
          deadEnvelope(TUESDAY),
          thinningEnvelope(TUESDAY),
          deadEnvelope(TUESDAY)
        ]
      ]
    ])(
      'row 3: keeps thinning pending when last ones removed together thinned and dead (%s)',
      async (_order, envelopes) => {
        const thinning = storedBedReminder({
          type: 'thinning',
          createdAt: new Date(TUESDAY.getTime() - 1000)
        });
        plantInstanceRepository.addToStorage(
          PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-08', {
            userId: ownerId,
            bedId,
            removedAt: TUESDAY
          })
        );

        for (const envelope of envelopes) {
          await consumer.handle(envelope);
        }

        expect(statusOf(thinning)).toBe('pending');
      }
    );

    it.each([
      [
        'thinned then harvested',
        [thinningEnvelope(MONDAY), harvestEnvelope(TUESDAY)]
      ],
      [
        'harvested then thinned',
        [harvestEnvelope(TUESDAY), thinningEnvelope(MONDAY)]
      ],
      [
        'repeated arrivals',
        [
          harvestEnvelope(TUESDAY),
          thinningEnvelope(MONDAY),
          harvestEnvelope(TUESDAY)
        ]
      ]
    ])(
      'row 4: dismisses thinning when thinned on Monday and last harvested on Tuesday (%s)',
      async (_order, envelopes) => {
        const thinning = storedBedReminder({
          type: 'thinning',
          createdAt: new Date(MONDAY.getTime() - 1000)
        });
        plantInstanceRepository.addToStorage(
          PlantInstanceMother.removedWith(CropEndReason.THINNED, '2026-12-07', {
            userId: ownerId,
            bedId,
            removedAt: MONDAY
          })
        );

        for (const envelope of envelopes) {
          await consumer.handle(envelope);
        }

        expect(statusOf(thinning)).toBe('dismissed');
      }
    );

    it('keeps a thinning reminder planned after the emptying event', async () => {
      const laterThinning = storedBedReminder({
        type: 'thinning',
        createdAt: new Date(TUESDAY.getTime() + 1000)
      });

      await consumer.handle(harvestEnvelope(TUESDAY));

      expect(statusOf(laterThinning)).toBe('pending');
    });

    it('dismisses other crop-dependent reminders when bed is emptied by thinning', async () => {
      const pruning = bedReminderOfType('pruning');
      const staking = bedReminderOfType('staking');
      const treatment = bedReminderOfType('treatment');
      const harvest = bedReminderOfType('harvest');
      const thinning = bedReminderOfType('thinning');

      await consumer.handle(thinningEnvelope(TUESDAY));

      expect([pruning, staking, treatment, harvest].map(statusOf)).toEqual([
        'dismissed',
        'dismissed',
        'dismissed',
        'dismissed'
      ]);
      expect(statusOf(thinning)).toBe('pending');
    });
  });
});
