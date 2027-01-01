import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import type { BedRepository } from '../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import type { UserBookmarksRepository } from '../../../../../src/Contexts/Agro/Bookmarks/domain/repositories/interfaces/UserBookmarksRepository.js';
import type { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { GreenhouseRepository } from '../../../../../src/Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import type { LocationRepository } from '../../../../../src/Contexts/Agro/Locations/domain/repositories/interfaces/LocationRepository.js';
import { CropEndReason } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceRepository } from '../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { PlantLikeRepository } from '../../../../../src/Contexts/Agro/PlantLikes/domain/repositories/interfaces/PlantLikeRepository.js';
import { createPlantId } from '../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { ReminderRepository } from '../../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import type { SeedLotRepository } from '../../../../../src/Contexts/Agro/SeedLots/domain/repositories/interfaces/SeedLotRepository.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { USER_OWNED_RECORD_KINDS } from '../../../../../src/Contexts/PersonalData/domain/index.js';
import {
  INVITED_ACCOUNT_LINK,
  PERSONAL_DATA_INVENTORY
} from '../../../../../src/Contexts/PersonalData/infrastructure/index.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { BedFactory } from '../../../../Contexts/Agro/Beds/domain/mothers/BedFactory.js';
import { UserBookmarksMother } from '../../../../Contexts/Agro/Bookmarks/domain/entities/UserBookmarksMother.js';
import { CultivationLogEntryMother } from '../../../../Contexts/Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { GreenhouseFactory } from '../../../../Contexts/Agro/Greenhouses/domain/mothers/GreenhouseFactory.js';
import { LocationFactory } from '../../../../Contexts/Agro/Locations/domain/mothers/LocationFactory.js';
import { PlantInstanceMother } from '../../../../Contexts/Agro/PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantLikeMother } from '../../../../Contexts/Agro/PlantLikes/domain/PlantLikeMother.js';
import { ReminderMother } from '../../../../Contexts/Agro/Reminders/domain/mothers/ReminderMother.js';
import { SeedLotFactory } from '../../../../Contexts/Agro/SeedLots/domain/mothers/SeedLotFactory.js';
import { CURRENT_TERMS_VERSION } from '../../../../Contexts/Auth/domain/mothers/index.js';
import { pathsNamedOutsideTermsVersion } from '../../../../Contexts/PersonalData/fixtures/exportKeyPaths.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import type { SeededUser, UserSeedOptions } from '../shared/seeders/index.js';
import {
  currentResponse,
  interpolateJson,
  openSession,
  rawCollection,
  suite,
  toHeaderRecord,
  type AgroWorld
} from './utils/index.js';

type ExportEntry = Record<string, unknown>;

type DatabaseInventory = {
  readonly collections: ReadonlySet<string>;
  readonly keyedBy: (field: string) => string[];
};

const OTHER_GARDENER = 'other ';

const SHARING_SECTIONS = [
  'sharedLocations',
  'receivedInvitations',
  'locationEditors',
  'invitedEmails',
  'sharedCultivationLogEntries',
  'sharedReminders'
] as const;

const SHARING_DATES = new Set(['since', 'sentAt', 'expiresAt']);

const HELD_RECORDS = [
  ...Object.values(PERSONAL_DATA_INVENTORY),
  INVITED_ACCOUNT_LINK
];

const inspectedDatabases = new WeakMap<AgroWorld, DatabaseInventory>();

const loggedWork = new WeakMap<AgroWorld, readonly CultivationLogEntry[]>();

const component = <T>(name: string): T => suite().container.resolve<T>(name);

const csv = (values: string): string[] =>
  values
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

const signIn = async (
  world: AgroWorld,
  options: UserSeedOptions = {}
): Promise<void> => {
  const seeded = await suite().seeders.user.create(options);

  world.seededUsers.set(seeded.email, seeded);
  world.loggedInToken = await openSession(suite().container, seeded);
  world.loggedInEmail = seeded.email;
};

