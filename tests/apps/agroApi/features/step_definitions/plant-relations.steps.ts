import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';
import { v4 as uuidv4 } from 'uuid';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  currentResponse,
  prepareRequest,
  rawCollection,
  suite,
  type AgroWorld,
  type Role
} from './utils/index.js';

type MockPlantRelation = {
  _id: string;
  sourcePlantId: string;
  targetPlantId: string;
  type: 'beneficial' | 'detrimental';
  mechanism: string;
  strength: number;
  minDistanceCm: number;
  maxDistanceCm: number | null;
  reason: string;
  metadata: {
    createdAt: string;
    updatedAt: string;
    createdBy: string;
    updatedBy: string;
  };
  version: number;
};

const mockRelations = JSON.parse(
  readFileSync(resolve(process.cwd(), 'mock_data/plantRelations.json'), 'utf-8')
) as MockPlantRelation[];

export const seedMockRelations = async (): Promise<void> => {
  const collection = rawCollection('plant_relations');
  const count = await collection.countDocuments();
  if (count === 0) {
    const docs = mockRelations.map((rel) => ({
      ...rel,
      _id: toMongoId(rel._id),
      source: {
        scope: 'plant',
        value: toMongoId(rel.sourcePlantId)
      },
      target: {
        scope: 'plant',
        value: toMongoId(rel.targetPlantId)
      },
      sourcePlantId: toMongoId(rel.sourcePlantId),
      targetPlantId: toMongoId(rel.targetPlantId),
      metadata: {
        ...rel.metadata,
        createdAt: new Date(rel.metadata.createdAt),
        updatedAt: new Date(rel.metadata.updatedAt)
      }
    }));
    await collection.insertMany(docs);
  }
};

Given('seeded plant relations exist', async function (this: AgroWorld) {
  await seedMockRelations();
  const first = await rawCollection('plant_relations').findOne();
  if (first) {
    this.plantRelationId = fromMongoId(first._id);
    this.sourcePlantId = fromMongoId(first.sourcePlantId);
    this.targetPlantId = fromMongoId(first.targetPlantId);
  }
});

Given(
  'a seeded plant relation exists with id {string}',
  async function (this: AgroWorld, id: string) {
    await seedMockRelations();
    const doc = await rawCollection('plant_relations').findOne({
      _id: toMongoId(id)
    });
    assert.exists(doc, `Plant relation with id "${id}" not found`);
    this.plantRelationId = id;
    if (doc) {
      this.sourcePlantId = fromMongoId(doc.sourcePlantId);
      this.targetPlantId = fromMongoId(doc.targetPlantId);
    }
  }
);

Given('two catalog plants exist', async function (this: AgroWorld) {
  const family = await suite().seeders.family.create();
  const plants = await suite().seeders.plant.createMany(2, {
    'identity.family': family.id
  });
  assert.lengthOf(plants, 2, 'Failed to seed two plants');
  const [firstPlant, secondPlant] = plants;
  if (!firstPlant?.id || !secondPlant?.id) {
    throw new Error('Failed to seed two plants with valid ids');
  }
  this.familyId = family.id;
  this.sourcePlantId = firstPlant.id;
  this.targetPlantId = secondPlant.id;
  this.plantId = firstPlant.id;
});

Given(
  'a plant relation exists between the two plants',
  async function (this: AgroWorld) {
    if (!this.sourcePlantId || !this.targetPlantId) {
      const family = await suite().seeders.family.create();
      const plants = await suite().seeders.plant.createMany(2, {
        'identity.family': family.id
      });
      const [firstPlant, secondPlant] = plants;
      if (!firstPlant?.id || !secondPlant?.id) {
        throw new Error('Failed to seed two plants with valid ids');
      }
      this.familyId = family.id;
      this.sourcePlantId = firstPlant.id;
      this.targetPlantId = secondPlant.id;
      this.plantId = firstPlant.id;
    }

    const relationId = uuidv4();
    const now = new Date();
    await rawCollection('plant_relations').insertOne({
      _id: toMongoId(relationId),
      source: {
        scope: 'plant',
        value: toMongoId(this.sourcePlantId)
      },
      target: {
        scope: 'plant',
        value: toMongoId(this.targetPlantId)
      },
      sourcePlantId: toMongoId(this.sourcePlantId),
      targetPlantId: toMongoId(this.targetPlantId),
      type: 'beneficial',
      mechanism: 'pest_repellent',
      strength: 4,
      minDistanceCm: 0,
      maxDistanceCm: 50,
      reason: 'Companion relationship for testing',
      metadata: {
        createdAt: now,
        createdBy: 'system',
        updatedAt: now,
        updatedBy: 'system'
      },
      version: 0
    });

    this.plantRelationId = relationId;
  }
);

