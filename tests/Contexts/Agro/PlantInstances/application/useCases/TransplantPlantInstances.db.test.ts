import { asClass, asValue } from 'awilix';
import type { Document } from 'mongodb';
import type { MockInstance } from 'vitest';

import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import type { BedType } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { cultivationLogEntryPersistenceMapper } from '../../../../../../src/Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import { TransplantPlantInstances } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import {
  createPlantId,
  randomPlantId
} from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { PlantQueryMapper } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import type { MongoReminderDocument } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/types/MongoReminderDocument.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConcurrentModificationException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { storedSharedGarden } from '../../../LocationSharing/fixtures/storedSharedGarden.js';
import { ReminderMother } from '../../../Reminders/domain/mothers/ReminderMother.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

const MOVE_DAY = '2026-05-10';

const COLLECTIONS = [
  'plant_instances',
  'beds',
  'reminders',
  'outbox',
  'cultivation_log_entries'
] as const;

class ForcedFailure extends Error {}

describe('a stored transplant and the reminders of its crop', () => {
  let context: DbTestContext;
  let reminderRepository: ReminderRepository;
  let ownerId: string;
  let editorId: string;
  let destination: Bed;
  let crop: PlantInstance;
  let reminder: Reminder;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      plantQueryMapper: asClass(PlantQueryMapper).singleton(),
      plantRepository: asClass(MongoPlantRepository).singleton(),
      reminderRepository: asClass(MongoReminderRepository).singleton(),
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton(),
      cultivationLogEntryPersistenceMapper: asValue(
        cultivationLogEntryPersistenceMapper
      ),
      transplantPlantInstances: asClass(TransplantPlantInstances)
    });
    reminderRepository = context.container.resolve('reminderRepository');
  });

  beforeEach(async () => {
    await context.reset();
    const garden = await storedSharedGarden(context);
    ownerId = garden.ownerId;
    editorId = garden.editorId;
    const storedBed = async (): Promise<Bed> => {
      const bed = BedFactory.create({
        userId: createUserId(ownerId),
        locationId: garden.sharedId
      });
      await context.container.resolve<BedRepository>('bedRepository').save(bed);
      return bed;
    };
    const origin = await storedBed();
    destination = await storedBed();
    crop = PlantInstanceMother.create({
      userId: origin.userId,
      bedId: origin.id,
      growthStatus: CropGrowthStatus.GROWING
    });
    await context.container.resolve('plantInstanceRepository').save(crop);
    reminder = ReminderMother.forCrops(origin.id, [crop.id], {
      userId: createUserId(ownerId)
    });
    await reminderRepository.create(reminder);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  const transplant = ({
    crops = [crop],
    target = destination,
    user = { id: ownerId, username: 'garden-owner' }
  }: {
    crops?: PlantInstance[];
    target?: Bed;
    user?: { id: string; username: string };
  } = {}): Promise<PlantInstance[]> =>
    context.container.resolve('transplantPlantInstances').execute(
      {
        transplantedAt: MOVE_DAY,
        items: crops.map(({ id, version }) => ({
          id,
          version,
          bedId: target.id
        }))
      },
      { ...user, email: `${user.username}@example.com`, roles: ['user'] }
    );

  const everythingStored = (): Promise<Document[][]> =>
    Promise.all(
      COLLECTIONS.map((name) =>
        context.db.collection(name).find().sort({ _id: 1 }).toArray()
      )
    );

  const rewriteNotesElsewhere = async (notes: string): Promise<void> => {
    await context.db
      .collection<MongoReminderDocument>('reminders')
      .updateOne(
        { _id: toMongoId(reminder.id) },
        { $set: { notes }, $inc: { version: 1 } }
      );
  };

  const changeAfterEachRead = (times: number): MockInstance => {
    const read =
      reminderRepository.findPendingForCrops.bind(reminderRepository);
    let changes = 0;

    return vi
      .spyOn(reminderRepository, 'findPendingForCrops')
      .mockImplementation(async (...args) => {
        const found = await read(...args);
        if (changes < times) {
          changes += 1;
          await rewriteNotesElsewhere(`Change ${changes}`);
        }
        return found;
      });
  };

  it('stores nothing when what follows the crops fails', async () => {
    const before = await everythingStored();
    vi.spyOn(
      context.container.resolve('cropMoveFollower'),
      'follow'
    ).mockRejectedValue(new ForcedFailure());

    await expect(transplant()).rejects.toBeInstanceOf(ForcedFailure);

    expect(await everythingStored()).toEqual(before);
  });

  it('stores no moved reminder and no separated part when the transplant fails after them', async () => {
    const stays = PlantInstanceMother.create({
      userId: crop.userId,
      bedId: crop.bedId,
      growthStatus: CropGrowthStatus.GROWING
    });
    await context.container.resolve('plantInstanceRepository').save(stays);
    await reminderRepository.create(
      ReminderMother.forCrops(crop.bedId, [stays.id, crop.id], {
        userId: createUserId(ownerId)
      })
    );
    const before = await everythingStored();
    const create = vi.spyOn(reminderRepository, 'create');
    const follower = context.container.resolve('cropMoveFollower');
    const follow = follower.follow.bind(follower);
    vi.spyOn(follower, 'follow').mockImplementation(async (move) => {
      await follow(move);
      throw new ForcedFailure();
    });

    await expect(transplant()).rejects.toBeInstanceOf(ForcedFailure);

    expect(create).toHaveBeenCalledTimes(1);
    expect(await everythingStored()).toEqual(before);
  });

  it('keeps the change that someone saves meanwhile, and moves the reminder once', async () => {
    const reads = changeAfterEachRead(1);

    await transplant();

    expect(reads).toHaveBeenCalledTimes(2);
    const stored = await reminderRepository.findOfAnyOwnerById(reminder.id);
    expect(stored?.toPrimitives()).toMatchObject({
      bedId: destination.id,
      notes: 'Change 1',
      version: 2
    });
    expect(await context.db.collection('reminders').countDocuments()).toBe(1);
  });

  it('is a concurrent change when the reminder never stops changing, and moves nothing', async () => {
    const [crops, beds, , outbox, log] = await everythingStored();
    changeAfterEachRead(Number.POSITIVE_INFINITY);

    await expect(transplant()).rejects.toBeInstanceOf(
      DomainConcurrentModificationException
    );

    const [cropsAfter, bedsAfter, , outboxAfter, logAfter] =
      await everythingStored();
    expect([cropsAfter, bedsAfter, outboxAfter, logAfter]).toEqual([
      crops,
      beds,
      outbox,
      log
    ]);
    const stored = await reminderRepository.findOfAnyOwnerById(reminder.id);
    expect(stored?.target.bedId).toBe(reminder.target.bedId);
  });

  describe('and its log entries', () => {
    const cropsOf = (
      count: number,
      speciesAt: (index: number) => string
    ): PlantInstance[] =>
      Array.from({ length: count }, (_, index) =>
        PlantInstanceMother.create({
          userId: crop.userId,
          bedId: crop.bedId,
          plantId: createPlantId(speciesAt(index)),
          growthStatus: CropGrowthStatus.GROWING
        })
      );

    const storedDestination = async (bedType: BedType): Promise<Bed> => {
      const bed = BedFactory.create({
        userId: createUserId(ownerId),
        bedType
      });
      await context.container.resolve<BedRepository>('bedRepository').save(bed);
      return bed;
    };

    const moveTogether = async (
      crops: PlantInstance[],
      target: Bed
    ): Promise<void> => {
      await context.container
        .resolve<PlantInstanceRepository>('plantInstanceRepository')
        .saveMany(crops);
      await transplant({ crops, target });
    };

    const logEntries = (): Promise<Document[]> =>
      context.db.collection('cultivation_log_entries').find().toArray();

    const announced = (eventName: string): Promise<number> =>
      context.db.collection('outbox').countDocuments({ eventName });

    it.each([
      ['raised_bed', 'transplant'],
      ['seedbed', 'prickingOut']
    ] as const)(
      'are one for 1000 crops of one species that move to a %s',
      async (bedType, type) => {
        const plantId = randomPlantId();
        const crops = cropsOf(1000, () => plantId);

        await moveTogether(crops, await storedDestination(bedType));

        const entries = await logEntries();
        expect(entries).toHaveLength(1);
        expect(entries[0]).toMatchObject({ type, scope: 'crops' });
        expect(entries[0]?.plantInstanceIds).toHaveLength(1000);
        expect(entries[0]?.cropsSnapshot).toHaveLength(1000);
        expect(await announced('cultivation-log-entry.recorded')).toBe(1);
        expect(await announced('plant-instance.transplanted')).toBe(1000);
      }
    );

    it('are one for each crop when 1000 crops of 1000 species move together', async () => {
      const crops = cropsOf(1000, () => randomPlantId());

      await moveTogether(crops, await storedDestination('raised_bed'));

      const entries = await logEntries();
      expect(entries).toHaveLength(1000);
      expect(new Set(entries.map(({ scope }) => scope as string))).toEqual(
        new Set(['instance'])
      );
      expect(await announced('cultivation-log-entry.recorded')).toBe(1000);
    });

    it('are stored together with the move or not at all', async () => {
      const before = await everythingStored();
      vi.spyOn(
        context.container.resolve('cultivationLogEntryRepository'),
        'createMany'
      ).mockRejectedValue(new ForcedFailure());

      await expect(transplant()).rejects.toBeInstanceOf(ForcedFailure);

      expect(await everythingStored()).toEqual(before);
    });

    it.each([
      ['the owner', 'garden-owner', () => ownerId],
      ['an editor', 'garden-editor', () => editorId]
    ])(
      'belong to the owner and name %s who moves the crop',
      async (_label, username, idOf) => {
        await transplant({ user: { id: idOf(), username } });

        const entries = await context.container
          .resolve('cultivationLogEntryRepository')
          .findAllOwnedBy(ownerId);
        expect(await logEntries()).toHaveLength(1);
        expect(entries.map((entry) => entry.toPrimitives())).toMatchObject([
          {
            type: 'transplant',
            recordedBy: username,
            plantInstanceId: crop.id,
            locationId: destination.locationId,
            originLocationId: destination.locationId,
            details: { fromBedId: crop.bedId, toBedId: destination.id }
          }
        ]);
      }
    );
  });
});
