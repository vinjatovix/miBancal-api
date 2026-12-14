import { once } from 'node:events';
import { Writable } from 'node:stream';

import winston from 'winston';

import { buildLogger } from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { REDACTED } from '../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { seeded } from './masking/__fixtures__/seededValues.js';

describe('root logger', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should mask what the application loggers write', async () => {
    const created = jest.spyOn(winston, 'createLogger');
    const logger = buildLogger('maskingWiring');
    logger.debug('Creates the root logger');
    const root = created.mock.results[0]?.value as winston.Logger;
    const lines: string[] = [];
    const transport = new winston.transports.Stream({
      stream: new Writable({
        write(chunk: Buffer, _encoding, done) {
          lines.push(chunk.toString());
          done();
        }
      })
    });
    root.add(transport);
    const logged = once(transport, 'logged');

    logger.info('Seeded', { password: seeded.secret, detail: seeded.email });

    await logged;
    root.remove(transport);
    expect(JSON.parse(lines[0] ?? '{}')).toMatchObject({
      message: 'Seeded',
      password: REDACTED,
      detail: REDACTED
    });
  });
});
