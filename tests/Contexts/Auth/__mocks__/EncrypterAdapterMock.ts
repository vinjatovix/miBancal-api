import { jest, expect } from '@jest/globals';
import type { EncrypterAdapter } from '../../../../src/Contexts/shared/plugins/EncrypterAdapter.js';
import type { Nullable } from '../../../../src/shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../src/shared/domain/types/UnknownRecord.js';
import { EmailMother } from '../../shared/domain/mothers/EmailMother.js';
import { random } from '../../shared/fixtures/index.js';

interface Options {
  login?: boolean;
  token?: boolean;
}

/** What `hash` returns for any value. */
export const MOCK_PASSWORD_HASH =
  // eslint-disable-next-line sonarjs/no-hardcoded-passwords -- test fixture credential, not a real secret
  '$2a$12$mZgfH4D7z4dZcZHDKyogqOOnEWS6XHLdczPJktzD88djpvlr3Bq1C';

const DEFAULT_OPTIONS: Options = {
  login: false,
  token: false
};

export class EncrypterAdapterMock implements EncrypterAdapter {
  private readonly hashMock: jest.Mock<(password: string) => Promise<string>>;
  private readonly compareMock: jest.Mock<
    (value: string, encryptedValue: string) => Promise<boolean>
  >;
  private readonly simulateCompareMock = jest
    .fn<(value: string) => Promise<void>>()
    .mockResolvedValue(undefined);
  private readonly signTokenMock = jest
    .fn<(claims: UnknownRecord, expiresAt: Date) => Promise<Nullable<string>>>()
    .mockResolvedValue(random.word());
  private readonly verifyTokenMock: jest.Mock<
    (token: string) => Promise<Nullable<UnknownRecord>>
  >;

  constructor({ login, token }: Options = DEFAULT_OPTIONS) {
    this.hashMock = jest
      .fn<(password: string) => Promise<string>>()
      .mockResolvedValue(MOCK_PASSWORD_HASH);
    this.compareMock = jest
      .fn<(value: string, encryptedValue: string) => Promise<boolean>>()
      .mockResolvedValue(login ?? false);
    this.verifyTokenMock = token
      ? jest
          .fn<(token: string) => Promise<Nullable<UnknownRecord>>>()
          .mockResolvedValue({ email: EmailMother.random().value })
      : jest
          .fn<(token: string) => Promise<Nullable<UnknownRecord>>>()
          .mockResolvedValue(null);
  }

  hash(password: string): Promise<string> {
    return this.hashMock(password);
  }

  assertHashHasBeenCalledWith(expected: string): void {
    expect(this.hashMock).toHaveBeenCalledWith(expected);
  }

  compare(value: string, encryptedValue: string): Promise<boolean> {
    return this.compareMock(value, encryptedValue);
  }

  simulateCompare(value: string): Promise<void> {
    return this.simulateCompareMock(value);
  }

  assertSimulateCompareHasBeenCalledWith(expectedValue: string): void {
    expect(this.simulateCompareMock).toHaveBeenCalledWith(expectedValue);
  }

  assertCompareHasBeenCalledWith(
    expectedValue: string,
    expectedEncryptedValue: string
  ): void {
    expect(this.compareMock).toHaveBeenCalledWith(
      expectedValue,
      expectedEncryptedValue
    );
  }

  signToken(claims: UnknownRecord, expiresAt: Date): Promise<Nullable<string>> {
    return this.signTokenMock(claims, expiresAt);
  }

  setSignedToken(token: Nullable<string>): void {
    this.signTokenMock.mockResolvedValue(token);
  }

  /** Claims and expiry of the only signed token. */
  onlySigned(): { claims: UnknownRecord; expiresAt: Date } {
    expect(this.signTokenMock).toHaveBeenCalledTimes(1);
    const [claims, expiresAt] = this.signTokenMock.mock.calls[0] ?? [];
    if (!claims || !expiresAt) throw new TypeError('No token was signed');

    return { claims, expiresAt };
  }

  assertNothingSigned(): void {
    expect(this.signTokenMock).not.toHaveBeenCalled();
  }

  setVerifiedClaims(claims: Nullable<UnknownRecord>): void {
    this.verifyTokenMock.mockResolvedValue(claims);
  }

  verifyToken(token: string): Promise<Nullable<UnknownRecord>> {
    return this.verifyTokenMock(token);
  }

  assertVerifyTokenHasBeenCalledWith(expected: string): void {
    expect(this.verifyTokenMock).toHaveBeenCalledWith(expected);
  }
}
