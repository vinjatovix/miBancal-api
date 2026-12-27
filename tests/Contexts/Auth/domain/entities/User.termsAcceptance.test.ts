import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import { EmailTokenMother } from '../mothers/EmailTokenMother.js';
import { UserMother } from '../mothers/UserMother.js';
import { UserSessionMother } from '../mothers/UserSessionMother.js';

// Tokens built by the mothers expire relative to the current time.
const AT = new Date();

type StateChange = [string, () => { user: User; change: (user: User) => void }];

const activationToken = EmailTokenMother.activation();
const resetToken = EmailTokenMother.passwordReset();

const STATE_CHANGES: StateChange[] = [
  [
    'activating the account',
    () => ({
      user: UserMother.pending({ token: activationToken }),
      change: (user) => user.activate(activationToken.tokenHash, AT)
    })
  ],
  [
    'changing the password',
    () => ({
      user: UserMother.active(),
      change: (user) =>
        user.changePassword(
          UserMother.otherPasswordHash(),
          UserSessionMother.of(user),
          AT
        )
    })
  ],
  [
    'resetting the password',
    () => ({
      user: UserMother.activeWithResetToken(resetToken),
      change: (user) =>
        user.resetPassword(
          resetToken.tokenHash,
          UserMother.otherPasswordHash(),
          AT
        )
    })
  ],
  [
    'issuing an email token',
    () => ({
      user: UserMother.active(),
      change: (user) =>
        user.issueEmailToken(EmailTokenMother.passwordReset(), AT)
    })
  ],
  [
    'linking a provider to an active account',
    () => ({
      user: UserMother.active(),
      change: (user) =>
        user.linkProvider(UserMother.randomGoogleAuthMethod(), AT)
    })
  ],
  [
    'securing a pending account with a provider',
    () => ({
      user: UserMother.pending(),
      change: (user) =>
        user.linkProvider(UserMother.randomGoogleAuthMethod(), AT)
    })
  ],
  [
    'changing the roles',
    () => ({
      user: UserMother.active(),
      change: (user) => user.changeRoles(['admin'], [], 'acting-admin', AT)
    })
  ]
];

describe('User terms acceptance', () => {
  it.each(STATE_CHANGES)(
    'should keep the recorded acceptance when %s',
    (_case, arrange) => {
      const { user: base, change } = arrange();
      const user = UserMother.withTermsAcceptance(base);
      const before = user.toPrimitives().termsAcceptance;

      change(user);

      expect(before).toBeDefined();
      expect(user.toPrimitives().termsAcceptance).toEqual(before);
    }
  );

  it.each(STATE_CHANGES)(
    'should add no acceptance to an account without one when %s',
    (_case, arrange) => {
      const { user: base, change } = arrange();
      const user = UserMother.withoutTermsAcceptance(base);

      change(user);

      expect('termsAcceptance' in user.toPrimitives()).toBe(false);
    }
  );
});
