import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';
import { Binary } from 'mongodb';

import { createBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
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
import { reminderPersistenceMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { PlantInstanceMother } from '../../../../Contexts/Agro/PlantInstances/domain/mothers/PlantInstanceMother.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../../../Contexts/Agro/Reminders/domain/mothers/ReminderMother.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { BedSeeder } from '../shared/seeders/index.js';
import {
  assertField,
  interpolateRoute,
  type MatchRow,
  rawCollection,
  storedBed,
  suite,
  tokenFor,
  type AgroWorld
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
  if (value instanceof Date) return value.toISOString();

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
        plantInstanceId: this.cropId,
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

Then(
  'the stored reminder {string} should match:',
  async function (this: AgroWorld, id: string, table: DataTable) {
    const placeholders = this.placeholders();
    const reminder = await storedReminder(id);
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
  'the stored reminder {string} should hold no null',
  async function (id: string) {
    const document = await reminders().findOne({ _id: toMongoId(id) });
    assert.exists(document, `Reminder ${id} is not stored`);
    assert.isFalse(holdsNull(document), `Reminder ${id} stores a null`);
  }
);

Then(
  'no reminder should be stored with id {string}',
  async function (id: string) {
    const document = await reminders().findOne({ _id: toMongoId(id) });
    assert.isNull(document, `Reminder ${id} should not be stored`);
  }
);
