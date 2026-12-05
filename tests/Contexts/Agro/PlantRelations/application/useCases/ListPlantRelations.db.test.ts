import { asClass, asValue } from 'awilix';
import { up } from '../../../../../../migrations/scripts/20261028120000-create-plant-relations-collection.js';
import type {
  PlantRelationReadRepository,
  PlantRelationReadView
} from '../../../../../../src/Contexts/Agro/PlantRelations/application/queries/index.js';
import { ListPlantRelations } from '../../../../../../src/Contexts/Agro/PlantRelations/application/useCases/ListPlantRelations.js';
import type { PlantRelationFilter } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/entities/types/PlantRelationFilter.js';
import type { PlantRelationMechanism } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/entities/types/PlantRelationMechanism.js';
import type { PlantRelationRepository } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/repositories/interfaces/PlantRelationRepository.js';
import { TaxonomicScope } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/valueObjects/TaxonomicScope.js';
import { PlantRelationQueryMapper } from '../../../../../../src/Contexts/Agro/PlantRelations/infrastructure/persistence/mappers/PlantRelationQueryMapper.js';
import { MongoPlantRelationReadRepository } from '../../../../../../src/Contexts/Agro/PlantRelations/infrastructure/persistence/MongoPlantRelationReadRepository.js';
import { MongoPlantRelationRepository } from '../../../../../../src/Contexts/Agro/PlantRelations/infrastructure/persistence/MongoPlantRelationRepository.js';
import { plantRelationPersistenceMapper } from '../../../../../../src/Contexts/Agro/PlantRelations/mappers/plantRelationPersistenceMapper.js';
import type { PlantReadRepository } from '../../../../../../src/Contexts/Agro/Plants/application/queries/index.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { PlantQueryMapper } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantReadRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantReadRepository.js';
import { MongoPlantRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../shared/fixtures/random.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import {
  ASTERACEAE_FAMILY_ID,
  PlantIdentityBuilder,
  SOLANACEAE_FAMILY_ID
} from '../../../Plants/domain/mothers/PlantIdentityBuilder.js';
import { PlantRelationFamilySummaryReaderMock } from '../../__mocks__/PlantRelationFamilySummaryReaderMock.js';
import { PlantSummaryReaderMock } from '../../__mocks__/PlantSummaryReaderMock.js';
import { PlantRelationMother } from '../../domain/mothers/PlantRelationMother.js';

const PAGE_SIZE = 3;

const anyPlant = (): TaxonomicScope => TaxonomicScope.plant(random.uuid());

describe('ListPlantRelations (db)', () => {
  let context: DbTestContext;
  let relations: PlantRelationRepository;
  let useCase: ListPlantRelations;

  let tomato: Plant;
  let lettuce: Plant;

  const save = async (
    source: TaxonomicScope,
    target: TaxonomicScope,
    mechanism: PlantRelationMechanism = 'pest_repellent'
  ): Promise<string> => {
    const relation = PlantRelationMother.scoped(source, target, { mechanism });
    await relations.save(relation);

    return relation.id;
  };

  const readPage = (
    appliesToPlantId: PlantRelationFilter['appliesToPlantId'],
    page: number
  ) =>
    useCase.execute({
      query: {
        filter: { appliesToPlantId },
        pagination: { page, limit: PAGE_SIZE }
      }
    });

  const everyPage = async (
    appliesToPlantId: PlantRelationFilter['appliesToPlantId']
  ): Promise<{ ids: string[]; totalItems: number }> => {
    const first = await readPage(appliesToPlantId, 1);
    const { totalPages, totalItems } = first.pagination;
    const rest = await Promise.all(
      Array.from({ length: Math.max(totalPages - 1, 0) }, (_, index) =>
        readPage(appliesToPlantId, index + 2)
      )
    );
    const ids = [first, ...rest].flatMap(({ data }) =>
      data.map((view: PlantRelationReadView) => view.id)
    );

    return { ids, totalItems };
  };

  beforeAll(async () => {
    context = await createDbTestContext({
      plantQueryMapper: asClass(PlantQueryMapper).singleton(),
      plantReadRepository: asClass(MongoPlantReadRepository).singleton(),
      plantRepository: asClass(MongoPlantRepository).singleton(),
      plantRelationPersistenceMapper: asValue(plantRelationPersistenceMapper),
      plantRelationQueryMapper: asClass(PlantRelationQueryMapper).singleton(),
      plantRelationRepository: asClass(
        MongoPlantRelationRepository
      ).singleton(),
      plantRelationReadRepository: asClass(
        MongoPlantRelationReadRepository
      ).singleton()
    });
    await up(context.db);

    const { container } = context;
    relations = container.resolve<PlantRelationRepository>(
      'plantRelationRepository'
    );
    useCase = new ListPlantRelations({
      plantRelationReadRepository:
        container.resolve<PlantRelationReadRepository>(
          'plantRelationReadRepository'
        ),
      plantReadRepository: container.resolve<PlantReadRepository>(
        'plantReadRepository'
      ),
      plantSummaryReader: new PlantSummaryReaderMock(),
      familySummaryReader: new PlantRelationFamilySummaryReaderMock()
    });
  });

  beforeEach(async () => {
    await context.reset();
    tomato = PlantFactory.tomato();
    lettuce = PlantFactory.random({ identity: PlantIdentityBuilder.lettuce() });
    const plants =
      context.container.resolve<PlantRepository>('plantRepository');
    await plants.save(tomato);
    await plants.save(lettuce);
  });

  afterAll(async () => {
    await context.close();
  });

  it('returns, across its pages, exactly the union of the relations of each plant, each once', async () => {
    const forTomato = [
      await save(TaxonomicScope.plant(tomato.id), anyPlant()),
      await save(anyPlant(), TaxonomicScope.plant(tomato.id)),
      await save(TaxonomicScope.genus('Solanum'), anyPlant()),
      await save(anyPlant(), TaxonomicScope.family(SOLANACEAE_FAMILY_ID))
    ];
    const forLettuce = [
      await save(TaxonomicScope.plant(lettuce.id), anyPlant()),
      await save(anyPlant(), TaxonomicScope.genus('Lactuca')),
      await save(TaxonomicScope.family(ASTERACEAE_FAMILY_ID), anyPlant())
    ];
    const forBoth = [
      await save(
        TaxonomicScope.genus('Solanum'),
        TaxonomicScope.plant(lettuce.id)
      ),
      await save(TaxonomicScope.genus('Trifolium'), TaxonomicScope.all()),
      await save(
        TaxonomicScope.genus('Tagetes'),
        TaxonomicScope.all(),
        'growth_stimulator'
      )
    ];
    const unrelated = [
      await save(TaxonomicScope.genus('Allium'), anyPlant()),
      await save(anyPlant(), TaxonomicScope.family(random.uuid()))
    ];

    const both = await everyPage({ in: [tomato.id, lettuce.id] });
    const ofTomato = await everyPage({ eq: tomato.id });
    const ofLettuce = await everyPage({ eq: lettuce.id });

    const union = new Set([...ofTomato.ids, ...ofLettuce.ids]);
    expect(new Set(both.ids)).toEqual(union);
    expect(both.ids).toHaveLength(union.size);
    expect(both.totalItems).toBe(union.size);
    expect(new Set(both.ids)).toEqual(
      new Set([...forTomato, ...forLettuce, ...forBoth])
    );
    unrelated.forEach((id) => expect(both.ids).not.toContain(id));
  });
});
