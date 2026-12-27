import { asClass } from 'awilix';

import { GetCultivationLogEntryById } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { storedSharedGarden } from '../../../LocationSharing/fixtures/storedSharedGarden.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('GetCultivationLogEntryById with stored entries', () => {
  const entry = CultivationLogEntryMother.forCrop();
  let context: DbTestContext;
  let useCase: GetCultivationLogEntryById;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton(),
      getCultivationLogEntryById: asClass(GetCultivationLogEntryById)
    });
    useCase = context.container.resolve('getCultivationLogEntryById');
  });

  beforeEach(async () => {
    await context.reset();
    await context.container
      .resolve('cultivationLogEntryRepository')
      .create(entry);
  });

  afterAll(async () => {
    await context.close();
  });

  it('gives the stored entry with every field', async () => {
    const found = await useCase.execute(entry.id, entry.userId);

    expect(found).toEqual({ kind: 'complete', fields: entry.toPrimitives() });
  });

  it('gives an editor the departure of a stored transplant to an unshared location', async () => {
    const { ownerId, editorId, sharedId, unsharedId } =
      await storedSharedGarden(context);
    const move = CultivationLogEntryMother.betweenLocations({
      userId: ownerId,
      locationId: unsharedId,
      originLocationId: sharedId
    });
    await context.container
      .resolve('cultivationLogEntryRepository')
      .create(move);

    const { kind, fields } = await useCase.execute(move.id, editorId);

    expect(kind).toBe('departure');
    expect(fields.locationId).toBe(sharedId);
  });

  it('does not find it for another gardener', async () => {
    await expect(
      useCase.execute(entry.id, randomUserId())
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
