import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const run = promisify(execFile);

const loadInNode = async (module: string): Promise<string> => {
  const url = pathToFileURL(path.resolve(process.cwd(), module)).href;
  const { stdout } = await run(process.execPath, [
    '--import',
    'tsx',
    '--input-type=module',
    '--eval',
    `await import('${url}'); console.log('loaded');`
  ]);

  return stdout.trim();
};

// Vitest accepts a named import of a CommonJS package that Node refuses.
describe('modules of the workers in Node', () => {
  it.each([
    'outboxWorker',
    'consumerWorker',
    'weatherWorker',
    'databaseBackup',
    'recovery'
  ])('loads the container of the %s', async (worker) => {
    await expect(loadInNode(`src/apps/${worker}/container.ts`)).resolves.toBe(
      'loaded'
    );
  });

  it.each(['ConsumerWorkerApp', 'consumerWorkerLauncher'])(
    'loads %s of the consumer worker',
    async (module) => {
      await expect(
        loadInNode(`src/apps/consumerWorker/${module}.ts`)
      ).resolves.toBe('loaded');
    }
  );

  it('ends the consumer worker as failed, and names the invalid variable', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'consumer-'));

    try {
      const failure: unknown = await run(
        process.execPath,
        [
          '--import',
          pathToFileURL(require.resolve('tsx')).href,
          '--import',
          pathToFileURL(
            path.resolve('src/apps/consumerWorker/instrumentation.ts')
          ).href,
          path.resolve('src/apps/consumerWorker/index.ts')
        ],
        {
          cwd: folder,
          env: {
            ...process.env,
            NODE_ENV: 'production',
            CONSUMER_RETRY_DELAYS_MS: '0'
          }
        }
      ).catch((error: unknown) => error);

      const { code, stdout } = failure as { code: number; stdout: string };
      expect(code).toBe(1);
      expect(JSON.parse(stdout)).toMatchObject({
        level: 'error',
        message: 'Error starting the consumer worker',
        error: expect.stringContaining('CONSUMER_RETRY_DELAYS_MS') as string
      });
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  it('starts the backup process with only its own variables, and names the invalid one', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'backup-'));
    const fileUrl = (file: string): string => pathToFileURL(file).href;
    const app = path.resolve('src/apps/databaseBackup');

    try {
      const failure: unknown = await run(
        process.execPath,
        [
          '--import',
          fileUrl(require.resolve('tsx')),
          '--import',
          fileUrl(path.join(app, 'instrumentation.ts')),
          path.join(app, 'runOnce.ts'),
          '--dry-run'
        ],
        {
          cwd: folder,
          env: {
            NODE_ENV: 'production',
            BACKUP_MONGO_URI: 'mongodb://reader:sekret@localhost:1/',
            BACKUP_AGE_RECIPIENT: 'age1pq1test',
            BACKUP_S3_ENDPOINT: 'https://storage.example',
            BACKUP_S3_BUCKET: 'copies',
            BACKUP_S3_ACCESS_KEY_ID: 'key-id',
            BACKUP_S3_SECRET_ACCESS_KEY: 'key-secret'
          }
        }
      ).catch((error: unknown) => error);

      const { code, stdout } = failure as { code: number; stdout: string };
      expect(code).toBe(1);
      expect(JSON.parse(stdout)).toMatchObject({
        level: 'error',
        message: 'Database backup could not start: invalid configuration',
        error: expect.stringContaining('BACKUP_MONGO_URI') as string
      });
      expect(stdout).not.toMatch(/reader|sekret/);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  it('says that the weather run could not start, and names the invalid variable', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'weather-'));

    try {
      const failure: unknown = await run(
        process.execPath,
        [
          '--import',
          pathToFileURL(require.resolve('tsx')).href,
          '--import',
          pathToFileURL(
            path.resolve('src/apps/weatherWorker/instrumentation.ts')
          ).href,
          path.resolve('src/apps/weatherWorker/runOnce.ts')
        ],
        {
          cwd: folder,
          env: {
            ...process.env,
            NODE_ENV: 'production',
            WEATHER_RUN_MAX_DURATION_MS: '0'
          }
        }
      ).catch((error: unknown) => error);

      const { code, stdout } = failure as { code: number; stdout: string };
      expect(code).toBe(1);
      expect(JSON.parse(stdout)).toMatchObject({
        level: 'error',
        message: 'Weather one-shot run could not start: invalid configuration',
        error: expect.stringContaining('WEATHER_RUN_MAX_DURATION_MS') as string
      });
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  it('starts a recovery command with only its own variables, and names the invalid one', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'recovery-'));

    try {
      const failure: unknown = await run(
        process.execPath,
        [
          '--import',
          pathToFileURL(require.resolve('tsx')).href,
          path.resolve('src/apps/recovery/run.ts'),
          'mark-deletions',
          '0b8f7a52-5a55-4a3c-9f0e-1c2d3e4f5a6b'
        ],
        {
          cwd: folder,
          env: {
            NODE_ENV: 'production',
            RECOVERY_MONGO_URI: 'mongodb://owner:sekret@localhost:1/'
          }
        }
      ).catch((error: unknown) => error);

      const { code, stdout } = failure as { code: number; stdout: string };
      expect(code).toBe(1);
      expect(stdout).toMatch(/^FAILED: RECOVERY_MONGO_URI/);
      expect(stdout).not.toMatch(/owner|sekret/);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});
