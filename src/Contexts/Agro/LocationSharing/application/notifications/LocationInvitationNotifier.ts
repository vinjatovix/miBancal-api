export type LocationInvitationNotice = {
  readonly to: string;
  /** Username of the owner who invites. */
  readonly invitedBy: string;
  readonly locationName: string;
};

/**
 * Builds the message at once and sends it in the background: callers never
 * wait for the mailer and never see its failures.
 */
export interface LocationInvitationNotifier {
  invited(notice: LocationInvitationNotice): void;
}
