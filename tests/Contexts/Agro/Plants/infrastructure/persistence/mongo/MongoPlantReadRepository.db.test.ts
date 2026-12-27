import { asClass } from 'awilix';
import {
  type Binary,
  Collection,
  type FindOptions,
  type MongoClient,
  type UpdateFilter
} from 'mongodb';
import type { AffectedPlantsReader } from '../../../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import type {
  PlantAnomalyList,
  PlantAnomalyListReader,
  PlantRotationTraitsReader
} from '../../../../../../../src/Contexts/Agro/PlantInstances/application/queries/index.js';
import type {
  PlantField,
  PlantReadRepository
} from '../../../../../../../src/Contexts/Agro/Plants/application/queries/index.js';
import type { Plant } from '../../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import {
  type PlantKnowledgePrimitives,
  PlantStatus
} from '../../../../../../../src/Contexts/Agro/Plants/domain/entities/types/index.js';
import type { PlantFilter } from '../../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantFilter.js';
import type { PlantRepository } from '../../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { PlantKnowledge } from '../../../../../../../src/Contexts/Agro/Plants/domain/value-objects/index.js';
import { PlantQueryMapper } from '../../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantReadRepository } from '../../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantReadRepository.js';
import { MongoPlantRepository } from '../../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { toMongoId } from '../../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { QueryOptions } from '../../../../../../../src/shared/domain/query/interfaces/QueryOptions.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../../shared/fixtures/random.js';
import { PlantReadViewMother } from '../../../application/queries/PlantReadViewMother.js';
import { PlantFactory } from '../../../domain/mothers/PlantFactory.js';
import { PlantIdentityBuilder } from '../../../domain/mothers/PlantIdentityBuilder.js';
import { PlantKnowledgeBuilder } from '../../../domain/mothers/PlantKnowledgeBuilder.js';
import {
  type PlantResource,
  PlantResourceBuilder
} from '../../../domain/mothers/PlantResourceBuilder.js';

type PlantQuery = QueryOptions<PlantFilter, PlantField, never>;

let context: DbTestContext;
let readRepository: PlantReadRepository;
let writeRepository: PlantRepository;
let client: MongoClient;

type StoredId = { _id: Binary | string };

const saveAll = async (plants: Plant[]): Promise<void> => {
  for (const plant of plants) {
    await writeRepository.save(plant);
  }
};

const deleted = (plant: Plant): Plant => {
  plant.markAsDeleted('test-user');

  return plant;
};

const naming = (...anomalies: string[]): Plant =>
  PlantFactory.random({ anomalies });

const named = (primary: string, scientificName: string): Plant =>
  PlantFactory.random({
    identity: PlantIdentityBuilder.named(primary, scientificName)
  });

