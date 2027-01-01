import { asClass } from 'awilix';

import { HandOverBed } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/HandOverBed.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { DismissRemindersOnBedDeletedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedDeletedConsumer.js';
import { DismissRemindersOnBedEmptiedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedEmptiedConsumer.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type {
  DomainEventConsumer,
  KafkaDomainEventEnvelope
} from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import { MongoProcessedEventsRepository } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import {
  handoverComponents,
  StoredHandoverGarden
} from '../../../LocationSharing/fixtures/StoredHandoverGarden.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const BED_DELETED = 'bed.deleted';

const silentLogger: AppLogger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};

type Envelopes = readonly KafkaDomainEventEnvelope[];

const withDeletionAt = (envelopes: Envelopes, position: number): Envelopes => {
  const deletion = envelopes.filter((one) => one.eventName === BED_DELETED);
  const ofCrops = envelopes.filter((one) => one.eventName !== BED_DELETED);

  return [
    ...ofCrops.slice(0, position),
    ...deletion,
    ...ofCrops.slice(position)
  ];
};

describe('the reminders of a container handed over', () => {
  let context: DbTestContext;
  let garden: StoredHandoverGarden;
  let consumers: DomainEventConsumer[];
  let pot: Bed;
  let growing: PlantInstance;
  let sprout: PlantInstance;
  let dead: PlantInstance;
  let harvested: PlantInstance;
  let elsewhere: PlantInstance;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...handoverComponents(),
      handOverBed: asClass(HandOverBed)
    });
    const { container, db } = context;
    const shared = {
      bedRepository: container.resolve('bedRepository'),
      plantInstanceRepository: container.resolve('plantInstanceRepository'),
      reminderRepository: container.resolve('reminderRepository'),
      processedEventsRepository: new MongoProcessedEventsRepository({ db }),
      unitOfWork: container.resolve('unitOfWork'),
      logger: silentLogger,
      clock: () => new Date()
    };
    consumers = [
      new DismissRemindersOnCropRemovedConsumer(shared),
      new DismissRemindersOnBedDeletedConsumer(shared),
      new DismissRemindersOnBedEmptiedConsumer(shared)
    ];
  });

  beforeEach(async () => {
    await context.reset();
    garden = await StoredHandoverGarden.in(context);
    pot = await garden.addBed(garden.origin, { bedType: 'container' });
    const other = await garden.addBed(garden.origin);
    growing = await garden.addCrop(pot);
    sprout = await garden.addCrop(pot);
    dead = await garden.addCrop(pot, { growthStatus: CropGrowthStatus.DEAD });
    harvested = await garden.addCrop(pot, {
      growthStatus: CropGrowthStatus.HARVESTED
    });
    elsewhere = await garden.addCrop(other);
  });

  afterAll(async () => {
    await context.close();
  });

  const reminders = () => context.container.resolve('reminderRepository');

  const planned = async (
    ...crops: readonly PlantInstance[]
  ): Promise<Reminder> => {
    const { id: userId } = garden.giver;
    const reminder =
      crops.length === 0
        ? ReminderMother.forBed(pot.id, { userId: pot.userId })
        : ReminderMother.forCrops(
            pot.id,
            crops.map(({ id }) => id),
            { userId }
          );
    await reminders().create(reminder);

    return reminder;
  };

  const handOver = async (): Promise<Envelopes> => {
    await context.container.resolve('handOverBed').execute(
      {
        id: pot.id,
        locationId: garden.destination.id,
        handedOverAt: '2026-05-10'
      },
      garden.giver,
      [pot.version]
    );
    const staged = await context.db.collection('outbox').find().toArray();

    return staged.map((event) => ({
      eventId: event._id.toString(),
      eventName: event.eventName as string,
      aggregateId: event.aggregateId as string,
      occurredAt: (event.occurredAt as Date).toISOString(),
      payload: event.payload as KafkaDomainEventEnvelope['payload']
    }));
  };

  const process = async (envelopes: Envelopes): Promise<void> => {
    for (const envelope of envelopes) {
      for (const consumer of consumers) await consumer.handle(envelope);
    }
  };

  const outcomeOf = async ({ id }: Reminder) => {
    const { status, resolutionCode, plantInstanceIds } =
      (await reminders().findOfAnyOwnerById(id))?.toPrimitives() ?? {};

    return { status, resolutionCode, plantInstanceIds };
  };

  const dismissedAs = (resolutionCode: string) =>
    expect.objectContaining({
      status: 'dismissed',
      resolutionCode
    }) as unknown;

  it.each([
    ['before the events of the crops', 0],
    ['between two events of the crops', 2],
    ['after the events of the crops', 4]
  ])(
    'end with the cause of each one when the deletion comes %s',
    async (_case, position) => {
      const ofTheBed = await planned();
      const ofLiving = await planned(growing, sprout);
      const ofDead = await planned(dead);
      const ofHarvested = await planned(harvested);
      const shared = await planned(growing, dead, elsewhere);

      const envelopes = await handOver();
      expect(envelopes).toHaveLength(5);
      await process(withDeletionAt(envelopes, position));

      expect(await outcomeOf(ofTheBed)).toEqual(dismissedAs('bedRemoved'));
      for (const reminder of [ofLiving, ofDead, ofHarvested]) {
        expect(await outcomeOf(reminder)).toEqual(
          dismissedAs('instanceRemoved')
        );
      }
      expect(await outcomeOf(shared)).toEqual({
        status: 'pending',
        resolutionCode: undefined,
        plantInstanceIds: [elsewhere.id]
      });
    }
  );

  it('change nothing when the same events arrive again', async () => {
    await planned();
    await planned(growing, sprout);
    await planned(growing, elsewhere);
    const envelopes = await handOver();
    await process(envelopes);
    const once = await context.db.collection('reminders').find().toArray();

    await process(envelopes);

    expect(await context.db.collection('reminders').find().toArray()).toEqual(
      once
    );
  });
});
