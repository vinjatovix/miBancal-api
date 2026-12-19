import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { ListCultivationLogEntries } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { CultivationLogPageQuery } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('ListCultivationLogEntries', () => {
  const userId = randomUserId();
  const last = CultivationLogEntryMother.forBed({ userId });
  const storedPage = { entries: [last], next: last.position };

  let repository: CultivationLogEntryRepositoryMock;
  let useCase: ListCultivationLogEntries;

  beforeEach(() => {
    repository = new CultivationLogEntryRepositoryMock();
    repository.findPageOwnedBy.mockResolvedValue(storedPage);
    useCase = new ListCultivationLogEntries({
      cultivationLogEntryRepository: repository
    });
  });

  it('asks for the newest entries first when no direction is chosen', async () => {
    const listed = await useCase.execute(userId, { limit: 10 });

    expect(repository.findPageOwnedBy.mock.calls).toEqual([
      [userId, { direction: 'desc', limit: 10 }]
    ]);
    expect(listed).toEqual({ page: storedPage, direction: 'desc' });
  });

  it('passes every choice on as given, and the owner apart from the filter', async () => {
    const query: CultivationLogPageQuery = {
      filter: {
        type: { in: ['watering', 'pruning'] },
        scope: { eq: 'instance' },
        bedId: { eq: randomBedId() },
        plantInstanceId: { eq: randomPlantInstanceId() }
      },
      direction: 'asc',
      limit: 10,
      after: CultivationLogEntryMother.forCrop().position
    };

    const listed = await useCase.execute(userId, query);

    expect(repository.findPageOwnedBy.mock.calls).toEqual([[userId, query]]);
    expect(listed).toEqual({ page: storedPage, direction: 'asc' });
  });
});