Given(
  'a plant with companion relations across taxonomic tiers exists',
  async function (this: AgroWorld) {
    const family = await suite().seeders.family.create();
    const plant = await suite().seeders.plant.create({
      'identity.family': family.id,
      'identity.scientificName': 'solanum testii'
    });
    this.plantId = plant.id;
    this.familyId = family.id;

    const otherA = uuidv4();
    const otherB = uuidv4();
    const now = new Date();
    const base = {
      type: 'beneficial' as const,
      mechanism: 'pest_repellent',
      strength: 4,
      minDistanceCm: 0,
      maxDistanceCm: 50,
      reason: 'Tier relation for testing',
      metadata: {
        createdAt: now,
        createdBy: 'system',
        updatedAt: now,
        updatedBy: 'system'
      },
      version: 0
    };
    const plantScope = (id: string) => ({
      scope: 'plant' as const,
      value: toMongoId(id)
    });

    await rawCollection('plant_relations').insertMany([
      {
        ...base,
        _id: toMongoId(uuidv4()),
        mechanism: 'pest_repellent',
        source: plantScope(plant.id),
        target: plantScope(otherA),
        sourcePlantId: toMongoId(plant.id),
        targetPlantId: toMongoId(otherA)
      },
      {
        ...base,
        _id: toMongoId(uuidv4()),
        mechanism: 'nitrogen_fixer',
        source: { scope: 'genus', value: 'Solanum' },
        target: plantScope(otherA),
        targetPlantId: toMongoId(otherA)
      },
      {
        ...base,
        _id: toMongoId(uuidv4()),
        mechanism: 'disease_vector',
        type: 'detrimental',
        source: plantScope(otherA),
        target: { scope: 'family', value: toMongoId(family.id) },
        sourcePlantId: toMongoId(otherA)
      },
      {
        ...base,
        _id: toMongoId(uuidv4()),
        mechanism: 'growth_stimulator',
        source: { scope: 'genus', value: 'Trifolium' },
        target: { scope: 'all' }
      },
      {
        ...base,
        _id: toMongoId(uuidv4()),
        mechanism: 'allelopathy',
        source: { scope: 'genus', value: 'Allium' },
        target: plantScope(otherB),
        targetPlantId: toMongoId(otherB)
      }
    ]);
  }
);

Given(
  'a PATCH {role} request to the plant relation with If-Match {string} and body',
  function (this: AgroWorld, role: Role, ifMatch: string, body: string) {
    this.ifMatch = `"${ifMatch}"`;
    prepareRequest(this, {
      method: 'PATCH',
      route: `/api/v1/plant-relations/${this.plantRelationId}`,
      role,
      body,
      conditional: true
    });
  }
);

Given(
  'a PATCH {role} request to the plant relation with body',
  function (this: AgroWorld, role: Role, body: string) {
    delete this.ifMatch;
    prepareRequest(this, {
      method: 'PATCH',
      route: `/api/v1/plant-relations/${this.plantRelationId}`,
      role,
      body,
      conditional: false
    });
  }
);

When(
  'I send a PATCH request to the plant relation with If-Match {string} and body',
  function (this: AgroWorld, ifMatch: string, body: string) {
    this.ifMatch = `"${ifMatch}"`;
    prepareRequest(this, {
      method: 'PATCH',
      route: `/api/v1/plant-relations/${this.plantRelationId}`,
      body,
      conditional: true
    });
  }
);

Given(
  'a DELETE {role} request to the plant relation with If-Match {string}',
  function (this: AgroWorld, role: Role, ifMatch: string) {
    this.ifMatch = `"${ifMatch}"`;
    prepareRequest(this, {
      method: 'DELETE',
      route: `/api/v1/plant-relations/${this.plantRelationId}`,
      role,
      conditional: true
    });
  }
);

Given(
  'a DELETE {role} request to the plant relation without If-Match header',
  function (this: AgroWorld, role: Role) {
    delete this.ifMatch;
    prepareRequest(this, {
      method: 'DELETE',
      route: `/api/v1/plant-relations/${this.plantRelationId}`,
      role,
      conditional: false
    });
  }
);

When(
  'I send a DELETE request to the plant relation with If-Match {string}',
  function (this: AgroWorld, ifMatch: string) {
    this.ifMatch = `"${ifMatch}"`;
    prepareRequest(this, {
      method: 'DELETE',
      route: `/api/v1/plant-relations/${this.plantRelationId}`,
      conditional: true
    });
  }
);

When('I send a GET request to the plant relation', function (this: AgroWorld) {
  prepareRequest(this, {
    method: 'GET',
    route: `/api/v1/plant-relations/${this.plantRelationId}`
  });
});

type TierRelation = {
  name: string;
  source: Record<string, unknown>;
  target: Record<string, unknown>;
  type?: 'beneficial' | 'detrimental';
  strength?: number;
};

const plantSide = (id: string) => ({
  scope: 'plant' as const,
  value: toMongoId(id)
});

const familySide = (id: string) => ({
  scope: 'family' as const,
  value: toMongoId(id)
});

const genusSide = (genus: string) => ({
  scope: 'genus' as const,
  value: genus
});

