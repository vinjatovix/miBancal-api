import type { AccountNotifier } from '../../../../src/Contexts/Auth/application/notifications/index.js';
import type { AuthProvider } from '../../../../src/Contexts/Auth/domain/value-objects/types/index.js';
import type { Email } from '../../../../src/Contexts/shared/domain/valueObject/index.js';

export class AccountNotifierMock implements AccountNotifier {
  readonly activation = vi.fn<(...args: [Email, string]) => void>();
  readonly registrationAttempt = vi.fn<(...args: [Email]) => void>();
  readonly providerLinked =
    vi.fn<(...args: [Email, AuthProvider, Date]) => void>();
  readonly passwordReset = vi.fn<(...args: [Email, string]) => void>();
  readonly passwordChanged = vi.fn<(...args: [Email]) => void>();

  assertActivationSentTo(email: Email, token: string): void {
    expect(this.activation).toHaveBeenCalledTimes(1);
    expect(this.activation).toHaveBeenCalledWith(email, token);
  }

  assertRegistrationAttemptSentTo(email: Email): void {
    expect(this.registrationAttempt).toHaveBeenCalledTimes(1);
    expect(this.registrationAttempt).toHaveBeenCalledWith(email);
  }

  assertProviderLinkedSentTo(email: Email, provider: AuthProvider): void {
    expect(this.providerLinked).toHaveBeenCalledTimes(1);
    expect(this.providerLinked).toHaveBeenCalledWith(
      email,
      provider,
      expect.any(Date)
    );
  }

  assertPasswordResetSentTo(email: Email, token: string): void {
    expect(this.passwordReset).toHaveBeenCalledTimes(1);
    expect(this.passwordReset).toHaveBeenCalledWith(email, token);
  }

  assertPasswordChangedSentTo(email: Email): void {
    expect(this.passwordChanged).toHaveBeenCalledTimes(1);
    expect(this.passwordChanged).toHaveBeenCalledWith(email);
  }

  assertNothingSent(): void {
    expect(this.activation).not.toHaveBeenCalled();
    expect(this.registrationAttempt).not.toHaveBeenCalled();
    expect(this.providerLinked).not.toHaveBeenCalled();
    expect(this.passwordReset).not.toHaveBeenCalled();
    expect(this.passwordChanged).not.toHaveBeenCalled();
  }
}
