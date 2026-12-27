import { asClass } from 'awilix';

import { ListCultivationLogEntries } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { CultivationLogPosition } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { storedSharedGarden } from '../../../LocationSharing/fixtures/storedSharedGarden.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('ListCultivationLogEntries with stored entries', () => {
  let context: DbTestContext;
  let useCase: ListCultivationLogEntries;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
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

    const first = await useCase.execute(userId, { limit: 2 });
    const second = await useCase.execute(userId, {
      limit: 2,
      ...(first.next && { after: first.next })
    });

    const daysOf = ({ views }: typeof first): string[] =>
      views.map(({ fields }) => fields.date);
    expect(daysOf(first)).toEqual(['2026-12-03', '2026-12-02']);
    expect(first.next?.id).toBe(first.views.at(-1)?.fields.id);
    expect(daysOf(second)).toEqual(['2026-12-01']);
    expect(second.next).toBeUndefined();
  });

  it('mixes the own entries of an editor with those of the shared location, one page after another', async () => {
    const { ownerId, editorId, sharedId, unsharedId } =
      await storedSharedGarden(context);
    const repository = context.container.resolve(
      'cultivationLogEntryRepository'
    );
    const entries = [
      { userId: editorId, date: '2026-12-01' },
      { userId: ownerId, locationId: sharedId, date: '2026-12-02' },
      { userId: ownerId, locationId: unsharedId, date: '2026-12-03' },
      { userId: editorId, date: '2026-12-04' }
    ];
    for (const entry of entries) {
      await repository.create(CultivationLogEntryMother.forBed(entry));
    }

    const days: string[] = [];
    let after: CultivationLogPosition | undefined;
    do {
      const { views, next } = await useCase.execute(editorId, {
        limit: 1,
        ...(after && { after })
      });
      days.push(...views.map(({ fields }) => fields.date));
      after = next;
    } while (after);

    expect(days).toEqual(['2026-12-04', '2026-12-02', '2026-12-01']);
  });
});
