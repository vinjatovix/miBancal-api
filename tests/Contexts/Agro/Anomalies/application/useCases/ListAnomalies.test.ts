import { ListAnomalies } from '../../../../../../src/Contexts/Agro/Anomalies/application/useCases/ListAnomalies.js';
import { AnomalyStatus } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyStatus.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { CacheRepositoryFake } from '../../../../shared/__mocks__/CacheRepositoryFake.js';
import { AnomalyReadRepositoryMock } from '../../__mocks__/AnomalyReadRepositoryMock.js';
import { RemedySummaryReaderMock } from '../../__mocks__/RemedySummaryReaderMock.js';
import { AnomalyRemedyMother } from '../../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyReadViewMother } from '../queries/AnomalyReadViewMother.js';
import { RemedySummaryViewMother } from '../queries/RemedySummaryViewMother.js';

const CATALOG_TTL = 86400;

const curator: UserSessionInfo = {
  id: 'id',
  username: 'curator',
  email: 'curator@example.com',
  roles: ['admin']
};

describe('ListAnomalies', () => {
  let repository: AnomalyReadRepositoryMock;
  let remedyReader: RemedySummaryReaderMock;
  let cache: CacheRepositoryFake;
  let useCase: ListAnomalies;

  beforeEach(() => {
    repository = new AnomalyReadRepositoryMock();
    remedyReader = new RemedySummaryReaderMock();
    cache = new CacheRepositoryFake();
    useCase = new ListAnomalies({
      anomalyReadRepository: repository,
      remedySummaryReader: remedyReader,
      cacheRepository: cache,
      cacheCatalogTtlSeconds: CATALOG_TTL
    });
  });

  it('restricts anonymous callers to ACTIVE anomalies', async () => {
    repository.addToStorage(AnomalyReadViewMother.base());

    await useCase.execute(undefined);

    repository.assertFindAllHasBeenCalledWith({
      filter: { status: { eq: AnomalyStatus.ACTIVE } }
    });
  });

  it('does not force a status filter for a curator', async () => {
    repository.addToStorage(AnomalyReadViewMother.base());

    await useCase.execute(curator);

    repository.assertFindAllHasBeenCalledWith({ filter: {} });
  });

  it('caches the public listing with the catalog TTL', async () => {
    repository.addToStorage(AnomalyReadViewMother.base());

    await useCase.execute(undefined);

    expect(cache.setMock).toHaveBeenCalledWith(
      expect.stringContaining('agro:v1:anomalies:list:'),
      expect.anything(),
      CATALOG_TTL
    );
  });

  it('serves a repeated public listing from cache without re-querying', async () => {
    repository.addToStorage(AnomalyReadViewMother.base());
    const findAll = jest.spyOn(repository, 'findAll');

    await useCase.execute(undefined);
    await useCase.execute(undefined);

    expect(findAll).toHaveBeenCalledTimes(1);
  });

  it('re-queries after the catalog generation is bumped', async () => {
    repository.addToStorage(AnomalyReadViewMother.base());
    const findAll = jest.spyOn(repository, 'findAll');

    await useCase.execute(undefined);
    await cache.bumpGeneration('agro:v1:anomalies');
    await useCase.execute(undefined);

    expect(findAll).toHaveBeenCalledTimes(2);
  });

  it('bypasses the cache entirely for curator listings', async () => {
    repository.addToStorage(AnomalyReadViewMother.base());

    await useCase.execute(curator);

    expect(cache.getMock).not.toHaveBeenCalled();
    expect(cache.setMock).not.toHaveBeenCalled();
  });

  describe('including the remedies', () => {
    const caldo = RemedySummaryViewMother.of('caldo-bordeles');

    const storedPage = () => {
      repository.addToStorage(
        AnomalyReadViewMother.withRemedies([
          AnomalyRemedyMother.of('caldo-bordeles', ['curative'])
        ])
      );
      repository.addToStorage(
        AnomalyReadViewMother.withRemedies(
          [AnomalyRemedyMother.of('jabon-potasico')],
          'pulgones'
        )
      );
      remedyReader.givenSummaries(caldo);
    };

    it('reads and caches the listing as if there were no include', async () => {
      storedPage();
      const findAll = jest.spyOn(repository, 'findAll');

      await useCase.execute(undefined, { query: { include: ['remedies'] } });
      await useCase.execute(undefined);

      expect(findAll).toHaveBeenCalledTimes(1);
      repository.assertFindAllHasBeenCalledWith({
        filter: { status: { eq: AnomalyStatus.ACTIVE } }
      });
    });

    it('embeds the whole page after the cached read with one lookup', async () => {
      storedPage();
      const findAll = jest.spyOn(repository, 'findAll');

      await useCase.execute(undefined);
      const { data } = await useCase.execute(undefined, {
        query: { include: ['remedies'] }
      });

      expect(findAll).toHaveBeenCalledTimes(1);

      expect(data.map((view) => view.remedies?.[0]?.input)).toStrictEqual([
        caldo,
        'jabon-potasico'
      ]);
      remedyReader.assertFindActiveSummariesBySlugsCalledOnceWith([
        'caldo-bordeles',
        'jabon-potasico'
      ]);
    });

    it('embeds the curator listing too', async () => {
      storedPage();

      const { data } = await useCase.execute(curator, {
        query: { include: ['remedies'] }
      });

      expect(data[0]?.remedies?.[0]?.input).toStrictEqual(caldo);
      repository.assertFindAllHasBeenCalledWith({ filter: {} });
    });

    it('makes no lookup when no anomaly on the page has remedies', async () => {
      repository.addToStorage(AnomalyReadViewMother.base());

      await useCase.execute(undefined, { query: { include: ['remedies'] } });

      remedyReader.assertFindActiveSummariesBySlugsNotCalled();
    });

    it('makes no lookup without include and keeps the stored slugs', async () => {
      storedPage();

      const { data } = await useCase.execute(undefined);

      remedyReader.assertFindActiveSummariesBySlugsNotCalled();
      expect(data.map((view) => view.remedies?.[0]?.input)).toStrictEqual([
        'caldo-bordeles',
        'jabon-potasico'
      ]);
    });

    it('forwards filter, sort, pagination and fields and keeps the pagination', async () => {
      storedPage();
      const findAll = jest.spyOn(repository, 'findAll');

      const page = await useCase.execute(curator, {
        query: {
          include: ['remedies'],
          filter: { category: { eq: 'disease' } },
          sort: { name: 'asc' },
          pagination: { page: 1, limit: 10 },
          fields: ['slug', 'remedies']
        }
      });

      repository.assertFindAllHasBeenCalledWith({
        filter: { category: { eq: 'disease' } },
        sort: { name: 'asc' },
        pagination: { page: 1, limit: 10 },
        fields: ['slug', 'remedies']
      });
      const listed: unknown = await findAll.mock.results[0]?.value;
      expect(listed).toHaveProperty('pagination', page.pagination);
    });
  });
});
