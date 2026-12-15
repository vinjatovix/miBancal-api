import type { AddressInfo } from 'node:net';

import type { ServerHeartbeatSucceededEvent } from 'mongodb';

import { AgroBackApp } from '../../../src/apps/agroApi/AgroBackApp.js';
import type { AppContainer } from '../../../src/apps/agroApi/container.js';
import type { DependencyHeartbeatGauge } from '../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  DBClientFactory,
  DBConfigFactory
} from '../../../src/shared/infrastructure/persistence/index.js';
import { SOURCE_ROOT } from '../../shared/sourceRoot.js';

const listenMock = jest.fn<Promise<void>, []>();
const stopMock = jest.fn<Promise<void>, []>();
const getHTTPServerMock = jest.fn();
const serverConstructorMock = jest.fn();

jest.mock('../../../src/apps/agroApi/server.js', () => ({
  Server: jest
    .fn()
    .mockImplementation(
      (
        host: string,
        port: string,
        logger: AppLogger,
        container: AppContainer
      ) => {
        serverConstructorMock(host, port, logger, container);

        return {
          listen: listenMock,
          stop: stopMock,
          getHTTPServer: getHTTPServerMock
        };
      }
    )
}));

describe('AgroBackApp', () => {
  let logger: AppLogger;

  beforeEach(() => {
    jest.clearAllMocks();

    listenMock.mockResolvedValue();
    stopMock.mockResolvedValue();
    getHTTPServerMock.mockReturnValue(undefined);

    logger = {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn()
    };
  });

  it('should start server with provided host and port', async () => {
    const app = new AgroBackApp({
      host: 'http://localhost',
      port: '0',
      sourceRoot: SOURCE_ROOT
    });

    getHTTPServerMock.mockReturnValue({
      address: () => ({ port: 3456 }) satisfies Partial<AddressInfo>
    });

    await app.start(logger);

    expect(serverConstructorMock).toHaveBeenCalledWith(
      'http://localhost',
      '0',
      logger,
      expect.any(Object)
    );
    expect(listenMock).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(
      'Server running at http://localhost:3456'
    );
  });

  it('should use the injected config values', async () => {
    const app = new AgroBackApp({
      host: 'http://agro.test',
      port: '8080',
      sourceRoot: SOURCE_ROOT
    });

    getHTTPServerMock.mockReturnValue({
      address: () => ({ port: 9001 }) satisfies Partial<AddressInfo>
    });

    await app.start(logger);

    expect(serverConstructorMock).toHaveBeenCalledWith(
      'http://agro.test',
      '8080',
      logger,
      expect.any(Object)
    );
    expect(logger.info).toHaveBeenCalledWith(
      'Server running at http://agro.test:9001'
    );
  });

  it('should fall back to configured port when address is not an object', async () => {
    const app = new AgroBackApp({
      host: 'http://localhost',
      port: '8080',
      sourceRoot: SOURCE_ROOT
    });

    getHTTPServerMock.mockReturnValue({
      address: () => 'pipe-address'
    });

    await app.start(logger);

    expect(logger.info).toHaveBeenCalledWith(
      'Server running at http://localhost:8080'
    );
  });

  it('should stop server and log when server exists', async () => {
    const app = new AgroBackApp({
      host: 'http://localhost',
      port: '0',
      sourceRoot: SOURCE_ROOT
    });

    getHTTPServerMock.mockReturnValue({
      address: () => ({ port: 3456 }) satisfies Partial<AddressInfo>
    });

    await app.start(logger);
    await app.stop(logger);

    expect(stopMock).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('Server stopped');
  });

  it('should do nothing on stop when server was not started', async () => {
    const app = new AgroBackApp({
      host: 'http://localhost',
      port: '0',
      sourceRoot: SOURCE_ROOT
    });

    await app.stop(logger);

    expect(stopMock).not.toHaveBeenCalled();
    expect(logger.info).not.toHaveBeenCalledWith('Server stopped');
  });

  it('should expose the current http server through getter', async () => {
    const httpServer = {
      address: jest.fn()
    };

    const app = new AgroBackApp({
      host: 'http://localhost',
      port: '0',
      sourceRoot: SOURCE_ROOT
    });
    getHTTPServerMock.mockReturnValue(httpServer);

    await app.start(logger);

    expect(app.httpServer).toBe(httpServer);
  });

  describe('MongoDB heartbeats', () => {
    const startedGauge = async (
      app: AgroBackApp
    ): Promise<DependencyHeartbeatGauge> => {
      await app.start(logger);
      const gauge = app.container?.resolve('dependencyHeartbeatGauge');
      if (gauge === undefined) throw new TypeError('The app did not start');
      return gauge;
    };

    it('should record a MongoDB heartbeat on each successful server heartbeat', async () => {
      const app = new AgroBackApp({
        host: 'http://localhost',
        port: '0',
        sourceRoot: SOURCE_ROOT
      });
      const heartbeat = jest.spyOn(await startedGauge(app), 'heartbeat');
      const client = await DBClientFactory.createClient(
        'agroApi',
        DBConfigFactory.createConfig()
      );

      client.emit(
        'serverHeartbeatSucceeded',
        {} as ServerHeartbeatSucceededEvent
      );

      expect(heartbeat).toHaveBeenCalledWith('mongodb');
    });

    it('should stop measuring the heartbeats when it stops', async () => {
      const app = new AgroBackApp({
        host: 'http://localhost',
        port: '0',
        sourceRoot: SOURCE_ROOT
      });
      const stop = jest.spyOn(await startedGauge(app), 'stop');

      await app.stop(logger);

      expect(stop).toHaveBeenCalledTimes(1);
    });
  });
});
