import os from 'node:os';
import { UUID } from 'bson';
import { MongoClient } from 'mongodb';

// Not the plugins barrel: it loads every adapter and the API's configuration.
import { buildLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { createError } from '../../../errors/index.js';
import type { MongoConfig } from './interfaces/index.js';

const logger = buildLogger('MongoClientFactory');

export class MongoClientFactory {
  private static clients: Record<string, MongoClient> = {};

  private static readonly MAX_RETRIES = 3;
  private static readonly RETRY_INTERVAL_MS = 5000;

  static async createClient(
    contextName: string,
    config: MongoConfig
  ): Promise<MongoClient> {
    let client = MongoClientFactory.getClient(contextName);

    if (!client) {
      client = await MongoClientFactory.createAndConnectClient(config);

      MongoClientFactory.registerClient(client, contextName);
    }

    return client;
  }

  private static getClient(contextName: string): MongoClient | null {
    return MongoClientFactory.clients[contextName] ?? null;
  }

  private static async createAndConnectClient(
    config: MongoConfig,
    attempt = 1
  ): Promise<MongoClient> {
    if (!config.connectionString) {
      throw createError.internal(
        'MongoClientFactory: connectionString is missing in config'
      );
    }

    const isTesting =
      process.env.NODE_ENV === 'test' ||
      process.env.JEST_WORKER_ID !== undefined;

    if (isTesting && config.connectionString.includes('mongodb.net')) {
      throw createError.internal(
        'MongoClientFactory: Connecting to Mongo Atlas (mongodb.net) in a test environment is strictly forbidden to prevent accidental data loss.'
      );
    }

    try {
      const client = new MongoClient(config.connectionString, {
        ignoreUndefined: true,
        pkFactory: {
          createPk: () => new UUID().toBinary()
        },
        // The driver otherwise loads `os` with a dynamic import(), which
        // fails inside Jest and breaks the handshake (upstream NODE-7832).
        runtimeAdapters: { os }
      });

      await client.connect();
      logger.info('MongoDB client connected');

      return client;
    } catch (error) {
      if (attempt < MongoClientFactory.MAX_RETRIES) {
        logger.warn('MongoDB connection failed, retrying', error, {
          attempt,
          maxAttempts: MongoClientFactory.MAX_RETRIES,
          retryInMs: MongoClientFactory.RETRY_INTERVAL_MS
        });
        await new Promise((resolve) =>
          setTimeout(resolve, MongoClientFactory.RETRY_INTERVAL_MS)
        );
        return MongoClientFactory.createAndConnectClient(config, attempt + 1);
      }

      // The Loki alert rule for start-time failures matches this text.
      logger.error('MongoDB connection failed after all attempts', error, {
        maxAttempts: MongoClientFactory.MAX_RETRIES
      });
      throw error;
    }
  }

  private static registerClient(
    client: MongoClient,
    contextName: string
  ): void {
    MongoClientFactory.clients[contextName] = client;
  }

  static async closeClient(contextName: string): Promise<void> {
    const client = MongoClientFactory.getClient(contextName);
    if (client) {
      await client.close();
    }
  }
}
