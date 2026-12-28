import { asClass } from 'awilix';

import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { DeleteCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { storedSharedGarden } from '../../../LocationSharing/fixtures/storedSharedGarden.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('DeleteCultivationLogEntry with stored entries', () => {
  let context: DbTestContext;
  let useCase: DeleteCultivationLogEntry;

  const store = async (
    ...entries: readonly CultivationLogEntry[]
  ): Promise<void> => {
    const repository = context.container.resolve(
      'cultivationLogEntryRepository'
    );
    for (const entry of entries) await repository.create(entry);
  };

  const deleteAs = (userId: string, id: string): Promise<void> =>
    useCase.execute({
      id,
      userId,
      username: CultivationLogEntryMother.AUTHOR
    });

  const documents = () =>
    context.db.collection('cultivation_log_entries').find().toArray();

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton(),
      deleteCultivationLogEntry: asClass(DeleteCultivationLogEntry)
    });
    useCase = context.container.resolve('deleteCultivationLogEntry');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('removes the document of the entry and leaves the other one as it was', async () => {
    const mistaken = CultivationLogEntryMother.forBed();
    const kept = CultivationLogEntryMother.forBed({ userId: mistaken.userId });
    await store(kept);
    const before = await documents();
    await store(mistaken);

    await deleteAs(mistaken.userId, mistaken.id);

    expect(await documents()).toEqual(before);
  });

  it('keeps the entry of another gardener stored', async () => {
    const foreign = CultivationLogEntryMother.forBed();
    await store(foreign);
    const before = await documents();

    await expect(deleteAs(randomUserId(), foreign.id)).rejects.toBeInstanceOf(
      DomainNotFoundException
    );

    expect(await documents()).toEqual(before);
  });

  it('lets an editor delete from the garden of the owner only what they recorded', async () => {
    const { ownerId, editorId, sharedId } = await storedSharedGarden(context);
    const inTheGarden = { userId: ownerId, locationId: sharedId };
    const own = CultivationLogEntryMother.forBed(inTheGarden);
    const ofTheOwner = CultivationLogEntryMother.forBed({
      ...inTheGarden,
      recordedBy: 'garden-owner'
    });
    await store(ofTheOwner);
    const before = await documents();
    await store(own);

    await deleteAs(editorId, own.id);
    await expect(deleteAs(editorId, ofTheOwner.id)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );

    expect(await documents()).toEqual(before);
  });

  it('keeps the arrival of a handover from its author until the owner deletes it', async () => {
    const { ownerId, editorId, sharedId } = await storedSharedGarden(context);
    const arrival = CultivationLogEntryMother.handover('arrival', {
      userId: ownerId,
      locationId: sharedId
    });
    const departure = CultivationLogEntryMother.handover('departure', {
      userId: editorId
    });
    await store(departure);
    const onlyTheDeparture = await documents();
    await store(arrival);
    const both = await documents();

    await expect(deleteAs(editorId, arrival.id)).rejects.toBeInstanceOf(
      DomainForbiddenException
    );
    expect(await documents()).toEqual(both);

    await deleteAs(ownerId, arrival.id);
    expect(await documents()).toEqual(onlyTheDeparture);
  });

  it('deletes an entry about a bed deleted since', async () => {
    const bed = BedFactory.create();
    const entry = CultivationLogEntryMother.forBed({
      userId: bed.userId,
      bedId: bed.id
    });
    await store(entry);
    bed.markAsDeleted('gardener');
    await context.container.resolve<BedRepository>('bedRepository').save(bed);

    await deleteAs(entry.userId, entry.id);

    expect(await documents()).toEqual([]);
  });
});
