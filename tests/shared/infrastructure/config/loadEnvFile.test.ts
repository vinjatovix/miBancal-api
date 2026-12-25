import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadEnvFile } from '../../../../src/shared/infrastructure/config/loadEnvFile.js';

describe('loadEnvFile', () => {
  const originalEnv = process.env;
  const originalDirectory = process.cwd();
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'env-file-'));
    process.chdir(directory);
    process.env = { NODE_ENV: 'development' };
  });

  afterEach(async () => {
    process.env = originalEnv;
    process.chdir(originalDirectory);
    await rm(directory, { recursive: true, force: true });
  });

  const writeEnvFile = (content: string, name = '.env'): Promise<void> =>
    writeFile(join(directory, name), content);

  it.each(['BACKUP_MONGO_URI', 'RECOVERY_MONGO_URI'])(
    'keeps the value of the shell for %s, also after a second load',
    async (name) => {
      await writeEnvFile(`${name}=from-file`);
      process.env[name] = 'from-shell';

      loadEnvFile();
      loadEnvFile();

      expect(process.env[name]).toBe('from-shell');
    }
  );

  it('takes a backup variable from the file when the shell does not set it', async () => {
    await writeEnvFile('BACKUP_S3_BUCKET=from-file');

    loadEnvFile();

    expect(process.env.BACKUP_S3_BUCKET).toBe('from-file');
  });

  it.each(['MONGO_URL', 'JWT_SECRET', 'MY_BACKUP_NAME'])(
    'replaces the value of the shell for %s',
    async (name) => {
      await writeEnvFile(`${name}=from-file`);
      process.env[name] = 'from-shell';

      loadEnvFile();

      expect(process.env[name]).toBe('from-file');
    }
  );

  it('keeps a variable that is not in the file', async () => {
    await writeEnvFile('MONGO_URL=from-file');
    process.env.MONGO_DB = 'from-shell';

    loadEnvFile();

    expect(process.env.MONGO_DB).toBe('from-shell');
  });

  it('reads the file of the tests in a test run', async () => {
    await writeEnvFile('MONGO_URL=development');
    await writeEnvFile('MONGO_URL=test', '.env.test');
    process.env.NODE_ENV = 'test';

    loadEnvFile();

    expect(process.env.MONGO_URL).toBe('test');
  });

  it('does not fail without a file', () => {
    expect(() => loadEnvFile()).not.toThrow();
    expect(process.env).toEqual({ NODE_ENV: 'development' });
  });
});
