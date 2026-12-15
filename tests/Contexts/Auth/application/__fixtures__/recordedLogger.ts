import type * as LoggerPlugin from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';

const LOGGER_PLUGIN =
  '../../../../../src/Contexts/shared/plugins/logger.plugin.js';

export const recordedLogger = fakeLogger();

export const loggerPluginMock = (): typeof LoggerPlugin => ({
  ...jest.requireActual<typeof LoggerPlugin>(LOGGER_PLUGIN),
  buildLogger: () => recordedLogger
});

/** The meta of the info entry with this message. */
export const loggedMeta = (message: string): unknown =>
  recordedLogger.info.mock.calls.find(([logged]) => logged === message)?.[1];
