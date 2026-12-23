import type { AuthRepository } from '../../../../Auth/domain/repositories/interfaces/AuthRepository.js';
import type { UserId } from '../../../../Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { InvitedEmail } from '../../domain/entities/InvitedEmail.js';
import type { LocationAccess } from '../../domain/entities/LocationAccess.js';
import type { InvitedEmailRepository } from '../../domain/repositories/interfaces/InvitedEmailRepository.js';
import type { LocationAccessRepository } from '../../domain/repositories/interfaces/LocationAccessRepository.js';
import { openAnswerableInvitation } from '../services/openAnswerableInvitation.js';
import {
  ensureRoomForEditor,
  invitationNotFound
} from '../services/sharingRefusals.js';

export type AcceptLocationInvitationDependencies = {
  authRepository: AuthRepository;
  invitedEmailRepository: InvitedEmailRepository;
  locationAccessRepository: LocationAccessRepository;
  locationRepository: LocationRepository;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
  clock: () => Date;
};

export class AcceptLocationInvitation {
  private readonly authRepository: AuthRepository;
  private readonly invitedEmailRepository: InvitedEmailRepository;
  private readonly accesses: LocationAccessRepository;
  private readonly locations: LocationRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly logger: AppLogger;
  private readonly clock: () => Date;

  constructor({
    authRepository,
    invitedEmailRepository,
    locationAccessRepository,
    locationRepository,
    unitOfWork,
    logger,
    clock
  }: AcceptLocationInvitationDependencies) {
    this.authRepository = authRepository;
    this.invitedEmailRepository = invitedEmailRepository;
    this.accesses = locationAccessRepository;
    this.locations = locationRepository;
    this.unitOfWork = unitOfWork;
    this.logger = logger;
    this.clock = clock;
  }

  async execute(invitationId: string, userId: string): Promise<LocationAccess> {
    const at = this.clock();
    const { invitedEmail, accountId } = await openAnswerableInvitation(
      {
        authRepository: this.authRepository,
        invitedEmailRepository: this.invitedEmailRepository
      },
      { invitationId, userId, at }
    );

    const access = await this.unitOfWork.run(() =>
      this.grant(invitationId, invitedEmail, accountId, at)
    );

    this.logger.info('Location access granted', {
      locationId: access.locationId,
      ownerId: access.ownerId,
      editorId: access.editorId
    });

    return access;
  }

  // The guard makes concurrent changes of the same location wait for each
  // other, so the entry is read again behind it.
  private async grant(
    invitationId: string,
    { locationId, ownerId }: InvitedEmail,
    accountId: UserId,
    at: Date
  ): Promise<LocationAccess> {
    if (!(await this.locations.reserveSharingGuard(locationId, ownerId))) {
      throw invitationNotFound();
    }

    const current = await this.invitedEmailRepository.findByInvitationId(
      invitationId,
      at
    );
    if (current === null) throw invitationNotFound();

    const access = current.accept(accountId, at);
    ensureRoomForEditor(await this.accesses.countByLocation(locationId));

    if (
      !(await this.invitedEmailRepository.deleteByIdAndLocation(
        current.id,
        locationId,
        at
      ))
    ) {
      throw invitationNotFound();
    }
    await this.accesses.create(access);

    return access;
  }
}
