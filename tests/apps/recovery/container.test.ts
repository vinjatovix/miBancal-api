import type { RecoveryConfig } from '../../../src/apps/recovery/config/recoveryConfig.js';
import { createRecoveryContainer } from '../../../src/apps/recovery/container.js';
import { CancelAccountPasswords } from '../../../src/Contexts/Auth/application/services/CancelAccountPasswords.js';
import { MarkAccountsForDeletion } from '../../../src/Contexts/Auth/application/services/MarkAccountsForDeletion.js';
import { LoadDatabaseCopy } from '../../../src/Contexts/Backups/application/services/LoadDatabaseCopy.js';
import { ageKeyPair } from '../../Contexts/Backups/__fixtures__/ageKeyPair.js';
import { fakeServer } from './__fixtures__/fakeServer.js';
import { fakeTerminal } from './__fixtures__/fakeTerminal.js';

const TARGET: RecoveryConfig['target'] = {
  mongoUri: 'mongodb://localhost:27017/agro',
  host: 'localhost:27017',
  database: 'agro_restore_old1',
  isLocal: true
};

const build = (config: Partial<RecoveryConfig> = {}) =>
  createRecoveryContainer({
    client: fakeServer(['agro']).asClient,
    config: { target: TARGET, ...config },
    terminal: fakeTerminal()
  });

describe('createRecoveryContainer', () => {
  it('works on the database of the target and not on the one of the URI', () => {
    expect(build().resolve('db').databaseName).toBe('agro_restore_old1');
  });

  it('builds the service that loads a copy', async () => {
    const { identity } = await ageKeyPair();
    const container = build({
      copySource: {
        identityFile: identity,
        storage: {
          endpoint: 'https://storage.example',
          bucket: 'copies',
          accessKeyId: 'key-id',
          secretAccessKey: 'key-secret'
        }
      }
    });

    expect(container.resolve('loadDatabaseCopy')).toBeInstanceOf(
      LoadDatabaseCopy
    );
    await container.dispose();
  });

  it('builds the services of the accounts without the variables of the copies', () => {
    const container = build();

    expect(container.resolve('markAccountsForDeletion')).toBeInstanceOf(
      MarkAccountsForDeletion
    );
    expect(container.resolve('cancelAccountPasswords')).toBeInstanceOf(
      CancelAccountPasswords
    );
    expect(() => container.resolve('loadDatabaseCopy')).toThrow(
      /does not read the copies/
    );
  });
});
