import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';

import { config, database, up as migrationUp } from 'migrate-mongo';

import migrations, { buildMigrationsConfig } from '../../migrations/index.js';

vi.mock('node:fs', async () => {
  const actual = await vi.importActual<typeof import('node:fs')>('node:fs');

  return { ...actual, readFileSync: vi.fn(actual.readFileSync) };
});

vi.mock('migrate-mongo', () => ({
  config: { set: vi.fn() },
  database: { connect: vi.fn() },
  up: vi.fn()
}));

vi.mock('../../src/Contexts/shared/plugins/logger.plugin.js', () => ({
  buildLogger: () => ({ info: vi.fn(), error: vi.fn() })
}));

// eslint-disable-next-line sonarjs/super-linear-regex -- matches semantic-version segments in a bounded, first-party directory name; input is trusted and short
const VERSION_PATTERN = /\d+\.\d+\.\d+/;

describe('migrations runner', () => {
  describe('buildMigrationsConfig', () => {
    it('should read every migration from one folder and take the lock', () => {
      const result = buildMigrationsConfig('mongodb://example:27017/db');

      expect(result).toStrictEqual({
        mongodb: { url: 'mongodb://example:27017/db' },
        migrationsDir: 'migrations/scripts',
        changelogCollectionName: 'changelog',
        lockCollectionName: 'changelog_lock',
        lockTtl: 300
      });
    });

    it('should not depend on the application version', () => {
      const { migrationsDir } = buildMigrationsConfig('mongodb://example');

      expect(migrationsDir).not.toMatch(VERSION_PATTERN);
      expect(vi.mocked(readFileSync)).not.toHaveBeenCalledWith(
        expect.stringContaining('package.json'),
        expect.anything()
      );
    });

    it('should be the config handed to migrate-mongo on import', () => {
      expect(vi.mocked(config.set)).toHaveBeenCalledWith(
        expect.objectContaining({
          migrationsDir: 'migrations/scripts',
          lockCollectionName: 'changelog_lock'
        })
      );
    });
  });

  describe('up', () => {
    const close = vi.fn();
    let client: EventEmitter;

    beforeEach(() => {
      close.mockReset();
      close.mockResolvedValue(undefined);
      client = Object.assign(new EventEmitter(), { close });
      vi.mocked(database.connect).mockResolvedValue({
        db: {},
        client
      } as unknown as Awaited<ReturnType<typeof database.connect>>);
    });

    it('should close the client only once no connection is in use', async () => {
      vi.mocked(migrationUp).mockImplementationOnce(() => {
        client.emit('connectionCheckOutStarted');
        return Promise.resolve(['a.js']);
      });

      const result = migrations.up();
      await new Promise((resolve) => setImmediate(resolve));

      expect(close).not.toHaveBeenCalled();

      client.emit('connectionCheckedIn');
      await result;

      expect(close).toHaveBeenCalledTimes(1);
    });

    it('should close the client and rethrow when a lock is in place', async () => {
      vi.mocked(migrationUp).mockRejectedValueOnce(
        new Error('Could not migrate up, a lock is in place.')
      );

      const result = migrations.up();

      await expect(result).rejects.toThrow(/lock/);
      expect(close).toHaveBeenCalledTimes(1);
    });

    it('should close the client after applying the pending migrations', async () => {
      vi.mocked(migrationUp).mockResolvedValueOnce(['a.js']);

      await migrations.up();

      expect(close).toHaveBeenCalledTimes(1);
    });

    it('should not abort start-up when closing the client fails', async () => {
      vi.mocked(migrationUp).mockResolvedValueOnce(['a.js']);
      close.mockRejectedValueOnce(new Error('close failed'));

      const result = migrations.up();

      await expect(result).resolves.toBeUndefined();
    });

    it('should rethrow the migration error when closing the client also fails', async () => {
      vi.mocked(migrationUp).mockRejectedValueOnce(
        new Error('Could not migrate up, a lock is in place.')
      );
      close.mockRejectedValueOnce(new Error('close failed'));

      const result = migrations.up();

      await expect(result).rejects.toThrow(/lock/);
    });
  });
});
