import { asClass, asValue } from 'awilix';
import type { Db } from 'mongodb';
import { up } from '../../../../../../migrations/scripts/20261028120000-create-plant-relations-collection.js';
import type { PlantRelationReadRepository } from '../../../../../../src/Contexts/Agro/PlantRelations/application/queries/index.js';
import type { PlantRelationMechanism } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/entities/types/PlantRelationMechanism.js';
import { createPlantRelationId } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/PlantRelationId.js';
import type { PlantRelationRepository } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/repositories/interfaces/PlantRelationRepository.js';
import { ProximityDistance } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/valueObjects/ProximityDistance.js';
import { TaxonomicScope } from '../../../../../../src/Contexts/Agro/PlantRelations/domain/valueObjects/TaxonomicScope.js';
import { PlantRelationQueryMapper } from '../../../../../../src/Contexts/Agro/PlantRelations/infrastructure/persistence/mappers/PlantRelationQueryMapper.js';
import { MongoPlantRelationReadRepository } from '../../../../../../src/Contexts/Agro/PlantRelations/infrastructure/persistence/MongoPlantRelationReadRepository.js';
import { MongoPlantRelationRepository } from '../../../../../../src/Contexts/Agro/PlantRelations/infrastructure/persistence/MongoPlantRelationRepository.js';
import { plantRelationPersistenceMapper } from '../../../../../../src/Contexts/Agro/PlantRelations/mappers/plantRelationPersistenceMapper.js';
import { createPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { PlantRelationMother } from '../../domain/mothers/PlantRelationMother.js';

describe('MongoPlantRelationReadRepository (db)', () => {
  let context: DbTestContext;
  let db: Db;
  let writeRepository: PlantRelationRepository;
  let readRepository: PlantRelationReadRepository;

  const TOMATO_ID = createPlantId('0192e200-0000-7000-8000-000000000001');
  const BASIL_ID = createPlantId('0192e200-0000-7000-8000-000000000002');
  const PEPPER_ID = createPlantId('0192e200-0000-7000-8000-000000000003');

  const REL_1 = createPlantRelationId('0192e201-0000-7000-8000-000000000001');
  const REL_2 = createPlantRelationId('0192e201-0000-7000-8000-000000000002');
  const REL_3 = createPlantRelationId('0192e201-0000-7000-8000-000000000003');

  type RelationSpec = {
    id: typeof REL_1;
    source: typeof BASIL_ID;
    target: typeof TOMATO_ID;
    type: 'beneficial' | 'detrimental';
    mechanism: PlantRelationMechanism;
    strength: number;
    minDistance: number;
    maxDistance: number | null;
    reason: string;
  };

  const createRelation = ({
    id,
    source,
    target,
    type,
    mechanism,
    strength,
    minDistance,
    maxDistance,
    reason
  }: RelationSpec) =>
    PlantRelationMother.create({
      id,
      sourcePlantId: source,
      targetPlantId: target,
      type,
      mechanism,
      strength,
      proximity: ProximityDistance.create(minDistance, maxDistance),
      reason,
      user: 'curator-1'
    });

  beforeAll(async () => {
    context = await createDbTestContext({
      plantRelationPersistenceMapper: asValue(plantRelationPersistenceMapper),
      plantRelationQueryMapper: asClass(PlantRelationQueryMapper).singleton(),
      plantRelationRepository: asClass(
        MongoPlantRelationRepository
      ).singleton(),
      plantRelationReadRepository: asClass(
        MongoPlantRelationReadRepository
      ).singleton()
    });
    db = context.db;

    await up(db);

    writeRepository = context.container.resolve<PlantRelationRepository>(
      'plantRelationRepository'
    );
    readRepository = context.container.resolve<PlantRelationReadRepository>(
      'plantRelationReadRepository'
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe('findById', () => {
    it('should return null when relation does not exist', async () => {
      const result = await readRepository.findById(
        '0192e201-0000-7000-8000-000000000999'
      );

      expect(result).toBeNull();
    });

    it('should find relation and map document to PlantRelationReadView correctly', async () => {
      const relation = createRelation({
        id: REL_1,
        source: BASIL_ID,
        target: TOMATO_ID,
        type: 'beneficial',
        mechanism: 'pest_repellent',
        strength: 4,
        minDistance: 0,
        maxDistance: 50,
        reason: 'Basil repels pests that attack tomato.'
      });
      await writeRepository.save(relation);

      const result = await readRepository.findById(REL_1);

      expect(result).not.toBeNull();
      expect(result).toMatchObject({
        id: REL_1,
        sourcePlantId: BASIL_ID,
        targetPlantId: TOMATO_ID,
        type: 'beneficial',
        mechanism: 'pest_repellent',
        strength: 4,
        proximity: {
          minDistanceCm: 0,
          maxDistanceCm: 50
        },
        reason: 'Basil repels pests that attack tomato.',
        metadata: {
          createdAt: expect.any(Date) as unknown,
          createdBy: 'curator-1',
          updatedAt: expect.any(Date) as unknown,
          updatedBy: 'curator-1'
        },
        version: 0
      });
    });
  });

  describe('findAll', () => {
    beforeEach(async () => {
      const rel1 = createRelation({
        id: REL_1,
        source: BASIL_ID,
        target: TOMATO_ID,
        type: 'beneficial',
        mechanism: 'pest_repellent',
        strength: 4,
        minDistance: 0,
        maxDistance: 50,
        reason: 'Basil repels pests.'
      });
      const rel2 = createRelation({
        id: REL_2,
        source: TOMATO_ID,
        target: PEPPER_ID,
        type: 'detrimental',
        mechanism: 'disease_vector',
        strength: 2,
        minDistance: 10,
        maxDistance: null,
        reason: 'Shared blight risk.'
      });
      const rel3 = createRelation({
        id: REL_3,
        source: PEPPER_ID,
        target: BASIL_ID,
        type: 'beneficial',
        mechanism: 'growth_stimulator',
        strength: 5,
        minDistance: 0,
        maxDistance: 30,
        reason: 'Pepper benefits from basil.'
      });

      await writeRepository.save(rel1);
      await writeRepository.save(rel2);
      await writeRepository.save(rel3);
    });

    it('should return all relations paginated with default sort', async () => {
      const result = await readRepository.findAll();

      expect(result.pagination.totalItems).toBe(3);
      expect(result.data).toHaveLength(3);
    });

    it('should filter by sourcePlantId', async () => {
      const result = await readRepository.findAll({
        filter: { sourcePlantId: { eq: BASIL_ID } }
      });

      expect(result.pagination.totalItems).toBe(1);
      expect(result.data[0]?.id).toBe(REL_1);
    });

    it('should filter by targetPlantId', async () => {
      const result = await readRepository.findAll({
        filter: { targetPlantId: { eq: PEPPER_ID } }
      });

      expect(result.pagination.totalItems).toBe(1);
      expect(result.data[0]?.id).toBe(REL_2);
    });

    it('should filter by unified plantId when plant is source or target', async () => {
      const result = await readRepository.findAll({
        filter: { plantId: { eq: TOMATO_ID } }
      });

      expect(result.pagination.totalItems).toBe(2);
      const ids = result.data.map((r) => r.id);
      expect(ids).toContain(REL_1);
      expect(ids).toContain(REL_2);
    });

    it('should filter by type', async () => {
      const result = await readRepository.findAll({
        filter: { type: { eq: 'detrimental' } }
      });

      expect(result.pagination.totalItems).toBe(1);
      expect(result.data[0]?.id).toBe(REL_2);
    });

    it('should filter by mechanism', async () => {
      const result = await readRepository.findAll({
        filter: { mechanism: { eq: 'growth_stimulator' } }
      });

      expect(result.pagination.totalItems).toBe(1);
      expect(result.data[0]?.id).toBe(REL_3);
    });

    it('should respect custom sort', async () => {
      const result = await readRepository.findAll({
        sort: { strength: 'asc' }
      });

      expect(result.data.map((r) => r.strength)).toEqual([2, 4, 5]);
    });

    it('should respect pagination limits', async () => {
      const result = await readRepository.findAll({
        pagination: { page: 1, limit: 2 }
      });

      expect(result.data).toHaveLength(2);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(2);
      expect(result.pagination.totalPages).toBe(2);
      expect(result.pagination.totalItems).toBe(3);
    });
  });

  describe('pages read in parallel', () => {
    const SAME_MOMENT = new Date('2026-12-01T10:00:00.000Z');
    const appliesTo = {
      plantIds: [TOMATO_ID],
      genera: ['Solanum'],
      familyIds: []
    };

    let idOrder: string[];

    beforeEach(async () => {
      const relations = [
        PlantRelationMother.scoped(
          TaxonomicScope.plant(TOMATO_ID),
          TaxonomicScope.plant(BASIL_ID)
        ),
        PlantRelationMother.scoped(
          TaxonomicScope.plant(PEPPER_ID),
          TaxonomicScope.plant(TOMATO_ID)
        ),
        PlantRelationMother.scoped(
          TaxonomicScope.genus('Solanum'),
          TaxonomicScope.plant(BASIL_ID)
        ),
        PlantRelationMother.scoped(
          TaxonomicScope.plant(BASIL_ID),
          TaxonomicScope.genus('Solanum')
        ),
        PlantRelationMother.scoped(
          TaxonomicScope.genus('Trifolium'),
          TaxonomicScope.all()
        )
      ];
      idOrder = relations
        .map((relation) => relation.id)
        .sort((a, b) => a.localeCompare(b));
      // Ids are time-ordered, so saving in creation order would make the
      // natural order already match the id tie-break and hide its absence.
      for (const relation of [...relations].reverse()) {
        await writeRepository.save(relation);
      }
      await db
        .collection('plant_relations')
        .updateMany({}, { $set: { 'metadata.createdAt': SAME_MOMENT } });
    });

    it.each([
      ['the default order', undefined],
      ['createdAt', { createdAt: 'desc' }],
      ['strength', { strength: 'asc' }],
      ['type', { type: 'desc' }]
    ] as const)(
      'lists every relation once by %s, ties ordered by id',
      async (_label, sort) => {
        const read = (page: number) =>
          readRepository.findAll({
            filter: { appliesTo },
            ...(sort && { sort }),
            pagination: { page, limit: 2 }
          });

        const pages = await Promise.all([1, 2, 3].map(read));

        const ids = pages.flatMap(({ data }) => data.map(({ id }) => id));
        expect(ids).toEqual(idOrder);
      }
    );
  });

  describe('findAll with appliesTo', () => {
    const SOLANACEAE_ID = '0192e100-0000-7000-8000-000000000009';
    const REL_GENUS = createPlantRelationId(
      '0192e201-0000-7000-8000-000000000010'
    );
    const REL_FAMILY = createPlantRelationId(
      '0192e201-0000-7000-8000-000000000011'
    );
    const REL_BROADCAST = createPlantRelationId(
      '0192e201-0000-7000-8000-000000000012'
    );
    const REL_OTHER = createPlantRelationId(
      '0192e201-0000-7000-8000-000000000013'
    );

    beforeEach(async () => {
      // Plant tier: tomato as source.
      await writeRepository.save(
        PlantRelationMother.scoped(
          TaxonomicScope.plant(TOMATO_ID),
          TaxonomicScope.plant(BASIL_ID),
          { id: REL_1, mechanism: 'pest_repellent' }
        )
      );
      // Genus tier: Solanum.
      await writeRepository.save(
        PlantRelationMother.scoped(
          TaxonomicScope.genus('Solanum'),
          TaxonomicScope.plant(BASIL_ID),
          { id: REL_GENUS, mechanism: 'nitrogen_fixer' }
        )
      );
      // Family tier: Solanaceae.
      await writeRepository.save(
        PlantRelationMother.scoped(
          TaxonomicScope.family(SOLANACEAE_ID),
          TaxonomicScope.plant(PEPPER_ID),
          { id: REL_FAMILY, mechanism: 'disease_vector' }
        )
      );
      // Broadcast tier: a generic neighborhood service for any plant.
      await writeRepository.save(
        PlantRelationMother.scoped(
          TaxonomicScope.genus('Trifolium'),
          TaxonomicScope.all(),
          { id: REL_BROADCAST, mechanism: 'growth_stimulator' }
        )
      );
      // Does not apply to tomato: another genus and plant, other family.
      await writeRepository.save(
        PlantRelationMother.scoped(
          TaxonomicScope.genus('Allium'),
          TaxonomicScope.plant(PEPPER_ID),
          { id: REL_OTHER, mechanism: 'allelopathy' }
        )
      );
    });

    it('matches the plant across every tier and broadcast in one query', async () => {
      const result = await readRepository.findAll({
        filter: {
          appliesTo: {
            plantIds: [TOMATO_ID],
            genera: ['Solanum'],
            familyIds: [SOLANACEAE_ID]
          }
        }
      });

      const ids = result.data.map((r) => r.id);
      expect(result.pagination.totalItems).toBe(4);
      expect(ids).toEqual(
        expect.arrayContaining([REL_1, REL_GENUS, REL_FAMILY, REL_BROADCAST])
      );
      expect(ids).not.toContain(REL_OTHER);
    });

    it('matches only the plant and broadcast tiers when genus and family are unresolved', async () => {
      const result = await readRepository.findAll({
        filter: {
          appliesTo: { plantIds: [TOMATO_ID], genera: [], familyIds: [] }
        }
      });

      const ids = result.data.map((r) => r.id);
      expect(result.pagination.totalItems).toBe(2);
      expect(ids).toEqual(expect.arrayContaining([REL_1, REL_BROADCAST]));
    });
  });
});
