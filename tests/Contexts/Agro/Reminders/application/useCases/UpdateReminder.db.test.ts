import { asClass } from 'awilix';

import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { UpdateReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/UpdateReminder.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { storedSharedGarden } from '../../../LocationSharing/fixtures/storedSharedGarden.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

class ForcedFailure extends Error {}

describe('reopening the stored work of crops that moved', () => {
  let context: DbTestContext;
  let reminderRepository: ReminderRepository;
  let ownerId: string;
  let beds: [Bed, Bed];
  let crops: [PlantInstance, PlantInstance];
  let reminder: Reminder;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      reminderRepository: asClass(MongoReminderRepository).singleton(),
      updateReminder: asClass(UpdateReminder)
    });
    reminderRepository = context.container.resolve('reminderRepository');
  });

  beforeEach(async () => {
    await context.reset();
    const garden = await storedSharedGarden(context);
    ownerId = garden.ownerId;
    const storedBed = async (): Promise<Bed> => {
      const bed = BedFactory.create({
        userId: createUserId(ownerId),
        locationId: garden.sharedId
      });
      await context.container.resolve<BedRepository>('bedRepository').save(bed);
      return bed;
    };
    const storedCrop = async (bed: Bed): Promise<PlantInstance> => {
      const crop = PlantInstanceMother.create({
        userId: bed.userId,
        bedId: bed.id,
        growthStatus: CropGrowthStatus.GROWING
      });
      await context.container.resolve('plantInstanceRepository').save(crop);
      return crop;
    };
    beds = [await storedBed(), await storedBed()];
    crops = [await storedCrop(beds[0]), await storedCrop(beds[1])];
    reminder = ReminderMother.forCrops(
      beds[0].id,
      crops.map(({ id }) => id),
      {
        userId: ownerId,
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT
      }
    );
    await reminderRepository.create(reminder);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  const reopen = (): Promise<Reminder> =>
    context.container
      .resolve('updateReminder')
      .execute(
        { id: reminder.id, userId: ownerId, status: 'pending' },
        'garden-owner',
        [0]
      );

  const stored = async () =>
    (await reminderRepository.findAllOwnedBy(ownerId)).map((item) =>
      item.toPrimitives()
    );

  it('stores the original and its part', async () => {
    await reopen();

    const [original, part] = (await stored()).toSorted((first) =>
      first.id === reminder.id ? -1 : 1
    );
    expect(original).toMatchObject({
      id: reminder.id,
      bedId: beds[0].id,
      plantInstanceIds: [crops[0].id],
      status: 'pending',
      version: 1
    });
    expect(part).toMatchObject({
      bedId: beds[1].id,
      plantInstanceIds: [crops[1].id],
      status: 'pending',
      version: 1
    });
  });

  it('leaves the original finished when a part cannot be stored', async () => {
    jest
      .spyOn(reminderRepository, 'create')
      .mockRejectedValue(new ForcedFailure());

    await expect(reopen()).rejects.toBeInstanceOf(ForcedFailure);

    expect(await stored()).toEqual([reminder.toPrimitives()]);
  });
});
