import winston from 'winston';

import {
  buildMongoTransport,
  LOG_RETENTION_SECONDS
} from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../shared/infrastructure/persistence/mongo/dbTestContext.js';

const LOGS_COLLECTION = 'logs';
const RETENTION_INDEX = 'timestamp_1';

type LogEntry = { service: string; message: string };

const aLogEntry = (overrides: Partial<LogEntry> = {}): LogEntry => ({
  service: 'mongo-log-transport',
  message: 'stored through the project driver',
  ...overrides
});

const writeThroughMongoTransport = async (
  context: DbTestContext,
  entry: LogEntry
): Promise<void> => {
  const transport = buildMongoTransport(context.client);
  const logger = winston.createLogger({ transports: [transport] });
  const logged = new Promise<void>((resolve, reject) => {
    transport.once('logged', () => resolve());
    transport.once('error', reject);
  });

  logger.info(entry);

  try {
    await logged;
  } finally {
    logger.remove(transport);
  }
};

describe('MongoDB log transport', () => {
  let context: DbTestContext;

  beforeAll(async () => {
    context = await createDbTestContext();
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  it('should store each entry with its level, message and service', async () => {
    const entry = aLogEntry();

    await writeThroughMongoTransport(context, entry);

    const stored = await context.db
      .collection(LOGS_COLLECTION)
      .findOne({ message: entry.message });
    expect(stored).toEqual(
      expect.objectContaining({
        level: 'info',
        message: entry.message,
        timestamp: expect.any(Date) as unknown,
        metadata: expect.objectContaining({ service: entry.service }) as unknown
      })
    );
  });

  it('should expire entries once the log retention period is over', async () => {
    await writeThroughMongoTransport(context, aLogEntry());

    const indexes = await context.db.collection(LOGS_COLLECTION).indexes();
    expect(indexes).toContainEqual(
      expect.objectContaining({
        name: RETENTION_INDEX,
        expireAfterSeconds: LOG_RETENTION_SECONDS
      })
    );
  });

  it('should leave the shared connection open once the transport is removed', async () => {
    const closeConnection = jest.spyOn(context.client, 'close');

    await writeThroughMongoTransport(context, aLogEntry());

    expect(closeConnection).not.toHaveBeenCalled();
  });
});
