import type * as Telemetry from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import { buildFakeTelemetrySdk } from './__fixtures__/fakeTelemetrySdk.js';
import { buildExportingTelemetryEnv } from './__fixtures__/telemetryEnvFixtures.js';

const TELEMETRY_MODULE =
  '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
const LOAD_ENV_MODULE =
  '../../../../../src/shared/infrastructure/config/loadEnvFile.js';

const loadTelemetry = (): typeof Telemetry => {
  let loaded: typeof Telemetry | undefined;
  jest.isolateModules(() => {
    jest.doMock(LOAD_ENV_MODULE, () => ({ loadEnvFile: jest.fn() }));
    loaded = jest.requireActual<typeof Telemetry>(TELEMETRY_MODULE);
  });
  if (loaded === undefined) throw new TypeError('Telemetry did not load');
  return loaded;
};

type FakeStartedTelemetry = {
  telemetry: Telemetry.StartedTelemetry;
  shutdown: jest.Mock<Promise<void>, []>;
};

const buildStartedTelemetry = (
  flush: () => Promise<void>
): FakeStartedTelemetry => {
  const shutdown = jest.fn<Promise<void>, []>(flush);
  return { telemetry: { shutdown }, shutdown };
};

const trackSettlement = (promise: Promise<void>): (() => boolean) => {
  let settled = false;
  void promise.then(() => {
    settled = true;
  });
  return () => settled;
};

describe('stopTelemetry', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    process.env = originalEnv;
  });

  it('should resolve at once when no telemetry was started', async () => {
    const { stopTelemetry } = loadTelemetry();

    await expect(stopTelemetry()).resolves.toBeUndefined();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should resolve once the flush ends and leave no timer behind', async () => {
    const { stopTelemetry } = loadTelemetry();
    const { telemetry, shutdown } = buildStartedTelemetry(() =>
      Promise.resolve()
    );

    await stopTelemetry(telemetry);

    expect(shutdown).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should give up on a flush that never ends after five seconds', async () => {
    const { stopTelemetry } = loadTelemetry();
    const { telemetry } = buildStartedTelemetry(
      () => new Promise<void>(() => undefined)
    );

    const isSettled = trackSettlement(stopTelemetry(telemetry));

    await jest.advanceTimersByTimeAsync(4999);
    expect(isSettled()).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(isSettled()).toBe(true);
  });

  it('should resolve without throwing when the flush fails', async () => {
    const { stopTelemetry } = loadTelemetry();
    const { telemetry } = buildStartedTelemetry(() =>
      Promise.reject(new TypeError('Exporter already shut down'))
    );

    await expect(stopTelemetry(telemetry)).resolves.toBeUndefined();
  });

  it('should flush the started telemetry only once when stopped twice', async () => {
    process.env = buildExportingTelemetryEnv();
    const { startTelemetry, stopTelemetry } = loadTelemetry();
    const fake = buildFakeTelemetrySdk();
    await startTelemetry({ serviceName: 'consumer-worker' }, fake.loadSdk);

    await stopTelemetry();
    await stopTelemetry();

    expect(fake.shutdown).toHaveBeenCalledTimes(1);
  });
});
