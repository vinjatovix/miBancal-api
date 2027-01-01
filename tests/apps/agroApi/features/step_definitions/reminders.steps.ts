import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';
import { Binary, type Document } from 'mongodb';

import { createBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { createCultivationLogEntryId } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import type { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { cultivationLogEntryPersistenceMapper } from '../../../../../src/Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import { createPlantInstanceId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { plantInstancePersistenceMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import type { Reminder } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import {
  REMINDER_STATUSES,
  type ReminderStatus
} from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderStatus.js';
import {
  REMINDER_TYPES,
  type ReminderType
} from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import {
  DISMISSAL_CODES,
  type DismissalCode
} from '../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ResolutionCode.js';
import { createReminderId } from '../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { SYSTEM_ACTOR } from '../../../../../src/Contexts/Agro/Reminders/domain/systemActor.js';
import {
  OUTLOOK_ENTRIES,
  type OutlookEntry
} from '../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderCause.js';
import { reminderPersistenceMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { CalendarDate } from '../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { CultivationLogEntryMother } from '../../../../Contexts/Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { PlantInstanceMother } from '../../../../Contexts/Agro/PlantInstances/domain/mothers/PlantInstanceMother.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../../../Contexts/Agro/Reminders/domain/mothers/ReminderMother.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { BedSeeder } from '../shared/seeders/index.js';
import {
  assertField,
  buildRequest,
  cropIdsOf,
  currentResponse,
  gardenerNamed,
  idBehind,
  idOf,
  interpolateRoute,
  type MatchRow,
  rawCollection,
  storedBed,
  suite,
  tokenFor,
  whenGiven,
  type AgroWorld,
  type Role
} from './utils/index.js';

const reminders = () => rawCollection('reminders');

const asReminderType = (value: string): ReminderType => {
  const type = REMINDER_TYPES.find((known) => known === value);
  assert.exists(type, `Unknown reminder type "${value}"`);

  return type;
};

const asReminderStatus = (value: string): ReminderStatus => {
  const status = REMINDER_STATUSES.find((known) => known === value);
  assert.exists(status, `Unknown reminder status "${value}"`);

  return status;
};

const asOutlookEntry = (value: string): OutlookEntry => {
  const entry = OUTLOOK_ENTRIES.find((known) => known === value);
  assert.exists(entry, `Unknown outlook entry "${value}"`);

  return entry;
};

const asDismissalCode = (value: string): DismissalCode => {
  const code = DISMISSAL_CODES.find((known) => known === value);
  assert.exists(code, `Unknown dismissal code "${value}"`);

  return code;
};

const currentBedOwnership = async (
  world: AgroWorld
): Promise<{ userId: string; bedId: string }> => {
  assert.exists(world.bedId, 'bedId not set');
  const bed = await storedBed(world.bedId);
  assert.exists(bed.userId, `Bed ${world.bedId} has no owner`);

  return {
    userId: fromMongoId(bed.userId),
    bedId: world.bedId
  };
};

const storeReminder = async (reminder: Reminder): Promise<void> => {
  await reminders().insertOne(
    reminderPersistenceMapper.toMongoDocument(reminder)
  );
};

const storeForCurrentBed = async (
  world: AgroWorld,
  id: string,
  overrides: ReminderOverrides = {}
): Promise<void> => {
  const ownership = await currentBedOwnership(world);

  await storeReminder(
    ReminderMother.pendingForBed({ id, ...ownership, ...overrides })
  );
};

const asComparableText = (value: unknown): unknown => {
  if (value instanceof Binary) return fromMongoId(value);
  if (Array.isArray(value)) return value.map(asComparableText);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [
        key,
        asComparableText(nested)
      ])
    );
  }

  return value;
};

const storedReminder = async (id: string): Promise<Record<string, unknown>> => {
  const document = await reminders().findOne({ _id: toMongoId(id) });
  assert.exists(document, `Reminder ${id} is not stored`);

  return Object.fromEntries(
    Object.entries(document).map(([field, value]) => [
      field,
      asComparableText(value)
    ])
  );
};

const holdsNull = (value: unknown): boolean => {
  if (value === null) return true;
  if (typeof value !== 'object' || value instanceof Date) return false;

  return Object.values(value).some(holdsNull);
};

