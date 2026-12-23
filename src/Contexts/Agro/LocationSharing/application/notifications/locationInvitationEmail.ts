import {
  escapeHtml,
  toHtml,
  toText
} from '../../../../shared/application/mailer/emailBody.js';
import type { EmailMessagePrimitives } from '../../../../shared/application/mailer/index.js';
import { INVITATION_VALIDITY_DAYS } from '../../domain/sharingLimits.js';
import type { LocationInvitationNotice } from './LocationInvitationNotifier.js';

export const LOCATION_INVITATION_SUBJECT =
  'Te han invitado a una huerta en MiBancal';

export const LOCATION_INVITATION_GUIDANCE =
  'Si no conoces a quien te invita, no tienes que hacer nada: sin tu respuesta, la invitación caduca sola.';

export const locationInvitationsLink = (baseUrl: string): string =>
  `${baseUrl}/invitations`;

export const locationInvitationEmail = ({
  to,
  invitedBy,
  locationName,
  link
}: LocationInvitationNotice & { link: string }): EmailMessagePrimitives => {
  const greeting = 'Hola:';
  const invitation = `${invitedBy} te ha invitado a trabajar en su huerta «${locationName}» de MiBancal.`;
  const permission =
    'Si aceptas, podrás ver la huerta y cambiar sus invernaderos, bancales y cultivos. Todo lo que crees en ella será de quien te invita.';
  const action = `Tienes ${INVITATION_VALIDITY_DAYS} días para responder. Inicia sesión y abre tus invitaciones:`;

  return {
    to,
    subject: LOCATION_INVITATION_SUBJECT,
    text: toText([
      greeting,
      invitation,
      permission,
      action,
      link,
      LOCATION_INVITATION_GUIDANCE
    ]),
    html: toHtml([
      greeting,
      escapeHtml(invitation),
      permission,
      action,
      `<a href="${escapeHtml(link)}">Ver mis invitaciones</a>`,
      LOCATION_INVITATION_GUIDANCE
    ])
  };
};