const signedInGardener = (world: AgroWorld): SeededUser => {
  assert.exists(world.loggedInEmail, 'No gardener is signed in');
  const seeded = world.seededUsers.get(world.loggedInEmail);
  assert.exists(seeded, `No account was seeded for ${world.loggedInEmail}`);

  return seeded;
};

const remember = (world: AgroWorld, name: string, id: string): void => {
  world.namedIds.set(name, id);
};

const namedId = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  assert.exists(id, `No record named "${name}" was seeded`);

  return id;
};

const seedGardens = async (
  world: AgroWorld,
  userId: string,
  deletedAt: Date,
  prefix = ''
): Promise<void> => {
  const owner = createUserId(userId);
  const active = LocationFactory.domainBase({
    userId: owner,
    name: LocationFactory.randomName()
  });
  const deleted = LocationFactory.deleted({
    userId: owner,
    name: LocationFactory.randomName(),
    deletedAt
  });
  const locations = component<LocationRepository>('locationRepository');
  await Promise.all([active, deleted].map((item) => locations.create(item)));

  remember(world, `${prefix}active garden`, active.id);
  remember(world, `${prefix}deleted garden`, deleted.id);
};

const seedBeds = async (
  world: AgroWorld,
  userId: string,
  deletedAt: Date,
  prefix = ''
): Promise<void> => {
  const owner = createUserId(userId);
  const active = BedFactory.create({ userId: owner });
  const deleted = BedFactory.create({
    userId: owner,
    deleted: true,
    deletedAt
  });
  const beds = component<BedRepository>('bedRepository');
  await Promise.all([active, deleted].map((item) => beds.save(item)));

  remember(world, `${prefix}active bed`, active.id);
  remember(world, `${prefix}deleted bed`, deleted.id);
};

const seedCrops = async (
  world: AgroWorld,
  userId: string,
  endedAt: string,
  prefix = ''
): Promise<void> => {
  const owner = createUserId(userId);
  const growing = PlantInstanceMother.create({ userId: owner });
  const harvested = PlantInstanceMother.removedWith(
    CropEndReason.HARVESTED,
    endedAt,
    { userId: owner }
  );
  await component<PlantInstanceRepository>('plantInstanceRepository').saveMany([
    growing,
    harvested
  ]);

  remember(world, `${prefix}growing crop`, growing.id);
  remember(world, `${prefix}harvested crop`, harvested.id);
};

const seedReminders = async (
  world: AgroWorld,
  userId: string,
  prefix = ''
): Promise<void> => {
  const reminders = {
    'pending reminder': ReminderMother.pendingForBed({ userId }),
    'completed reminder': ReminderMother.completed({ userId }),
    'dismissed reminder': ReminderMother.dismissedWithReason('Too much rain', {
      userId
    })
  };
  const repository = component<ReminderRepository>('reminderRepository');
  await Promise.all(
    Object.values(reminders).map((reminder) => repository.create(reminder))
  );
  for (const [name, reminder] of Object.entries(reminders)) {
    remember(world, `${prefix}${name}`, reminder.id);
  }
};

const storeLogEntries = async (
  entries: readonly CultivationLogEntry[]
): Promise<void> => {
  const repository = component<CultivationLogEntryRepository>(
    'cultivationLogEntryRepository'
  );
  await Promise.all(entries.map((entry) => repository.create(entry)));
};

const seedCultivationLog = async (
  world: AgroWorld,
  userId: string,
  prefix = ''
): Promise<void> => {
  const entries = {
    'bed entry': CultivationLogEntryMother.forBed({ userId }),
    'crop entry': CultivationLogEntryMother.forCrop({ userId }),
    'set entry': CultivationLogEntryMother.forCrops({ userId })
  };
  await storeLogEntries(Object.values(entries));
  for (const [name, entry] of Object.entries(entries)) {
    remember(world, `${prefix}${name}`, entry.id);
  }
};

