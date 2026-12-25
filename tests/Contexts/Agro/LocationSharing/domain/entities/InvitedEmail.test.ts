import { randomLocationId } from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import {
  InvitedEmail,
  type RequestedInvitation
} from '../../../../../../src/Contexts/Agro/LocationSharing/domain/entities/InvitedEmail.js';
import {
  randomUserId,
  type UserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { Email } from '../../../../../../src/Contexts/shared/domain/valueObject/Email.js';
import type { Nullable } from '../../../../../../src/shared/domain/types/Nullable.js';
import { InvitedEmailMother } from '../mothers/InvitedEmailMother.js';

const TWO_DAYS_LATER = new Date('2026-12-25T10:00:00.000Z');
const SEVEN_DAYS_AFTER_THAT = new Date('2027-01-01T10:00:00.000Z');
const { EXPIRES_AT } = InvitedEmailMother;

describe('InvitedEmail', () => {
  const accountId = randomUserId();
  const locationId = randomLocationId();
  const ownerId = randomUserId();
  const email = new Email('Person@Example.com');

  const requestOver = (
    stored: Nullable<InvitedEmail>,
    account: UserId | undefined,
    at = TWO_DAYS_LATER
  ): RequestedInvitation =>
    InvitedEmail.request({
      locationId,
      ownerId,
      email,
      accountId: account,
      stored,
      at
    });

  describe('requesting an invitation', () => {
    it('lasts 7 days from the request and holds the normalized email', () => {
      const { invitedEmail } = requestOver(null, undefined);

      expect(invitedEmail).toMatchObject({
        locationId,
        ownerId,
        email: 'person@example.com',
        sentAt: TWO_DAYS_LATER,
        expiresAt: SEVEN_DAYS_AFTER_THAT
      });
    });

    it.each<[string, () => Nullable<InvitedEmail>]>([
      ['a new email', () => null],
      ['an entry without invitation', InvitedEmailMother.withoutInvitation],
      ['a declined invitation', () => InvitedEmailMother.declined(accountId)],
      [
        'a pending invitation of an account that no longer has the email',
        () => InvitedEmailMother.pending(randomUserId())
      ]
    ])(
      'creates a pending invitation and notifies over %s with an active account',
      (_case, storedEntry) => {
        const stored = storedEntry();

        const { invitedEmail, mustNotify } = requestOver(stored, accountId);

        expect(invitedEmail.invitation).toMatchObject({
          accountId,
          status: 'pending'
        });
        expect(invitedEmail.invitation?.id).not.toBe(stored?.invitation?.id);
        expect(invitedEmail.id).toBe(stored?.id ?? invitedEmail.id);
        expect(mustNotify).toBe(true);
      }
    );

    it('renews the dates of a pending invitation without notifying again', () => {
      const stored = InvitedEmailMother.pending(accountId);

      const { invitedEmail, mustNotify } = requestOver(stored, accountId);

      expect(invitedEmail.id).toBe(stored.id);
      expect(invitedEmail.invitation).toEqual(stored.invitation);
      expect(invitedEmail.expiresAt).toEqual(SEVEN_DAYS_AFTER_THAT);
      expect(mustNotify).toBe(false);
    });

    it.each<[string, () => Nullable<InvitedEmail>]>([
      ['a new email', () => null],
      ['an entry without invitation', InvitedEmailMother.withoutInvitation],
      ['a pending invitation', () => InvitedEmailMother.pending(accountId)],
      ['a declined invitation', () => InvitedEmailMother.declined(accountId)]
    ])(
      'keeps no invitation and notifies nobody over %s without an active account',
      (_case, storedEntry) => {
        const stored = storedEntry();

        const { invitedEmail, mustNotify } = requestOver(stored, undefined);

        expect(invitedEmail.invitation).toBeUndefined();
        expect(invitedEmail.id).toBe(stored?.id ?? invitedEmail.id);
        expect(invitedEmail.expiresAt).toEqual(SEVEN_DAYS_AFTER_THAT);
        expect(mustNotify).toBe(false);
      }
    );

    it('treats an expired pending invitation as a new one but keeps the entry', () => {
      const stored = InvitedEmailMother.pending(accountId);

      const { invitedEmail, mustNotify } = requestOver(
        stored,
        accountId,
        EXPIRES_AT
      );

      expect(invitedEmail.id).toBe(stored.id);
      expect(invitedEmail.invitation?.id).not.toBe(stored.invitation?.id);
      expect(mustNotify).toBe(true);
    });
  });

  describe('answering an invitation', () => {
    it('gives the account access to the location when it accepts', () => {
      const entry = InvitedEmailMother.pending(accountId);

      const access = entry.accept(accountId, TWO_DAYS_LATER);

      expect(access).toMatchObject({
        locationId: entry.locationId,
        ownerId: entry.ownerId,
        editorId: accountId,
        since: TWO_DAYS_LATER
      });
    });

    it('changes only the status when it declines', () => {
      const entry = InvitedEmailMother.pending(accountId);

      const declined = entry.decline(accountId, TWO_DAYS_LATER);

      expect(declined).toEqual(
        new InvitedEmail({
          ...entry,
          invitation: { ...entry.invitation!, status: 'declined' }
        })
      );
    });

    it.each<[string, () => InvitedEmail, Date]>([
      ['expired', () => InvitedEmailMother.pending(accountId), EXPIRES_AT],
      [
        'declined',
        () => InvitedEmailMother.declined(accountId),
        TWO_DAYS_LATER
      ],
      [
        'addressed to another account',
        () => InvitedEmailMother.pending(),
        TWO_DAYS_LATER
      ],
      ['missing', () => InvitedEmailMother.withoutInvitation(), TWO_DAYS_LATER]
    ])('finds no invitation when it is %s', (_case, storedEntry, at) => {
      const entry = storedEntry();

      expect(() => entry.accept(accountId, at)).toThrow(
        DomainNotFoundException
      );
      expect(() => entry.decline(accountId, at)).toThrow(
        DomainNotFoundException
      );
    });
  });

  it('refuses to expire before it is sent', () => {
    expect(() =>
      InvitedEmailMother.withoutInvitation({
        expiresAt: InvitedEmailMother.SENT_AT
      })
    ).toThrow(InvalidArgumentException);
  });
});
