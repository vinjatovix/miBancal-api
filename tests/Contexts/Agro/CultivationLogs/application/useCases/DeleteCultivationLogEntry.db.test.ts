import { asClass } from 'awilix';

import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { DeleteCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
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

  const documents = () =>
    context.db.collection('cultivation_log_entries').find().toArray();

  beforeAll(async () => {
    context = await createDbTestContext({
      bedRepository: asClass(MongoBedRepository).singleton(),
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

    await useCase.execute(mistaken.id, mistaken.userId);

    expect(await documents()).toEqual(before);
  });

  it('keeps the entry of another gardener stored', async () => {
    const foreign = CultivationLogEntryMother.forBed();
    await store(foreign);
    const before = await documents();

    await expect(
      useCase.execute(foreign.id, randomUserId())
    ).rejects.toBeInstanceOf(DomainNotFoundException);

    expect(await documents()).toEqual(before);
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

    await useCase.execute(entry.id, entry.userId);

    expect(await documents()).toEqual([]);
  });
});