const seedSeedLots = async (
  world: AgroWorld,
  userId: string,
  deletedAt: Date,
  prefix = ''
): Promise<void> => {
  const owner = createUserId(userId);
  const lots = {
    'live seed lot': SeedLotFactory.full({ userId: owner }),
    'deleted seed lot': SeedLotFactory.deleted({ userId: owner, deletedAt })
  };
  const repository = component<SeedLotRepository>('seedLotRepository');
  await Promise.all(Object.values(lots).map((lot) => repository.create(lot)));
  for (const [name, lot] of Object.entries(lots)) {
    remember(world, `${prefix}${name}`, lot.id);
  }
};

const seedGreenhouses = async (
  world: AgroWorld,
  userId: string,
  deletedAt: Date,
  prefix = ''
): Promise<void> => {
  const owner = createUserId(userId);
  const greenhouses = {
    'active greenhouse': GreenhouseFactory.placed({ userId: owner }),
    'deleted greenhouse': GreenhouseFactory.deleted({
      userId: owner,
      deletedAt
    })
  };
  const repository = component<GreenhouseRepository>('greenhouseRepository');
  await Promise.all(
    Object.values(greenhouses).map((each) => repository.create(each))
  );
  for (const [name, greenhouse] of Object.entries(greenhouses)) {
    remember(world, `${prefix}${name}`, greenhouse.id);
  }
};

const seedPlantRecords = async (
  world: AgroWorld,
  userId: string,
  plantId: string,
  prefix = ''
): Promise<void> => {
  const crop = PlantInstanceMother.create({
    userId: createUserId(userId),
    plantId: createPlantId(plantId)
  });
  await component<PlantInstanceRepository>('plantInstanceRepository').save(
    crop
  );
  await component<UserBookmarksRepository>('userBookmarksRepository').save(
    UserBookmarksMother.ofPlants(userId, [plantId])
  );
  await component<PlantLikeRepository>('plantLikeRepository').add(
    PlantLikeMother.of(userId, plantId)
  );

  remember(world, `${prefix}plant crop`, crop.id);
  remember(world, `${prefix}plant`, plantId);
};

const exportBody = async (world: AgroWorld): Promise<ExportEntry> => {
  const body: unknown = (await currentResponse(world)).body;
  assert.isObject(body, 'The export body is not an object');

  return body as ExportEntry;
};

const sectionOf = (body: ExportEntry, section: string): ExportEntry[] => {
  const entries = body[section];
  assert.isArray(entries, `The export has no section "${section}"`);

  return entries as ExportEntry[];
};

const exportSection = async (
  world: AgroWorld,
  section: string
): Promise<ExportEntry[]> => sectionOf(await exportBody(world), section);

const exportEntry = async (
  world: AgroWorld,
  name: string,
  section: string
): Promise<ExportEntry> => {
  const id = namedId(world, name);
  const entry = (await exportSection(world, section)).find(
    (candidate) => candidate.id === id
  );
  assert.exists(entry, `The export section "${section}" holds no "${name}"`);

  return entry;
};

const plantIdsOf = (entries: readonly ExportEntry[]): unknown[] =>
  entries.map((entry) => (entry.plant as ExportEntry | undefined)?.id);

const catalogNamesOf = async (plantId: string): Promise<ExportEntry> => {
  const plant = await rawCollection('plants').findOne({
    _id: toMongoId(plantId)
  });
  assert.exists(plant, `No plant stored with id ${plantId}`);
  const identity = plant.identity as {
    name: { primary: string };
    scientificName: string;
  };

  return {
    id: plantId,
    name: identity.name.primary,
    scientificName: identity.scientificName
  };
};

const inspectDatabase = async (): Promise<DatabaseInventory> => {
  const db = suite().client.db();
  const names = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map(({ name }) => name)
    .filter((name) => !name.startsWith('system.'));
  const leadingKeys = await Promise.all(
    names.map(async (name) => ({
      name,
      leading: (await db.collection(name).indexes()).map(
        ({ key }) => Object.keys(key)[0]
      )
    }))
  );

  return {
    collections: new Set(names),
    keyedBy: (field) =>
      leadingKeys
        .filter(({ leading }) => leading.includes(field))
        .map(({ name }) => name)
  };
};