Given(
  'a pending {word} reminder with id {string} exists for the bed',
  async function (this: AgroWorld, type: string, id: string) {
    await storeForCurrentBed(this, id, { type: asReminderType(type) });
  }
);

Given(
  'a pending {word} reminder with id {string} exists for the crop',
  async function (this: AgroWorld, type: string, id: string) {
    assert.exists(this.cropId, 'cropId not set');
    const ownership = await currentBedOwnership(this);

    await storeReminder(
      ReminderMother.pendingForCrop({
        id,
        ...ownership,
        plantInstanceIds: [this.cropId],
        type: asReminderType(type)
      })
    );
  }
);

Given(
  'a pending reminder with id {string} and notes {string} exists for the bed',
  async function (this: AgroWorld, id: string, notes: string) {
    await storeForCurrentBed(this, id, { notes });
  }
);

Given(
  'a completed reminder with id {string} exists',
  async function (this: AgroWorld, id: string) {
    await storeForCurrentBed(this, id, {
      status: 'completed',
      resolvedAt: ReminderMother.RESOLVED_AT
    });
  }
);

Given(
  'a dismissed reminder with id {string} exists',
  async function (this: AgroWorld, id: string) {
    await storeForCurrentBed(this, id, {
      status: 'dismissed',
      resolvedAt: ReminderMother.RESOLVED_AT
    });
  }
);

Given(
  'a dismissed reminder with id {string} and reason {string} exists',
  async function (this: AgroWorld, id: string, reason: string) {
    await storeForCurrentBed(this, id, {
      status: 'dismissed',
      resolvedAt: ReminderMother.RESOLVED_AT,
      dismissedReason: reason
    });
  }
);

Given(
  'a reminder with id {string} exists for another user',
  async function (id: string) {
    await storeReminder(
      ReminderMother.pendingForBed({ id, userId: suite().ids.anotherUser })
    );
  }
);

Given(
  'reminders exist on the days {string}',
  async function (this: AgroWorld, days: string) {
    const ownership = await currentBedOwnership(this);
    const documents = days.split(',').map((day) =>
      reminderPersistenceMapper.toMongoDocument(
        ReminderMother.pendingForBed({
          ...ownership,
          scheduledDate: day.trim()
        })
      )
    );

    await reminders().insertMany(documents);
  }
);

Given(
  'a {word} reminder of type {word} exists on {string} for the bed',
  async function (
    this: AgroWorld,
    status: string,
    type: string,
    scheduledDate: string
  ) {
    const state = asReminderStatus(status);
    const resolution =
      state === 'pending' ? {} : { resolvedAt: ReminderMother.RESOLVED_AT };

    await storeForCurrentBed(this, random.uuid(), {
      status: state,
      type: asReminderType(type),
      scheduledDate,
      ...resolution
    });
  }
);

Given(
  'a pending system follow-up reminder with id {string} after {string} exists for the bed',
  async function (this: AgroWorld, id: string, previousReminderId: string) {
    const ownership = await currentBedOwnership(this);

    await storeReminder(
      ReminderMother.systemFollowUp(previousReminderId, { id, ...ownership })
    );
  }
);

Given(
  'a pending system treatment with id {string} for anomaly {string} raised by {word} exists for the bed',
  async function (
    this: AgroWorld,
    id: string,
    anomalySlug: string,
    outlookEntry: string
  ) {
    const ownership = await currentBedOwnership(this);

    await storeReminder(
      ReminderMother.systemAnomalyRisk(
        asOutlookEntry(outlookEntry),
        anomalySlug,
        { id, ...ownership }
      )
    );
  }
);

Given(
  'a system treatment with id {string} for anomaly {string} completed by the system exists for the bed',
  async function (this: AgroWorld, id: string, anomalySlug: string) {
    const ownership = await currentBedOwnership(this);
    const reminder = ReminderMother.systemAnomalyRisk(
      'emergenceWindow',
      anomalySlug,
      { id, ...ownership }
    );
    reminder.completeBySystem(ReminderMother.SYSTEM_AT);

    await storeReminder(reminder);
  }
);

Given(
  'a pending treatment reminder with id {string} linked to anomaly {string} exists for the bed',
  async function (this: AgroWorld, id: string, anomalySlug: string) {
    await storeForCurrentBed(this, id, { type: 'treatment', anomalySlug });
  }
);

