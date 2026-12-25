import { MailerLocationInvitationNotifier } from '../../../../../../src/Contexts/Agro/LocationSharing/application/notifications/MailerLocationInvitationNotifier.js';
import type { EmailMessage } from '../../../../../../src/Contexts/shared/application/mailer/index.js';
import { InMemoryMailer } from '../../../../../../src/Contexts/shared/infrastructure/mailer/index.js';
import { BackgroundTasksFake } from '../../../../shared/__mocks__/BackgroundTasksFake.js';

const NOTICE = {
  to: 'marta@example.com',
  invitedBy: 'lucia',
  locationName: 'Huerta del río'
};

describe('MailerLocationInvitationNotifier', () => {
  let mailer: InMemoryMailer;
  let backgroundTasks: BackgroundTasksFake;

  const send = async (overrides = {}): Promise<EmailMessage | undefined> => {
    new MailerLocationInvitationNotifier({
      mailer,
      backgroundTasks,
      frontendBaseUrl: 'https://app.example.com'
    }).invited({ ...NOTICE, ...overrides });
    await backgroundTasks.idle();

    return mailer.sentMessages()[0];
  };

  beforeEach(() => {
    mailer = new InMemoryMailer();
    backgroundTasks = new BackgroundTasksFake();
  });

  it('sends one email that says who invites, to what, for how long and where to answer', async () => {
    const message = await send();

    expect(mailer.sentMessages()).toHaveLength(1);
    expect(message?.to.value).toBe(NOTICE.to);
    expect(message?.subject).toBe('Te han invitado a una huerta en MiBancal');
    for (const body of [message?.text, message?.html]) {
      expect(body).toContain(NOTICE.invitedBy);
      expect(body).toContain(NOTICE.locationName);
      expect(body).toContain('7 días');
      expect(body).toContain('https://app.example.com/invitations');
      expect(body).toContain('Si no conoces a quien te invita');
    }
  });

  it('carries no token in the link', async () => {
    const message = await send();

    expect(message?.text).toMatch(/\/invitations\n/);
    expect(message?.html).toContain(
      'href="https://app.example.com/invitations"'
    );
  });

  it('escapes both names in the HTML part', async () => {
    const message = await send({
      invitedBy: '<b>lucia</b>',
      locationName: '"Huerta" & <script>'
    });

    expect(message?.html).toContain('&lt;b&gt;lucia&lt;/b&gt;');
    expect(message?.html).toContain('&quot;Huerta&quot; &amp; &lt;script&gt;');
    expect(message?.html).not.toContain('<script>');
  });

  it('accepts a location name with a line break', async () => {
    await expect(
      send({ locationName: 'Huerta\r\nBcc: otra@example.com' })
    ).resolves.toMatchObject({
      subject: 'Te han invitado a una huerta en MiBancal'
    });
  });

  it('names the background task with only the domain of the recipient', async () => {
    await send();

    expect(backgroundTasks.labels).toEqual([
      'Location invitation email to example.com'
    ]);
  });
});
