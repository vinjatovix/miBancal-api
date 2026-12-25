import type { MongoClient } from 'mongodb';

import { createDatabaseBackupContainer } from '../../../src/apps/databaseBackup/container.js';
import { MakeDatabaseCopy } from '../../../src/Contexts/Backups/application/index.js';
import { ageKeyPair } from '../../Contexts/Backups/__fixtures__/ageKeyPair.js';
import { fakeLogger } from '../../Contexts/shared/infrastructure/mailer/fakeLogger.js';
import { fakeMongoClient } from '../../shared/infrastructure/persistence/mongo/fakeMongoHandles.js';
import { databaseBackupConfig } from './__fixtures__/databaseBackupConfig.js';

describe('createDatabaseBackupContainer', () => {
  const build = async (client: MongoClient = fakeMongoClient()) => {
    const { recipient } = await ageKeyPair();

    return createDatabaseBackupContainer({
      client,
      logger: fakeLogger(),
      databaseBackupConfig: databaseBackupConfig({ ageRecipient: recipient })
    });
  };

  it('builds the service that makes the copy', async () => {
    const container = await build();

    expect(container.resolve('makeDatabaseCopy')).toBeInstanceOf(
      MakeDatabaseCopy
    );
    await container.dispose();
  });

  it('holds nothing that opens or loads a copy', async () => {
    const container = await build();

    expect(
      Object.keys(container.registrations).toSorted((a, b) =>
        a.localeCompare(b)
      )
    ).toEqual([
      'appVersion',
      'copyEncrypter',
      'copyPackage',
      'copyStorage',
      'databaseBackupConfig',
      'db',
      'DBClient',
      'logger',
      'makeDatabaseCopy',
      'now',
      'randomPart',
      'safeError',
      'snapshotReader'
    ]);
  });

  it('takes the credentials out of the errors that it logs', async () => {
    const container = await build();

    const { message } = container.resolve('safeError')(
      new TypeError('test-key-id, test-key-secret and p@ss-word are refused')
    );

    expect(message).toContain('are refused');
    expect(message).not.toMatch(/test-key|p@ss-word/);
  });

  it('gives the version of the application and another random part each time', async () => {
    const container = await build();
    const randomPart = container.resolve('randomPart');

    expect(container.resolve('appVersion')).toMatch(/^\d+\.\d+\.\d+/);
    expect(randomPart()).toMatch(/^[\da-f]{8}$/);
    expect(randomPart()).not.toBe(randomPart());
  });
});