Given('I am signed in as a gardener', async function (this: AgroWorld) {
  await signIn(this);
});

Given(
  'I am signed in as a gardener whose account predates the terms acceptance',
  async function (this: AgroWorld) {
    await signIn(this, { withoutTermsAcceptance: true });
  }
);

Given(
  'I am signed in as a gardener with a pending password reset and a linked Google account',
  async function (this: AgroWorld) {
    await signIn(this, { state: 'googleLinked', resetToken: 'valid' });
  }
);

Given(
  'the gardener owns an active garden and a garden deleted at {string}',
  async function (this: AgroWorld, deletedAt: string) {
    await seedGardens(this, signedInGardener(this).id, new Date(deletedAt));
  }
);

Given(
  'the gardener owns an active bed and a bed deleted at {string}',
  async function (this: AgroWorld, deletedAt: string) {
    await seedBeds(this, signedInGardener(this).id, new Date(deletedAt));
  }
);

Given(
  'the gardener owns a growing crop and a crop harvested on {string}',
  async function (this: AgroWorld, endedAt: string) {
    await seedCrops(this, signedInGardener(this).id, endedAt);
  }
);

Given(
  'the gardener owns a live seed lot and a seed lot deleted at {string}',
  async function (this: AgroWorld, deletedAt: string) {
    await seedSeedLots(this, signedInGardener(this).id, new Date(deletedAt));
  }
);

Given(
  'the gardener owns a greenhouse and a greenhouse deleted at {string}',
  async function (this: AgroWorld, deletedAt: string) {
    await seedGreenhouses(this, signedInGardener(this).id, new Date(deletedAt));
  }
);

Given(
  'the gardener owns a crop sown from a seed lot in a hole that germinated on {string}',
  async function (this: AgroWorld, germinatedAt: string) {
    const crop = PlantInstanceMother.sownFromLot({
      userId: createUserId(signedInGardener(this).id),
      germinatedAt: PlantInstanceMother.germinatedOn(germinatedAt)
    });
    assert.exists(crop.seedLotId);
    assert.exists(crop.holeId);
    await component<PlantInstanceRepository>('plantInstanceRepository').save(
      crop
    );

    remember(this, 'sown crop', crop.id);
    remember(this, 'lot of the sown crop', crop.seedLotId);
    remember(this, 'hole of the sown crop', crop.holeId);
  }
);

Given(
  'the gardener owns a pending, a completed and a dismissed reminder',
  async function (this: AgroWorld) {
    await seedReminders(this, signedInGardener(this).id);
  }
);

Given(
  'the gardener owns cultivation log entries for a bed, for a crop and for a set of crops',
  async function (this: AgroWorld) {
    await seedCultivationLog(this, signedInGardener(this).id);
  }
);

Given(
  'the gardener logged every type of work in each scope it allows, with and without its optional details, and with every choice of detail',
  async function (this: AgroWorld) {
    const { id: userId } = signedInGardener(this);
    const entries = [
      ...CultivationLogEntryMother.KINDS.flatMap((kind) => [
        CultivationLogEntryMother.of(kind, { userId }, 'full'),
        CultivationLogEntryMother.of(kind, { userId }, 'minimum')
      ]),
      ...CultivationLogEntryMother.withEveryDetailChoice({ userId })
    ];
    await storeLogEntries(entries);
    loggedWork.set(this, entries);
  }
);

Given(
  'the gardener grows, bookmarked and liked the plant',
  async function (this: AgroWorld) {
    assert.exists(this.plantId, 'No plant was seeded in this scenario');
    await seedPlantRecords(this, signedInGardener(this).id, this.plantId);
  }
);

const seedBedHarvestOf = async (
  world: AgroWorld,
  plantId: string
): Promise<void> => {
  const harvest = CultivationLogEntryMother.of(
    { type: 'harvest', scope: 'bed' },
    { userId: signedInGardener(world).id, plantId }
  );
  await storeLogEntries([harvest]);

  remember(world, 'bed harvest', harvest.id);
};