describe('MongoPlantReadRepository', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      plantQueryMapper: asClass(PlantQueryMapper).singleton(),
      plantReadRepository: asClass(MongoPlantReadRepository).singleton(),
      plantRepository: asClass(MongoPlantRepository).singleton()
    });
    client = context.client;
    const { container } = context;
    readRepository = container.resolve<PlantReadRepository>(
      'plantReadRepository'
    );
    writeRepository = container.resolve<PlantRepository>('plantRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe('findById', () => {
    it('returns the stored plant as a read view', async () => {
      const plant = PlantFactory.full();
      await saveAll([plant]);

      await expect(readRepository.findById(plant.id)).resolves.toEqual(
        PlantReadViewMother.from(plant)
      );
    });

    it('returns a deleted plant', async () => {
      const plant = deleted(PlantFactory.random());
      await saveAll([plant]);

      const view = await readRepository.findById(plant.id);

      expect(view?.status).toBe('DELETED');
    });

    it('returns null when the plant does not exist', async () => {
      await expect(readRepository.findById(random.uuid())).resolves.toBeNull();
    });

    it('leaves out stored fields that are not in the contract', async () => {
      const plant = PlantFactory.tomato();
      await saveAll([plant]);
      await client
        .db()
        .collection<StoredId>('plants')
        .updateOne(
          { _id: toMongoId(plant.id) },
          { $set: { internalNote: 'not for clients' } }
        );

      const view = await readRepository.findById(plant.id);

      expect(view).not.toHaveProperty('internalNote');
      expect(view).toEqual(PlantReadViewMother.from(plant));
    });
  });

  describe('reads with a fieldset', () => {
    it.each(['findById', 'findActiveById'] as const)(
      '%s reads only id and the selected fields',
      async (method) => {
        const plant = PlantFactory.full();
        await saveAll([plant]);

        const view = await readRepository[method](plant.id, {
          fields: ['identity']
        });
        const full = PlantReadViewMother.from(plant);

        expect(view).toStrictEqual({ id: full.id, identity: full.identity });
      }
    );

    it('reads only id for an empty fieldset', async () => {
      const plant = PlantFactory.tomato();
      await saveAll([plant]);

      await expect(
        readRepository.findById(plant.id, { fields: [] })
      ).resolves.toStrictEqual({ id: plant.id });
    });

    it('never reads a stored field outside the contract', async () => {
      const plant = PlantFactory.tomato();
      await saveAll([plant]);
      await client
        .db()
        .collection<StoredId>('plants')
        .updateOne(
          { _id: toMongoId(plant.id) },
          { $set: { internalNote: 'not for clients' } }
        );

      const view = await readRepository.findById(plant.id, {
        fields: ['status']
      });

      expect(view).toStrictEqual({ id: plant.id, status: 'ACTIVE' });
    });
  });

  describe('findActiveById', () => {
    it('returns an active plant', async () => {
      const plant = PlantFactory.random();
      await saveAll([plant]);

      await expect(readRepository.findActiveById(plant.id)).resolves.toEqual(
        PlantReadViewMother.from(plant)
      );
    });

    it('returns null for a deleted plant', async () => {
      const plant = deleted(PlantFactory.random());
      await saveAll([plant]);

      await expect(readRepository.findActiveById(plant.id)).resolves.toBeNull();
    });
  });

  describe('findAll', () => {
    const idsOf = (items: Array<{ id: string }>): string[] =>
      items.map(({ id }) => id);

    const expectSameAsWriteRepository = async (
      options: PlantQuery
    ): Promise<void> => {
      const read = await readRepository.findAll(options);
      const write = await writeRepository.findAll(options);

      expect(idsOf(read.data)).toEqual(idsOf(write.data));
      expect(read.pagination).toEqual(write.pagination);
    };

    beforeEach(async () => {
      await saveAll([
        named('Tomate', 'Solanum lycopersicum'),
        named('apio', 'Apium graveolens'),
        named('Berenjena', 'Solanum melongena'),
        named('lechuga (romana)', 'Lactuca sativa'),
        deleted(named('Zanahoria', 'Daucus carota'))
      ]);
    });

    it.each<[string, PlantQuery]>([
      ['no options', {}],
      ['sort by name', { sort: { name: 'asc' } }],
      ['sort by name in reverse', { sort: { name: 'desc' } }],
      ['sort by scientific name', { sort: { scientificName: 'asc' } }],
      [
        'sort by scientific name in reverse',
        { sort: { scientificName: 'desc' } }
      ],
      [
        'pagination',
        { sort: { name: 'asc' }, pagination: { page: 2, limit: 2 } }
      ],
      [
        'a text filter with regex special characters',
        { filter: { identity: { contains: '(romana)' } } }
      ],
      [
        'the active status filter',
        { filter: { status: { eq: PlantStatus.ACTIVE } } }
      ]
    ])('answers like the write repository for %s', async (_case, options) => {
      await expectSameAsWriteRepository(options);
    });

    it('reads only id and the selected fields, keeping items, order and paging', async () => {
      const options: PlantQuery = {
        sort: { name: 'asc' },
        pagination: { page: 1, limit: 2 }
      };

      const full = await readRepository.findAll(options);
      const sparse = await readRepository.findAll({
        ...options,
        fields: ['identity']
      });

      expect(idsOf(sparse.data)).toEqual(idsOf(full.data));
      expect(sparse.pagination).toEqual(full.pagination);
      expect(sparse.data).toEqual(
        full.data.map(({ id, identity }) => ({ id, identity }))
      );
    });

    it('filters out deleted plants when asked', async () => {
      const { data } = await readRepository.findAll({
        filter: { status: { eq: PlantStatus.ACTIVE } }
      });

      expect(data.map((view) => view.status)).not.toContain('DELETED');
      expect(data).toHaveLength(4);
    });
  });

  describe('image', () => {
    const withResources = (resources: PlantResource[]): Plant =>
      PlantFactory.random({
        knowledge: PlantKnowledgeBuilder.withResources(resources)
      });

    const storedKnowledge = async (
      plant: Plant
    ): Promise<PlantKnowledgePrimitives> => {
      const document = await client
        .db()
        .collection<StoredId & { knowledge?: PlantKnowledgePrimitives }>(
          'plants'
        )
        .findOne({ _id: toMongoId(plant.id) });

      if (!document?.knowledge) {
        throw new Error(`Plant ${plant.id} is stored without knowledge`);
      }

      return document.knowledge;
    };

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('reads the first image resource without fetching knowledge', async () => {
      const first = PlantResourceBuilder.image();
      const plant = withResources([PlantResourceBuilder.video(), first]);
      await saveAll([plant]);
      const findOne = jest.spyOn(Collection.prototype, 'findOne');

      const view = await readRepository.findById(plant.id, {
        fields: ['image']
      });

      const [, options] = findOne.mock.calls[0] ?? [];
      const projection = (options as FindOptions | undefined)?.projection;
      expect(projection).toHaveProperty('image');
      expect(projection).not.toHaveProperty('knowledge');
      await expect(findOne.mock.results[0]?.value).resolves.not.toHaveProperty(
        'knowledge'
      );
      expect(view).toStrictEqual({
        id: plant.id,
        image: { url: first.url, title: first.title, source: first.source }
      });
    });

    // No `Plant` can be saved without an image, so these break stored data:
    // the read side copies it, and the response check rejects the `null`.
    it.each<[string, UpdateFilter<StoredId>]>([
      [
        'no image resource',
        {
          $set: {
            'knowledge.resources': [
              PlantResourceBuilder.video(),
              PlantResourceBuilder.article()
            ]
          }
        }
      ],
      ['no knowledge', { $unset: { knowledge: '' } }]
    ])(
      'reads image as null for a stored plant with %s',
      async (_case, update) => {
        const plant = withResources([PlantResourceBuilder.image()]);
        await saveAll([plant]);
        await client
          .db()
          .collection<StoredId>('plants')
          .updateOne({ _id: toMongoId(plant.id) }, update);

        await expect(
          readRepository.findById(plant.id, { fields: ['image'] })
        ).resolves.toStrictEqual({ id: plant.id, image: null });
      }
    );

    it('leaves image out when the fieldset does not select it', async () => {
      const plant = withResources([PlantResourceBuilder.image()]);
      await saveAll([plant]);

      const view = await readRepository.findById(plant.id, {
        fields: ['identity']
      });

      expect(view).not.toHaveProperty('image');
    });

    it('reads both knowledge and image without a fieldset', async () => {
      const plant = withResources([PlantResourceBuilder.image()]);
      await saveAll([plant]);

      const view = await readRepository.findById(plant.id);

      expect(view?.knowledge).toEqual(await storedKnowledge(plant));
      expect(view?.image).toEqual(plant.knowledge.primaryImage());
    });

    it.each<[string, () => PlantResource[]]>([
      [
        'a video, then two images',
        () => [
          PlantResourceBuilder.video(),
          PlantResourceBuilder.image(),
          PlantResourceBuilder.image()
        ]
      ],
      [
        'images without title or source',
        () => [PlantResourceBuilder.bareImage(), PlantResourceBuilder.image()]
      ]
    ])(
      'reads the same image as the domain rule for %s',
      async (_case, resources) => {
        const plant = withResources(resources());
        await saveAll([plant]);
        const expected = PlantKnowledge.fromPrimitives(
          await storedKnowledge(plant)
        ).primaryImage();

        const sparse = await readRepository.findById(plant.id, {
          fields: ['image']
        });
        const full = await readRepository.findById(plant.id);
        const { data } = await readRepository.findAll({ fields: ['image'] });

        expect(sparse?.image).toEqual(expected);
        expect(full?.image).toEqual(expected);
        expect(data).toStrictEqual([{ id: plant.id, image: expected }]);
      }
    );

    // The API only stores lowercase types, but a document written outside it
    // could hold `Image`, which the case-insensitive listing collation must
    // not take for an image.
    it('never takes an "Image" (other case) written outside the API', async () => {
      const image = PlantResourceBuilder.image();
      const plant = withResources([image]);
      await saveAll([plant]);
      await client
        .db()
        .collection<StoredId>('plants')
        .updateOne(
          { _id: toMongoId(plant.id) },
          {
            $set: {
              'knowledge.resources': [
                { ...PlantResourceBuilder.image(), type: 'Image' },
                image
              ]
            }
          }
        );
      const expected = {
        url: image.url,
        title: image.title,
        source: image.source
      };

      const sparse = await readRepository.findById(plant.id, {
        fields: ['image']
      });
      const { data } = await readRepository.findAll({ fields: ['image'] });

      expect(sparse?.image).toEqual(expected);
      expect(data).toStrictEqual([{ id: plant.id, image: expected }]);
    });
  });

  it('returns an empty page with correct metadata for an empty collection', async () => {
    await expect(readRepository.findAll({})).resolves.toEqual({
      data: [],
      pagination: { page: 1, limit: 20, totalPages: 0, totalItems: 0 }
    });
  });

  describe('findSummariesByIds', () => {
    it('returns minimal summaries for requested active plant IDs in one call', async () => {
      const plant1 = PlantFactory.random();
      const plant2 = PlantFactory.random();
      const deletedPlant = deleted(PlantFactory.random());
      await saveAll([plant1, plant2, deletedPlant]);

      const summaries = await readRepository.findSummariesByIds([
        plant1.id,
        plant2.id,
        deletedPlant.id,
        random.uuid()
      ]);

      expect(summaries).toHaveLength(2);
      expect(
        summaries.map((s) => s.id).sort((a, b) => a.localeCompare(b))
      ).toEqual([plant1.id, plant2.id].sort((a, b) => a.localeCompare(b)));
      const summary1 = summaries.find((s) => s.id === plant1.id);
      expect(summary1).toMatchObject({
        id: plant1.id,
        slug: plant1.identity.slug,
        name: { primary: plant1.identity.name.primary },
        scientificName: plant1.identity.scientificName
      });
    });

    it.each([
      ['an empty list', []],
      ['invalid UUIDs', ['not-a-uuid']]
    ])('returns empty array when given %s', async (_description, input) => {
      const summaries = await readRepository.findSummariesByIds(input);

      expect(summaries).toEqual([]);
    });
  });

  describe('findTaxonomiesByIds', () => {
    const taxonomyOf = (plant: Plant) => {
      const { scientificName, family } = plant.identity.toPrimitives();

      return { id: plant.id, scientificName, familyId: family };
    };

    const byId = <T extends { id: string }>(items: readonly T[]): T[] =>
      [...items].sort((a, b) => a.id.localeCompare(b.id));

    it('returns the id, scientific name and family of the active plants among the ids in one read', async () => {
      const tomato = PlantFactory.tomato();
      const lettuce = PlantFactory.random({
        identity: PlantIdentityBuilder.lettuce()
      });
      await saveAll([tomato, lettuce, PlantFactory.random()]);

      const taxonomies = await readRepository.findTaxonomiesByIds([
        tomato.id,
        lettuce.id
      ]);

      expect(byId(taxonomies)).toEqual(
        byId([taxonomyOf(tomato), taxonomyOf(lettuce)])
      );
    });

    it('omits deleted plants, unknown ids and ids that are not UUIDs', async () => {
      const active = PlantFactory.random();
      const retired = deleted(PlantFactory.random());
      await saveAll([active, retired]);

      const taxonomies = await readRepository.findTaxonomiesByIds([
        active.id,
        retired.id,
        random.uuid(),
        'not-a-uuid'
      ]);

      expect(taxonomies).toEqual([taxonomyOf(active)]);
    });

    it('omits the family when the stored plant has none', async () => {
      const plant = PlantFactory.random();
      await saveAll([plant]);
      await client
        .db()
        .collection<StoredId>('plants')
        .updateOne(
          { _id: toMongoId(plant.id) },
          { $unset: { 'identity.family': '' } }
        );

      const [taxonomy] = await readRepository.findTaxonomiesByIds([plant.id]);

      expect(taxonomy).toEqual({
        id: plant.id,
        scientificName: plant.identity.toPrimitives().scientificName
      });
    });

    it('returns one entry for an id sent several times', async () => {
      const plant = PlantFactory.random();
      await saveAll([plant]);

      const taxonomies = await readRepository.findTaxonomiesByIds([
        plant.id,
        plant.id
      ]);

      expect(taxonomies).toEqual([taxonomyOf(plant)]);
    });

    it('returns an empty list when no id is given', async () => {
      const taxonomies = await readRepository.findTaxonomiesByIds([]);

      expect(taxonomies).toEqual([]);
    });
  });

  describe('findNamesByIds', () => {
    const namesOf = (plant: Plant) => {
      const { name, scientificName } = plant.identity.toPrimitives();

      return { id: plant.id, name: name.primary, scientificName };
    };

    const byId = <T extends { id: string }>(items: readonly T[]): T[] =>
      [...items].sort((a, b) => a.id.localeCompare(b.id));

    it('returns the id and both names of active and deleted plants among the ids', async () => {
      const active = PlantFactory.random();
      const retired = deleted(PlantFactory.random());
      await saveAll([active, retired, PlantFactory.random()]);

      const names = await readRepository.findNamesByIds([
        active.id,
        retired.id
      ]);

      expect(byId(names)).toEqual(byId([namesOf(active), namesOf(retired)]));
    });

    it('omits unknown ids and ids that are not UUIDs', async () => {
      const plant = PlantFactory.random();
      await saveAll([plant]);

      const names = await readRepository.findNamesByIds([
        plant.id,
        random.uuid(),
        'not-a-uuid'
      ]);

      expect(names).toEqual([namesOf(plant)]);
    });

    it('returns one entry for an id sent several times', async () => {
      const plant = PlantFactory.random();
      await saveAll([plant]);

      const names = await readRepository.findNamesByIds([plant.id, plant.id]);

      expect(names).toEqual([namesOf(plant)]);
    });

    it('returns an empty list when no id is given', async () => {
      await expect(readRepository.findNamesByIds([])).resolves.toEqual([]);
    });
  });

  describe('pages read in parallel', () => {
    const PAGE_SIZE = 2;
    const byName = new Intl.Collator('es', { sensitivity: 'accent' });

    type Listed = { id: string; name: string };

    let stored: Listed[];

    const everyPage = async (sort?: PlantQuery['sort']): Promise<Listed[]> => {
      const read = (page: number) =>
        readRepository.findAll({
          ...(sort && { sort }),
          fields: ['identity'],
          pagination: { page, limit: PAGE_SIZE }
        });
      const { pagination } = await read(1);
      const pages = await Promise.all(
        Array.from({ length: pagination.totalPages }, (_, index) =>
          read(index + 1)
        )
      );

      return pages.flatMap(({ data }) =>
        data.map(({ id, identity }) => ({
          id,
          name: identity?.name.primary ?? ''
        }))
      );
    };

    const byId = (left: Listed, right: Listed): number =>
      left.id.localeCompare(right.id);

    beforeEach(async () => {
      const plants = [
        named('Rosa', 'rosa alba'),
        named('rosa', 'rosa canina'),
        named('ROSA', 'rosa gallica'),
        named('Abeto', 'abies alba'),
        named('Tulipán', 'tulipa gesneriana')
      ];
      // Ids are time-ordered, so saving in creation order would make the
      // natural order already match the id tie-break and hide its absence.
      await saveAll([...plants].sort((a, b) => b.id.localeCompare(a.id)));
      stored = plants.map((plant) => ({
        id: plant.id,
        name: plant.identity.toPrimitives().name.primary
      }));
    });

    it('lists every plant once, by id, without a sort', async () => {
      const listed = await everyPage();

      expect(listed.map(({ id }) => id)).toEqual(
        [...stored].sort(byId).map(({ id }) => id)
      );
    });

    it.each([
      ['name ascending', { name: 'asc' }, 1],
      ['name descending', { name: 'desc' }, -1]
    ] as const)(
      'lists every plant once by %s, then by id ascending',
      async (_label, sort, direction) => {
        const listed = await everyPage(sort);

        const expected = [...stored].sort(
          (left, right) =>
            direction * byName.compare(left.name, right.name) ||
            byId(left, right)
        );
        expect(listed.map(({ id }) => id)).toEqual(
          expected.map(({ id }) => id)
        );
      }
    );
  });

  describe('genus filter', () => {
    beforeAll(async () => {
      await client
        .db()
        .collection('plants')
        .createIndex(
          { 'identity.genus': 1 },
          {
            name: 'plants_genus_idx',
            collation: { locale: 'es', strength: 2 }
          },
          undefined
        );
    });

    beforeEach(async () => {
      await saveAll([
        named('Garlic', 'allium sativum'),
        named('Onion', 'allium cepa'),
        named('Basil', 'ocimum basilicum'),
        PlantFactory.random({
          identity: PlantIdentityBuilder.withScientificName('×Brassicoraphanus')
        })
      ]);
    });

    it('returns only plants of the requested genus (eq)', async () => {
      const { data } = await readRepository.findAll({
        filter: { genus: { eq: 'Allium' } }
      });

      expect(data).toHaveLength(2);
      expect(data.every((p) => p.identity?.genus === 'Allium')).toBe(true);
    });

    it('is case-insensitive: lowercase input matches Allium', async () => {
      const { data } = await readRepository.findAll({
        filter: { genus: { eq: 'allium' } }
      });

      expect(data).toHaveLength(2);
      expect(data.every((p) => p.identity?.genus === 'Allium')).toBe(true);
    });

    it('returns plants matching any of the listed genera (in)', async () => {
      const { data } = await readRepository.findAll({
        filter: { genus: { in: ['Allium', 'Ocimum'] } }
      });

      expect(data).toHaveLength(3);
      expect(
        data.every(
          (p) =>
            p.identity?.genus === 'Allium' || p.identity?.genus === 'Ocimum'
        )
      ).toBe(true);
    });

    it('excludes hybrid plants that have no derivable genus', async () => {
      const { data } = await readRepository.findAll({
        filter: { genus: { eq: 'Brassicoraphanus' } }
      });

      expect(data).toHaveLength(0);
    });

    it('uses an IXSCAN on plants_genus_idx (no COLLSCAN)', async () => {
      const collection = client.db().collection('plants');
      const explainRaw = await collection
        .find(
          { 'identity.genus': 'Allium' },
          { collation: { locale: 'es', strength: 2 } }
        )
        .explain('executionStats');
      const explain = explainRaw as unknown as {
        queryPlanner?: {
          winningPlan?: { inputStage?: unknown; stage?: unknown };
        };
      };

      const winningPlan =
        explain.queryPlanner?.winningPlan?.inputStage ??
        explain.queryPlanner?.winningPlan;
      const planStr = JSON.stringify(winningPlan);

      expect(planStr).toContain('IXSCAN');
      expect(planStr).not.toContain('COLLSCAN');
    });
  });

  describe('countActiveNaming', () => {
    let affectedPlantsReader: AffectedPlantsReader;

    beforeAll(() => {
      affectedPlantsReader = context.container.resolve<AffectedPlantsReader>(
        'plantReadRepository'
      );
    });

    beforeEach(async () => {
      await saveAll([
        naming('pulgones'),
        naming('pulgones', 'fusarium'),
        naming('fusarium'),
        deleted(naming('pulgones'))
      ]);
    });

    it('counts only the active plants naming the anomaly', async () => {
      await expect(
        affectedPlantsReader.countActiveNaming('pulgones')
      ).resolves.toBe(2);
    });

    it('counts zero for an anomaly no plant names', async () => {
      await expect(
        affectedPlantsReader.countActiveNaming('mosca-blanca')
      ).resolves.toBe(0);
    });
  });

  describe('findAll by anomaly', () => {
    const sortedIds = (plants: Array<{ id: string }>): string[] =>
      plants.map(({ id }) => id).sort((a, b) => a.localeCompare(b));

    let aphids: Plant;
    let aphidsAndWilt: Plant;
    let wilt: Plant;

    beforeEach(async () => {
      aphids = naming('pulgones');
      aphidsAndWilt = naming('pulgones', 'fusarium');
      wilt = naming('fusarium');
      await saveAll([aphids, aphidsAndWilt, wilt, PlantFactory.random()]);
    });

    it('returns only the plants naming the anomaly (eq)', async () => {
      const { data } = await readRepository.findAll({
        filter: { anomaly: { eq: 'pulgones' } }
      });

      expect(sortedIds(data)).toEqual(sortedIds([aphids, aphidsAndWilt]));
    });

    it('returns each plant naming any of the anomalies once (in)', async () => {
      const { data, pagination } = await readRepository.findAll({
        filter: { anomaly: { in: ['pulgones', 'fusarium'] } }
      });

      expect(sortedIds(data)).toEqual(sortedIds([aphids, aphidsAndWilt, wilt]));
      expect(pagination.totalItems).toBe(3);
    });

    it('returns an empty page for an anomaly no plant names', async () => {
      const { data, pagination } = await readRepository.findAll({
        filter: { anomaly: { eq: 'mosca-blanca' } }
      });

      expect(data).toEqual([]);
      expect(pagination.totalItems).toBe(0);
    });
  });
  describe('findAnomalyListsByIds', () => {
    let plantAnomalyListReader: PlantAnomalyListReader;

    beforeAll(() => {
      plantAnomalyListReader =
        context.container.resolve<PlantAnomalyListReader>(
          'plantReadRepository'
        );
    });

    const byId = (
      lists: readonly PlantAnomalyList[]
    ): Map<string, PlantAnomalyList> =>
      new Map(lists.map((list) => [list.id, list]));

    it('returns the stored slug and list, and no list key for a plant without one', async () => {
      const curated = naming('mosca-de-la-zanahoria', 'pulgones');
      const uncurated = PlantFactory.random();
      await saveAll([curated, uncurated]);

      const lists = byId(
        await plantAnomalyListReader.findAnomalyListsByIds([
          curated.id,
          uncurated.id
        ])
      );

      expect(lists.get(curated.id)).toStrictEqual({
        id: curated.id,
        slug: curated.identity.slug,
        anomalies: ['mosca-de-la-zanahoria', 'pulgones']
      });
      expect(lists.get(uncurated.id)).toStrictEqual({
        id: uncurated.id,
        slug: uncurated.identity.slug
      });
    });

    it('returns a plant retired from the catalog too', async () => {
      const retired = deleted(naming('pulgones'));
      await saveAll([retired]);

      await expect(
        plantAnomalyListReader.findAnomalyListsByIds([retired.id])
      ).resolves.toStrictEqual([
        { id: retired.id, slug: retired.identity.slug, anomalies: ['pulgones'] }
      ]);
    });

    it('leaves out unknown ids and ids that are not UUIDs', async () => {
      const plant = naming('pulgones');
      await saveAll([plant]);

      const lists = await plantAnomalyListReader.findAnomalyListsByIds([
        plant.id,
        random.uuid(),
        'not-a-uuid'
      ]);

      expect(lists.map(({ id }) => id)).toEqual([plant.id]);
    });

    it('answers an empty list without ids', async () => {
      await expect(
        plantAnomalyListReader.findAnomalyListsByIds([])
      ).resolves.toEqual([]);
    });

    it('answers one item for a repeated id', async () => {
      const plant = naming('pulgones');
      await saveAll([plant]);

      const lists = await plantAnomalyListReader.findAnomalyListsByIds([
        plant.id,
        plant.id
      ]);

      expect(lists).toHaveLength(1);
    });

    it('reads no other stored field', async () => {
      const plant = PlantFactory.full({ anomalies: ['pulgones'] });
      await saveAll([plant]);

      const [list] = await plantAnomalyListReader.findAnomalyListsByIds([
        plant.id
      ]);

      expect(
        Object.keys(list ?? {}).sort((a, b) => a.localeCompare(b))
      ).toEqual(['anomalies', 'id', 'slug']);
    });
  });

  describe('findRotationTraitsByIds', () => {
    let plantRotationTraitsReader: PlantRotationTraitsReader;

    beforeAll(() => {
      plantRotationTraitsReader =
        context.container.resolve<PlantRotationTraitsReader>(
          'plantReadRepository'
        );
    });

    it('returns the family, the capitalised genus and the spacing of each plant', async () => {
      const plant = named('Tomate', 'solanum lycopersicum');
      await saveAll([plant]);

      await expect(
        plantRotationTraitsReader.findRotationTraitsByIds([plant.id])
      ).resolves.toStrictEqual([
        {
          id: plant.id,
          familyId: plant.identity.family,
          genus: 'Solanum',
          spacingCm: plant.traits.spacingCm.toPrimitives()
        }
      ]);
    });

    it('returns a plant retired from the catalog too', async () => {
      const retired = deleted(named('Tomate', 'solanum lycopersicum'));
      await saveAll([retired]);

      const traits = await plantRotationTraitsReader.findRotationTraitsByIds([
        retired.id
      ]);

      expect(traits.map(({ id }) => id)).toEqual([retired.id]);
    });

    it('leaves out unknown ids and ids that are not UUIDs', async () => {
      const plant = PlantFactory.random();
      await saveAll([plant]);

      const traits = await plantRotationTraitsReader.findRotationTraitsByIds([
        plant.id,
        random.uuid(),
        'not-a-uuid'
      ]);

      expect(traits.map(({ id }) => id)).toEqual([plant.id]);
    });

    it('leaves the genus out when the scientific name has no valid genus', async () => {
      const hybrid = named('Menta', '× mentha piperita');
      await saveAll([hybrid]);

      const [traits] = await plantRotationTraitsReader.findRotationTraitsByIds([
        hybrid.id
      ]);

      expect(traits).not.toHaveProperty('genus');
    });
  });
});
