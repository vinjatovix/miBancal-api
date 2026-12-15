import { CreateAnomaly } from '../../../../../../src/Contexts/Agro/Anomalies/application/useCases/CreateAnomaly.js';
import { createAnomalyId } from '../../../../../../src/Contexts/Agro/Anomalies/domain/AnomalyId.js';
import {
  catalogIdKey,
  catalogNamespace,
  catalogSlugKey
} from '../../../../../../src/Contexts/shared/application/cache/index.js';
import {
  DomainConflictException,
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

describe('CreateAnomaly', () => {
  let repository: AnomalyRepositoryMock;
  let readRepository: AnomalyReadRepositoryMock;
  let remedyReader: RemedySummaryReaderMock;
  let cache: CacheRepositoryFake;
  let useCase: CreateAnomaly;

  beforeEach(() => {
    repository = new AnomalyRepositoryMock();
    readRepository = new AnomalyReadRepositoryMock();
    remedyReader = new RemedySummaryReaderMock();
    cache = new CacheRepositoryFake();
    useCase = new CreateAnomaly({
      anomalyRepository: repository,
      anomalyReadRepository: readRepository,
      remedySummaryReader: remedyReader,
      cacheRepository: cache
    });
  });

  afterEach(() => repository.clear());

  it('creates and persists an anomaly', async () => {
    const dto = AnomalyScenarios.createDtoBase();

    const anomaly = await useCase.execute(dto, USER);

    expect(anomaly.idValue).toBe(dto.id);
    expect(anomaly.slug).toBe(dto.slug);
    expect(anomaly.category).toBe(dto.category);
    repository.assertExistsCalledWith(dto.id);
    repository.assertSaveHasBeenCalledWith(anomaly);
  });

  it('invalidates the created entry keys and bumps the catalog generation', async () => {
    const dto = AnomalyScenarios.createDtoBase();

    const anomaly = await useCase.execute(dto, USER);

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

  it('does not touch the cache when creation is rejected', async () => {
    const id = random.uuid();
    repository.addToStorage(
      AnomalyScenarios.domainBase({ id: createAnomalyId(id) })
    );

    await expect(
      useCase.execute(AnomalyScenarios.createDtoBase({ id }), USER)
    ).rejects.toBeInstanceOf(DomainConflictException);

    expect(cache.bumpGenerationMock).not.toHaveBeenCalled();
    expect(cache.deleteMock).not.toHaveBeenCalled();
  });

  it('throws a conflict when the id already exists', async () => {
    const id = random.uuid();
    repository.addToStorage(
      AnomalyScenarios.domainBase({ id: createAnomalyId(id) })
    );
    const dto = AnomalyScenarios.createDtoBase({ id });

    await expect(useCase.execute(dto, USER)).rejects.toBeInstanceOf(
      DomainConflictException
    );
    repository.assertSaveNotCalled();
  });

  it('persists an anomaly whose confusedWith slugs all exist', async () => {
    readRepository.addToStorage(AnomalyReadViewMother.withSlug('mildiu'));
    const dto = AnomalyScenarios.createDtoBase({ confusedWith: ['mildiu'] });

    const anomaly = await useCase.execute(dto, USER);

    expect(anomaly.confusedWith).toStrictEqual(['mildiu']);
    repository.assertSaveHasBeenCalledWith(anomaly);
  });

  it('rejects a create whose confusedWith names an unknown slug', async () => {
    const dto = AnomalyScenarios.createDtoBase({ confusedWith: ['ghost'] });

    await expect(useCase.execute(dto, USER)).rejects.toBeInstanceOf(
      InvalidArgumentException
    );
    repository.assertSaveNotCalled();
  });

  describe('remedies', () => {
    const { of: remedy } = AnomalyRemedyMother;

    it('checks the normalised inputs once and saves the anomaly with them', async () => {
      remedyReader.givenExistingSlugs('caldo-bordeles', 'cola-caballo');
      const dto = AnomalyScenarios.createDtoBase({
        remedies: [
          remedy(' caldo-bordeles ', ['curative', 'preventive']),
          remedy('cola-caballo', [])
        ]
      });

      const anomaly = await useCase.execute(dto, USER);

      remedyReader.assertFindExistingSlugsCalledOnceWith([
        'caldo-bordeles',
        'cola-caballo'
      ]);
      expect(anomaly.remedies).toStrictEqual([
        remedy('caldo-bordeles', ['preventive', 'curative']),
        remedy('cola-caballo')
      ]);
      repository.assertSaveHasBeenCalledWith(anomaly);
    });

    it.each([
      {
        label: 'a repeated input',
        remedies: [remedy('caldo-bordeles'), remedy('caldo-bordeles')]
      },
      {
        label: 'a repeated purpose',
        remedies: [remedy('caldo-bordeles', ['curative', 'curative'])]
      }
    ])('refuses $label without any lookup or save', async ({ remedies }) => {
      const dto = AnomalyScenarios.createDtoBase({ remedies });

      await expect(useCase.execute(dto, USER)).rejects.toBeInstanceOf(
        InvalidArgumentException
      );

      remedyReader.assertFindExistingSlugsNotCalled();
      repository.assertSaveNotCalled();
    });

    it('refuses an input that is not active, saving nothing and keeping the cache', async () => {
      remedyReader.givenExistingSlugs('caldo-bordeles');
      const dto = AnomalyScenarios.createDtoBase({
        remedies: [remedy('caldo-bordeles'), remedy('ghost-input')]
      });

      await expect(useCase.execute(dto, USER)).rejects.toBeInstanceOf(
        InvalidArgumentException
      );

      repository.assertSaveNotCalled();
      expect(cache.deleteMock).not.toHaveBeenCalled();
      expect(cache.bumpGenerationMock).not.toHaveBeenCalled();
    });

    it.each([
      { label: 'without remedies', overrides: {} },
      { label: 'with an empty list', overrides: { remedies: [] } }
    ])(
      'makes no lookup and saves no remedies $label',
      async ({ overrides }) => {
        const dto = AnomalyScenarios.createDtoBase(overrides);

        const anomaly = await useCase.execute(dto, USER);

        remedyReader.assertFindExistingSlugsNotCalled();
        expect(
          repository.getStoredPrimitives(anomaly.idValue)
        ).not.toHaveProperty('remedies');
      }
    );

    it('refuses an unknown confusedWith slug before looking up any remedy', async () => {
      const dto = AnomalyScenarios.createDtoBase({
        confusedWith: ['ghost'],
        remedies: [remedy('caldo-bordeles')]
      });

      await expect(useCase.execute(dto, USER)).rejects.toBeInstanceOf(
        InvalidArgumentException
      );

      remedyReader.assertFindExistingSlugsNotCalled();
    });
  });

  it('stores the emergence model of a pest', async () => {
    const emergence = PestEmergenceMother.complete();
    const dto = AnomalyScenarios.createDtoBase({ emergence });

    const anomaly = await useCase.execute(dto, USER);

    expect(anomaly.emergence).toStrictEqual(emergence);
    expect(
      repository.getStoredPrimitives(anomaly.idValue)?.emergence
    ).toStrictEqual(emergence);
  });

  it('stores the risk season and infection criteria of a disease', async () => {
    const riskSeason = RiskSeasonMother.summer();
    const infectionCriteria = InfectionCriteriaMother.hutton();
    const dto = AnomalyScenarios.createDtoBase({
      category: 'disease',
      riskSeason,
      infectionCriteria
    });

    const anomaly = await useCase.execute(dto, USER);
    const stored = repository.getStoredPrimitives(anomaly.idValue);

    expect(stored?.riskSeason).toStrictEqual(riskSeason);
    expect(stored?.infectionCriteria).toStrictEqual(infectionCriteria);
  });
});
