import { defineConfig } from 'vitest/config';

const SUPPORT = './tests/support/vitest';
const DB_TESTS = '**/*.db.test.ts';
const LEAK_GUARD = `${SUPPORT}/leakGuard.ts`;

export default defineConfig({
  resolve: {
    alias: { '@src': new URL('./src', import.meta.url).pathname }
  },

  test: {
    globals: true,
    pool: 'forks',
    maxWorkers: '50%',

    // Some tests assert calls made while their modules load, before any test.
    clearMocks: false,

    // Fails the run when something keeps the main process alive after it.
    globalSetup: [`${SUPPORT}/leakWatchdog.ts`],

    // A file opens a real Mongo connection if and only if it is `*.db.test.ts`.
    projects: [
      {
        extends: true,
        test: {
          name: 'no-db',
          include: ['tests/**/*.test.ts'],
          exclude: [DB_TESTS],
          setupFiles: [LEAK_GUARD, './setupTests.ts', `${SUPPORT}/noDbGuard.ts`]
        }
      },
      {
        extends: true,
        test: {
          name: 'db',
          include: [`tests/${DB_TESTS}`],
          setupFiles: [LEAK_GUARD, './setupTests.ts'],
          globalSetup: [`${SUPPORT}/dbGlobalSetup.ts`]
        }
      }
    ],

    coverage: {
      provider: 'v8',
      reporter: ['lcovonly', 'text-summary'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.ts', 'scripts/**/*.ts'],
      exclude: [
        'src/**/*.d.ts',
        'src/index.ts',
        'src/apps/*/instrumentation.ts',
        'src/apps/consumerWorker/index.ts',
        'src/apps/databaseBackup/runOnce.ts',
        'src/apps/outboxWorker/index.ts',
        'src/apps/recovery/run.ts',
        'src/apps/weatherWorker/index.ts',
        'src/apps/weatherWorker/runOnce.ts',
        'scripts/quietCheck.ts',
        'scripts/uploadGrafanaCloud.ts',
        'src/**/interfaces/**',
        'src/**/types/**',
        'src/**/dto/!(*.dto).ts',
        'src/**/*.interface.ts',
        'src/**/*.interfaces.ts',
        'src/**/*.types.ts'
      ]
    }
  }
});
