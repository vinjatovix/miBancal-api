import type * as http from 'node:http';
import type { MongoClient, Db } from 'mongodb';
import {
  type DependencyHeartbeatGauge,
  trackMongoHeartbeats
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/logger.plugin.js';
import {
  DBClientFactory,
  DBConfigFactory
} from '../../shared/infrastructure/persistence/index.js';
import {
  createAppContainer,
  type AppContainer,
  type CreateAppContainerDeps
} from './container.js';
import { Server } from './server.js';

export interface AgroBackAppConfig {
  host: string;
  port: string;
  sourceRoot: string;
  /** Test doubles for external providers; production passes nothing. */
  overrides?: CreateAppContainerDeps['overrides'];
}

export class AgroBackApp {
  private client?: MongoClient;
  private db?: Db;
  private server?: Server;
  private appContainer?: AppContainer;
  private heartbeatGauge?: DependencyHeartbeatGauge;
  private host?: string;

  constructor(private readonly config: AgroBackAppConfig) {}

  async start(logger: AppLogger): Promise<void> {
    const { host, port, sourceRoot, overrides } = this.config;
    this.client = await DBClientFactory.createClient(
      'agroApi',
      DBConfigFactory.createConfig()
    );
    this.db = this.client.db();
    const container = await createAppContainer({
      db: this.db,
      client: this.client,
      sourceRoot,
      ...(overrides && { overrides })
    });
    this.appContainer = container;
    this.heartbeatGauge = container.resolve('dependencyHeartbeatGauge');
    this.heartbeatGauge.start();
    trackMongoHeartbeats(this.client, this.heartbeatGauge);
    this.server = new Server(host, port, logger, container);

    await this.server.listen();

    const address = this.server.getHTTPServer()?.address();
    const portNumber =
      typeof address === 'object' && address !== null ? address.port : port;
    this.host = `${host}:${portNumber}`;
    logger.info(`Server running at ${this.host}`);
  }

  async stop(logger: AppLogger): Promise<void> {
    this.heartbeatGauge?.stop();

    if (this.server) {
      await this.server.stop();
      logger.info('Server stopped');
    }

    if (this.client) {
      await this.client.close();
      logger.info('Database connection closed');
    }
  }

  get httpServer(): http.Server | undefined {
    return this.server?.getHTTPServer();
  }

  /** The container serving requests, once started. */
  get container(): AppContainer | undefined {
    return this.appContainer;
  }
}
