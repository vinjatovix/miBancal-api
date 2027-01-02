import type { Mock, Mocked } from 'vitest';

import {
  type InvitedEmail,
  type InvitedEmailProps
} from '../../../../../src/Contexts/Agro/LocationSharing/domain/entities/InvitedEmail.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import {
  createUserId,
  randomUserId
} from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { Email } from '../../../../../src/Contexts/shared/domain/valueObject/index.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/index.js';
import {
  AccountNameReaderFake,
  AuthRepositoryMock
} from '../../../Auth/__mocks__/index.js';
import { UserMother } from '../../../Auth/domain/mothers/UserMother.js';
import { UnitOfWorkMock } from '../../../shared/__mocks__/UnitOfWorkMock.js';
import { InvitationQuotaRepositoryMock } from '../__mocks__/InvitationQuotaRepositoryMock.js';
import { InvitedEmailRepositoryMock } from '../__mocks__/InvitedEmailRepositoryMock.js';
import { InvitedEmailMother } from '../domain/mothers/InvitedEmailMother.js';
import { LocationAccessMother } from '../domain/mothers/LocationAccessMother.js';
import { SharedGarden } from './SharedGarden.js';

const HOUR_MS = 60 * 60 * 1000;

export const GUEST_EMAIL = 'guest@example.com';

/**
 * A shared garden with everything that inviting and answering needs. It is one
 * hour after the entries of `InvitedEmailMother` were sent.
 */
export class SharingDesk {
  readonly garden = new SharedGarden();
  readonly guest: UserSessionInfo = {
    id: randomUserId(),
    username: 'garden-guest',
    email: GUEST_EMAIL,
    roles: ['user']
  };
  readonly now = new Date(InvitedEmailMother.SENT_AT.getTime() + HOUR_MS);
  readonly unitOfWork = new UnitOfWorkMock();
  readonly authRepository = new AuthRepositoryMock();
  readonly accountNameReader = new AccountNameReaderFake()
    .know(this.garden.owner)
    .know(this.garden.editor);
  readonly invitedEmailRepository = new InvitedEmailRepositoryMock();
  readonly invitationQuotaRepository = new InvitationQuotaRepositoryMock();
  readonly locationInvitationNotifier: { invited: Mock } = {
    invited: vi.fn()
  };
  readonly logger: Mocked<AppLogger> = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  };

  dependencies() {
    const { gardenAccess, locationRepository, locationAccessRepository } =
      this.garden;

    return {
      gardenAccess,
      locationRepository,
      locationAccessRepository,
      invitedEmailRepository: this.invitedEmailRepository,
      invitationQuotaRepository: this.invitationQuotaRepository,
      authRepository: this.authRepository,
      accountNameReader: this.accountNameReader,
      locationInvitationNotifier: this.locationInvitationNotifier,
      unitOfWork: this.unitOfWork,
      logger: this.logger,
      clock: () => this.now
    };
  }

  /** The guest has an activated account. */
  registerGuest(): User {
    const account = UserMother.active({
      id: createUserId(this.guest.id),
      email: new Email(this.guest.email)
    });
    this.storeAccount(account);

    return account;
  }

  storeAccount(account: User): void {
    this.authRepository.setSearchResult(account);
    this.authRepository.setSearchByIdResult(account);
  }

  addEntry(
    kind: 'pending' | 'declined' | 'withoutInvitation',
    overrides: Partial<InvitedEmailProps> = {}
  ): InvitedEmail {
    const props = {
      locationId: this.garden.shared.id,
      ownerId: this.garden.shared.userId,
      email: GUEST_EMAIL,
      ...overrides
    };
    const entry =
      kind === 'withoutInvitation'
        ? InvitedEmailMother.withoutInvitation(props)
        : InvitedEmailMother[kind](createUserId(this.guest.id), props);
    this.invitedEmailRepository.addToStorage(entry);

    return entry;
  }

  /** Leaves the shared location with `count` editors in all. */
  fillEditors(count: number): void {
    const { shared, locationAccessRepository } = this.garden;
    for (let added = 1; added < count; added += 1) {
      locationAccessRepository.addToStorage(
        LocationAccessMother.create({
          locationId: shared.id,
          ownerId: shared.userId
        })
      );
    }
  }

  editorIds(): string[] {
    return this.garden.locationAccessRepository
      .stored()
      .map(({ editorId }) => editorId);
  }
}
