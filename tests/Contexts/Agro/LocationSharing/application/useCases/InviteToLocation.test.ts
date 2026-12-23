import { InviteToLocation } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/InviteToLocation.js';
import type { InvitedEmailForOwner } from '../../../../../../src/Contexts/Agro/LocationSharing/application/useCases/types/InvitedEmailForOwner.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainForbiddenException,
  DomainNotFoundException,
  DomainTooManyRequestsException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { UserMother } from '../../../../Auth/domain/mothers/UserMother.js';
import { InvitedEmailMother } from '../../domain/mothers/InvitedEmailMother.js';
import { GUEST_EMAIL, SharingDesk } from '../../fixtures/SharingDesk.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

describe('InviteToLocation', () => {
  let desk: SharingDesk;

  const invite = (
    email = GUEST_EMAIL,
    user: UserSessionInfo = desk.garden.owner,
    locationId: string = desk.garden.shared.id
  ): Promise<InvitedEmailForOwner> =>
    new InviteToLocation(desk.dependencies()).execute(
      { locationId, email },
      user
    );

  const counted = (user = desk.garden.owner): number =>
    desk.invitationQuotaRepository.requestsOf(user.id).length;

  const expireStoredEntry = (): void => {
    const sentAt = new Date(desk.now.getTime() - WEEK_MS - 1);
    desk.addEntry('pending', {
      sentAt,
      expiresAt: new Date(sentAt.getTime() + WEEK_MS)
    });
  };

  const states: Array<[string, () => unknown]> = [
    ['an active account', () => desk.registerGuest()],
    [
      'an account that is not activated',
      () => desk.storeAccount(UserMother.pending())
    ],
    [
      'an account that asked to be deleted',
      () => desk.storeAccount(UserMother.pendingDeletion())
    ],
    ['no account', () => undefined],
    [
      'a pending invitation',
      () => {
        desk.registerGuest();
        desk.addEntry('pending');
      }
    ],
    [
      'a declined invitation',
      () => {
        desk.registerGuest();
        desk.addEntry('declined');
      }
    ],
    [
      'an earlier entry without account',
      () => desk.addEntry('withoutInvitation')
    ],
    [
      'an expired entry',
      () => {
        desk.registerGuest();
        expireStoredEntry();
      }
    ]
  ];

  beforeEach(() => {
    desk = new SharingDesk();
  });

  it('stores a pending invitation for an active account and notifies once', async () => {
    desk.registerGuest();

    const answer = await invite();

    const [entry] = desk.invitedEmailRepository.stored();
    expect(entry).toMatchObject({
      id: answer.id,
      invitation: { accountId: desk.guest.id, status: 'pending' }
    });
    expect(desk.locationInvitationNotifier.invited.mock.calls).toEqual([
      [
        {
          to: GUEST_EMAIL,
          invitedBy: desk.garden.owner.username,
          locationName: desk.garden.shared.name
        }
      ]
    ]);
  });

  it.each(states)(
    'answers only the entry and its dates for an email with %s',
    async (_state, arrange) => {
      arrange();

      const answer = await invite();

      expect(answer).toEqual({
        id: desk.invitedEmailRepository.stored()[0]?.id,
        email: GUEST_EMAIL,
        sentAt: desk.now,
        expiresAt: new Date(desk.now.getTime() + WEEK_MS)
      });
      expect(desk.invitedEmailRepository.stored()).toHaveLength(1);
    }
  );

  it.each(states)(
    'runs the same operations in the same order for an email with %s',
    async (_state, arrange) => {
      arrange();
      const { garden, unitOfWork, invitedEmailRepository } = desk;
      const guard = unitOfWork.trace('guard', () => Promise.resolve(true));
      const replace = unitOfWork.trace(
        'replace',
        invitedEmailRepository.replace.bind(invitedEmailRepository)
      );
      const operations = [
        jest
          .spyOn(garden.locationRepository, 'reserveSharingGuard')
          .mockImplementation(guard),
        jest.spyOn(garden.locationAccessRepository, 'findAllByLocation'),
        jest.spyOn(desk.accountNameReader, 'emailsOf'),
        jest.spyOn(desk.authRepository, 'search'),
        jest.spyOn(invitedEmailRepository, 'findStoredByLocationAndEmail'),
        jest
          .spyOn(invitedEmailRepository, 'replace')
          .mockImplementation(replace)
      ];

      await invite();

      const order = operations.map(
        (operation) => operation.mock.invocationCallOrder
      );
      expect(order.every((calls) => calls.length === 1)).toBe(true);
      expect(order.flat()).toEqual(order.flat().toSorted((a, b) => a - b));
      expect(invitedEmailRepository.calls).toEqual([
        'findStoredByLocationAndEmail',
        'replace'
      ]);
      expect(unitOfWork.tracedCalls).toEqual([
        { name: 'guard', insideUnit: true, unit: 1 },
        { name: 'replace', insideUnit: true, unit: 1 }
      ]);
    }
  );

  it.each([
    ['a pending invitation', 'pending', 0],
    ['a declined invitation', 'declined', 1]
  ] as const)(
    'notifies again only when needed for %s',
    async (_state, kind, notices) => {
      desk.registerGuest();
      desk.addEntry(kind);

      await invite();

      expect(desk.locationInvitationNotifier.invited).toHaveBeenCalledTimes(
        notices
      );
    }
  );

  it('notifies once when the unit of work is retried', async () => {
    desk.registerGuest();
    desk.unitOfWork.retryWorkOnce();
    // A real retry starts from the state before the first attempt.
    jest
      .spyOn(desk.invitedEmailRepository, 'findStoredByLocationAndEmail')
      .mockResolvedValue(null);

    await invite();

    expect(desk.locationInvitationNotifier.invited).toHaveBeenCalledTimes(1);
  });

  it('notifies nobody when the change is not stored', async () => {
    desk.registerGuest();
    desk.unitOfWork.failCommitWith(new TypeError('no commit'));

    await expect(invite()).rejects.toThrow(TypeError);

    expect(desk.locationInvitationNotifier.invited).not.toHaveBeenCalled();
  });

  it('counts the request outside the unit of work', async () => {
    const admit = jest.spyOn(desk.invitationQuotaRepository, 'admitRequest');
    admit.mockImplementation(() => {
      expect(desk.unitOfWork.isInsideUnit()).toBe(false);
      return Promise.resolve(true);
    });

    await invite();

    expect(admit).toHaveBeenCalledWith(desk.garden.owner.id, desk.now);
  });

  it('does not count what a stranger or an editor asks for', async () => {
    const { stranger, editor } = desk.garden;

    await expect(invite(GUEST_EMAIL, stranger)).rejects.toThrow(
      DomainNotFoundException
    );
    await expect(invite(GUEST_EMAIL, editor)).rejects.toThrow(
      DomainForbiddenException
    );

    expect([counted(stranger), counted(editor)]).toEqual([0, 0]);
  });

  it('refuses the eleventh request before looking at the email', async () => {
    for (let request = 1; request <= 10; request += 1) await invite();

    await expect(invite(desk.garden.owner.email)).rejects.toThrow(
      DomainTooManyRequestsException
    );
  });

  it.each([
    ['their own', 'garden-owner@example.com'],
    ['their own in capitals', 'Garden-Owner@Example.com'],
    ['a refused domain', 'guest@mailinator.com']
  ])(
    'refuses %s email, counts it and does not repeat the address',
    async (_case, email) => {
      const refusal: unknown = await invite(email).catch(
        (error: unknown) => error
      );

      expect(refusal).toBeInstanceOf(InvalidArgumentException);
      expect(refusal).toHaveProperty('errors.email');
      expect(JSON.stringify(refusal) + String(refusal)).not.toContain(email);
      expect(counted()).toBe(1);
      expect(desk.invitedEmailRepository.stored()).toEqual([]);
    }
  );

  it('refuses a current editor before the limit of editors', async () => {
    desk.fillEditors(10);

    await expect(invite(desk.garden.editor.email)).rejects.toMatchObject({
      errors: { conflictType: 'alreadyEditor' }
    });
    expect(counted()).toBe(1);
  });

  it('admits the tenth editor and refuses the next one', async () => {
    desk.fillEditors(9);
    await expect(invite()).resolves.toBeDefined();

    desk.fillEditors(2);

    await expect(invite()).rejects.toMatchObject({
      errors: { conflictType: 'editorLimitReached' }
    });
  });

  it('does not find a location deleted after it was opened', async () => {
    jest
      .spyOn(desk.garden.locationRepository, 'reserveSharingGuard')
      .mockResolvedValue(false);

    await expect(invite()).rejects.toThrow(DomainNotFoundException);
    expect(desk.invitedEmailRepository.stored()).toEqual([]);
  });

  it('keeps the id of the entry when it is invited again', async () => {
    const entry = desk.addEntry('withoutInvitation', {
      sentAt: InvitedEmailMother.SENT_AT
    });

    await expect(invite()).resolves.toMatchObject({ id: entry.id });
  });
});
