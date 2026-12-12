import { DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';

import type { AnomalyReadRepository } from '../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import type { CreateAnomalyDto } from '../../../../../src/Contexts/Agro/Anomalies/application/useCases/interfaces/CreateAnomalyDto.js';
import type { PestEmergencePrimitives } from '../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import {
  REMEDY_PURPOSES,
  type AnomalyCategory,
  type AnomalyRemedyPrimitives,
  type RemedyPurpose
} from '../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/index.js';
import {
  SUPPORT_RESOURCE_TYPES,
  type SupportResourcePrimitives,
  type SupportResourceType
} from '../../../../../src/Contexts/Agro/shared/domain/supportResource/index.js';
import {
  catalogSlugKey,
  type CacheRepository
} from '../../../../../src/Contexts/shared/application/cache/index.js';
import { fromMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { isRecord } from '../../../../../src/shared/domain/utils/isRecord.js';
import { PestEmergenceMother } from '../../../../Contexts/Agro/Anomalies/domain/emergence/PestEmergenceMother.js';
import { RiskSeasonMother } from '../../../../Contexts/Agro/Anomalies/domain/weatherRisk/RiskSeasonMother.js';
import type { WeatherRiskBlocks } from '../shared/seeders/AnomalySeeder.js';
import {
  assertDocumentUnchanged,
  currentResponse,
  rawCollection,
  softDeleteDocument,
  suite,
  updateStoredDocument,
  type AgroWorld
} from './utils/index.js';

type SeededAnomaly = { id: string; slug: string };

const IMAGE_RESOURCE = {
  type: 'image' as const,
  url: 'https://example.org/oidio.jpg',
  title: 'Powdery mildew'
};

const csvEntries = (cell: string): string[] =>
  cell
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

const remedyPurposeOf = (value: string): RemedyPurpose => {
  const purpose = REMEDY_PURPOSES.find((candidate) => candidate === value);
  assert.exists(purpose, `Unknown remedy purpose "${value}"`);

  return purpose;
};

const remediesOf = (dataTable: DataTable): AnomalyRemedyPrimitives[] =>
  dataTable.hashes().map((row) => {
    const purposes = csvEntries(row.purposes ?? '').map(remedyPurposeOf);

    return {
      input: (row.input ?? '').trim(),
      ...(purposes.length > 0 ? { purposes } : {})
    };
  });

const resourceTypeOf = (value: string): SupportResourceType => {
  const type = SUPPORT_RESOURCE_TYPES.find((candidate) => candidate === value);
  assert.exists(type, `Unknown resource type "${value}"`);

  return type;
};

const resourcesOf = (dataTable: DataTable): SupportResourcePrimitives[] =>
  dataTable.hashes().map((row) => {
    const title = (row.title ?? '').trim();

    return {
      type: resourceTypeOf((row.type ?? '').trim()),
      url: (row.url ?? '').trim(),
      ...(title.length > 0 ? { title } : {})
    };
  });

const assertRemediesEqual = (actual: unknown, dataTable: DataTable): void => {
  assert.isArray(actual, 'No remedies list');
  assert.deepStrictEqual(actual, remediesOf(dataTable));
};

const seededIdOf = (world: AgroWorld, slug: string): string => {
  const id = world.namedIds.get(slug);
  assert.exists(id, `Nothing named "${slug}" was seeded`);

  return id;
};

const activeGardenInputIdOf = async (slug: string): Promise<string> => {
  const stored = await rawCollection('gardenInputs').findOne({
    slug,
    status: 'active'
  });
  if (stored) return fromMongoId(stored._id);

  const created = await suite().seeders.gardenInput.create({ slug });
  return created.id;
};

const expectedSummaryOf = async (
  slug: string
): Promise<Record<string, unknown>> => {
  const stored = await rawCollection('gardenInputs').findOne({
    slug,
    status: 'active'
  });
  assert.exists(stored, `No active garden input ${slug}`);

  return {
    id: fromMongoId(stored._id),
    slug: stored.slug,
    name: stored.name,
    category: stored.category,
    ...(stored.actions !== undefined ? { actions: stored.actions } : {})
  };
};

const assertEmbedsStoredInput = async (input: unknown): Promise<void> => {
  const slug: unknown = isRecord(input) ? input.slug : undefined;
  if (typeof slug !== 'string') {
    assert.fail(`The remedy input ${JSON.stringify(input)} is not a summary`);
  }

  assert.deepStrictEqual(input, await expectedSummaryOf(slug));
};

type ResponseRemedy = {
  input?: unknown;
  purposes?: unknown;
  resources?: unknown;
};

const responseRemedyAt = async (
  world: AgroWorld,
  position: number
): Promise<ResponseRemedy> => {
  const { remedies } = (await currentResponse(world)).body as {
    remedies?: ResponseRemedy[];
  };
  const remedy = remedies?.[position - 1];
  assert.exists(remedy, `The response has no remedy ${position}`);

  return remedy;
};

const storedRemedyAt = async (
  slug: string,
  position: number
): Promise<ResponseRemedy> => {
  const stored = await rawCollection('anomalies').findOne({ slug });
  assert.exists(stored, `Anomaly ${slug} not found`);

  const remedies: unknown = stored.remedies;
  const remedy: unknown = Array.isArray(remedies)
    ? remedies[position - 1]
    : undefined;
  if (!isRecord(remedy)) {
    assert.fail(`Stored ${slug} has no remedy ${position}`);
  }

  return remedy;
};

const seedAnomaly = async (
  overrides: Partial<CreateAnomalyDto>
): Promise<SeededAnomaly> => {
  const anomaly = await suite().seeders.anomaly.create(overrides);
  assert.exists(anomaly.id, 'AnomalySeeder created no anomaly');

  return { id: anomaly.id, slug: anomaly.slug };
};

Given(
  'a seeded anomaly {string} exists',
  async function (this: AgroWorld, slug: string) {
    const seeded = await seedAnomaly({ slug });
    this.anomalyId = seeded.id;
    this.anomalySlug = seeded.slug;
    this.namedIds.set(slug, seeded.id);
  }
);

Given(
  'a seeded look-alike anomaly {string} exists',
  async function (this: AgroWorld, slug: string) {
    const seeded = await seedAnomaly({ slug });
    this.otherAnomalyId = seeded.id;
    this.otherAnomalySlug = seeded.slug;
    this.namedIds.set(slug, seeded.id);
  }
);

Given(
  'a seeded anomaly {string} with a support image resource and confusedWith {string}',
  async function (this: AgroWorld, slug: string, confused: string) {
    const seeded = await seedAnomaly({
      slug,
      resources: [IMAGE_RESOURCE],
      confusedWith: [confused]
    });
    this.anomalyId = seeded.id;
    this.anomalySlug = seeded.slug;
  }
);

Given(
  'a seeded anomaly {string} with confusedWith {string}',
  async function (this: AgroWorld, slug: string, confused: string) {
    const seeded = await seedAnomaly({ slug, confusedWith: [confused] });
    this.anomalyId = seeded.id;
    this.anomalySlug = seeded.slug;
  }
);

Given(
  'a seeded anomaly {string} exists with treatment {string}',
  async function (this: AgroWorld, slug: string, treatment: string) {
    const seeded = await seedAnomaly({
      slug,
      treatment: [treatment]
    });
    this.anomalyId = seeded.id;
    this.anomalySlug = seeded.slug;
  }
);

Given(
  'the look-alike anomaly is soft-deleted',
  async function (this: AgroWorld) {
    assert.exists(this.otherAnomalyId, 'No look-alike anomaly was seeded');

    await softDeleteDocument('anomalies', this.otherAnomalyId, {
      status: 'DELETED',
      deletedAt: new Date().toISOString()
    });
  }
);

Then('the anomaly should be unchanged', async function (this: AgroWorld) {
  await assertDocumentUnchanged(this, 'anomalies', this.anomalyId);
});

Then(
  'the response confusedWith should contain {string}',
  async function (this: AgroWorld, slug: string) {
    const body = (await currentResponse(this)).body as {
      confusedWith?: unknown;
    };

    assert.isArray(body.confusedWith, 'Response has no confusedWith array');
    assert.include(body.confusedWith as string[], slug);
  }
);

Then(
  'the stored anomaly {string} has no {string} field',
  async function (this: AgroWorld, slug: string, field: string) {
    const stored = await rawCollection('anomalies').findOne({ slug });

    assert.exists(stored, `Anomaly ${slug} not found`);
    assert.notProperty(stored, field);
  }
);

Given(
  'active garden inputs {string} exist',
  async function (this: AgroWorld, slugs: string) {
    const entries = await Promise.all(
      csvEntries(slugs).map(
        async (slug) => [slug, await activeGardenInputIdOf(slug)] as const
      )
    );

    for (const [slug, id] of entries) this.namedIds.set(slug, id);
  }
);

Given(
  'the garden input {string} is retired',
  async function (this: AgroWorld, slug: string) {
    await softDeleteDocument('gardenInputs', seededIdOf(this, slug), {
      status: 'deleted',
      deletedAt: new Date().toISOString()
    });
  }
);

Given(
  'a seeded anomaly {string} with remedies:',
  async function (this: AgroWorld, slug: string, dataTable: DataTable) {
    const seeded = await seedAnomaly({ slug, remedies: remediesOf(dataTable) });
    this.anomalyId = seeded.id;
    this.anomalySlug = seeded.slug;
    this.namedIds.set(slug, seeded.id);
  }
);

Given(
  'a seeded anomaly {string} in category {string} with remedies:',
  async function (
    this: AgroWorld,
    slug: string,
    category: AnomalyCategory,
    dataTable: DataTable
  ) {
    const seeded = await seedAnomaly({
      slug,
      category,
      remedies: remediesOf(dataTable)
    });
    this.anomalyId = seeded.id;
    this.anomalySlug = seeded.slug;
    this.namedIds.set(slug, seeded.id);
  }
);

Given(
  'a seeded anomaly {string} with treatment {string} and remedies:',
  async function (
    this: AgroWorld,
    slug: string,
    treatment: string,
    dataTable: DataTable
  ) {
    const seeded = await seedAnomaly({
      slug,
      treatment: [treatment],
      remedies: remediesOf(dataTable)
    });
    this.anomalyId = seeded.id;
    this.anomalySlug = seeded.slug;
    this.namedIds.set(slug, seeded.id);
  }
);

Given(
  'a seeded anomaly {string} with remedy {string} citing:',
  async function (
    this: AgroWorld,
    slug: string,
    input: string,
    dataTable: DataTable
  ) {
    const seeded = await seedAnomaly({
      slug,
      remedies: [{ input, resources: resourcesOf(dataTable) }]
    });
    this.anomalyId = seeded.id;
    this.anomalySlug = seeded.slug;
    this.namedIds.set(slug, seeded.id);
  }
);

Then(
  'the response remedy {int} should cite:',
  async function (this: AgroWorld, position: number, dataTable: DataTable) {
    const remedy = await responseRemedyAt(this, position);

    assert.deepStrictEqual(remedy.resources, resourcesOf(dataTable));
  }
);

Then(
  'the stored anomaly {string} remedy {int} should cite:',
  async function (
    this: AgroWorld,
    slug: string,
    position: number,
    dataTable: DataTable
  ) {
    const remedy = await storedRemedyAt(slug, position);

    assert.deepStrictEqual(remedy.resources, resourcesOf(dataTable));
  }
);

Then(
  'the response remedies should be:',
  async function (this: AgroWorld, dataTable: DataTable) {
    const body = (await currentResponse(this)).body as { remedies?: unknown };

    assertRemediesEqual(body.remedies, dataTable);
  }
);

Then(
  'the stored anomaly {string} should hold remedies:',
  async function (this: AgroWorld, slug: string, dataTable: DataTable) {
    const stored = await rawCollection('anomalies').findOne({ slug });

    assert.exists(stored, `Anomaly ${slug} not found`);
    assertRemediesEqual(stored.remedies, dataTable);
  }
);

const renameStoredBySlug = async (
  collectionName: string,
  slug: string,
  name: string
): Promise<void> => {
  const result = await rawCollection(collectionName).updateOne(
    { slug },
    { $set: { name } }
  );

  assert.strictEqual(result.matchedCount, 1, `No ${collectionName} ${slug}`);
};

Given(
  'the garden input {string} is renamed to {string}',
  async function (this: AgroWorld, slug: string, name: string) {
    await renameStoredBySlug('gardenInputs', slug, name);
  }
);

Given(
  'the stored anomaly {string} is renamed to {string} without going through the API',
  async function (this: AgroWorld, slug: string, name: string) {
    await renameStoredBySlug('anomalies', slug, name);
  }
);

Given(
  'the seeded anomaly {string} is soft-deleted',
  async function (this: AgroWorld, slug: string) {
    await softDeleteDocument('anomalies', seededIdOf(this, slug), {
      status: 'DELETED',
      deletedAt: new Date().toISOString()
    });
  }
);

Then(
  'the response remedy {int} should embed the garden input {string}',
  async function (this: AgroWorld, position: number, slug: string) {
    const { input } = await responseRemedyAt(this, position);

    assert.deepStrictEqual(input, await expectedSummaryOf(slug));
  }
);

Then(
  'the response remedy {int} should be the plain slug {string}',
  async function (this: AgroWorld, position: number, slug: string) {
    const { input } = await responseRemedyAt(this, position);

    assert.strictEqual(input, slug);
  }
);

Then(
  'every remedy of every listed anomaly should embed its garden input',
  async function (this: AgroWorld) {
    const { data } = (await currentResponse(this)).body as {
      data?: { remedies?: { input?: unknown }[] }[];
    };
    if (!Array.isArray(data)) assert.fail('The response has no data list');

    const inputs = data.flatMap((item) =>
      (item.remedies ?? []).map((remedy) => remedy.input)
    );
    assert.isNotEmpty(inputs, 'No listed anomaly holds remedies');

    await Promise.all(inputs.map(assertEmbedsStoredInput));
  }
);

Given(
  'the anomaly {string} is already in the catalog cache',
  async function (this: AgroWorld, slug: string) {
    const { container, appContainer } = suite();
    const view = await appContainer
      .resolve<AnomalyReadRepository>('anomalyReadRepository')
      .findActiveBySlug(slug);
    assert.exists(view, `Anomaly ${slug} not found`);

    await Promise.all(
      Array.from(new Set([container, appContainer]), (current) =>
        current
          .resolve<CacheRepository>('cacheRepository')
          .set(
            catalogSlugKey('anomalies', slug),
            view,
            current.resolve<number>('cacheCatalogTtlSeconds')
          )
      )
    );
  }
);

Then(
  'the response remedy {int} should have the purposes {string}',
  async function (this: AgroWorld, position: number, purposes: string) {
    const remedy = await responseRemedyAt(this, position);
    const expected = csvEntries(purposes);

    if (expected.length === 0) assert.notProperty(remedy, 'purposes');
    else assert.deepStrictEqual(remedy.purposes, expected);
  }
);

const holdSeededAnomaly = (world: AgroWorld, seeded: SeededAnomaly): void => {
  world.anomalyId = seeded.id;
  world.anomalySlug = seeded.slug;
  world.namedIds.set(seeded.slug, seeded.id);
};

const seedPestWithEmergence = async (
  world: AgroWorld,
  slug: string,
  emergence: PestEmergencePrimitives
): Promise<void> => {
  const anomaly = await suite().seeders.anomaly.withEmergence(slug, emergence);
  holdSeededAnomaly(world, { id: anomaly.id, slug: anomaly.slug });
};

Given(
  'a seeded pest {string} with an emergence model',
  async function (this: AgroWorld, slug: string) {
    await seedPestWithEmergence(this, slug, PestEmergenceMother.complete());
  }
);

Given(
  'a seeded pest {string} with an emergence model of three flights',
  async function (this: AgroWorld, slug: string) {
    await seedPestWithEmergence(
      this,
      slug,
      PestEmergenceMother.withFlights([
        PestEmergenceMother.closedFlight(100, 150, 200),
        PestEmergenceMother.closedFlight(300, 350, 400),
        PestEmergenceMother.closedFlight(500, 550, 600)
      ])
    );
  }
);

// Stored directly: the API refuses a last flight without an end, which
// models curated before every flight was known still hold.
Given(
  'a seeded pest {string} whose stored single flight has no end',
  async function (this: AgroWorld, slug: string) {
    const anomaly = await suite().seeders.anomaly.withEmergence(slug);
    await updateStoredDocument('anomalies', anomaly.id, {
      $set: { emergence: PestEmergenceMother.openSeason() }
    });
    holdSeededAnomaly(this, { id: anomaly.id, slug: anomaly.slug });
  }
);

Given(
  'a seeded pest {string} with an emergence model that has a cut-off',
  async function (this: AgroWorld, slug: string) {
    await seedPestWithEmergence(
      this,
      slug,
      PestEmergenceMother.withUpperCutoff()
    );
  }
);

Given(
  'a seeded anomaly {string} in category {string} without an emergence model',
  async function (this: AgroWorld, slug: string, category: AnomalyCategory) {
    holdSeededAnomaly(this, await seedAnomaly({ slug, category }));
  }
);

const storedAnomalyBySlug = async (
  slug: string
): Promise<Record<string, unknown>> => {
  const stored = await rawCollection('anomalies').findOne({ slug });
  assert.exists(stored, `Anomaly ${slug} not found`);

  return stored;
};

Then(
  'the response emergence should be',
  async function (this: AgroWorld, docString: string) {
    const body = (await currentResponse(this)).body as { emergence?: unknown };

    assert.deepStrictEqual(body.emergence, JSON.parse(docString));
  }
);

Then(
  'the stored anomaly {string} should hold the emergence',
  async function (slug: string, docString: string) {
    const stored = await storedAnomalyBySlug(slug);

    assert.deepStrictEqual(stored.emergence, JSON.parse(docString));
  }
);

type WeatherRiskCategory = 'disease' | 'pest';

const seedWeatherRiskSheet = async (
  world: AgroWorld,
  slug: string,
  category: WeatherRiskCategory,
  blocks?: WeatherRiskBlocks
): Promise<void> => {
  const anomaly = await suite().seeders.anomaly.withWeatherRisk(
    slug,
    category,
    blocks
  );
  holdSeededAnomaly(world, { id: anomaly.id, slug: anomaly.slug });
};

Given(
  'a seeded {word} {string} with a weather risk',
  async function (
    this: AgroWorld,
    category: WeatherRiskCategory,
    slug: string
  ) {
    await seedWeatherRiskSheet(this, slug, category);
  }
);

Given(
  'a seeded {word} {string} with the weather risk',
  async function (
    this: AgroWorld,
    category: WeatherRiskCategory,
    slug: string,
    docString: string
  ) {
    await seedWeatherRiskSheet(
      this,
      slug,
      category,
      JSON.parse(docString) as WeatherRiskBlocks
    );
  }
);

Given(
  'a seeded pest {string} with an emergence model and a risk season',
  async function (this: AgroWorld, slug: string) {
    const anomaly = await suite().seeders.anomaly.withRiskSeason(
      slug,
      RiskSeasonMother.summer(),
      { emergence: PestEmergenceMother.complete() }
    );
    holdSeededAnomaly(this, { id: anomaly.id, slug: anomaly.slug });
  }
);

Given(
  'a seeded anomaly {string} in category {string} without a weather risk',
  async function (this: AgroWorld, slug: string, category: AnomalyCategory) {
    holdSeededAnomaly(this, await seedAnomaly({ slug, category }));
  }
);

type WeatherRiskBody = {
  riskSeason?: unknown;
  infectionCriteria?: unknown;
};

Then(
  'the response risk season should be',
  async function (this: AgroWorld, docString: string) {
    const body = (await currentResponse(this)).body as WeatherRiskBody;

    assert.deepStrictEqual(body.riskSeason, JSON.parse(docString));
  }
);

Then(
  'the response infection criteria should be',
  async function (this: AgroWorld, docString: string) {
    const body = (await currentResponse(this)).body as WeatherRiskBody;

    assert.deepStrictEqual(body.infectionCriteria, JSON.parse(docString));
  }
);

Then(
  'the stored anomaly {string} should hold the risk season',
  async function (slug: string, docString: string) {
    const stored = await storedAnomalyBySlug(slug);

    assert.deepStrictEqual(stored.riskSeason, JSON.parse(docString));
  }
);

Then(
  'the stored anomaly {string} should hold the infection criteria',
  async function (slug: string, docString: string) {
    const stored = await storedAnomalyBySlug(slug);

    assert.deepStrictEqual(stored.infectionCriteria, JSON.parse(docString));
  }
);

Then(
  'the stored anomaly {string} has status {string}',
  async function (this: AgroWorld, slug: string, status: string) {
    const stored = await rawCollection('anomalies').findOne({ slug });

    assert.exists(stored, `Anomaly ${slug} not found`);
    assert.strictEqual(stored.status, status);
  }
);