Given(
  'a pending treatment reminder with id {string} linked to anomaly {string} due on {string} exists for the bed',
  async function (
    this: AgroWorld,
    id: string,
    anomalySlug: string,
    scheduledDate: string
  ) {
    await storeForCurrentBed(this, id, {
      type: 'treatment',
      anomalySlug,
      scheduledDate
    });
  }
);

Given(
  'a pending treatment reminder with id {string} linked to anomaly {string} exists for another user',
  async function (id: string, anomalySlug: string) {
    await storeReminder(
      ReminderMother.ofType('treatment', {
        id,
        userId: suite().ids.anotherUser,
        anomalySlug
      })
    );
  }
);

Given(
  'a reminder with id {string} first due on {string} deferred to {string} for rain exists for the bed',
  async function (this: AgroWorld, id: string, firstDay: string, day: string) {
    const ownership = await currentBedOwnership(this);

    await storeReminder(
      ReminderMother.deferred([day], {
        id,
        ...ownership,
        scheduledDate: firstDay
      })
    );
  }
);

Given(
  'a {word} reminder with id {string} first due on {string} deferred to {string} for rain exists for the bed',
  async function (
    this: AgroWorld,
    status: string,
    id: string,
    firstDay: string,
    day: string
  ) {
    assert.oneOf(asReminderStatus(status), ['pending', 'completed']);
    const ownership = await currentBedOwnership(this);
    const reminder = ReminderMother.deferred([day], {
      id,
      ...ownership,
      scheduledDate: firstDay
    });
    if (status === 'completed') {
      reminder.complete(ReminderMother.ACTOR, ReminderMother.RESOLVED_AT);
    }

    await storeReminder(reminder);
  }
);

Given(
  'a reminder with id {string} first due on {string} deferred twice to {string} exists for the bed',
  async function (this: AgroWorld, id: string, firstDay: string, day: string) {
    const ownership = await currentBedOwnership(this);
    const firstMove = CalendarDate.parse(day, 'day').addDays(-1).toString();

    await storeReminder(
      ReminderMother.deferred([firstMove, day], {
        id,
        ...ownership,
        scheduledDate: firstDay
      })
    );
  }
);

Given(
  'a reminder with id {string} completed by the system exists for the bed',
  async function (this: AgroWorld, id: string) {
    const ownership = await currentBedOwnership(this);

    await storeReminder(ReminderMother.completedBySystem({ id, ...ownership }));
  }
);

Given(
  'a reminder with id {string} dismissed by the system as {word} exists for the bed',
  async function (this: AgroWorld, id: string, code: string) {
    const ownership = await currentBedOwnership(this);

    await storeReminder(
      ReminderMother.dismissedBySystem(asDismissalCode(code), {
        id,
        ...ownership
      })
    );
  }
);

Given(
  'a crop with id {string} exists for another user',
  async function (this: AgroWorld, id: string) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'anotherUser')
    ).createOne({});
    const stored = await storedBed(bed.id.toString());
    const crop = PlantInstanceMother.create({
      id: createPlantInstanceId(id),
      userId: createUserId(fromMongoId(stored.userId)),
      bedId: createBedId(fromMongoId(stored._id))
    });

    await rawCollection('plant_instances').insertOne(
      plantInstancePersistenceMapper.toMongoDocument(crop)
    );
  }
);

const seededReminders = new WeakMap<AgroWorld, Document[]>();

const storedReminders = (): Promise<Document[]> =>
  reminders().find().sort({ _id: 1 }).toArray();

const resolutionOf = (
  status: ReminderStatus
): Pick<ReminderOverrides, 'status' | 'resolvedAt'> =>
  status === 'pending'
    ? { status }
    : { status, resolvedAt: ReminderMother.RESOLVED_AT };

const usernameIn = (
  world: AgroWorld,
  cell: string | undefined,
  fallback: string
): string => {
  if (cell === SYSTEM_ACTOR) return SYSTEM_ACTOR;

  return cell ? gardenerNamed(world, cell).username : fallback;
};

