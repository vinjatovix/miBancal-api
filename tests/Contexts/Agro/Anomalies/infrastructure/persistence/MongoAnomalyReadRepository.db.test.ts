import { asClass } from 'awilix';
import { up as createAnomaliesRemediesIndex } from '../../../../../../migrations/scripts/20261126120000-create-anomalies-remedies-index.js';
import type { AnomalyReadRepository } from '../../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import type { AnomalyFilter } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyFilter.js';
import { AnomalyStatus } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyStatus.js';
import type { AnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/domain/repositories/interfaces/AnomalyRepository.js';
import { MongoAnomalyReadRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyReadRepository.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { AnomalyRemedyMother } from '../../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyScenarios } from '../../domain/mothers/AnomalyScenarios.js';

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

describe('MongoAnomalyReadRepository filtering by remedy', () => {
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

  beforeEach(async () => {
    await context.reset();
    await seedCatalog();
  });

  afterAll(async () => {
    await context.close();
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
