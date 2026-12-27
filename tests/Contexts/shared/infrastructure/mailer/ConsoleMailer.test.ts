import {
  ConsoleMailer,
  EMAIL_SENT,
  PLACEHOLDER_SENDER_ADDRESS
} from '../../../../../src/Contexts/shared/infrastructure/mailer/index.js';
import { LOCAL_CONSOLE_TEXT } from '../../../../../src/Contexts/shared/plugins/telemetryFields.js';
import { EmailMessageMother } from '../../application/mailer/EmailMessageMother.js';
import { EmailMother } from '../../domain/mothers/EmailMother.js';
import { random } from '../../fixtures/index.js';
import { fakeLogger, firstMessage } from './fakeLogger.js';

const buildMailer = (address = EmailMother.random().value, name?: string) => {
  const logger = fakeLogger();
  const mailer = new ConsoleMailer({
    logger,
    sender: name === undefined ? { address } : { address, name }
  });

  return { mailer, logger };
};

const firstMeta = (
  logger: ReturnType<typeof fakeLogger>
): Record<string | symbol, unknown> =>
  (logger.info.mock.calls[0]?.[1] ?? {}) as Record<string | symbol, unknown>;

const consoleText = (logger: ReturnType<typeof fakeLogger>): string =>
  String(firstMeta(logger)[LOCAL_CONSOLE_TEXT]);

describe('ConsoleMailer', () => {
  it('resolves with consecutive simulated ids', async () => {
    const { mailer } = buildMailer();

    const first = await mailer.send(EmailMessageMother.create());
    const second = await mailer.send(EmailMessageMother.create());

    expect(first).toEqual({ messageId: 'simulated-1' });
    expect(second).toEqual({ messageId: 'simulated-2' });
  });

  it('keeps sender, recipient, subject and body for the console only', async () => {
    const sender = EmailMother.random().value;
    const name = random.word({ min: 3, max: 10 });
    const { mailer, logger } = buildMailer(sender, name);
    const message = EmailMessageMother.create();

    await mailer.send(message);

    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(firstMessage(logger.info)).toBe('[SIMULATED EMAIL]');
    expect(Object.entries(firstMeta(logger))).toEqual([
      ['recipientDomain', message.recipientDomain()]
    ]);
    const line = consoleText(logger);
    expect(line).toContain(`"${name}" <${sender}>`);
    expect(line).toContain(message.to.value);
    expect(line).toContain(message.subject);
    expect(line).toContain(message.text);
    expect(line).not.toContain('html:');
  });

  it('does not log a simulated email as a sent one', async () => {
    const { mailer, logger } = buildMailer();

    await mailer.send(EmailMessageMother.create());

    expect(firstMessage(logger.info)).not.toContain(EMAIL_SENT);
  });

  it('uses the placeholder sender when no address is configured', async () => {
    const { mailer, logger } = buildMailer('');

    await mailer.send(EmailMessageMother.create());

    expect(consoleText(logger)).toContain(PLACEHOLDER_SENDER_ADDRESS);
  });

  it('mentions the html body when present', async () => {
    const { mailer, logger } = buildMailer();
    const message = EmailMessageMother.withHtml();

    await mailer.send(message);

    expect(consoleText(logger)).toContain(`html: ${message.html}`);
  });
});