const seedNamedRelations = async (
  world: AgroWorld,
  relations: readonly TierRelation[]
): Promise<void> => {
  // One shared creation date and random ids, so the default order (newest
  // first) rests entirely on the id tie-break rather than on insertion order.
  const now = new Date();
  const documents = relations.map(
    ({ name, source, target, type, strength }) => {
      const id = uuidv4();
      world.namedIds.set(name, id);

      return {
        _id: toMongoId(id),
        source,
        target,
        type: type ?? 'beneficial',
        mechanism: 'pest_repellent',
        strength: strength ?? 4,
        minDistanceCm: 0,
        maxDistanceCm: 50,
        reason: `Relation "${name}" for testing`,
        metadata: {
          createdAt: now,
          createdBy: 'system',
          updatedAt: now,
          updatedBy: 'system'
        },
        version: 0
      };
    }
  );

  await rawCollection('plant_relations').insertMany(documents);
};

Given(
  'two plants of different genus and family with relations at every tier exist',
  async function (this: AgroWorld) {
    const [familyA, familyB] = await Promise.all([
      suite().seeders.family.create(),
      suite().seeders.family.create()
    ]);
    const plantA = await suite().seeders.plant.create({
      'identity.family': familyA.id,
      'identity.scientificName': 'solanum batchii'
    });
    const plantB = await suite().seeders.plant.create({
      'identity.family': familyB.id,
      'identity.scientificName': 'lactuca batchii'
    });
    const unknownPlant = uuidv4();
    const [other1, other2, other3, other4] = Array.from({ length: 4 }, () =>
      uuidv4()
    ) as [string, string, string, string];
    this.namedIds.set('plantA', plantA.id);
    this.namedIds.set('plantB', plantB.id);
    this.namedIds.set('unknownPlant', unknownPlant);

    await seedNamedRelations(this, [
      {
        name: 'A by plant',
        source: plantSide(plantA.id),
        target: plantSide(other1),
        strength: 1
      },
      {
        name: 'A by genus',
        source: genusSide('Solanum'),
        target: plantSide(other1)
      },
      {
        name: 'A by family',
        source: plantSide(other2),
        target: familySide(familyA.id),
        type: 'detrimental'
      },
      {
        name: 'B by plant',
        source: plantSide(other2),
        target: plantSide(plantB.id)
      },
      {
        name: 'B by genus',
        source: plantSide(other3),
        target: genusSide('Lactuca')
      },
      {
        name: 'B by family',
        source: familySide(familyB.id),
        target: plantSide(other3)
      },
      {
        name: 'A by genus and B by plant',
        source: genusSide('Solanum'),
        target: plantSide(plantB.id)
      },
      {
        name: 'broadcast',
        source: genusSide('Trifolium'),
        target: { scope: 'all' }
      },
      {
        name: 'unrelated',
        source: genusSide('Allium'),
        target: plantSide(other4)
      },
      {
        name: 'unknown plant by plant',
        source: plantSide(unknownPlant),
        target: plantSide(other4)
      }
    ]);
  }
);

When(
  'I list the relations that apply to {int} plants',
  function (this: AgroWorld, count: number) {
    const ids = Array.from({ length: count }, () => uuidv4()).join(',');
    prepareRequest(this, {
      method: 'GET',
      route: `/api/v1/plant-relations?filter[appliesToPlantId][in]=${ids}`
    });
  }
);

const listedRelations = async (
  world: AgroWorld
): Promise<Record<string, unknown>[]> => {
  const body = (await currentResponse(world)).body as { data?: unknown };
  assert.isArray(body.data, 'The response has no list of relations');

  return body.data as Record<string, unknown>[];
};

const namesOf = (csv: string): string[] =>
  csv.split(',').map((name) => name.trim());

const relationIdsNamed = (world: AgroWorld, csv: string): string[] =>
  namesOf(csv).map((name) => {
    const id = world.namedIds.get(name);
    assert.exists(id, `No relation named "${name}" was seeded`);

    return id;
  });

Then(
  'the listed relations should be exactly {string}',
  async function (this: AgroWorld, names: string) {
    const ids = (await listedRelations(this)).map((item) => item.id);

    assert.sameMembers(ids, relationIdsNamed(this, names));
  }
);

Then(
  'the listed relations should start with {string}',
  async function (this: AgroWorld, names: string) {
    const expected = relationIdsNamed(this, names);
    const ids = (await listedRelations(this)).map((item) => item.id);

    assert.deepEqual(ids.slice(0, expected.length), expected);
  }
);

Then(
  'no listed relation should have the fields {string}',
  async function (this: AgroWorld, fields: string) {
    const items = await listedRelations(this);
    assert.isNotEmpty(items, 'The list has no relations to check');

    for (const item of items) {
      for (const field of namesOf(fields)) {
        assert.notProperty(item, field);
      }
    }
  }
);

Then(
  'every listed relation should have the fields {string}',
  async function (this: AgroWorld, fields: string) {
    const items = await listedRelations(this);
    assert.isNotEmpty(items, 'The list has no relations to check');

    for (const item of items) {
      for (const field of namesOf(fields)) {
        assert.property(item, field);
      }
    }
  }
);
