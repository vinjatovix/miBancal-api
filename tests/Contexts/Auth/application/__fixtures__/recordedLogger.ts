import type * as LoggerPlugin from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';

const LOGGER_PLUGIN =
  '../../../../../src/Contexts/shared/plugins/logger.plugin.js';

export const recordedLogger = fakeLogger();

export const loggerPluginMock = async (): Promise<typeof LoggerPlugin> => ({
  ...(await vi.importActual<typeof LoggerPlugin>(LOGGER_PLUGIN)),
  buildLogger: () => recordedLogger
});

/** The meta of the info entry with this message. */
export const loggedMeta = (message: string): unknown =>
  recordedLogger.info.mock.calls.find(([logged]) => logged === message)?.[1];