const reminderFromRow = (
  world: AgroWorld,
  owner: string,
  row: Record<string, string>
): Reminder => {
  const { name = '', bed = '', type, status, creator } = row;
  const id = random.uuid();
  world.namedIds.set(name, id);
  const { id: userId, username } = gardenerNamed(world, owner);
  const place = {
    id,
    userId,
    bedId: idOf(world, bed),
    type: asReminderType(type || 'watering'),
    ...whenGiven(row.day, (scheduledDate) => ({ scheduledDate }))
  };
  if (creator === 'system') {
    assert.isNotOk(
      status || row.crop || row.notes || row.editor || row.version,
      'A reminder of the system is seeded pending, for a bed and without notes'
    );

    return ReminderMother.systemFollowUp(random.uuid(), place);
  }

  const createdBy = usernameIn(world, creator, username);

  return ReminderMother.writtenBy(
    { createdBy, updatedBy: usernameIn(world, row.editor, createdBy) },
    {
      ...ReminderMother.bedPrimitives({
        ...place,
        ...resolutionOf(asReminderStatus(status || 'pending')),
        ...whenGiven(row.notes, (notes) => ({ notes })),
        ...whenGiven(row.reason, (dismissedReason) => ({ dismissedReason })),
        ...whenGiven(row.notesByOther, () => ({ notesByOther: true })),
        ...whenGiven(row.version, (version) => ({ version: Number(version) }))
      }),
      ...whenGiven(row.crop, (crop) => ({
        scope: 'crops' as const,
        plantInstanceIds: cropIdsOf(world, crop)
      }))
    }
  );
};

/** `creator` may be the name of a gardener or `system`; `crop` may name several. */
Given(
  'the gardener {string} has these reminders:',
  async function (this: AgroWorld, owner: string, table: DataTable) {
    for (const row of table.hashes()) {
      await storeReminder(reminderFromRow(this, owner, row)); // NOSONAR: a later row may name an earlier one
    }

    seededReminders.set(this, await storedReminders());
  }
);

/** How a worked reminder was closed; without a value, with its own work. */
const CLOSINGS: Record<
  string,
  (reminder: Reminder, entry: CultivationLogEntry, author: string) => void
> = {
  entry: (reminder, entry) => {
    reminder.completeBySystem(ReminderMother.RESOLVED_AT, entry);
  },
  entryWithoutLink: (reminder) => {
    reminder.completeBySystem(ReminderMother.RESOLVED_AT);
  },
  statusAfterEntry: (reminder, entry, author) => {
    reminder.completeBySystem(ReminderMother.RESOLVED_AT, entry);
    reminder.reopen(author, ReminderMother.RESOLVED_AT);
    reminder.complete(author, ReminderMother.RESOLVED_AT);
  },
  ownWork: (reminder, { id }, author) => {
    reminder.completeWithWork(
      [createCultivationLogEntryId(id)],
      author,
      ReminderMother.RESOLVED_AT
    );
  }
};

const closeWorked = (
  closing: string,
  reminder: Reminder,
  entry: CultivationLogEntry,
  author: string
): void => {
  const close = CLOSINGS[closing];
  assert.isDefined(close, `Unknown way to close a reminder: ${closing}`);
  close(reminder, entry, author);
};

type WorkedReminder = {
  reminder: Reminder;
  entry: CultivationLogEntry;
};

const DAYS_TO_NEXT_WATERING = 7;

const idGivenTo = (world: AgroWorld, name = ''): string => {
  const id = random.uuid();
  world.namedIds.set(name, id);

  return id;
};

const workedReminderFromRow = async (
  world: AgroWorld,
  owner: string,
  type: 'watering' | 'fertilization',
  row: Record<string, string>
): Promise<WorkedReminder> => {
  const { id: userId } = gardenerNamed(world, owner);
  const { username: author } = gardenerNamed(world, row.by ?? owner);
  const bedId = idOf(world, row.bed ?? '');
  const { locationId } = await storedBed(bedId);
  const day = CalendarDate.parse(row.day ?? '', 'day');
  const at = ReminderMother.RESOLVED_AT;

  const entry = CultivationLogEntryMother.of(
    { type, scope: 'bed' },
    {
      id: idGivenTo(world, row.entry),
      userId,
      bedId,
      ...(locationId ? { locationId: fromMongoId(locationId) } : {}),
      date: day.toString(),
      recordedBy: author,
      recordedAt: at,
      ...whenGiven(row.liters, (liters) => ({
        details: { amountLiters: Number(liters) }
      }))
    }
  );
  const reminder = ReminderMother.pendingForBed({
    id: idGivenTo(world, row.name),
    userId,
    bedId,
    type,
    scheduledDate: day.toString()
  });
  closeWorked(row.closedBy || 'ownWork', reminder, entry, author);
  reminder.syncVersion('written');

  return { reminder, entry };
};

