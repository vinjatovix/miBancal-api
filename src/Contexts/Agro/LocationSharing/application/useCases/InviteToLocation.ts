import type { AccountNameReader } from '../../../../Auth/application/queries/AccountNameReader.js';
import type { AuthRepository } from '../../../../Auth/domain/repositories/interfaces/AuthRepository.js';
import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import {
  DomainNotFoundException,
  DomainTooManyRequestsException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import { Email } from '../../../../shared/domain/valueObject/Email.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import {
  InvitedEmail,
  type RequestedInvitation
} from '../../domain/entities/InvitedEmail.js';
import type { InvitationQuotaRepository } from '../../domain/repositories/interfaces/InvitationQuotaRepository.js';
import type { InvitedEmailRepository } from '../../domain/repositories/interfaces/InvitedEmailRepository.js';
import type { LocationAccessRepository } from '../../domain/repositories/interfaces/LocationAccessRepository.js';
import type { LocationInvitationNotifier } from '../notifications/LocationInvitationNotifier.js';
import { ensureOwner } from '../services/accessGuards.js';
import type { GardenAccess } from '../services/GardenAccess.js';
import {
  alreadyEditor,
  ensureRoomForEditor
} from '../services/sharingRefusals.js';
import {
  type InvitedEmailForOwner,
  toInvitedEmailForOwner
} from './types/InvitedEmailForOwner.js';

export type InviteToLocationInput = {
  locationId: string;
  email: string;
};

export type InvitingOwner = {
  id: string;
  username: string;
  email: string;
};

export type InviteToLocationDependencies = {
  gardenAccess: GardenAccess;
  invitationQuotaRepository: InvitationQuotaRepository;
  locationRepository: LocationRepository;
  locationAccessRepository: LocationAccessRepository;
  invitedEmailRepository: InvitedEmailRepository;
  accountNameReader: AccountNameReader;
  authRepository: AuthRepository;
  locationInvitationNotifier: LocationInvitationNotifier;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

export class InviteToLocation {
  private readonly gardenAccess: GardenAccess;
  private readonly quotas: InvitationQuotaRepository;
  private readonly locations: LocationRepository;
  private readonly accesses: LocationAccessRepository;
  private readonly invitedEmails: InvitedEmailRepository;
  private readonly accountNameReader: AccountNameReader;
  private readonly authRepository: AuthRepository;
  private readonly notifier: LocationInvitationNotifier;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    gardenAccess,
    invitationQuotaRepository,
    locationRepository,
    locationAccessRepository,
    invitedEmailRepository,
    accountNameReader,
    authRepository,
    locationInvitationNotifier,
    unitOfWork,
    clock
  }: InviteToLocationDependencies) {
    this.gardenAccess = gardenAccess;
    this.quotas = invitationQuotaRepository;
    this.locations = locationRepository;
    this.accesses = locationAccessRepository;
    this.invitedEmails = invitedEmailRepository;
    this.accountNameReader = accountNameReader;
    this.authRepository = authRepository;
    this.notifier = locationInvitationNotifier;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    { locationId, email: address }: InviteToLocationInput,
    owner: InvitingOwner
  ): Promise<InvitedEmailForOwner> {
    const opened = await this.gardenAccess.openLocation(locationId, owner.id);
    ensureOwner(opened);

    const at = this.clock();
    await this.countRequest(owner.id, at);
    const email = this.invitedAddress(address, owner);

    const { invitedEmail, mustNotify } = await this.unitOfWork.run(() =>
      this.storeRequest(opened.record, email, at)
    );

    if (mustNotify) {
      this.notifier.invited({
        to: invitedEmail.email,
        invitedBy: owner.username,
        locationName: opened.record.name
      });
    }

    return toInvitedEmailForOwner(invitedEmail);
  }

  private async countRequest(ownerId: string, at: Date): Promise<void> {
    if (!(await this.quotas.admitRequest(ownerId, at))) {
      throw new DomainTooManyRequestsException(
        'Too many invitation requests in the last 24 hours'
      );
    }
  }

  private invitedAddress(address: string, owner: InvitingOwner): Email {
    const email = this.allowedAddress(address);
    if (email.equals(new Email(owner.email))) {
      throw new InvalidArgumentException('Validation error', {
        email: 'You cannot invite yourself'
      });
    }

    return email;
  }

  private allowedAddress(address: string): Email {
    try {
      return new Email(address);
    } catch (error: unknown) {
      if (!(error instanceof InvalidArgumentException)) throw error;
      // The message of `Email` holds the address; this one must not.
      throw new InvalidArgumentException('Validation error', {
        email: 'This email address is not allowed'
      });
    }
  }

  // Every email runs these operations, in this order, whether or not it has an
  // account: a branch here would tell the owner who is registered.
  private async storeRequest(
    { id: locationId, userId: ownerId }: Location,
    email: Email,
    at: Date
  ): Promise<RequestedInvitation> {
    if (!(await this.locations.reserveSharingGuard(locationId, ownerId))) {
      throw new DomainNotFoundException(`Location not found: ${locationId}`);
    }
    await this.ensureCanBeInvited(locationId, email);

    const accountId = await this.activeAccountOf(email);
    const requested = InvitedEmail.request({
      locationId,
      ownerId,
      email,
      accountId,
      stored: await this.invitedEmails.findStoredByLocationAndEmail(
        locationId,
        email.value
      ),
      at
    });
    await this.invitedEmails.replace(requested.invitedEmail);

    return requested;
  }

  private async ensureCanBeInvited(
    locationId: string,
    email: Email
  ): Promise<void> {
    const editors = await this.accesses.findAllByLocation(locationId);
    const emails = await this.accountNameReader.emailsOf(
      editors.map(({ editorId }) => editorId)
    );

    if ([...emails.values()].includes(email.value)) throw alreadyEditor();
    ensureRoomForEditor(editors.length);
  }

  private async activeAccountOf(email: Email): Promise<UserId | undefined> {
    const account = await this.authRepository.search(email.value);

    return account?.canStartSession() ? createUserId(account.id) : undefined;
  }
}
