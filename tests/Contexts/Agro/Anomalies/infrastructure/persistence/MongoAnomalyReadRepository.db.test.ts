import { asClass } from 'awilix';
import { up as createAnomaliesRemediesIndex } from '../../../../../../migrations/scripts/20261126120000-create-anomalies-remedies-index.js';
import type { AnomalyReadRepository } from '../../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import type { Anomaly } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/Anomaly.js';
import type { AnomalyFilter } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyFilter.js';
import { AnomalyStatus } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyStatus.js';
import type { AnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/domain/repositories/interfaces/AnomalyRepository.js';
import { MongoAnomalyReadRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyReadRepository.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import type { MongoAnomalyDocument } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/types/MongoAnomalyDocument.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { PestEmergenceMother } from '../../domain/emergence/PestEmergenceMother.js';
import { AnomalyRemedyMother } from '../../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../../domain/mothers/AnomalyScenarios.js';
import { InfectionCriteriaMother } from '../../domain/weatherRisk/InfectionCriteriaMother.js';
import { RiskSeasonMother } from '../../domain/weatherRisk/RiskSeasonMother.js';

let context: DbTestContext;
let readRepository: AnomalyReadRepository;
let writeRepository: MongoAnomalyRepository;
let anomalyRepository: AnomalyRepository;

const bySlug = (a: string, b: string): number => a.localeCompare(b);

const seedCatalog = async (): Promise<void> => {
  const anomalies = [
    AnomalyScenarios.withRemedies(
      [
        AnomalyRemedyMother.of('caldo-bordeles', ['curative']),
        AnomalyRemedyMother.of('cola-caballo')
      ],
      { slug: 'mildiu', name: 'Mildiu', category: 'disease' }
    ),
    AnomalyScenarios.withRemedies(
      [AnomalyRemedyMother.of('caldo-bordeles', ['preventive'])],
      { slug: 'oidio', name: 'Oídio', category: 'disease' }
    ),
    AnomalyScenarios.withRemedies(
      [AnomalyRemedyMother.of('jabon-potasico', ['curative'])],
      { slug: 'pulgon', name: 'Pulgón', category: 'pest' }
    ),
    AnomalyScenarios.withRemedies([AnomalyRemedyMother.of('caldo-bordeles')], {
      slug: 'arana-roja',
      name: 'Araña roja',
      category: 'pest'
    }),
    AnomalyScenarios.domainBase({
      slug: 'clorosis',
      name: 'Clorosis',
      category: 'disorder'
    })
  ];

  for (const anomaly of anomalies) {
    await anomalyRepository.save(anomaly);
  }
};

const listedSlugs = async (filter: AnomalyFilter): Promise<string[]> => {
  const page = await readRepository.findAll({ filter });

  return page.data.map((view) => String(view.slug)).sort(bySlug);
};

beforeAll(async () => {
  context = await createDbTestContext({
    anomalyReadRepository: asClass(MongoAnomalyReadRepository).singleton(),
    anomalyRepository: asClass(MongoAnomalyRepository).singleton()
  });
  readRepository = context.container.resolve<AnomalyReadRepository>(
    'anomalyReadRepository'
  );
  writeRepository =
    context.container.resolve<MongoAnomalyRepository>('anomalyRepository');
  anomalyRepository = writeRepository;
  await createAnomaliesRemediesIndex(context.db);
});

afterAll(async () => {
  await context.close();
});

describe('MongoAnomalyReadRepository filtering by remedy', () => {
  beforeEach(async () => {
    await context.reset();
    await seedCatalog();
  });

  it('lists exactly the anomalies linking the input, whatever its purposes', async () => {
    await expect(
      listedSlugs({ remedy: { eq: 'caldo-bordeles' } })
    ).resolves.toStrictEqual(['arana-roja', 'mildiu', 'oidio']);
  });

  it('lists the anomalies linking any of the inputs', async () => {
    await expect(
      listedSlugs({ remedy: { in: ['cola-caballo', 'jabon-potasico'] } })
    ).resolves.toStrictEqual(['mildiu', 'pulgon']);
  });

  it('narrows together with the category', async () => {
    await expect(
      listedSlugs({
        remedy: { eq: 'caldo-bordeles' },
        category: { eq: 'pest' }
      })
    ).resolves.toStrictEqual(['arana-roja']);
    await expect(
      listedSlugs({
        remedy: { in: ['caldo-bordeles', 'jabon-potasico'] },
        category: { eq: 'pest' }
      })
    ).resolves.toStrictEqual(['arana-roja', 'pulgon']);
  });

  it('gives an empty page for a slug no anomaly links', async () => {
    await expect(
      listedSlugs({ remedy: { eq: 'purin-ortiga' } })
    ).resolves.toStrictEqual([]);
  });

  it('reads the public remedy listing through the remedy inputs index, never COLLSCAN', async () => {
    const stages = await planOfTheOnlyFind('anomalies', () =>
      readRepository.findAll({
        filter: {
          remedy: { eq: 'caldo-bordeles' },
          status: { eq: AnomalyStatus.ACTIVE }
        }
      })
    );

    expect(stages).toContainEqual({
      stage: 'IXSCAN',
      indexName: 'anomalies_remedies_input'
    });
    expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
  });

  it('filters the write-side listing the same way', async () => {
    const filter: AnomalyFilter = { remedy: { eq: 'caldo-bordeles' } };
    const page = await writeRepository.findAll({ filter });

    expect(page.data.map((anomaly) => anomaly.slug).sort(bySlug)).toStrictEqual(
      await listedSlugs(filter)
    );
  });
});

describe('MongoAnomalyReadRepository reading emergence models', () => {
  const emergence = PestEmergenceMother.withAllPoints();

  const pestWithoutScientificName = (): Anomaly => {
    const anomaly = AnomalyScenarios.withEmergence(
      PestEmergenceMother.complete(),
      { slug: 'gorgojo', name: 'Gorgojo' }
    );
    anomaly.updateGuidance({ scientificName: null }, 'curator');

    return anomaly;
  };

  beforeEach(async () => {
    await context.reset();
    const anomalies = [
      AnomalyScenarios.withEmergence(emergence, {
        slug: 'mosca-de-la-zanahoria',
        name: 'Mosca de la zanahoria',
        scientificName: 'Psila rosae'
      }),
      pestWithoutScientificName(),
      AnomalyScenarios.domainBase({ slug: 'pulgon' }),
      AnomalyScenarios.domainDeleted({ slug: 'carpocapsa', emergence })
    ];
    for (const anomaly of anomalies) {
      await anomalyRepository.save(anomaly);
    }
    await context.db.collection<MongoAnomalyDocument>('anomalies').insertOne(
      AnomalyScenarios.mongoBase({
        slug: 'mildiu',
        category: 'disease',
        emergence
      })
    );
  });

  it('reads the model of one anomaly, whole or selected', async () => {
    await expect(
      readRepository.findActiveBySlug('mosca-de-la-zanahoria')
    ).resolves.toMatchObject({ emergence });
    await expect(
      readRepository.findActiveBySlug('mosca-de-la-zanahoria', {
        fields: ['emergence']
      })
    ).resolves.toHaveProperty('emergence', emergence);
  });

  it('lists only the active pests holding a model, by slug, with their model', async () => {
    await expect(
      readRepository.listActivePestEmergences()
    ).resolves.toStrictEqual([
      {
        slug: 'gorgojo',
        name: 'Gorgojo',
        emergence: PestEmergenceMother.complete()
      },
      {
        slug: 'mosca-de-la-zanahoria',
        name: 'Mosca de la zanahoria',
        scientificName: 'Psila rosae',
        emergence
      }
    ]);
  });

  it('lists the stored remedy links of a pest that has them, in stored order', async () => {
    await anomalyRepository.save(
      AnomalyScenarios.withEmergence(emergence, {
        slug: 'arana-roja',
        name: 'Araña roja',
        remedies: AnomalyRemedyMother.mildiuList()
      })
    );

    const pests = await readRepository.listActivePestEmergences();

    expect(pests.find(({ slug }) => slug === 'arana-roja')).toStrictEqual({
      slug: 'arana-roja',
      name: 'Araña roja',
      scientificName: 'Aphidoidea',
      emergence,
      remedies: AnomalyRemedyMother.mildiuList()
    });
  });
});

describe('MongoAnomalyReadRepository listing weather risks', () => {
  const summer = RiskSeasonMother.summer();
  const allYear = RiskSeasonMother.allYear();
  const hutton = InfectionCriteriaMother.hutton();

  const diseaseWithoutScientificName = (): Anomaly => {
    const anomaly = AnomalyScenarios.withRiskSeason(summer, {
      slug: 'botrytis',
      name: 'Botritis',
      category: 'disease'
    });
    anomaly.updateGuidance({ scientificName: null }, 'curator');

    return anomaly;
  };

  beforeEach(async () => {
    await context.reset();
    const anomalies = [
      AnomalyScenarios.diseaseWithInfectionCriteria(hutton, {
        slug: 'mildiu',
        name: 'Mildiu',
        scientificName: 'Phytophthora infestans'
      }),
      diseaseWithoutScientificName(),
      AnomalyScenarios.withRiskSeason(allYear, {
        slug: 'arana-roja',
        name: 'Araña roja',
        scientificName: 'Tetranychus urticae'
      }),
      AnomalyScenarios.domainBase({ slug: 'pulgon' }),
      AnomalyScenarios.domainDeleted({
        slug: 'oidio',
        category: 'disease',
        riskSeason: summer
      })
    ];
    for (const anomaly of anomalies) {
      await anomalyRepository.save(anomaly);
    }
    await context.db.collection<MongoAnomalyDocument>('anomalies').insertOne(
      AnomalyScenarios.mongoBase({
        slug: 'clorosis',
        category: 'disorder',
        riskSeason: summer
      })
    );
  });

  it('lists only the active diseases and pests holding a season, by slug, with both blocks', async () => {
    await expect(
      readRepository.listActiveWeatherRisks()
    ).resolves.toStrictEqual([
      {
        slug: 'arana-roja',
        name: 'Araña roja',
        category: 'pest',
        scientificName: 'Tetranychus urticae',
        riskSeason: allYear
      },
      {
        slug: 'botrytis',
        name: 'Botritis',
        category: 'disease',
        riskSeason: summer
      },
      {
        slug: 'mildiu',
        name: 'Mildiu',
        category: 'disease',
        scientificName: 'Phytophthora infestans',
        riskSeason: summer,
        infectionCriteria: hutton
      }
    ]);
  });

  it('lists the stored remedy links of a sheet that has them, in stored order', async () => {
    await anomalyRepository.save(
      AnomalyScenarios.withRiskSeason(summer, {
        slug: 'alternaria',
        name: 'Alternaria',
        category: 'disease',
        scientificName: 'Alternaria solani',
        remedies: AnomalyRemedyMother.mildiuList()
      })
    );

    const sheets = await readRepository.listActiveWeatherRisks();

    expect(sheets.find(({ slug }) => slug === 'alternaria')).toStrictEqual({
      slug: 'alternaria',
      name: 'Alternaria',
      category: 'disease',
      scientificName: 'Alternaria solani',
      riskSeason: summer,
      remedies: AnomalyRemedyMother.mildiuList()
    });
  });

  it('keeps the sheets holding only a season out of the emergence models', async () => {
    await anomalyRepository.save(
      AnomalyScenarios.pestWithEmergenceAndRiskSeason({
        slug: 'mosca-de-la-zanahoria',
        name: 'Mosca de la zanahoria',
        scientificName: 'Psila rosae'
      })
    );

    await expect(
      readRepository.listActivePestEmergences()
    ).resolves.toStrictEqual([
      {
        slug: 'mosca-de-la-zanahoria',
        name: 'Mosca de la zanahoria',
        scientificName: 'Psila rosae',
        emergence: PestEmergenceMother.complete()
      }
    ]);
  });
});
