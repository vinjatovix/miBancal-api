import { UpdateAnomaly } from '../../../../../../src/Contexts/Agro/Anomalies/application/useCases/UpdateAnomaly.js';
import {
  catalogIdKey,
  catalogNamespace,
  catalogSlugKey
} from '../../../../../../src/Contexts/shared/application/cache/index.js';
import {
  DomainNotFoundException,
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CacheRepositoryFake } from '../../../../shared/__mocks__/CacheRepositoryFake.js';
import { random } from '../../../../shared/fixtures/random.js';
import { AnomalyReadRepositoryMock } from '../../__mocks__/AnomalyReadRepositoryMock.js';
import { AnomalyRepositoryMock } from '../../__mocks__/AnomalyRepositoryMock.js';
import { RemedySummaryReaderMock } from '../../__mocks__/RemedySummaryReaderMock.js';
import { PestEmergenceMother } from '../../domain/emergence/PestEmergenceMother.js';
import { AnomalyRemedyMother } from '../../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../../domain/mothers/AnomalyScenarios.js';
import { InfectionCriteriaMother } from '../../domain/weatherRisk/InfectionCriteriaMother.js';
import { RiskSeasonMother } from '../../domain/weatherRisk/RiskSeasonMother.js';
import { AnomalyReadViewMother } from '../queries/AnomalyReadViewMother.js';

const USER = 'curator';