Given(
  'the gardener harvested the plant from a bed',
  async function (this: AgroWorld) {
    assert.exists(this.plantId, 'No plant was seeded in this scenario');
    await seedBedHarvestOf(this, this.plantId);
  }
);

Given(
  'the gardener harvested from a bed a plant the catalog does not hold',
  async function (this: AgroWorld) {
    const plantId = random.uuid();
    await seedBedHarvestOf(this, plantId);

    remember(this, 'unknown plant', plantId);
  }
);

Given(
  'the gardener liked a plant the catalog does not hold',
  async function (this: AgroWorld) {
    const plantId = random.uuid();
    await component<PlantLikeRepository>('plantLikeRepository').add(
      PlantLikeMother.of(signedInGardener(this).id, plantId)
    );

    remember(this, 'unknown plant', plantId);
  }
);

Given(
  'another gardener owns a garden, a bed, a crop, a seed lot, a greenhouse, a reminder, a cultivation log entry, a bookmark and a like',
  async function (this: AgroWorld) {
    const seeded = await suite().seeders.user.create();
    const { id } = seeded;
    const deletedAt = new Date('2026-11-01T10:00:00.000Z');

    remember(this, `${OTHER_GARDENER}account`, id);
    await seedGardens(this, id, deletedAt, OTHER_GARDENER);
    await seedBeds(this, id, deletedAt, OTHER_GARDENER);
    await seedCrops(
      this,
      id,
      PlantInstanceMother.DEFAULT_ENDED_AT,
      OTHER_GARDENER
    );
    await seedSeedLots(this, id, deletedAt, OTHER_GARDENER);
    await seedGreenhouses(this, id, deletedAt, OTHER_GARDENER);
    await seedReminders(this, id, OTHER_GARDENER);
    await seedCultivationLog(this, id, OTHER_GARDENER);
    await seedPlantRecords(this, id, random.uuid(), OTHER_GARDENER);
    await openSession(suite().container, seeded);
  }
);

When(
  'the collections of the migrated database are inspected',
  async function (this: AgroWorld) {
    inspectedDatabases.set(this, await inspectDatabase());
  }
);

Then(
  'the export holds the account of the signed-in gardener',
  async function (this: AgroWorld) {
    const gardener = signedInGardener(this);
    const account = (await exportBody(this)).account as ExportEntry;

    assert.deepInclude(account, {
      id: gardener.id,
      email: gardener.email,
      username: gardener.username,
      emailValidated: true
    });
    assert.include(
      (account.signInMethods as ExportEntry[]).map(({ provider }) => provider),
      'local'
    );
  }
);

Then(
  'the export section {string} lists exactly {string}',
  async function (this: AgroWorld, section: string, names: string) {
    const entries = await exportSection(this, section);

    assert.sameMembers(
      entries.map(({ id }) => id),
      csv(names).map((name) => namedId(this, name))
    );
  }
);

Then(
  'the export section "cultivationLogEntries" holds all that work with its details',
  async function (this: AgroWorld) {
    const logged = loggedWork.get(this);
    assert.isNotEmpty(logged, 'The gardener logged no work');

    assert.sameDeepMembers(
      await exportSection(this, 'cultivationLogEntries'),
      (logged ?? []).map((entry) => {
        const {
          userId: _userId,
          recordedBy: _author,
          cropsSnapshot: _cropsSnapshot,
          plantId,
          recordedAt,
          ...fields
        } = entry.toPrimitives();

        return {
          ...fields,
          ...(plantId !== undefined && { plant: { id: plantId } }),
          recordedAt: recordedAt.toISOString()
        };
      })
    );
  }
);

Then(
  'the export section {string} should list in order {string}',
  async function (this: AgroWorld, section: string, names: string) {
    assert.deepEqual(
      (await exportSection(this, section)).map(({ id }) => id),
      csv(names).map((name) => namedId(this, name))
    );
  }
);

