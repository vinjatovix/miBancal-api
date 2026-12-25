import { makeInvoker } from 'awilix-express';

import type { AcceptLocationInvitationController } from '../../controllers/LocationSharing/AcceptLocationInvitationController.js';
import type { DeclineLocationInvitationController } from '../../controllers/LocationSharing/DeclineLocationInvitationController.js';
import type { InviteToLocationController } from '../../controllers/LocationSharing/InviteToLocationController.js';
import type { LeaveLocationController } from '../../controllers/LocationSharing/LeaveLocationController.js';
import type { ListInvitedEmailsController } from '../../controllers/LocationSharing/ListInvitedEmailsController.js';
import type { ListLocationEditorsController } from '../../controllers/LocationSharing/ListLocationEditorsController.js';
import type { ListReceivedInvitationsController } from '../../controllers/LocationSharing/ListReceivedInvitationsController.js';
import type { RevokeLocationEditorController } from '../../controllers/LocationSharing/RevokeLocationEditorController.js';
import type { WithdrawInvitedEmailController } from '../../controllers/LocationSharing/WithdrawInvitedEmailController.js';

const api = ({
  acceptLocationInvitationController,
  declineLocationInvitationController,
  inviteToLocationController,
  listInvitedEmailsController,
  listReceivedInvitationsController,
  leaveLocationController,
  listLocationEditorsController,
  revokeLocationEditorController,
  withdrawInvitedEmailController
}: {
  acceptLocationInvitationController: AcceptLocationInvitationController;
  declineLocationInvitationController: DeclineLocationInvitationController;
  inviteToLocationController: InviteToLocationController;
  listInvitedEmailsController: ListInvitedEmailsController;
  listReceivedInvitationsController: ListReceivedInvitationsController;
  leaveLocationController: LeaveLocationController;
  listLocationEditorsController: ListLocationEditorsController;
  revokeLocationEditorController: RevokeLocationEditorController;
  withdrawInvitedEmailController: WithdrawInvitedEmailController;
}) => ({
  acceptLocationInvitation: acceptLocationInvitationController.run,
  declineLocationInvitation: declineLocationInvitationController.run,
  inviteToLocation: inviteToLocationController.run,
  listInvitedEmails: listInvitedEmailsController.run,
  listReceivedInvitations: listReceivedInvitationsController.run,
  leaveLocation: leaveLocationController.run,
  listLocationEditors: listLocationEditorsController.run,
  revokeLocationEditor: revokeLocationEditorController.run,
  withdrawInvitedEmail: withdrawInvitedEmailController.run
});

export const locationSharingApiInvoker = makeInvoker(api);