describe('UpdateAnomaly', () => {
  let repository: AnomalyRepositoryMock;
  let readRepository: AnomalyReadRepositoryMock;
  let remedyReader: RemedySummaryReaderMock;
  let cache: CacheRepositoryFake;
  let useCase: UpdateAnomaly;

  beforeEach(() => {
    repository = new AnomalyRepositoryMock();
    readRepository = new AnomalyReadRepositoryMock();
    remedyReader = new RemedySummaryReaderMock();
    cache = new CacheRepositoryFake();
    useCase = new UpdateAnomaly({
      anomalyRepository: repository,
      anomalyReadRepository: readRepository,
      remedySummaryReader: remedyReader,
      cacheRepository: cache
    });
  });

  afterEach(() => repository.clear());

  it('applies a merge-patch by slug and persists the diff', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);

    const updated = await useCase.execute(
      { idOrSlug: anomaly.slug, name: 'Áfido', description: null },
      USER,
      [0]
    );

    expect(updated.name).toBe('Áfido');
    expect(updated.description).toBeUndefined();
    repository.assertUpdateCalled();
  });

  it('invalidates the entry and bumps the generation after a successful update', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);

    await useCase.execute({ idOrSlug: anomaly.slug, name: 'Áfido' }, USER, [0]);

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

  it('does not invalidate the cache when the expected version does not match', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);

    await expect(
      useCase.execute({ idOrSlug: anomaly.slug, name: 'x' }, USER, [99])
    ).rejects.toThrow();

    expect(cache.bumpGenerationMock).not.toHaveBeenCalled();
    expect(cache.deleteMock).not.toHaveBeenCalled();
  });

  it('throws when the expected version does not match', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);

    await expect(
      useCase.execute({ idOrSlug: anomaly.slug, name: 'x' }, USER, [99])
    ).rejects.toThrow();
    repository.assertUpdateNotCalled();
  });

  it('throws not found for an unknown slug', async () => {
    await expect(
      useCase.execute({ idOrSlug: random.word({ min: 4, max: 10 }) }, USER, [0])
    ).rejects.toThrow();
  });

  it('throws not found when the anomaly addressed by slug is soft-deleted', async () => {
    const anomaly = AnomalyScenarios.domainDeleted();
    repository.addToStorage(anomaly);

    await expect(
      useCase.execute({ idOrSlug: anomaly.slug, name: 'x' }, USER, [
        anomaly.version
      ])
    ).rejects.toBeInstanceOf(DomainNotFoundException);
    repository.assertUpdateNotCalled();
  });

  it('stores confusedWith when every slug exists', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);
    readRepository.addToStorage(AnomalyReadViewMother.withSlug('mildiu'));

    const updated = await useCase.execute(
      { idOrSlug: anomaly.slug, confusedWith: ['mildiu'] },
      USER,
      [0]
    );

    expect(updated.confusedWith).toStrictEqual(['mildiu']);
    repository.assertUpdateCalled();
  });

  it('rejects an update whose confusedWith names an unknown slug', async () => {
    const anomaly = AnomalyScenarios.domainBase();
    repository.addToStorage(anomaly);

    await expect(
      useCase.execute(
        { idOrSlug: anomaly.slug, confusedWith: ['ghost'] },
        USER,
        [0]
      )
    ).rejects.toBeInstanceOf(InvalidArgumentException);
    repository.assertUpdateNotCalled();
  });

  describe('remedies', () => {
    const { of: remedy } = AnomalyRemedyMother;

    const storedWithRemedies = () => {
      const anomaly = AnomalyScenarios.withRemedies();
      repository.addToStorage(anomaly);
      return anomaly;
    };

    it('checks a sent list once with the normalised inputs and stores it', async () => {
      const anomaly = storedWithRemedies();
      remedyReader.givenExistingSlugs('jabon-potasico');

      const updated = await useCase.execute(
        {
          idOrSlug: anomaly.slug,
          remedies: [remedy(' jabon-potasico ', ['curative'])]
        },
        USER,
        [0]
      );

      remedyReader.assertFindExistingSlugsCalledOnceWith(['jabon-potasico']);
      expect(updated.remedies).toStrictEqual([
        remedy('jabon-potasico', ['curative'])
      ]);
      repository.assertUpdateCalled();
    });

    it.each([
      { label: 'cleared with null', changes: { remedies: null } },
      { label: 'omitted', changes: { name: 'Mildiu velloso' } }
    ])('makes no lookup when remedies is $label', async ({ changes }) => {
      const anomaly = storedWithRemedies();

      await useCase.execute({ idOrSlug: anomaly.slug, ...changes }, USER, [0]);

      remedyReader.assertFindExistingSlugsNotCalled();
      repository.assertUpdateCalled();
    });

    it('refuses an input that is not active, writing nothing and keeping the cache', async () => {
      const anomaly = storedWithRemedies();

      await expect(
        useCase.execute(
          { idOrSlug: anomaly.slug, remedies: [remedy('ghost-input')] },
          USER,
          [0]
        )
      ).rejects.toBeInstanceOf(InvalidArgumentException);

      repository.assertUpdateNotCalled();
      expect(cache.deleteMock).not.toHaveBeenCalled();
      expect(cache.bumpGenerationMock).not.toHaveBeenCalled();
    });

    it('refuses a repeated purpose without any lookup', async () => {
      const anomaly = storedWithRemedies();

      await expect(
        useCase.execute(
          {
            idOrSlug: anomaly.slug,
            remedies: [remedy('caldo-bordeles', ['curative', 'curative'])]
          },
          USER,
          [0]
        )
      ).rejects.toBeInstanceOf(InvalidArgumentException);

      remedyReader.assertFindExistingSlugsNotCalled();
      repository.assertUpdateNotCalled();
    });

    it('still checks the stored list sent again, and keeps the version', async () => {
      const anomaly = storedWithRemedies();
      remedyReader.givenExistingSlugs(
        'caldo-bordeles',
        'cola-caballo',
        'infusion-manzanilla'
      );

      const updated = await useCase.execute(
        { idOrSlug: anomaly.slug, remedies: AnomalyRemedyMother.mildiuList() },
        USER,
        [0]
      );

      remedyReader.assertFindExistingSlugsCalledOnceWith([
        'caldo-bordeles',
        'cola-caballo',
        'infusion-manzanilla'
      ]);
      expect(updated.version).toBe(0);
    });

    it('refuses a version mismatch before any lookup', async () => {
      const anomaly = storedWithRemedies();

      await expect(
        useCase.execute(
          { idOrSlug: anomaly.slug, remedies: [remedy('caldo-bordeles')] },
          USER,
          [7]
        )
      ).rejects.toBeInstanceOf(DomainStaleVersionException);

      remedyReader.assertFindExistingSlugsNotCalled();
    });
  });

  describe('emergence', () => {
    it('lets an update holding only the model reach the aggregate', async () => {
      const anomaly = AnomalyScenarios.domainBase();
      repository.addToStorage(anomaly);
      const emergence = PestEmergenceMother.complete();

      const updated = await useCase.execute(
        { idOrSlug: anomaly.slug, emergence },
        USER,
        [0]
      );

      expect(updated.emergence).toStrictEqual(emergence);
      repository.assertUpdateCalled();
    });

    it('forwards a category change together with the removal of the model', async () => {
      const anomaly = AnomalyScenarios.withEmergence();
      repository.addToStorage(anomaly);

      const updated = await useCase.execute(
        { idOrSlug: anomaly.slug, category: 'disease', emergence: null },
        USER,
        [0]
      );

      expect(updated.category).toBe('disease');
      expect(updated.emergence).toBeUndefined();
      repository.assertUpdateCalled();
    });
  });

  describe('risk season and infection criteria', () => {
    it('lets an update holding only the blocks reach the aggregate', async () => {
      const anomaly = AnomalyScenarios.domainBase({ category: 'disease' });
      repository.addToStorage(anomaly);
      const riskSeason = RiskSeasonMother.summer();
      const infectionCriteria = InfectionCriteriaMother.hutton();

      const updated = await useCase.execute(
        { idOrSlug: anomaly.slug, riskSeason, infectionCriteria },
        USER,
        [0]
      );

      expect(updated.riskSeason).toStrictEqual(riskSeason);
      expect(updated.infectionCriteria).toStrictEqual(infectionCriteria);
      repository.assertUpdateCalled();
    });

    it('forwards a change to disorder together with the removal of both blocks', async () => {
      const anomaly = AnomalyScenarios.diseaseWithInfectionCriteria();
      repository.addToStorage(anomaly);

      const updated = await useCase.execute(
        {
          idOrSlug: anomaly.slug,
          category: 'disorder',
          riskSeason: null,
          infectionCriteria: null
        },
        USER,
        [0]
      );

      expect(updated.category).toBe('disorder');
      expect(updated.riskSeason).toBeUndefined();
      expect(updated.infectionCriteria).toBeUndefined();
      repository.assertUpdateCalled();
    });
  });
});
