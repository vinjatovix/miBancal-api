import { AcceptLocationInvitation } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/AcceptLocationInvitation.js';
import { DeclineLocationInvitation } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/DeclineLocationInvitation.js';
import { randomLocationInvitationId } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/LocationInvitationId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { UserMother } from '../../../../Auth/domain/mothers/UserMother.js';
import { SharingDesk } from '../../fixtures/SharingDesk.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

describe('answering an invitation', () => {
  let desk: SharingDesk;

  const accept = (
    invitationId: string,
    user: { id: string } = desk.guest
  ): ReturnType<AcceptLocationInvitation['execute']> =>
    new AcceptLocationInvitation(desk.dependencies()).execute(
      invitationId,
      user.id
    );

  const decline = (
    invitationId: string,
    user: { id: string } = desk.guest
  ): Promise<void> =>
    new DeclineLocationInvitation(desk.dependencies()).execute(
      invitationId,
      user.id
    );

  const pendingInvitationId = (): string =>
    desk.addEntry('pending').invitation?.id ?? '';

  beforeEach(() => {
    desk = new SharingDesk();
    desk.registerGuest();
  });

  it('turns an accepted invitation into an access of that person', async () => {
    const access = await accept(pendingInvitationId());

    expect(access).toMatchObject({
      locationId: desk.garden.shared.id,
      ownerId: desk.garden.owner.id,
      editorId: desk.guest.id,
      permission: 'editor',
      since: desk.now
    });
    expect(desk.editorIds()).toContain(desk.guest.id);
    expect(desk.invitedEmailRepository.stored()).toEqual([]);
  });

  it('changes everything of an acceptance in one unit, after its guard', async () => {
    const { locationRepository, locationAccessRepository } = desk.garden;
    const { invitedEmailRepository, unitOfWork } = desk;
    const guard = unitOfWork.trace('guard', () => Promise.resolve(true));
    const count = unitOfWork.trace(
      'count editors',
      locationAccessRepository.countByLocation.bind(locationAccessRepository)
    );
    const remove = unitOfWork.trace(
      'delete invited email',
      invitedEmailRepository.deleteByIdAndLocation.bind(invitedEmailRepository)
    );
    const create = unitOfWork.trace(
      'create access',
      locationAccessRepository.create.bind(locationAccessRepository)
    );
    jest
      .spyOn(locationRepository, 'reserveSharingGuard')
      .mockImplementation(guard);
    jest
      .spyOn(locationAccessRepository, 'countByLocation')
      .mockImplementation(count);
    jest
      .spyOn(invitedEmailRepository, 'deleteByIdAndLocation')
      .mockImplementation(remove);
    jest.spyOn(locationAccessRepository, 'create').mockImplementation(create);

    await accept(pendingInvitationId());

    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'guard', insideUnit: true, unit: 1 },
      { name: 'count editors', insideUnit: true, unit: 1 },
      { name: 'delete invited email', insideUnit: true, unit: 1 },
      { name: 'create access', insideUnit: true, unit: 1 }
    ]);
  });

  it('logs an acceptance with ids only', async () => {
    await accept(pendingInvitationId());

    expect(desk.logger.info.mock.calls).toEqual([
      [
        'Location access granted',
        {
          locationId: desk.garden.shared.id,
          ownerId: desk.garden.owner.id,
          editorId: desk.guest.id
        }
      ]
    ]);
  });

  it('logs nothing when the acceptance is not stored', async () => {
    desk.unitOfWork.failCommitWith(new TypeError('no commit'));

    await expect(accept(pendingInvitationId())).rejects.toThrow(TypeError);

    expect(desk.logger.info).not.toHaveBeenCalled();
  });

  it('refuses an eleventh editor and keeps the invitation pending', async () => {
    desk.fillEditors(10);

    await expect(accept(pendingInvitationId())).rejects.toMatchObject({
      errors: { conflictType: 'editorLimitReached' }
    });

    const [entry] = desk.invitedEmailRepository.stored();
    expect(entry?.invitation?.status).toBe('pending');
    expect(desk.editorIds()).not.toContain(desk.guest.id);
  });

  it('gives no access when the invitation ends before the guard is taken', async () => {
    const invitationId = pendingInvitationId();
    jest
      .spyOn(desk.garden.locationRepository, 'reserveSharingGuard')
      .mockImplementation(async (locationId) => {
        await desk.invitedEmailRepository.deleteAllByLocation(locationId);
        return true;
      });

    await expect(accept(invitationId)).rejects.toThrow(DomainNotFoundException);
    expect(desk.editorIds()).not.toContain(desk.guest.id);
  });

  it('gives no access to a location that was deleted', async () => {
    const invitationId = pendingInvitationId();
    jest
      .spyOn(desk.garden.locationRepository, 'reserveSharingGuard')
      .mockResolvedValue(false);

    await expect(accept(invitationId)).rejects.toThrow(DomainNotFoundException);
    expect(desk.editorIds()).not.toContain(desk.guest.id);
  });

  it('changes only the status when the person declines', async () => {
    const before = desk.addEntry('pending');

    await decline(before.invitation?.id ?? '');

    expect(desk.invitedEmailRepository.stored()).toEqual([
      { ...before, invitation: { ...before.invitation, status: 'declined' } }
    ]);
    expect(desk.editorIds()).not.toContain(desk.guest.id);
    expect(desk.logger.info).not.toHaveBeenCalled();
  });

  it('does not find an invitation answered while it was being declined', async () => {
    const invitationId = pendingInvitationId();
    jest
      .spyOn(desk.invitedEmailRepository, 'storeDecline')
      .mockResolvedValue(false);

    await expect(decline(invitationId)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  describe.each([
    ['accepted', (id: string, user?: { id: string }) => accept(id, user)],
    ['declined', (id: string, user?: { id: string }) => decline(id, user)]
  ] as const)('an invitation that cannot be %s', (_answer, answer) => {
    afterEach(() => {
      expect(desk.garden.locationRepository.reservedSharingGuards).toEqual([]);
      expect(desk.editorIds()).toEqual([desk.garden.editor.id]);
    });

    it('is not found when it does not exist', async () => {
      await expect(answer(randomLocationInvitationId())).rejects.toThrow(
        DomainNotFoundException
      );
    });

    it('is not found once declined', async () => {
      const { invitation } = desk.addEntry('declined');

      await expect(answer(invitation?.id ?? '')).rejects.toThrow(
        DomainNotFoundException
      );
    });

    it('is not found from the instant it expires', async () => {
      const { invitation } = desk.addEntry('pending', {
        sentAt: new Date(desk.now.getTime() - WEEK_MS),
        expiresAt: desk.now
      });

      await expect(answer(invitation?.id ?? '')).rejects.toThrow(
        DomainNotFoundException
      );
    });

    it('is not found by another account', async () => {
      await expect(
        answer(pendingInvitationId(), desk.garden.stranger)
      ).rejects.toThrow(DomainNotFoundException);
    });

    it('is not found by an account that asked to be deleted', async () => {
      desk.storeAccount(UserMother.pendingDeletion(desk.registerGuest()));

      await expect(answer(pendingInvitationId())).rejects.toThrow(
        DomainNotFoundException
      );
    });
  });
});