Then(
  'the export section {string} should contain none of the texts {string}',
  async function (this: AgroWorld, section: string, texts: string) {
    const serialized = JSON.stringify(await exportSection(this, section));

    for (const text of csv(texts)) assert.notInclude(serialized, text);
  }
);

const withoutDates = (entry: ExportEntry): ExportEntry =>
  Object.fromEntries(
    Object.entries(entry).filter(([field, value]) => {
      if (!SHARING_DATES.has(field)) return true;

      assert.strictEqual(new Date(String(value)).toISOString(), value);
      return false;
    })
  );

Then(
  'the export section {string} should hold in order, dates aside:',
  async function (this: AgroWorld, section: string, docString: string) {
    const entries = await exportSection(this, section);

    assert.deepEqual(
      entries.map(withoutDates),
      JSON.parse(interpolateJson(docString, this.placeholders()))
    );
  }
);

Then(
  'each entry of the export section {string} should hold exactly the fields {string}',
  async function (this: AgroWorld, section: string, fields: string) {
    const entries = await exportSection(this, section);

    assert.isNotEmpty(entries, `The export section "${section}" is empty`);
    for (const entry of entries) {
      assert.sameMembers(Object.keys(entry), csv(fields));
    }
  }
);

Then(
  'the fields of the export entry {string} of section {string} should be {string}',
  async function (
    this: AgroWorld,
    name: string,
    section: string,
    fields: string
  ) {
    assert.sameMembers(
      Object.keys(await exportEntry(this, name, section)),
      csv(fields)
    );
  }
);

Then(
  'the export should not mention {string}',
  async function (this: AgroWorld, names: string) {
    const serialized = JSON.stringify(await exportBody(this));

    for (const name of csv(names)) {
      assert.notInclude(serialized, namedId(this, name));
    }
  }
);

Then(
  'the export section {string} names exactly the plant',
  async function (this: AgroWorld, section: string) {
    assert.deepEqual(plantIdsOf(await exportSection(this, section)), [
      this.plantId
    ]);
  }
);

Then(
  'the export entry {string} of section "crops" should name its seed lot, its hole and the germination day {string}',
  async function (this: AgroWorld, name: string, germinatedAt: string) {
    assert.deepInclude(await exportEntry(this, name, 'crops'), {
      seedLotId: namedId(this, `lot of the ${name}`),
      holeId: namedId(this, `hole of the ${name}`),
      germinatedAt
    });
  }
);

Then(
  'the export entry {string} of section {string} should contain',
  async function (
    this: AgroWorld,
    name: string,
    section: string,
    docString: string
  ) {
    assert.deepInclude(
      await exportEntry(this, name, section),
      JSON.parse(interpolateJson(docString, this.placeholders())) as ExportEntry
    );
  }
);

Then(
  'the export entry {string} of section {string} should not have the field {string}',
  async function (
    this: AgroWorld,
    name: string,
    section: string,
    field: string
  ) {
    assert.notProperty(await exportEntry(this, name, section), field);
  }
);

Then(
  'the exported account should hold the current terms acceptance',
  async function (this: AgroWorld) {
    const account = (await exportBody(this)).account as ExportEntry;
    const terms = account.termsAcceptance as ExportEntry | undefined;

    assert.exists(terms, 'The exported account holds no terms acceptance');
    assert.strictEqual(terms.version, CURRENT_TERMS_VERSION);
    assert.isString(terms.acceptedAt);
  }
);

Then(
  'the exported account should list the sign-in methods {string}',
  async function (this: AgroWorld, providers: string) {
    const account = (await exportBody(this)).account as ExportEntry;

    assert.sameMembers(
      (account.signInMethods as ExportEntry[]).map(({ provider }) => provider),
      csv(providers)
    );
  }
);

Then(
  'the exported account should hold no terms acceptance',
  async function (this: AgroWorld) {
    assert.notProperty(
      (await exportBody(this)).account as ExportEntry,
      'termsAcceptance'
    );
  }
);

