import type { Plant } from '../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import { PlantStatus } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantStatus.js';
import { PollinationType } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/PollinationType.js';
import type { MongoPlantDocument } from '../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/types/MongoPlantDocument.js';
import { plantPersistenceMapper } from '../../../../../src/Contexts/Agro/Plants/mappers/plantPersistenceMapper.js';
import { InternalServerError } from '../../../../../src/shared/errors/index.js';
import { PlantFactory } from '../domain/mothers/PlantFactory.js';
import { PlantKnowledgeBuilder } from '../domain/mothers/PlantKnowledgeBuilder.js';
import { PlantPhenologyBuilder } from '../domain/mothers/PlantPhenologyBuilder.js';
import { PlantResourceBuilder } from '../domain/mothers/PlantResourceBuilder.js';
import { PlantThermalBuilder } from '../domain/mothers/PlantThermalBuilder.js';
import { PlantTraitsBuilder } from '../domain/mothers/PlantTraitsBuilder.js';

describe('PlantPersistenceMapper', () => {
  describe('toMongoDocument', () => {
    it('should map basic plant to mongo document', () => {
      const plant = PlantFactory.create();

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc._id).toBeDefined();
      expect(doc.identity.name.primary).toBe(plant.identity.name.primary);
      expect(doc.traits.lifecycle).toBe(plant.traits.lifecycle.getValue());
    });

    it('should map phenology correctly', () => {
      const plant = PlantFactory.create();

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc.phenology.sowing?.seedsPerHole).toEqual(
        plant.phenology.sowing?.seedsPerHole.toPrimitives()
      );

      expect(doc.phenology.flowering.months).toEqual(
        plant.phenology.flowering.months.toArray()
      );
    });

    it('should store the thermal profile and read it back unchanged', () => {
      const plant = PlantFactory.tomato({
        phenology: PlantPhenologyBuilder.withThermal(
          PlantThermalBuilder.tomato().build()
        )
      });

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);

      expect(doc.phenology.thermal).toEqual(
        PlantThermalBuilder.tomato().buildPrimitives()
      );
      expect(restored.phenology.toPrimitives()).toEqual(
        plant.phenology.toPrimitives()
      );
    });

    it('should store the approximate flag only on the approximate milestone', () => {
      const plant = PlantFactory.tomato({
        phenology: PlantPhenologyBuilder.withThermal(
          PlantThermalBuilder.tomato().withApproximateHarvest().build()
        )
      });

      const [approximate, precise] =
        plantPersistenceMapper.toMongoDocument(plant).phenology.thermal
          ?.milestones ?? [];

      expect(approximate).toHaveProperty('approximate', true);
      expect(precise).not.toHaveProperty('approximate');
    });

    it('should store no thermal key for a plant without a profile', () => {
      const doc = plantPersistenceMapper.toMongoDocument(PlantFactory.tomato());

      expect(doc.phenology).not.toHaveProperty('thermal');
    });

    it('should include pollination when present', () => {
      const plant = PlantFactory.full();

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc.phenology.flowering.pollination).toBeDefined();
      expect(doc.phenology.flowering.pollination?.types).toEqual([
        PollinationType.INSECT
      ]);
    });

    it('should omit pollination when not present', () => {
      const plant = PlantFactory.lettuce(); // no pollination

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc.phenology.flowering.pollination).toBeUndefined();
    });

    it('should include harvest description when present', () => {
      const plant = PlantFactory.full();

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc.phenology.harvest.description).toBeDefined();
    });

    it('should store only the root system and the image resource of a minimal knowledge', () => {
      const plant = PlantFactory.create();

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc.knowledge).toEqual({
        rootSystem: plant.knowledge.rootSystem.toPrimitives(),
        resources: plant.knowledge.resources
      });
    });

    it('should include knowledge when present', () => {
      const plant = PlantFactory.full();

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc.knowledge).toBeDefined();
    });

    it('should map deletedAt correctly', () => {
      const plant = PlantFactory.create();
      plant.markAsDeleted('test-user');

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc.deletedAt).toBeDefined();
      expect(typeof doc.deletedAt).toBe('string');
    });

    it('should store the anomaly slugs when present', () => {
      const plant = PlantFactory.create();
      plant.updateAnomalies(['pulgon', 'oidio'], 'test-user');

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc.anomalies).toEqual(['pulgon', 'oidio']);
    });

    it('should omit anomalies when the list is empty', () => {
      const plant = PlantFactory.create();

      const doc = plantPersistenceMapper.toMongoDocument(plant);

      expect(doc).not.toHaveProperty('anomalies');
    });
  });

  describe('fromMongoDocument', () => {
    it('should map mongo document to domain', () => {
      const plant = PlantFactory.create();

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);

      expect(restored.id).toBe(plant.id);
      expect(restored.identity.name.primary).toBe(plant.identity.name.primary);
    });

    it('should keep ecological traits through the document', () => {
      const plant = PlantFactory.create({
        traits: PlantTraitsBuilder.potato()
      });

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);

      expect(doc.traits.ecological).toEqual({ edible: true, toxic: true });
      expect(restored.traits.ecological).toEqual({ edible: true, toxic: true });
    });

    it('should map pollination correctly', () => {
      const plant = PlantFactory.full();

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);

      expect(restored.phenology.flowering.pollination).toBeDefined();
      expect(restored.phenology.flowering.pollination?.types).toEqual([
        PollinationType.INSECT
      ]);
    });

    it('should handle missing pollination', () => {
      const plant = PlantFactory.lettuce();

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);

      expect(restored.phenology.flowering.pollination).toBeUndefined();
    });

    it('should map deletedAt correctly', () => {
      const plant = PlantFactory.create();
      plant.markAsDeleted('test-user');

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);

      expect(restored.status).toBe(PlantStatus.DELETED);
      expect(restored.deletedAt?.toISOString()).toBe(
        plant.deletedAt?.toISOString()
      );
    });

    it('should keep the anomaly slugs through the document', () => {
      const plant = PlantFactory.create();
      plant.updateAnomalies(['pulgon', 'oidio'], 'test-user');

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);

      expect(restored.anomalies).toEqual(['pulgon', 'oidio']);
    });

    it('should restore an empty list when anomalies are absent', () => {
      const plant = PlantFactory.create();

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);

      expect(restored.anomalies).toEqual([]);
    });

    const storedPlant = (): MongoPlantDocument =>
      plantPersistenceMapper.toMongoDocument(PlantFactory.create());

    const withKnowledge = (knowledge: unknown): MongoPlantDocument =>
      ({ ...storedPlant(), knowledge }) as unknown as MongoPlantDocument;

    const withoutKnowledgeKey = (): MongoPlantDocument => {
      const { knowledge: _knowledge, ...document } = storedPlant();

      return document as unknown as MongoPlantDocument;
    };

    it.each([
      ['has no knowledge key', withoutKnowledgeKey],
      ['has a null knowledge', () => withKnowledge(null)],
      ['has an empty knowledge', () => withKnowledge({})],
      [
        'has no image resource',
        () =>
          withKnowledge(
            PlantKnowledgeBuilder.withResources([
              PlantResourceBuilder.article()
            ]).toPrimitives()
          )
      ]
    ])(
      'should fail as a server error, not a client one, when the stored plant %s',
      (_case, build) => {
        const document = build();

        expect(() =>
          plantPersistenceMapper.fromMongoDocument(document)
        ).toThrow(InternalServerError);
      }
    );

    it('should fail as a server error naming the root system when the stored plant has none', () => {
      const { rootSystem: _rootSystem, ...knowledge } =
        PlantKnowledgeBuilder.minimal().toPrimitives();
      const load = (): Plant =>
        plantPersistenceMapper.fromMongoDocument(withKnowledge(knowledge));

      expect(load).toThrow(InternalServerError);
      expect(load).toThrow(/knowledge\.rootSystem/);
    });

    it.each(['type', 'depthCm', 'spreadCm'])(
      'should fail as a server error naming the part when the stored root system has no %s',
      (part) => {
        const knowledge = PlantKnowledgeBuilder.minimal().toPrimitives();
        const incomplete = Object.fromEntries(
          Object.entries(knowledge.rootSystem).filter(([key]) => key !== part)
        );
        const load = (): Plant =>
          plantPersistenceMapper.fromMongoDocument(
            withKnowledge({ ...knowledge, rootSystem: incomplete })
          );

        expect(load).toThrow(InternalServerError);
        expect(load).toThrow(`knowledge.rootSystem.${part}`);
      }
    );
  });

  describe('reversibility', () => {
    it('should be fully reversible (full plant)', () => {
      const plant = PlantFactory.full();

      const doc = plantPersistenceMapper.toMongoDocument(plant);
      const restored = plantPersistenceMapper.fromMongoDocument(doc);
      const doc2 = plantPersistenceMapper.toMongoDocument(restored);

      expect(doc2).toMatchObject(doc);
    });
  });
});
