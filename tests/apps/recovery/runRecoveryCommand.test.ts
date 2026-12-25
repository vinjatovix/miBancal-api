jest.mock('../../../src/shared/infrastructure/config/loadEnvFile.js', () => ({
  loadEnvFile: jest.fn()
}));

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { MongoClient } from 'mongodb';

import type { RecoveryTarget } from '../../../src/apps/recovery/config/recoveryConfig.js';
import { runRecoveryCommand } from '../../../src/apps/recovery/runRecoveryCommand.js';
import { S3CopyStorage } from '../../../src/Contexts/Backups/infrastructure/index.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../src/Contexts/shared/domain/errors/index.js';
import { ageKeyPair } from '../../Contexts/Backups/__fixtures__/ageKeyPair.js';
import { refuseConnections } from '../../shared/infrastructure/persistence/mongo/mongoConnections.js';
import { mongoServerError } from '../../shared/infrastructure/persistence/mongo/mongoDriverErrors.js';
import { fakeServer } from './__fixtures__/fakeServer.js';
import { fakeTerminal } from './__fixtures__/fakeTerminal.js';

const USER_ID = '0b8f7a52-5a55-4a3c-9f0e-1c2d3e4f5a6b';

describe('runRecoveryCommand', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      BACKUP_LOCAL_MONGO_URI: 'mongodb://root:sekret@localhost:27017',
      RECOVERY_MONGO_URI: 'mongodb://owner:sekret@new.example/agro'
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  const buildHarness = ({ isInteractive = true } = {}) => {
    const server = fakeServer(['agro', 'agro_restore']);
    const createClient = jest.fn(
      (_target: RecoveryTarget): MongoClient => server.asClient
    );
    const terminal = fakeTerminal([], isInteractive);

    return {
      server,
      createClient,
      terminal,
      run: (...args: string[]) =>
        runRecoveryCommand(args, { terminal, createClient })
    };
  };

  it('connects, runs the command and closes the connection', async () => {
    const { server, run } = buildHarness();

    await expect(run('delete-restored')).resolves.toBe(0);

    expect([...server.names]).toEqual(['agro']);
    expect(server.client.connect).toHaveBeenCalledTimes(1);
    expect(server.client.close).toHaveBeenCalledTimes(1);
  });

  describe('with the key and the storage of the copies', () => {
    let folder: string;

    beforeEach(async () => {
      folder = mkdtempSync(path.join(tmpdir(), 'recovery-'));
      const keyFile = path.join(folder, 'key.txt');
      writeFileSync(keyFile, (await ageKeyPair()).identity);
      Object.assign(process.env, {
        BACKUP_AGE_IDENTITY_FILE: keyFile,
        BACKUP_S3_ENDPOINT: 'https://storage.example',
        BACKUP_S3_BUCKET: 'copies',
        BACKUP_S3_ACCESS_KEY_ID: 'key-id',
        BACKUP_S3_SECRET_ACCESS_KEY: 'key-secret'
      });
      jest.spyOn(S3CopyStorage.prototype, 'listNames').mockResolvedValue([]);
    });

    afterEach(() => {
      rmSync(folder, { recursive: true, force: true });
    });

    it('refuses to load into a database with data, and deletes nothing', async () => {
      const { server, terminal, run } = buildHarness();

      await expect(run('load')).resolves.toBe(1);

      expect(terminal.text()).toMatch(/already has collections/);
      expect([...server.names]).toEqual(['agro', 'agro_restore']);
    });

    it('restores without a confirmation, and keeps the restored data when there is no copy', async () => {
      const { server, terminal, run } = buildHarness({ isInteractive: false });

      await expect(run('restore')).resolves.toBe(1);

      expect(terminal.text()).toMatch(/no copy to open/);
      expect([...server.names]).toEqual(['agro', 'agro_restore']);
    });
  });

  it.each([
    ['delete-restored', true],
    ['mark-deletions', false]
  ])(
    'connects for %s only to the server of the URI: %s',
    async (command, isDirect) => {
      const clients = refuseConnections();
      const ids = isDirect ? [] : [USER_ID];

      await expect(
        runRecoveryCommand([command, ...ids], { terminal: fakeTerminal() })
      ).resolves.toBe(1);

      expect(clients).toHaveLength(1);
      expect(clients[0]?.options.directConnection).toBe(isDirect);
      expect(clients[0]?.bsonOptions.ignoreUndefined).toBe(true);
    }
  );

  it.each([
    [['unknown'], /commands are/],
    [[], /commands are/],
    [['restore', '--force'], /Usage/],
    [['load', 'one', 'two'], /Usage/],
    [['delete-restored', 'agro'], /Usage/],
    [['mark-deletions'], /at least one/],
    [['cancel-passwords', USER_ID, 'grower'], /grower/],
    [['load'], /BACKUP_S3_ENDPOINT/]
  ])('does not connect with the arguments %j', async (args, reason) => {
    const { createClient, terminal, run } = buildHarness();

    await expect(run(...args)).resolves.toBe(1);

    expect(createClient).not.toHaveBeenCalled();
    expect(terminal.text()).toMatch(reason);
  });

  it.each([['restore'], ['delete-restored']])(
    'does not connect for %s when the target is not local',
    async (command) => {
      process.env.BACKUP_LOCAL_MONGO_URI =
        'mongodb://root:sekret@db.example:27017';
      const { createClient, terminal, run } = buildHarness();

      await expect(run(command)).resolves.toBe(1);

      expect(createClient).not.toHaveBeenCalled();
      expect(terminal.text()).toMatch(/BACKUP_LOCAL_MONGO_URI/);
      expect(terminal.text()).not.toMatch(/sekret|db\.example/);
    }
  );

  it.each([['mark-deletions'], ['cancel-passwords']])(
    'does not connect for %s without a terminal',
    async (command) => {
      const { createClient, terminal, run } = buildHarness({
        isInteractive: false
      });

      await expect(run(command, USER_ID)).resolves.toBe(1);

      expect(createClient).not.toHaveBeenCalled();
      expect(terminal.text()).toMatch(/terminal/);
    }
  );

  it('gives only the class and the code of an error of the database, and closes the connection', async () => {
    const { server, terminal, run } = buildHarness();
    server.client.connect.mockRejectedValue(
      mongoServerError(11000, 'dup key: { email: "grower@example.com" }')
    );

    await expect(run('mark-deletions', USER_ID)).resolves.toBe(1);

    expect(terminal.text()).toContain('MongoServerError 11000');
    expect(terminal.text()).not.toContain('grower@example.com');
    expect(server.client.close).toHaveBeenCalledTimes(1);
  });

  it.each([
    new DomainConflictException('Duplicate {"email":"grower@example.com"}'),
    new InvalidArgumentException('grower@example.com is not valid')
  ])('does not show the stored value that %s quotes', async (failure) => {
    const { server, terminal, run } = buildHarness();
    server.client.connect.mockRejectedValue(failure);

    await expect(run('mark-deletions', USER_ID)).resolves.toBe(1);

    expect(terminal.text()).toContain(failure.constructor.name);
    expect(terminal.text()).not.toContain('grower@example.com');
  });

  it('shows no credential in any other error', async () => {
    const { server, terminal, run } = buildHarness();
    server.client.connect.mockRejectedValue(
      new TypeError('cannot use owner:sekret')
    );

    await expect(run('mark-deletions', USER_ID)).resolves.toBe(1);

    expect(terminal.text()).toContain('cannot use');
    expect(terminal.text()).not.toMatch(/owner|sekret/);
  });
});
