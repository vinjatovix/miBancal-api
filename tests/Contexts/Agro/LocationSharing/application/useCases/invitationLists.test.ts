import { ListInvitedEmails } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/ListInvitedEmails.js';
import { ListReceivedInvitations } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/ListReceivedInvitations.js';
import {
  DomainForbiddenException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { UserMother } from '../../../../Auth/domain/mothers/UserMother.js';
import { SharingDesk } from '../../fixtures/SharingDesk.js';

const PAGE = { page: 2, limit: 1 };
const FIRST_PAGE = { page: 1, limit: 25 };

describe('invitation lists', () => {
  let desk: SharingDesk;

  beforeEach(() => {
    desk = new SharingDesk();
  });

  describe('ListInvitedEmails', () => {
    const list = (user = desk.garden.owner) =>
      new ListInvitedEmails(desk.dependencies()).execute(
        desk.garden.shared.id,
        user.id
      );

    it('answers the owner exactly the entry and its dates', async () => {
      const entries = [
        desk.addEntry('pending'),
        desk.addEntry('declined', { email: 'declined@example.com' }),
        desk.addEntry('withoutInvitation', { email: 'unknown@example.com' })
      ];

      const { data } = await list();

      expect(data).toHaveLength(3);
      expect(data).toEqual(
        expect.arrayContaining(
          entries.map(({ id, email, sentAt, expiresAt }) => ({
            id,
            email,
            sentAt,
            expiresAt
          }))
        )
      );
    });

    it('asks for the requested page', async () => {
      desk.addEntry('pending');
      desk.addEntry('pending', { email: 'other@example.com' });

      const page = await new ListInvitedEmails(desk.dependencies()).execute(
        desk.garden.shared.id,
        desk.garden.owner.id,
        PAGE
      );

      expect(page.data).toHaveLength(1);
      expect(page.pagination).toMatchObject({ ...PAGE, totalItems: 2 });
    });

    it('is refused to an editor and does not exist for a stranger', async () => {
      await expect(list(desk.garden.editor)).rejects.toThrow(
        DomainForbiddenException
      );
      await expect(list(desk.garden.stranger)).rejects.toThrow(
        DomainNotFoundException
      );
      expect(desk.invitedEmailRepository.calls).toEqual([]);
    });
  });

  describe('ListReceivedInvitations', () => {
    const list = (pagination = FIRST_PAGE) =>
      new ListReceivedInvitations(desk.dependencies()).execute(
        desk.guest.id,
        pagination
      );

    it('names the location and who invites', async () => {
      desk.registerGuest();
      const { invitation, sentAt, expiresAt } = desk.addEntry('pending');
      desk.addEntry('declined', { email: 'declined@example.com' });

      const { data } = await list();

      expect(data).toEqual([
        {
          id: invitation?.id,
          locationName: desk.garden.shared.name,
          invitedBy: desk.garden.owner.username,
          sentAt,
          expiresAt
        }
      ]);
    });

    it('reads locations only through the owner of each invitation', async () => {
      desk.registerGuest();
      desk.addEntry('pending');
      const { locationRepository } = desk.garden;
      const anyOwner = [
        jest.spyOn(locationRepository, 'findActiveOfAnyOwnerById'),
        jest.spyOn(locationRepository, 'findActiveOfAnyOwnerByIds')
      ];

      await list();

      for (const finder of anyOwner) expect(finder).not.toHaveBeenCalled();
    });

    it('leaves out an invitation whose location is gone', async () => {
      desk.registerGuest();
      desk.addEntry('pending', { ownerId: desk.garden.editorsOwn.userId });

      await expect(list()).resolves.toMatchObject({ data: [] });
    });

    it('asks for the requested page', async () => {
      desk.registerGuest();
      desk.addEntry('pending');
      desk.addEntry('pending', { locationId: desk.garden.unshared.id });

      const page = await list(PAGE);

      expect(page.data).toHaveLength(1);
      expect(page.pagination).toMatchObject({ ...PAGE, totalItems: 2 });
    });

    it('is empty for an account that asked to be deleted', async () => {
      desk.storeAccount(UserMother.pendingDeletion(desk.registerGuest()));
      desk.addEntry('pending');

      await expect(list()).resolves.toEqual({
        data: [],
        pagination: { ...FIRST_PAGE, totalPages: 0, totalItems: 0 }
      });
      expect(desk.invitedEmailRepository.calls).toEqual([]);
    });
  });
});
