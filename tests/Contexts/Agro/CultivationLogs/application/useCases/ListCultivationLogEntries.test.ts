import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { ListCultivationLogEntries } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { CultivationLogPageQuery } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

describe('ListCultivationLogEntries', () => {
  const userId = randomUserId();
  const last = CultivationLogEntryMother.forBed({ userId });
  const storedPage = { entries: [last], next: last.position };
  const ownReach = { ownerId: userId, shared: [] };
  const shownPage = {
    views: [
      { kind: 'complete', fields: last.toPrimitives(), permission: 'owner' }
    ],
    next: last.position
  };

  let repository: CultivationLogEntryRepositoryMock;
  let useCase: ListCultivationLogEntries;

  beforeEach(() => {
    repository = new CultivationLogEntryRepositoryMock();
    repository.findPageSeenFrom.mockResolvedValue(storedPage);
    useCase = new ListCultivationLogEntries({
      cultivationLogEntryRepository: repository,
      gardenAccess: gardenAccessOver()
    });
  });

  it('asks for the newest entries first when no direction is chosen', async () => {
    const listed = await useCase.execute(userId, { limit: 10 });

    expect(repository.findPageSeenFrom.mock.calls).toEqual([
      [ownReach, { direction: 'desc', limit: 10 }]
    ]);
    expect(listed).toEqual({ ...shownPage, direction: 'desc' });
  });

  it('passes every choice on as given, and the owner apart from the filter', async () => {
    const query: CultivationLogPageQuery = {
      filter: {
        type: { in: ['watering', 'pruning'] },
        scope: { eq: 'instance' },
        bedId: { eq: randomBedId() },
        plantInstanceId: { eq: randomPlantInstanceId() },
        date: { gte: '2026-12-01', lte: '2026-12-07' }
      },
      direction: 'asc',
      limit: 10,
      after: CultivationLogEntryMother.forCrop().position
    };

    const listed = await useCase.execute(userId, query);

    expect(repository.findPageSeenFrom.mock.calls).toEqual([[ownReach, query]]);
    expect(listed).toEqual({ ...shownPage, direction: 'asc' });
  });

  it('reads the shared locations of an editor and shows what they can see of each entry', async () => {
    const garden = new SharedGarden();
    const departure = CultivationLogEntryMother.betweenLocations({
      userId: garden.owner.id,
      locationId: garden.unshared.id,
      originLocationId: garden.shared.id
    });
    repository.findPageSeenFrom.mockResolvedValue({
      entries: [departure],
      next: departure.position
    });

    const { views, next } = await new ListCultivationLogEntries({
      cultivationLogEntryRepository: repository,
      gardenAccess: garden.gardenAccess
    }).execute(garden.editor.id, { limit: 1 });

    expect(repository.findPageSeenFrom.mock.calls[0]?.[0]).toEqual({
      ownerId: garden.editor.id,
      shared: [{ ownerId: garden.owner.id, locationIds: [garden.shared.id] }]
    });
    expect(views.map(({ kind }) => kind)).toEqual(['departure']);
    expect(next).toEqual(departure.position);
  });
  it('marks each entry as own or shared for the reader', async () => {
    const garden = new SharedGarden();
    const own = CultivationLogEntryMother.forBed({ userId: garden.editor.id });
    const shared = CultivationLogEntryMother.forBed({
      userId: garden.owner.id,
      locationId: garden.shared.id
    });
    repository.findPageSeenFrom.mockResolvedValue({ entries: [own, shared] });

    const { views } = await new ListCultivationLogEntries({
      cultivationLogEntryRepository: repository,
      gardenAccess: garden.gardenAccess
    }).execute(garden.editor.id, { limit: 10 });

    expect(
      views.map(({ fields, permission }) => [fields.id, permission])
    ).toEqual([
      [own.id, 'owner'],
      [shared.id, 'editor']
    ]);
  });

  it.each([
    [
      'owner',
      (garden: SharedGarden) => ({ ownerId: garden.editor.id, shared: [] })
    ],
    [
      'editor',
      (garden: SharedGarden) => ({
        shared: [{ ownerId: garden.owner.id, locationIds: [garden.shared.id] }]
      })
    ]
  ] as const)(
    'reads only the places of the reader as %s, without telling the repository why',
    async (permission, reachIn) => {
      const garden = new SharedGarden();
      repository.findPageSeenFrom.mockResolvedValue({ entries: [] });

      await new ListCultivationLogEntries({
        cultivationLogEntryRepository: repository,
        gardenAccess: garden.gardenAccess
      }).execute(garden.editor.id, { limit: 10, permissions: [permission] });

      expect(repository.findPageSeenFrom.mock.calls).toEqual([
        [reachIn(garden), { direction: 'desc', limit: 10 }]
      ]);
    }
  );
});
