import { DeleteAnomaly } from '../../../../../../src/Contexts/Agro/Anomalies/application/useCases/DeleteAnomaly.js';
import { AnomalyStatus } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyStatus.js';
import { AnomalyNamedByPlantsException } from '../../../../../../src/Contexts/Agro/Anomalies/domain/errors/index.js';
import {
  catalogIdKey,
  catalogNamespace,
  catalogSlugKey
} from '../../../../../../src/Contexts/shared/application/cache/index.js';
import {
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CacheRepositoryFake } from '../../../../shared/__mocks__/CacheRepositoryFake.js';
import { random } from '../../../../shared/fixtures/random.js';
import { AffectedPlantsReaderMock } from '../../__mocks__/AffectedPlantsReaderMock.js';
import { AnomalyRepositoryMock } from '../../__mocks__/AnomalyRepositoryMock.js';
import { AnomalyScenarios } from '../../domain/mothers/AnomalyScenarios.js';

const USER = 'curator';

describe('DeleteAnomaly', () => {
  let repository: AnomalyRepositoryMock;
  let cache: CacheRepositoryFake;
  let affectedPlants: AffectedPlantsReaderMock;
  let useCase: DeleteAnomaly;

  beforeEach(() => {
    repository = new AnomalyRepositoryMock();
    cache = new CacheRepositoryFake();
    affectedPlants = new AffectedPlantsReaderMock();
    useCase = new DeleteAnomaly({
      affectedPlantsReader: affectedPlants,
      anomalyRepository: repository,
      cacheRepository: cache
    });
  });

  afterEach(() => repository.clear());

  it('soft-deletes an active anomaly by slug', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);

    await useCase.execute(anomaly.slug, USER, [0]);

    repository.assertUpdateCalled();
    const [, deleted] = repository.getLastUpdateArgs();
    expect(deleted.status).toBe(AnomalyStatus.DELETED);
    expect(deleted.deletedAt).toBeDefined();
  });

  it('invalidates the entry and bumps the generation after a soft delete', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);

    await useCase.execute(anomaly.slug, USER, [0]);

    expect(cache.deleteMock).toHaveBeenCalledWith(
      catalogIdKey('anomalies', anomaly.idValue)
    );
    expect(cache.deleteMock).toHaveBeenCalledWith(
      catalogSlugKey('anomalies', anomaly.slug)
    );
    expect(cache.bumpGenerationMock).toHaveBeenCalledWith(
      catalogNamespace('anomalies')
    );
  });

  it('throws not found for an unknown slug', async () => {
    await expect(
      useCase.execute(random.word({ min: 4, max: 10 }), USER, [0])
    ).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  it('throws when the expected version does not match', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);

    await expect(useCase.execute(anomaly.slug, USER, [99])).rejects.toThrow();
    repository.assertUpdateNotCalled();
  });

  it('throws not found when the anomaly addressed by slug is soft-deleted', async () => {
    const anomaly = AnomalyScenarios.domainDeleted();
    repository.addToStorage(anomaly);

    await expect(
      useCase.execute(anomaly.slug, USER, [anomaly.version])
    ).rejects.toBeInstanceOf(DomainNotFoundException);
    repository.assertUpdateNotCalled();
  });

  describe('while active plants name the anomaly', () => {
    it('refuses the retirement with the slug and the count, writing nothing', async () => {
      const anomaly = AnomalyScenarios.domainBase();
      repository.addToStorage(anomaly);
      affectedPlants.givenActivePlantsNaming(2);

      const refusal = useCase.execute(anomaly.slug, USER, [0]);

      await expect(refusal).rejects.toBeInstanceOf(
        AnomalyNamedByPlantsException
      );
      await expect(refusal).rejects.toMatchObject({
        slug: anomaly.slug,
        plantCount: 2
      });
      repository.assertUpdateNotCalled();
      expect(cache.deleteMock).not.toHaveBeenCalled();
      expect(cache.bumpGenerationMock).not.toHaveBeenCalled();
    });

    it('counts by the slug of the anomaly addressed by its id', async () => {
      const anomaly = AnomalyScenarios.domainBase();
      repository.addToStorage(anomaly);
      affectedPlants.givenActivePlantsNaming(1);

      await expect(
        useCase.execute(anomaly.idValue, USER, [0])
      ).rejects.toBeInstanceOf(AnomalyNamedByPlantsException);
      affectedPlants.assertCountActiveNamingCalledOnceWith(anomaly.slug);
    });
  });

  it('retires an anomaly no active plant names', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);
    affectedPlants.givenActivePlantsNaming(0);

    await useCase.execute(anomaly.slug, USER, [0]);

    affectedPlants.assertCountActiveNamingCalledOnceWith(anomaly.slug);
    repository.assertUpdateCalled();
  });

  it.each([
    {
      label: 'an unknown anomaly',
      slugOf: () => random.word({ min: 4, max: 10 }),
      version: 0,
      exception: DomainNotFoundException
    },
    {
      label: 'a stale expected version',
      slugOf: (slug: string) => slug,
      version: 99,
      exception: DomainStaleVersionException
    }
  ])(
    'checks $label before counting plants',
    async ({ slugOf, version, exception }) => {
      const anomaly = AnomalyScenarios.domainBase();
      repository.addToStorage(anomaly);
      affectedPlants.givenActivePlantsNaming(3);

      await expect(
        useCase.execute(slugOf(anomaly.slug), USER, [version])
      ).rejects.toBeInstanceOf(exception);
      affectedPlants.assertCountActiveNamingNotCalled();
    }
  );
});
