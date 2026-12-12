import { ListPlants } from '../../../../../../src/Contexts/Agro/Plants/application/useCases/ListPlants.js';
import { PlantStatus } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantStatus.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { DomainUnauthorizedException } from '../../../../../../src/Contexts/shared/domain/errors/DomainUnauthorizedException.js';
import { CacheRepositoryFake } from '../../../../shared/__mocks__/CacheRepositoryFake.js';
import { random } from '../../../../shared/fixtures/random.js';
import { UserBookmarksRepositoryMock } from '../../../Bookmarks/__mocks__/UserBookmarksRepositoryMock.js';
import { UserBookmarksMother } from '../../../Bookmarks/domain/entities/UserBookmarksMother.js';
import { FamilySummaryReaderMock } from '../../__mocks__/FamilySummaryReaderMock.js';
import { PlantLikesCounterReaderFake } from '../../__mocks__/PlantLikesCounterReaderFake.js';
import { PlantReadRepositoryMock } from '../../__mocks__/PlantReadRepositoryMock.js';
import { FamilySummaryViewMother } from '../queries/FamilySummaryViewMother.js';
import { PlantReadViewMother } from '../queries/PlantReadViewMother.js';

const CATALOG_TTL = 86400;

describe('ListPlants', () => {
  let repository: PlantReadRepositoryMock;
  let familySummaryReader: FamilySummaryReaderMock;
  let userBookmarksRepository: UserBookmarksRepositoryMock;
  let likesCounter: PlantLikesCounterReaderFake;
  let cache: CacheRepositoryFake;
  let listPlants: ListPlants;
  const USER = {
    id: random.uuid(),
    roles: ['user']
  } as UserSessionInfo;
  const ADMIN = {
    id: random.uuid(),
    roles: ['admin']
  } as UserSessionInfo;
  const COLLABORATOR = {
    roles: ['collaborator']
  } as UserSessionInfo;

  beforeEach(() => {
    repository = new PlantReadRepositoryMock();
    familySummaryReader = new FamilySummaryReaderMock();
    userBookmarksRepository = new UserBookmarksRepositoryMock();
    likesCounter = new PlantLikesCounterReaderFake();
    cache = new CacheRepositoryFake();
    listPlants = new ListPlants({
      plantReadRepository: repository,
      familySummaryReader,
      userBookmarksRepository,
      plantLikesCounterRepository: likesCounter,
      cacheRepository: cache,
      cacheCatalogTtlSeconds: CATALOG_TTL
    });
  });

  it('should call repository with all plants for admin users', async () => {
    repository.addToStorage(PlantReadViewMother.deleted());
    repository.addToStorage(PlantReadViewMother.random());

    await listPlants.execute(ADMIN);

    repository.assertFindAllHasBeenCalledWith({ filter: {} });
  });

  it('should call repository with all plants for collaborator users', async () => {
    await listPlants.execute(COLLABORATOR);

    repository.assertFindAllHasBeenCalledWith({ filter: {} });
  });

  it('should call repository with active status filter for non-admin users', async () => {
    await listPlants.execute(USER);

    repository.assertFindAllHasBeenCalledWith({
      filter: {
        status: { eq: PlantStatus.ACTIVE }
      }
    });
  });

  it('should keep the user filter and add the active status for anonymous requests', async () => {
    await listPlants.execute(undefined, {
      query: { filter: { identity: { contains: 'tom' } } }
    });

    repository.assertFindAllHasBeenCalledWith({
      filter: {
        identity: { contains: 'tom' },
        status: { eq: PlantStatus.ACTIVE }
      }
    });
  });

  it('should pass sort and pagination through unchanged', async () => {
    const query = {
      sort: { name: 'desc' as const },
      pagination: { page: 2, limit: 5 }
    };

    await listPlants.execute(ADMIN, { query });

    repository.assertFindAllHasBeenCalledWith({ ...query, filter: {} });
  });

  it('returns stored data as is, without building a Plant', async () => {
    const plant = PlantReadViewMother.breakingABusinessRule();
    repository.addToStorage(plant);

    const result = await listPlants.execute(ADMIN);

    expect(result.data).toEqual([plant]);
    expect(result.data[0]).toBe(plant);
  });

  describe('with a fieldset', () => {
    it('should forward the fieldset with the visibility filter', async () => {
      await listPlants.execute(USER, { query: { fields: ['identity'] } });

      repository.assertFindAllHasBeenCalledWith({
        fields: ['identity'],
        filter: { status: { eq: PlantStatus.ACTIVE } }
      });
    });

    it('should return only id and the selected fields', async () => {
      const plant = PlantReadViewMother.random();
      repository.addToStorage(plant);

      const { data } = await listPlants.execute(ADMIN, {
        query: { fields: ['identity'] }
      });

      expect(data).toEqual([{ id: plant.id, identity: plant.identity }]);
    });
  });

  describe('including the family', () => {
    it('should never send include to the repository', async () => {
      await listPlants.execute(ADMIN, { query: { include: ['family'] } });

      repository.assertFindAllHasBeenCalledWith({ filter: {} });
    });

    it('should embed each plant its own family with one read', async () => {
      const [first, second] = [
        FamilySummaryViewMother.random(),
        FamilySummaryViewMother.random()
      ];
      familySummaryReader.add(first, second);
      const plants = [
        PlantReadViewMother.ofFamily(first.id),
        PlantReadViewMother.ofFamily(second.id),
        PlantReadViewMother.ofFamily(first.id)
      ];
      plants.forEach((plant) => repository.addToStorage(plant));

      const { data } = await listPlants.execute(ADMIN, {
        query: { include: ['family'] }
      });

      expect(data.map((plant) => plant.identity?.family)).toEqual([
        first,
        second,
        first
      ]);
      familySummaryReader.assertCalledOnceWith([first.id, second.id]);
    });

    it('should not read families without include', async () => {
      repository.addToStorage(PlantReadViewMother.ofFamily(random.uuid()));

      await listPlants.execute(ADMIN);

      familySummaryReader.assertNotCalled();
    });

    it('should not read families when the fieldset leaves out identity', async () => {
      repository.addToStorage(PlantReadViewMother.ofFamily(random.uuid()));

      const { data } = await listPlants.execute(ADMIN, {
        query: { include: ['family'], fields: ['traits'] }
      });

      expect(data[0]).not.toHaveProperty('identity');
      familySummaryReader.assertNotCalled();
    });
  });

  describe('with bookmark filter', () => {
    it('should throw authentication error for anonymous users', async () => {
      await expect(
        listPlants.execute(undefined, {
          query: { filter: { bookmarked: { eq: true } } }
        })
      ).rejects.toThrow(DomainUnauthorizedException);
    });

    it('should filter by bookmarked plants', async () => {
      const plant1 = PlantReadViewMother.random();
      const bookmarks = UserBookmarksMother.ofPlants(USER.id, [plant1.id]);
      userBookmarksRepository.addToStorage(bookmarks);

      await listPlants.execute(USER, {
        query: { filter: { bookmarked: { eq: true } } }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { id: { in: [plant1.id] }, status: { eq: PlantStatus.ACTIVE } }
      });
    });

    it('should filter by non-bookmarked plants', async () => {
      const plant1 = PlantReadViewMother.random();
      const bookmarks = UserBookmarksMother.ofPlants(USER.id, [plant1.id]);
      userBookmarksRepository.addToStorage(bookmarks);

      await listPlants.execute(USER, {
        query: { filter: { bookmarked: { eq: false } } }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { id: { nin: [plant1.id] }, status: { eq: PlantStatus.ACTIVE } }
      });
    });
  });

  describe('by plant ids', () => {
    const [A, B, C] = [random.uuid(), random.uuid(), random.uuid()].sort(
      (left, right) => left.localeCompare(right)
    ) as [string, string, string];
    const ACTIVE = { eq: PlantStatus.ACTIVE };

    it('reads the requested plants among the active ones', async () => {
      await listPlants.execute(USER, {
        query: { filter: { id: { in: [C, A, B] } } }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { id: { in: [A, B, C] }, status: ACTIVE }
      });
    });

    it('reads one plant with eq like a list of one', async () => {
      await listPlants.execute(USER, {
        query: { filter: { id: { eq: A.toUpperCase() } } }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { id: { in: [A] }, status: ACTIVE }
      });
    });

    it('shares one cache entry for the same plants in any order, case or repetition', async () => {
      const findAll = jest.spyOn(repository, 'findAll');

      await listPlants.execute(USER, {
        query: { filter: { id: { in: [A, B, C] } } }
      });
      await listPlants.execute(USER, {
        query: { filter: { id: { in: [C.toUpperCase(), B, A, B] } } }
      });

      expect(findAll).toHaveBeenCalledTimes(1);
      const [[firstKey], [secondKey]] = cache.getMock.mock.calls as [
        [string],
        [string]
      ];
      expect(secondKey).toBe(firstKey);
    });

    it('lets a privileged reader see the requested plants whatever their status', async () => {
      await listPlants.execute(ADMIN, {
        query: { filter: { id: { in: [B, A] } } }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { id: { in: [A, B] } }
      });
    });

    it('keeps only the bookmarked plants among the requested ones', async () => {
      userBookmarksRepository.addToStorage(
        UserBookmarksMother.ofPlants(USER.id, [B, C])
      );

      await listPlants.execute(USER, {
        query: { filter: { id: { in: [A, B] }, bookmarked: { eq: true } } }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { id: { in: [B] }, status: ACTIVE }
      });
      expect(cache.getMock).not.toHaveBeenCalled();
    });

    it('keeps the requested plants that are not bookmarked', async () => {
      userBookmarksRepository.addToStorage(
        UserBookmarksMother.ofPlants(USER.id, [B])
      );

      await listPlants.execute(USER, {
        query: { filter: { id: { in: [A, B] }, bookmarked: { eq: false } } }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { id: { in: [A, B], nin: [B] }, status: ACTIVE }
      });
      expect(cache.getMock).not.toHaveBeenCalled();
    });

    it('asks for a session when the requested plants are filtered by bookmark', async () => {
      await expect(
        listPlants.execute(undefined, {
          query: { filter: { id: { in: [A] }, bookmarked: { eq: true } } }
        })
      ).rejects.toThrow(DomainUnauthorizedException);
    });

    it('forwards the fieldset, sort and pagination and embeds the family', async () => {
      const family = FamilySummaryViewMother.random();
      familySummaryReader.add(family);
      const plant = PlantReadViewMother.ofFamily(family.id);
      repository.addToStorage(plant);

      const { data } = await listPlants.execute(USER, {
        query: {
          filter: { id: { in: [plant.id] } },
          fields: ['identity'],
          sort: { name: 'asc' },
          pagination: { page: 1, limit: 10 },
          include: ['family']
        }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { id: { in: [plant.id] }, status: ACTIVE },
        fields: ['identity'],
        sort: { name: 'asc' },
        pagination: { page: 1, limit: 10 }
      });
      expect(data[0]?.identity?.family).toEqual(family);
    });
  });

  describe('caching', () => {
    it('caches the public listing with the catalog TTL', async () => {
      repository.addToStorage(PlantReadViewMother.random());

      await listPlants.execute(USER);

      expect(cache.setMock).toHaveBeenCalledWith(
        expect.stringContaining('agro:v1:plants:list:'),
        expect.anything(),
        CATALOG_TTL
      );
    });

    it('serves a repeated public listing from cache without re-querying', async () => {
      repository.addToStorage(PlantReadViewMother.random());
      const findAll = jest.spyOn(repository, 'findAll');

      await listPlants.execute(USER);
      await listPlants.execute(USER);

      expect(findAll).toHaveBeenCalledTimes(1);
    });

    it('merges the live likesCount on a cold read', async () => {
      const plant = PlantReadViewMother.random();
      repository.addToStorage(plant);
      likesCounter.set(plant.id, 5);

      const { data } = await listPlants.execute(USER);

      expect(data[0]?.likesCount).toBe(5);
    });

    it('merges updated live likesCount on a warm cache read', async () => {
      const plant = PlantReadViewMother.random();
      repository.addToStorage(plant);
      likesCounter.set(plant.id, 5);
      await listPlants.execute(USER);
      likesCounter.set(plant.id, 12);

      const { data } = await listPlants.execute(USER);

      expect(data[0]?.likesCount).toBe(12);
    });

    it('re-queries after the catalog generation is bumped', async () => {
      repository.addToStorage(PlantReadViewMother.random());
      const findAll = jest.spyOn(repository, 'findAll');

      await listPlants.execute(USER);
      await cache.bumpGeneration('agro:v1:plants');
      await listPlants.execute(USER);

      expect(findAll).toHaveBeenCalledTimes(2);
    });

    it('bypasses the cache entirely for curator listings', async () => {
      repository.addToStorage(PlantReadViewMother.random());

      await listPlants.execute(ADMIN);

      expect(cache.getMock).not.toHaveBeenCalled();
      expect(cache.setMock).not.toHaveBeenCalled();
    });

    it('bypasses the cache for identity-specific bookmark listings', async () => {
      const plant = PlantReadViewMother.random();
      userBookmarksRepository.addToStorage(
        UserBookmarksMother.ofPlants(USER.id, [plant.id])
      );

      await listPlants.execute(USER, {
        query: { filter: { bookmarked: { eq: true } } }
      });

      expect(cache.getMock).not.toHaveBeenCalled();
      expect(cache.setMock).not.toHaveBeenCalled();
    });
  });
});
