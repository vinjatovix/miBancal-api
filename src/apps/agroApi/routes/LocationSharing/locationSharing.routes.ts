import type { Router } from 'express';

import {
  answerInvitationRequest,
  inviteToLocationRequest,
  leaveLocationRequest,
  listInvitedEmailsRequest,
  listLocationEditorsRequest,
  listReceivedInvitationsRequest,
  revokeLocationEditorRequest,
  withdrawInvitedEmailRequest
} from '../../controllers/LocationSharing/requestSchemas.js';
import { auth, validateRequest } from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { locationSharingApiInvoker } from './locationSharingApiInvoker.js';

const location = `${API_PREFIXES.locations}/:id`;
const invitations = API_PREFIXES.locationInvitations;

export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.post(
    `${location}/invited-emails`,
    auth,
    validateRequest(inviteToLocationRequest),
    locationSharingApiInvoker('inviteToLocation')
  );

  router.get(
    `${location}/invited-emails`,
    auth,
    validateRequest(listInvitedEmailsRequest),
    locationSharingApiInvoker('listInvitedEmails')
  );

  router.delete(
    `${location}/invited-emails/:invitedEmailId`,
    auth,
    validateRequest(withdrawInvitedEmailRequest),
    locationSharingApiInvoker('withdrawInvitedEmail')
  );

  router.get(
    `${location}/editors`,
    auth,
    validateRequest(listLocationEditorsRequest),
    locationSharingApiInvoker('listLocationEditors')
  );

  // Before `:editorId`, which would refuse `me` as a malformed id.
  router.delete(
    `${location}/editors/me`,
    auth,
    validateRequest(leaveLocationRequest),
    locationSharingApiInvoker('leaveLocation')
  );

  router.delete(
    `${location}/editors/:editorId`,
    auth,
    validateRequest(revokeLocationEditorRequest),
    locationSharingApiInvoker('revokeLocationEditor')
  );

  router.get(
    invitations,
    auth,
    validateRequest(listReceivedInvitationsRequest),
    locationSharingApiInvoker('listReceivedInvitations')
  );

  router.post(
    `${invitations}/:id/accept`,
    auth,
    validateRequest(answerInvitationRequest),
    locationSharingApiInvoker('acceptLocationInvitation')
  );

  router.post(
    `${invitations}/:id/decline`,
    auth,
    validateRequest(answerInvitationRequest),
    locationSharingApiInvoker('declineLocationInvitation')
  );
};
