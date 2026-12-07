import type { Collection } from 'mongodb';

import {
  down,
  up
} from '../../../migrations/scripts/20261207091000-reminders-weather-risk-cause.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../shared/infrastructure/persistence/mongo/dbTestContext.js';

type RawReminder = {
  _id: string;
  cause?: Record<string, unknown>;
  version: number;
  metadata: { updatedAt: Date; updatedBy: string };
};

const STORED_VERSION = 3;
const USER = 'user-1';

const reminderWith = (
  _id: string,
  cause?: Record<string, unknown>
): RawReminder => ({
  _id,
  ...(cause !== undefined ? { cause } : {}),
  version: STORED_VERSION,
  metadata: { updatedAt: new Date('2026-12-01T00:00:00Z'), updatedBy: USER }
});

describe('reminders weather risk cause migration on MongoDB (db)', () => {
  let context: DbTestContext;
  let reminders: Collection<RawReminder>;

  const causeOf = async (id: string): Promise<unknown> =>
    (await reminders.findOne({ _id: id }))?.cause;

  const stampOf = async (
    id: string
  ): Promise<{
    version: number | undefined;
    updatedBy: string | undefined;
  }> => {
    const reminder = await reminders.findOne({ _id: id });
    return {
      version: reminder?.version,
      updatedBy: reminder?.metadata.updatedBy
    };
  };

  beforeAll(async () => {
    context = await createDbTestContext();
    reminders = context.db.collection<RawReminder>('reminders');
  });

  beforeEach(async () => {
    await context.reset();
    await reminders.insertMany([
      reminderWith('old', {
        kind: 'anomalyRisk',
        outlookEntry: 'favourableConditions'
      }),
      reminderWith('window', {
        kind: 'anomalyRisk',
        outlookEntry: 'emergenceWindow'
      }),
      reminderWith('follow-up', {
        kind: 'followUp',
        previousReminderId: 'old'
      }),
      reminderWith('manual')
    ]);
  });

  afterAll(async () => {
    await context.close();
  });

  it('renames the old outlook entry and leaves every other reminder as it is', async () => {
    await up(context.db);

    expect(await causeOf('old')).toStrictEqual({
      kind: 'anomalyRisk',
      outlookEntry: 'weatherRisk'
    });
    expect(await causeOf('window')).toStrictEqual({
      kind: 'anomalyRisk',
      outlookEntry: 'emergenceWindow'
    });
    expect(await causeOf('follow-up')).toStrictEqual({
      kind: 'followUp',
      previousReminderId: 'old'
    });
    expect(await causeOf('manual')).toBeUndefined();
  });

  it('raises the version of the renamed reminders only', async () => {
    await up(context.db);

    expect(await stampOf('old')).toStrictEqual({
      version: STORED_VERSION + 1,
      updatedBy: 'system'
    });
    expect(await stampOf('window')).toStrictEqual({
      version: STORED_VERSION,
      updatedBy: USER
    });
  });

  it('changes nothing when run again', async () => {
    await up(context.db);
    const afterFirstRun = await reminders.find({}).toArray();

    await up(context.db);

    expect(await reminders.find({}).toArray()).toStrictEqual(afterFirstRun);
  });

  it('restores the old value on the way down', async () => {
    await up(context.db);

    await down(context.db);
    await down(context.db);

    expect(await causeOf('old')).toStrictEqual({
      kind: 'anomalyRisk',
      outlookEntry: 'favourableConditions'
    });
  });
});
