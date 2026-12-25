import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { InvitedEmail } from '../../entities/InvitedEmail.js';

/**
 * An expired entry can stay stored for some minutes, so every read but the
 * first leaves it out at the instant `at`. Every operation joins the active
 * unit of work, except the paginated lists.
 */
export interface InvitedEmailRepository {
  /** The only read that also answers an expired entry, to keep its id. */
  findStoredByLocationAndEmail(
    locationId: string,
    email: string
  ): Promise<Nullable<InvitedEmail>>;
  findByInvitationId(
    invitationId: string,
    at: Date
  ): Promise<Nullable<InvitedEmail>>;
  /** Newest first. */
  listByLocation(
    locationId: string,
    at: Date,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<InvitedEmail>>;
  /** The invitations that the account can still answer, newest first. */
  listPendingByAccount(
    accountId: string,
    at: Date,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<InvitedEmail>>;
  /**
   * The entries of every location of the owner, oldest first. They come
   * without `invitation`, because it tells whether the email has an account.
   */
  findAllByOwner(ownerId: string, at: Date): Promise<InvitedEmail[]>;
  /** The invitations of the account, declined ones included, oldest first. */
  findAllByAccount(accountId: string, at: Date): Promise<InvitedEmail[]>;
  /** Stores the entry whole, whether or not one with its id exists. */
  replace(invitedEmail: InvitedEmail): Promise<void>;
  /** Answers whether the invitation was still pending and unexpired. */
  storeDecline(invitedEmail: InvitedEmail, at: Date): Promise<boolean>;
  /** Answers whether the location had an unexpired entry with that id. */
  deleteByIdAndLocation(
    id: string,
    locationId: string,
    at: Date
  ): Promise<boolean>;
  /** Answers how many entries were deleted, expired ones included. */
  deleteAllByLocation(locationId: string): Promise<number>;
}
