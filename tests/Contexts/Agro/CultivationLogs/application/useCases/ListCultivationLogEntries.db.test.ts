import { asClass } from 'awilix';

import { ListCultivationLogEntries } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('ListCultivationLogEntries with stored entries', () => {
  let context: DbTestContext;
  let useCase: ListCultivationLogEntries;

  beforeAll(async () => {
    context = await createDbTestContext({
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton(),
      listCultivationLogEntries: asClass(ListCultivationLogEntries)
    });
    useCase = context.container.resolve('listCultivationLogEntries');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('gives the entries of the gardener newest first, up to the last page', async () => {
    const userId = randomUserId();
    const repository = context.container.resolve(
      'cultivationLogEntryRepository'
    );
    const days = ['2026-12-01', '2026-12-03', '2026-12-02'];
    for (const date of days) {
      await repository.create(
        CultivationLogEntryMother.forBed({ userId, date })
      );
    }
    await repository.create(CultivationLogEntryMother.forBed());

    const { page: first } = await useCase.execute(userId, { limit: 2 });
    const { page: second } = await useCase.execute(userId, {
      limit: 2,
      ...(first.next && { after: first.next })
    });

    const daysOf = (entries: typeof first.entries): string[] =>
      entries.map(({ date }) => date.toString());
    expect(daysOf(first.entries)).toEqual(['2026-12-03', '2026-12-02']);
    expect(first.next).toEqual(first.entries.at(-1)?.position);
    expect(daysOf(second.entries)).toEqual(['2026-12-01']);
    expect(second.next).toBeUndefined();
  });
});
