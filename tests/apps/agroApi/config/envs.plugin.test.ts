const ENVS_MODULE =
  '../../../../src/apps/agroApi/config/plugins/envs.plugin.js';

/** Loads the settings from `process.env` alone (no `.env.test` file read). */
const loadEnvs = async (): Promise<unknown> => {
  vi.resetModules();
  vi.doMock('dotenv', () => ({ default: { config: vi.fn() } }));
  const module = (await import(ENVS_MODULE)) as { getEnvs: () => unknown };
  return module.getEnvs();
};

describe('envs plugin', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock('dotenv');
    vi.resetModules();
  });

  it('should load with a Google client id', async () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', 'web-client.apps.googleusercontent.com');

    await expect(loadEnvs()).resolves.toMatchObject({
      GOOGLE_CLIENT_ID: 'web-client.apps.googleusercontent.com'
    });
  });

  it.each([
    ['empty', ''],
    ['absent', undefined]
  ])(
    'should refuse to load with the Google client id %s',
    async (_case, value) => {
      if (value === undefined) {
        vi.stubEnv('GOOGLE_CLIENT_ID', undefined);
      } else {
        vi.stubEnv('GOOGLE_CLIENT_ID', value);
      }

      await expect(loadEnvs()).rejects.toThrow(/GOOGLE_CLIENT_ID/);
    }
  );

  it('should load with the GitHub settings', async () => {
    vi.stubEnv('GITHUB_CLIENT_ID', 'the-client-id');
    vi.stubEnv('GITHUB_CLIENT_SECRET', 'the-client-secret');

    await expect(loadEnvs()).resolves.toMatchObject({
      GITHUB_CLIENT_ID: 'the-client-id',
      GITHUB_CLIENT_SECRET: 'the-client-secret'
    });
  });

  it('should load with the current terms version', async () => {
    vi.stubEnv('TERMS_VERSION', '2026-12-01');

    await expect(loadEnvs()).resolves.toMatchObject({
      TERMS_VERSION: '2026-12-01'
    });
  });

  it.each([
    ['GITHUB_CLIENT_ID', 'empty', ''],
    ['GITHUB_CLIENT_ID', 'absent', undefined],
    ['GITHUB_CLIENT_SECRET', 'empty', ''],
    ['GITHUB_CLIENT_SECRET', 'absent', undefined],
    ['GITHUB_REDIRECT_URI', 'empty', ''],
    ['GITHUB_REDIRECT_URI', 'absent', undefined],
    ['TERMS_VERSION', 'empty', ''],
    ['TERMS_VERSION', 'absent', undefined]
  ])(
    'should refuse to load with %s %s, naming the setting',
    async (key, _case, value) => {
      vi.stubEnv(key, value);

      await expect(loadEnvs()).rejects.toThrow(new RegExp(key));
    }
  );

  it.each([
    ['90m', 90 * 60 * 1000],
    [undefined, 2 * 60 * 60 * 1000]
  ])(
    'should give the session lifetime %s in milliseconds',
    async (duration, expected) => {
      vi.stubEnv('JWT_DEFAULT_DURATION', duration);

      await expect(loadEnvs()).resolves.toMatchObject({
        SESSION_LIFETIME_MS: expected
      });
    }
  );

  it('should refuse a session lifetime the workers could read differently', async () => {
    vi.stubEnv('JWT_DEFAULT_DURATION', '2 hours');

    await expect(loadEnvs()).rejects.toThrow(/JWT_DEFAULT_DURATION/);
  });

  describe('caching and resetEnvsCache', () => {
    it('should return the same cached instance on consecutive calls', async () => {
      const { getEnvs } = (await import(ENVS_MODULE)) as {
        getEnvs: () => unknown;
      };

      const firstCall = getEnvs();
      const secondCall = getEnvs();

      expect(secondCall).toBe(firstCall);
    });

    it('should return a new instance after cache reset', async () => {
      const { getEnvs, resetEnvsCache } = (await import(ENVS_MODULE)) as {
        getEnvs: () => unknown;
        resetEnvsCache: () => void;
      };

      const initial = getEnvs();
      resetEnvsCache();
      const reloaded = getEnvs();

      expect(reloaded).not.toBe(initial);
      expect(reloaded).toEqual(initial);
    });
  });
});
