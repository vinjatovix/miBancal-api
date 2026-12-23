import { InvitedEmail } from '../../../../../src/Contexts/Agro/LocationSharing/domain/entities/InvitedEmail.js';
import type { InvitedEmailRepository } from '../../../../../src/Contexts/Agro/LocationSharing/domain/repositories/interfaces/InvitedEmailRepository.js';
import type { PaginatedResult } from '../../../../../src/shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../src/shared/domain/query/interfaces/PaginationParams.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';

const newestFirst = (a: InvitedEmail, b: InvitedEmail): number =>
  b.sentAt.getTime() - a.sentAt.getTime() || a.id.localeCompare(b.id);

export class InvitedEmailRepositoryMock implements InvitedEmailRepository {
  private readonly storage = new Map<string, InvitedEmail>();
  /** Names of the operations, in the order they ran. */
  readonly calls: string[] = [];

  findStoredByLocationAndEmail(
    locationId: string,
    email: string
  ): Promise<Nullable<InvitedEmail>> {
    this.calls.push('findStoredByLocationAndEmail');

    return Promise.resolve(
      this.matching(
        (stored) => stored.locationId === locationId && stored.email === email
      )[0] ?? null
    );
  }

  findByInvitationId(
    invitationId: string,
    at: Date
  ): Promise<Nullable<InvitedEmail>> {
    this.calls.push('findByInvitationId');

    return Promise.resolve(
      this.matching(
        (stored) =>
          stored.invitation !== undefined &&
          stored.invitation.id === invitationId &&
          !stored.isExpired(at)
      )[0] ?? null
    );
  }

  listByLocation(
    locationId: string,
    at: Date,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<InvitedEmail>> {
    this.calls.push('listByLocation');

    return this.page(
      (stored) => stored.locationId === locationId && !stored.isExpired(at),
      pagination
    );
  }

  listPendingByAccount(
    accountId: string,
    at: Date,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<InvitedEmail>> {
    this.calls.push('listPendingByAccount');

    return this.page(
      ({ invitation, ...stored }) =>
        invitation !== undefined &&
        invitation.accountId === accountId &&
        invitation.status === 'pending' &&
        stored.expiresAt > at,
      pagination
    );
  }

  findAllByOwner(ownerId: string, at: Date): Promise<InvitedEmail[]> {
    this.calls.push('findAllByOwner');

    return Promise.resolve(
      this.matching(
        (stored) => stored.ownerId === ownerId && !stored.isExpired(at)
      )
        .reverse()
        .map(
          ({ invitation: _invitation, ...entry }) =>
            new InvitedEmail({ ...entry })
        )
    );
  }

  findAllByAccount(accountId: string, at: Date): Promise<InvitedEmail[]> {
    this.calls.push('findAllByAccount');

    return Promise.resolve(
      this.matching(
        (stored) =>
          stored.invitation !== undefined &&
          stored.invitation.accountId === accountId &&
          !stored.isExpired(at)
      ).reverse()
    );
  }

  replace(invitedEmail: InvitedEmail): Promise<void> {
    this.calls.push('replace');
    this.storage.set(invitedEmail.id, invitedEmail);

    return Promise.resolve();
  }

  storeDecline(invitedEmail: InvitedEmail, at: Date): Promise<boolean> {
    this.calls.push('storeDecline');
    const stored = this.storage.get(invitedEmail.id);
    const isPending =
      stored?.invitation?.status === 'pending' &&
      stored.invitation.id === invitedEmail.invitation?.id &&
      !stored.isExpired(at);
    if (isPending) this.storage.set(invitedEmail.id, invitedEmail);

    return Promise.resolve(isPending);
  }

  deleteByIdAndLocation(
    id: string,
    locationId: string,
    at: Date
  ): Promise<boolean> {
    this.calls.push('deleteByIdAndLocation');
    const stored = this.storage.get(id);

    return Promise.resolve(
      stored !== undefined &&
        stored.locationId === locationId &&
        !stored.isExpired(at) &&
        this.storage.delete(id)
    );
  }

  deleteAllByLocation(locationId: string): Promise<number> {
    this.calls.push('deleteAllByLocation');
    const deleted = this.matching((stored) => stored.locationId === locationId);
    for (const { id } of deleted) this.storage.delete(id);

    return Promise.resolve(deleted.length);
  }

  addToStorage(invitedEmail: InvitedEmail): void {
    this.storage.set(invitedEmail.id, invitedEmail);
  }

  stored(): InvitedEmail[] {
    return this.matching(() => true);
  }

  private matching(
    predicate: (invitedEmail: InvitedEmail) => boolean
  ): InvitedEmail[] {
    return [...this.storage.values()].filter(predicate).sort(newestFirst);
  }

  private page(
    predicate: (invitedEmail: InvitedEmail) => boolean,
    { page, limit }: PaginationParams = { page: 1, limit: 25 }
  ): Promise<PaginatedResult<InvitedEmail>> {
    const all = this.matching(predicate);

    return Promise.resolve({
      data: all.slice((page - 1) * limit, page * limit),
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(all.length / limit),
        totalItems: all.length
      }
    });
  }
}
