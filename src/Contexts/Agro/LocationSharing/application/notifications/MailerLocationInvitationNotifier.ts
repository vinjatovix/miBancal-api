import type { BackgroundTasks } from '../../../../shared/application/background/index.js';
import {
  EmailMessage,
  type Mailer
} from '../../../../shared/application/mailer/index.js';
import {
  locationInvitationEmail,
  locationInvitationsLink
} from './locationInvitationEmail.js';
import type {
  LocationInvitationNotice,
  LocationInvitationNotifier
} from './LocationInvitationNotifier.js';

export type MailerLocationInvitationNotifierDependencies = {
  mailer: Mailer;
  backgroundTasks: BackgroundTasks;
  frontendBaseUrl: string;
};

export class MailerLocationInvitationNotifier implements LocationInvitationNotifier {
  private readonly mailer: Mailer;
  private readonly backgroundTasks: BackgroundTasks;
  private readonly frontendBaseUrl: string;

  constructor({
    mailer,
    backgroundTasks,
    frontendBaseUrl
  }: MailerLocationInvitationNotifierDependencies) {
    this.mailer = mailer;
    this.backgroundTasks = backgroundTasks;
    this.frontendBaseUrl = frontendBaseUrl;
  }

  invited(notice: LocationInvitationNotice): void {
    const message = EmailMessage.create(
      locationInvitationEmail({
        ...notice,
        link: locationInvitationsLink(this.frontendBaseUrl)
      })
    );

    this.backgroundTasks.run(
      `Location invitation email to ${message.recipientDomain()}`,
      () => this.mailer.send(message)
    );
  }
}