const nextWateringFromRow = (
  world: AgroWorld,
  owner: string,
  { reminder, entry }: WorkedReminder,
  row: Record<string, string>
): Reminder => {
  const at = ReminderMother.RESOLVED_AT;
  const next = reminder.followUp(
    {
      id: createReminderId(idGivenTo(world, row.next)),
      target: reminder.target,
      scheduledDate: entry.date.addDays(DAYS_TO_NEXT_WATERING)
    },
    at
  );
  if (row.nextMovedTo) {
    const { username } = gardenerNamed(world, row.by ?? owner);
    next.reschedule(CalendarDate.parse(row.nextMovedTo, 'day'), username, at);
    next.syncVersion('written');
  }

  return next;
};

const storeWorked = async ({
  reminder,
  entry
}: WorkedReminder): Promise<void> => {
  await rawCollection('cultivation_log_entries').insertOne(
    cultivationLogEntryPersistenceMapper.toMongoDocument(entry)
  );
  await storeReminder(reminder);
};

/**
 * Waterings at version 1, each with its `entry` and its `next` watering a week
 * later. `by` names who did the work. `closedBy` is `entry` when it was written
 * by hand, `entryWithoutLink` when a previous version closed it, and
 * `statusAfterEntry` when a person reopened it and completed it again. A person
 * took the next one to `nextMovedTo`.
 */
Given(
  'the gardener {string} has these waterings completed with their work:',
  async function (this: AgroWorld, owner: string, table: DataTable) {
    for (const row of table.hashes()) {
      const worked = await workedReminderFromRow(this, owner, 'watering', row); // NOSONAR: one row after another
      await storeWorked(worked);
      await storeReminder(nextWateringFromRow(this, owner, worked, row));
    }

    seededReminders.set(this, await storedReminders());
  }
);

/** `entry` names one that the steps of completed work seeded. */
Given(
  'the entry {string} of {string} also completed these reminders:',
  async function (
    this: AgroWorld,
    entry: string,
    owner: string,
    table: DataTable
  ) {
    for (const row of table.hashes()) {
      const reminder = reminderFromRow(this, owner, row);
      reminder.completeBySystem(ReminderMother.RESOLVED_AT, {
        id: idOf(this, entry),
        recordedAt: ReminderMother.RESOLVED_AT
      });
      reminder.syncVersion('written');
      await storeReminder(reminder); // NOSONAR: one row after another
    }

    seededReminders.set(this, await storedReminders());
  }
);

/** As the waterings above, but nothing follows them. */
Given(
  'the gardener {string} has these feedings completed with their work:',
  async function (this: AgroWorld, owner: string, table: DataTable) {
    for (const row of table.hashes()) {
      await storeWorked(
        await workedReminderFromRow(this, owner, 'fertilization', row)
      ); // NOSONAR: one row after another
    }

    seededReminders.set(this, await storedReminders());
  }
);

Then(
  'the stored reminders should be unchanged since they were seeded',
  async function (this: AgroWorld) {
    const seeded = seededReminders.get(this);
    assert.isNotEmpty(seeded, 'No reminder was seeded');

    assert.deepEqual(await storedReminders(), seeded);
  }
);

Then(
  /^the reminders? "(.*)" should be stored as (?:it was|they were) seeded$/,
  async function (this: AgroWorld, names: string) {
    const ids = new Set(
      names.split(',').map((name) => idOf(this, name.trim()))
    );
    const among = (documents: readonly Document[]): Document[] =>
      documents.filter(({ _id }) => ids.has(fromMongoId(_id)));
    const seeded = among(seededReminders.get(this) ?? []);
    assert.lengthOf(seeded, ids.size, 'Not every reminder was seeded');

    assert.deepEqual(among(await storedReminders()), seeded);
  }
);

/** A separated part has a random id, so its bed and its crops find it. */
Then(
  'the only {word} {word} reminder for the crops {string} in the bed {string} is called {string}',
  async function (
    this: AgroWorld,
    status: string,
    type: string,
    crops: string,
    bed: string,
    name: string
  ) {
    const cropIds = cropIdsOf(this, crops);
    const found = await reminders()
      .find({
        bedId: toMongoId(idOf(this, bed)),
        plantInstanceIds: cropIds.map((id) => toMongoId(id)),
        status: asReminderStatus(status),
        type: asReminderType(type)
      })
      .toArray();
    assert.lengthOf(found, 1, `Reminders for ${crops} in ${bed}`);
    const [reminder] = found;

    this.namedIds.set(name, fromMongoId(reminder?._id));
  }
);

