import { asClass } from 'awilix';

import { registerEventSubscribers } from '../../../../../../src/apps/agroApi/wiring/eventSubscriptions.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import {
  RecordCultivationLogEntry,
  RecordTransplantOnPlantInstanceTransplanted
} from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { MongoGardenInputRepository } from '../../../../../../src/Contexts/Agro/GardenInputs/infrastructure/persistence/MongoGardenInputRepository.js';
import { TransplantPlantInstances } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { PlantQueryMapper } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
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

const MOVE_DAY = '2026-05-10';

class ForcedFailure extends Error {}

describe('the log entry of a transplant with stored gardens', () => {
  let context: DbTestContext;
  let garden: Awaited<ReturnType<typeof storedSharedGarden>>;
  let origin: Bed;
  let destination: Bed;
  let crop: PlantInstance;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      anomalyRepository: asClass(MongoAnomalyRepository).singleton(),
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton(),
      gardenInputRepository: asClass(MongoGardenInputRepository).singleton(),
      plantQueryMapper: asClass(PlantQueryMapper).singleton(),
      plantRepository: asClass(MongoPlantRepository).singleton(),
      recordCultivationLogEntry: asClass(RecordCultivationLogEntry),
      recordTransplantOnPlantInstanceTransplanted: asClass(
        RecordTransplantOnPlantInstanceTransplanted
      ),
      reminderRepository: asClass(MongoReminderRepository).singleton(),
      transplantPlantInstances: asClass(TransplantPlantInstances)
    });
    registerEventSubscribers(context.container);
  });

  beforeEach(async () => {
    await context.reset();
    garden = await storedSharedGarden(context);
    origin = await storedBed();
    destination = await storedBed();
    crop = PlantInstanceMother.create({
      userId: origin.userId,
      bedId: origin.id
    });
    await context.container.resolve('plantInstanceRepository').save(crop);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  const storedBed = async (): Promise<Bed> => {
    const bed = BedFactory.create({
      userId: createUserId(garden.ownerId),
      locationId: garden.sharedId
    });
    await context.container.resolve<BedRepository>('bedRepository').save(bed);
    return bed;
  };

  const transplantAs = (
    id: string,
    username: string
  ): Promise<PlantInstance[]> =>
    context.container.resolve('transplantPlantInstances').execute(
      {
        transplantedAt: MOVE_DAY,
        items: [{ id: crop.id, version: crop.version, bedId: destination.id }]
      },
      { id, username, email: `${username}@example.com`, roles: ['user'] }
    );

  const documents = () =>
    context.db.collection('cultivation_log_entries').find().toArray();

  it.each([
    ['the owner', 'garden-owner', () => garden.ownerId],
    ['an editor', 'garden-editor', () => garden.editorId]
  ])(
    'belongs to the owner and names %s when they move the crop',
    async (_label, username, idOf) => {
      await transplantAs(idOf(), username);

      const entries = await context.container
        .resolve('cultivationLogEntryRepository')
        .findAllOwnedBy(garden.ownerId);
      expect(await documents()).toHaveLength(1);
      expect(entries.map((entry) => entry.toPrimitives())).toMatchObject([
        {
          type: 'transplant',
          recordedBy: username,
          plantInstanceId: crop.id,
          locationId: garden.sharedId,
          originLocationId: garden.sharedId,
          details: { fromBedId: origin.id, toBedId: destination.id }
        }
      ]);
    }
  );

  it('is stored together with the move or not at all', async () => {
    jest
      .spyOn(
        context.container.resolve('cultivationLogEntryRepository'),
        'create'
      )
      .mockRejectedValue(new ForcedFailure());

    await expect(
      transplantAs(garden.editorId, 'garden-editor')
    ).rejects.toBeInstanceOf(ForcedFailure);

    const stored = await context.container
      .resolve('plantInstanceRepository')
      .findOwnedById(crop.id, garden.ownerId);
    expect(stored?.bedId).toBe(origin.id);
    expect(await documents()).toEqual([]);
  });
});
