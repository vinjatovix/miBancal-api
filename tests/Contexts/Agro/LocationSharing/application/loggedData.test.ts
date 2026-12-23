import type { NextFunction } from 'express';

import { errorHandler } from '../../../../../src/apps/agroApi/middlewares/errorHandler.js';
import { MailerLocationInvitationNotifier } from '../../../../../src/Contexts/Agro/LocationSharing/application/notifications/MailerLocationInvitationNotifier.js';
import { AcceptLocationInvitation } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/AcceptLocationInvitation.js';
import { DeclineLocationInvitation } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/DeclineLocationInvitation.js';
import { InviteToLocation } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/InviteToLocation.js';
import { LeaveLocation } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/LeaveLocation.js';
import { RevokeLocationEditor } from '../../../../../src/Contexts/Agro/LocationSharing/application/useCases/RevokeLocationEditor.js';
import {
  type Mailer,
  MailDeliveryException
} from '../../../../../src/Contexts/shared/application/mailer/index.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { InProcessBackgroundTasks } from '../../../../../src/Contexts/shared/infrastructure/background/InProcessBackgroundTasks.js';
import {
  buildRequest,
  buildResponse
} from '../../../../apps/agroApi/shared/fixtures/httpFakes.js';
import { GUEST_EMAIL, SharingDesk } from '../fixtures/SharingDesk.js';

const REFUSED_EMAIL = 'guest@yopmail.com';

describe('what sharing a location logs', () => {
  let desk: SharingDesk;
  let backgroundTasks: InProcessBackgroundTasks;

  const failingMailer: Mailer = {
    send: (message) =>
      Promise.reject(
        new MailDeliveryException({
          reason: 'unavailable',
          recipientDomain: message.recipientDomain()
        })
      )
  };

  const loggedText = (): string => {
    const { debug, info, warn, error } = desk.logger;

    return [debug, info, warn, error]
      .flatMap(({ mock }) => mock.calls.flat())
      .map((part) =>
        part instanceof Error
          ? `${part.message} ${part.stack}`
          : JSON.stringify(part)
      )
      .join('\n');
  };

  const expectNoPersonalData = (): void => {
    const { owner, editor, shared } = desk.garden;
    const text = loggedText();

    for (const secret of [
      owner.username,
      owner.email,
      editor.username,
      editor.email,
      desk.guest.username,
      GUEST_EMAIL,
      REFUSED_EMAIL,
      shared.name
    ]) {
      expect(text).not.toContain(secret);
    }
  };

  const invite = (email: string): Promise<unknown> =>
    new InviteToLocation({
      ...desk.dependencies(),
      locationInvitationNotifier: new MailerLocationInvitationNotifier({
        mailer: failingMailer,
        backgroundTasks,
        frontendBaseUrl: 'https://app.example.com'
      })
    }).execute({ locationId: desk.garden.shared.id, email }, desk.garden.owner);

  const pendingInvitationId = (): string => {
    const id = desk.invitedEmailRepository.stored()[0]?.invitation?.id;
    if (id === undefined) throw new TypeError('No invitation is stored');

    return id;
  };

  beforeEach(() => {
    desk = new SharingDesk();
    desk.registerGuest();
    backgroundTasks = new InProcessBackgroundTasks({ logger: desk.logger });
  });

  it('names people only by account id when they are invited, answer, are revoked and leave', async () => {
    const { shared, owner, editor, locationAccessRepository } = desk.garden;
    const dependencies = desk.dependencies();

    await invite(GUEST_EMAIL);
    await new DeclineLocationInvitation(dependencies).execute(
      pendingInvitationId(),
      desk.guest.id
    );
    await invite(GUEST_EMAIL);
    await backgroundTasks.idle();
    await new AcceptLocationInvitation(dependencies).execute(
      pendingInvitationId(),
      desk.guest.id
    );
    await new LeaveLocation(dependencies).execute(shared.id, editor.id);
    const [guestAccess] = locationAccessRepository.stored();
    await new RevokeLocationEditor(dependencies).execute(
      shared.id,
      guestAccess?.id ?? '',
      owner.id
    );

    expect(desk.logger.info.mock.calls.map(([message]) => message)).toEqual([
      'Location access granted',
      'Location access left',
      'Location access revoked'
    ]);
    expect(desk.logger.warn).toHaveBeenCalledTimes(2);
    expectNoPersonalData();
  });

  it('keeps the address of an email whose domain is refused out of the refusal, the answer and the log', async () => {
    const refusal: unknown = await invite(REFUSED_EMAIL).catch(
      (error: unknown) => error
    );
    if (!(refusal instanceof InvalidArgumentException)) {
      throw new TypeError('The email was not refused');
    }
    const { res, json } = buildResponse();

    errorHandler({ logger: desk.logger })(
      refusal,
      buildRequest(),
      res,
      jest.fn() as NextFunction
    );

    expect(refusal.stack).not.toContain(REFUSED_EMAIL);
    expect(json).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(json.mock.calls)).not.toContain(REFUSED_EMAIL);
    expectNoPersonalData();
  });
});