Then(
  'the stored reminder {string} should match:',
  async function (this: AgroWorld, id: string, table: DataTable) {
    const placeholders = this.placeholders();
    const reminder = await storedReminder(idBehind(this, id));
    const rows = table.hashes() as MatchRow[];

    for (const row of rows) {
      assertField(
        reminder,
        row.field,
        row.operator,
        interpolateRoute(row.value, placeholders)
      );
    }
  }
);

Then(
  'the reminders {string} should all be stored as {word}',
  async function (this: AgroWorld, names: string, status: string) {
    const ids = names.split(',').map((name) => idOf(this, name.trim()));
    const reminders = await Promise.all(ids.map((id) => storedReminder(id)));

    assert.deepEqual(
      reminders.map((reminder) => reminder.status as string),
      ids.map(() => status)
    );
  }
);

Then(
  'the stored reminder {string} should hold no null',
  async function (this: AgroWorld, id: string) {
    const document = await reminders().findOne({
      _id: toMongoId(idBehind(this, id))
    });
    assert.exists(document, `Reminder ${id} is not stored`);
    assert.isFalse(holdsNull(document), `Reminder ${id} stores a null`);
  }
);

Then(
  'exactly {int} reminder(s) should be stored',
  async function (count: number) {
    assert.strictEqual(await reminders().countDocuments(), count);
  }
);

Then(
  'no reminder should be stored with id {string}',
  async function (this: AgroWorld, id: string) {
    const document = await reminders().findOne({
      _id: toMongoId(idBehind(this, id))
    });
    assert.isNull(document, `Reminder ${id} should not be stored`);
  }
);

Then(
  'the stored reminder {string} should not have the fields {string}',
  async function (this: AgroWorld, id: string, fields: string) {
    const reminder = await storedReminder(idBehind(this, id));

    for (const field of fields.split(',')) {
      assert.notProperty(
        reminder,
        field.trim(),
        `Reminder ${id} should not store ${field.trim()}`
      );
    }
  }
);

Then(
  'a GET {role} request to {string} should list the ids {string}',
  async function (this: AgroWorld, role: Role, route: string, ids: string) {
    const response = await buildRequest({
      method: 'get',
      route: interpolateRoute(route, this.placeholders()),
      token: tokenFor(this, role)
    }).expect(200);
    const body = response.body as { data: { id: string }[] };

    assert.deepEqual(
      body.data.map((item) => item.id),
      ids.split(',').map((id) => id.trim())
    );
  }
);

type CompletionBody = {
  reminder: { id: string };
  entries: { id: string; plantInstanceIds?: string[] }[];
  nextReminders: { id: string }[];
};

const completionOf = async (world: AgroWorld): Promise<CompletionBody> =>
  (await currentResponse(world)).body as CompletionBody;

Then(
  'the completion should have recorded {int} entry/entries and planned {int} next reminder(s)',
  async function (this: AgroWorld, entryCount: number, nextCount: number) {
    const { reminder, entries, nextReminders } = await completionOf(this);
    const entryIds = entries.map(({ id }) => id);
    const followers = await reminders()
      .find({ 'cause.previousReminderId': toMongoId(reminder.id) })
      .toArray();

    assert.lengthOf(entryIds, entryCount);
    assert.lengthOf(nextReminders, nextCount);
    assert.deepEqual(
      (await storedReminder(reminder.id)).recordedEntryIds,
      entryIds
    );
    assert.strictEqual(
      await rawCollection('cultivation_log_entries').countDocuments({
        _id: { $in: entryIds.map((id) => toMongoId(id)) }
      }),
      entryCount
    );
    assert.sameMembers(
      nextReminders.map(({ id }) => id),
      followers.map(({ _id }) => fromMongoId(_id))
    );
  }
);

Then(
  'the only entry of the completion should hold the crops {string} in order',
  async function (this: AgroWorld, crops: string) {
    const [only, ...rest] = (await completionOf(this)).entries;
    assert.exists(only, 'The completion recorded no entry');
    assert.isEmpty(rest);

    assert.deepEqual(only.plantInstanceIds, cropIdsOf(this, crops));
  }
);
