import { LeaveLocation } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/LeaveLocation.js';
import { ListLocationEditors } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/ListLocationEditors.js';
import { RevokeLocationEditor } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/RevokeLocationEditor.js';
import { WithdrawInvitedEmail } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/WithdrawInvitedEmail.js';
import type { LocationAccess } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { SharingDesk } from '../../fixtures/SharingDesk.js';

describe('ending what a location shares', () => {
  let desk: SharingDesk;

  const locationId = (): string => desk.garden.shared.id;

  const accessOfEditor = (): LocationAccess => {
    const [access] = desk.garden.locationAccessRepository.stored();
    if (access === undefined) throw new TypeError('The garden has no editor');

    return access;
  };

  beforeEach(() => {
    desk = new SharingDesk();
  });

  describe('withdrawing an invited email', () => {
    const withdraw = (
      id: string,
      user: { id: string } = desk.garden.owner
    ): Promise<void> =>
      new WithdrawInvitedEmail(desk.dependencies()).execute(
        locationId(),
        id,
        user.id
      );

    it.each(['pending', 'declined', 'withoutInvitation'] as const)(
      'gives the same answer for an entry that is %s',
      async (kind) => {
        const { id } = desk.addEntry(kind);

        await expect(withdraw(id)).resolves.toBeUndefined();

        expect(desk.invitedEmailRepository.stored()).toEqual([]);
      }
    );

    it('does not find an unknown or an expired entry', async () => {
      const expired = desk.addEntry('pending', {
        sentAt: new Date(desk.now.getTime() - 2),
        expiresAt: new Date(desk.now.getTime() - 1)
      });

      await expect(withdraw(random.uuid())).rejects.toThrow(
        DomainNotFoundException
      );
      await expect(withdraw(expired.id)).rejects.toThrow(
        DomainNotFoundException
      );
    });

    it('is only for the owner', async () => {
      const { id } = desk.addEntry('pending');

      await expect(withdraw(id, desk.garden.editor)).rejects.toThrow(
        DomainForbiddenException
      );
      await expect(withdraw(id, desk.garden.stranger)).rejects.toThrow(
        DomainNotFoundException
      );
      expect(desk.invitedEmailRepository.stored()).toHaveLength(1);
    });
  });

  describe('listing the editors', () => {
    const list = (
      user: { id: string },
      pagination?: { page: number; limit: number }
    ) =>
      new ListLocationEditors(desk.dependencies()).execute(
        locationId(),
        user.id,
        pagination ?? { page: 1, limit: 5 }
      );

    it('answers the access, the name and the date of each editor', async () => {
      const { id, since } = accessOfEditor();

      const page = await list(desk.garden.owner);

      expect(page).toEqual({
        data: [{ id, username: desk.garden.editor.username, since }],
        pagination: { page: 1, limit: 5, totalPages: 1, totalItems: 1 }
      });
    });

    it('reads the names of a page once', async () => {
      desk.fillEditors(4);
      const read = jest.spyOn(desk.accountNameReader, 'usernamesOf');

      await list(desk.garden.owner, { page: 1, limit: 2 });

      expect(read).toHaveBeenCalledTimes(1);
      expect(read.mock.calls[0]?.[0]).toHaveLength(2);
    });

    it('is only for the owner', async () => {
      await expect(list(desk.garden.editor)).rejects.toThrow(
        DomainForbiddenException
      );
      await expect(list(desk.garden.stranger)).rejects.toThrow(
        DomainNotFoundException
      );
    });
  });

  describe('revoking an editor', () => {
    const revoke = (
      accessId: string,
      user: { id: string } = desk.garden.owner,
      from = locationId()
    ): Promise<void> =>
      new RevokeLocationEditor(desk.dependencies()).execute(
        from,
        accessId,
        user.id
      );

    it('ends the access and logs ids only', async () => {
      const { id } = accessOfEditor();

      await revoke(id);

      expect(desk.editorIds()).toEqual([]);
      expect(desk.logger.info.mock.calls).toEqual([
        [
          'Location access revoked',
          {
            locationId: locationId(),
            ownerId: desk.garden.owner.id,
            editorId: desk.garden.editor.id
          }
        ]
      ]);
    });

    it('does not find an unknown access or one of another location', async () => {
      const { id } = accessOfEditor();

      await expect(revoke(random.uuid())).rejects.toThrow(
        DomainNotFoundException
      );
      await expect(
        revoke(id, desk.garden.owner, desk.garden.unshared.id)
      ).rejects.toThrow(DomainNotFoundException);
      expect(desk.editorIds()).toEqual([desk.garden.editor.id]);
      expect(desk.logger.info).not.toHaveBeenCalled();
    });

    it('is only for the owner, also for the own access', async () => {
      const { id } = accessOfEditor();

      await expect(revoke(id, desk.garden.editor)).rejects.toThrow(
        DomainForbiddenException
      );
      expect(desk.editorIds()).toEqual([desk.garden.editor.id]);
      expect(desk.logger.info).not.toHaveBeenCalled();
    });
  });

  describe('leaving', () => {
    const leave = (user: { id: string }): Promise<void> =>
      new LeaveLocation(desk.dependencies()).execute(locationId(), user.id);

    it('ends the own access and logs ids only', async () => {
      await leave(desk.garden.editor);

      expect(desk.editorIds()).toEqual([]);
      expect(desk.logger.info.mock.calls).toEqual([
        [
          'Location access left',
          {
            locationId: locationId(),
            ownerId: desk.garden.owner.id,
            editorId: desk.garden.editor.id
          }
        ]
      ]);
    });

    it('does not find an access that ended meanwhile', async () => {
      jest
        .spyOn(
          desk.garden.locationAccessRepository,
          'deleteByEditorAndLocation'
        )
        .mockResolvedValue(null);

      await expect(leave(desk.garden.editor)).rejects.toThrow(
        DomainNotFoundException
      );
      expect(desk.logger.info).not.toHaveBeenCalled();
    });

    it('is refused to the owner and unknown to a stranger', async () => {
      await expect(leave(desk.garden.owner)).rejects.toThrow(
        DomainForbiddenException
      );
      await expect(leave(desk.garden.stranger)).rejects.toThrow(
        DomainNotFoundException
      );
      expect(desk.editorIds()).toEqual([desk.garden.editor.id]);
      expect(desk.logger.info).not.toHaveBeenCalled();
    });
  });
});