Then(
  'every section of the export should be empty',
  async function (this: AgroWorld) {
    const body = await exportBody(this);
    for (const kind of [...USER_OWNED_RECORD_KINDS, ...SHARING_SECTIONS]) {
      assert.isEmpty(
        sectionOf(body, kind),
        `Expected the section "${kind}" to be empty`
      );
    }
  }
);

Then(
  'the export should be offered as the file {string}',
  async function (this: AgroWorld, fileName: string) {
    const headers = toHeaderRecord((await currentResponse(this)).headers);

    assert.strictEqual(
      headers['content-disposition'],
      `attachment; filename="${fileName}"`
    );
  }
);

Then(
  'no record of the other gardener should appear in the export',
  async function (this: AgroWorld) {
    const serialized = JSON.stringify(await exportBody(this));
    const foreignIds = [...this.namedIds]
      .filter(([name]) => name.startsWith(OTHER_GARDENER))
      .map(([, id]) => id);

    assert.isNotEmpty(foreignIds, 'No record of another gardener was seeded');
    for (const id of foreignIds) {
      assert.notInclude(
        serialized,
        id,
        `The export holds the foreign id ${id}`
      );
    }
  }
);

Then(
  'no key named {string} should appear anywhere in the export besides the version of the accepted terms',
  async function (this: AgroWorld, keys: string) {
    assert.isEmpty(
      pathsNamedOutsideTermsVersion(await exportBody(this), csv(keys))
    );
  }
);

Then(
  'every crop, bookmark and like of the export should name the plant with its catalog names only',
  async function (this: AgroWorld) {
    assert.exists(this.plantId, 'No plant was seeded in this scenario');
    const expected = await catalogNamesOf(this.plantId);
    const body = await exportBody(this);

    for (const section of ['crops', 'bookmarks', 'plantLikes']) {
      const entries = sectionOf(body, section);

      assert.isNotEmpty(entries, `The export section "${section}" is empty`);
      for (const entry of entries) {
        assert.deepEqual(entry.plant, expected);
      }
    }
  }
);

Then(
  'the export entry {string} of section "cultivationLogEntries" should name the plant with its catalog names only',
  async function (this: AgroWorld, name: string) {
    assert.exists(this.plantId, 'No plant was seeded in this scenario');
    const entry = await exportEntry(this, name, 'cultivationLogEntries');

    assert.deepEqual(entry.plant, await catalogNamesOf(this.plantId));
  }
);

Then(
  'the export entry {string} of section "cultivationLogEntries" should name the unknown plant by its id only',
  async function (this: AgroWorld, name: string) {
    const entry = await exportEntry(this, name, 'cultivationLogEntries');

    assert.deepEqual(entry.plant, { id: namedId(this, 'unknown plant') });
  }
);

Then(
  'the like of the unknown plant should name it by its id only',
  async function (this: AgroWorld) {
    const plantLikes = await exportSection(this, 'plantLikes');

    assert.deepEqual(
      plantLikes.map(({ plant }) => plant),
      [{ id: namedId(this, 'unknown plant') }]
    );
  }
);

const inspected = (world: AgroWorld): DatabaseInventory => {
  const inventory = inspectedDatabases.get(world);
  assert.exists(inventory, 'The database was not inspected in this scenario');

  return inventory;
};

Then(
  'every collection with an index led by {string} should belong to the personal data inventory',
  function (this: AgroWorld, field: string) {
    const inventory = new Set(
      HELD_RECORDS.filter(({ holderField }) => holderField === field).map(
        ({ collection }) => collection
      )
    );
    const keyed = inspected(this).keyedBy(field);

    assert.isNotEmpty(keyed, `No collection has an index led by ${field}`);
    for (const collection of keyed) {
      assert.isTrue(
        inventory.has(collection),
        `The collection "${collection}" is keyed by ${field} but missing from the personal data inventory`
      );
    }
  }
);

Then(
  'every collection of the personal data inventory should exist',
  function (this: AgroWorld) {
    const { collections } = inspected(this);

    for (const { collection } of HELD_RECORDS) {
      assert.isTrue(
        collections.has(collection),
        `The inventory names "${collection}", which the database does not hold`
      );
    }
  }
);
