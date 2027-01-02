import { compare, hash } from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Mock } from 'vitest';

vi.mock('bcryptjs', () => ({
  compare: vi.fn(),
  hash: vi.fn()
}));

vi.mock('jsonwebtoken', () => ({
  __esModule: true,
  default: {
    sign: vi.fn(),
    verify: vi.fn()
  }
}));

import { getEnvs } from '../../../../src/apps/agroApi/config/plugins/envs.plugin.js';
import { EncrypterAdapter } from '../../../../src/Contexts/shared/plugins/EncrypterAdapter.js';
import type { UnknownRecord } from '../../../../src/shared/domain/types/UnknownRecord.js';

describe('EncrypterAdapter', () => {
  // Overloaded with a callback form, so MockedFunction would type them as void.
  const mockedHash = hash as unknown as Mock;
  const mockedCompare = compare as unknown as Mock;
  const mockedJwt = jwt as unknown as {
    sign: Mock;
    verify: Mock;
  };

  let adapter: EncrypterAdapter;

  beforeEach(() => {
    vi.clearAllMocks();
    adapter = new EncrypterAdapter();
  });

  describe('hash', () => {
    it('should hash a password with the configured cost', async () => {
      mockedHash.mockResolvedValue('hashed-password');

      const result = await adapter.hash('plain-password');

      expect(result).toBe('hashed-password');
      expect(mockedHash).toHaveBeenCalledWith(
        'plain-password',
        getEnvs().BCRYPT_SALT_ROUNDS
      );
    });
  });

  describe('compare', () => {
    it.each([true, false])(
      'should resolve %s as bcrypt does',
      async (matches) => {
        mockedCompare.mockResolvedValue(matches);

        const result = await adapter.compare(
          'plain-password',
          'hashed-password'
        );

        expect(result).toBe(matches);
        expect(mockedCompare).toHaveBeenCalledWith(
          'plain-password',
          'hashed-password'
        );
      }
    );
  });

  describe('simulateCompare', () => {
    it('should compare against one hash built once with the configured cost, even on concurrent first calls', async () => {
      mockedHash.mockResolvedValue('unusable-hash');
      mockedCompare.mockResolvedValue(false);

      await Promise.all([
        adapter.simulateCompare('first-password'),
        new EncrypterAdapter().simulateCompare('second-password')
      ]);

      expect(mockedHash).toHaveBeenCalledTimes(1);
      expect(mockedHash).toHaveBeenCalledWith(
        expect.any(String),
        getEnvs().BCRYPT_SALT_ROUNDS
      );
      expect(mockedCompare).toHaveBeenCalledWith(
        'first-password',
        'unusable-hash'
      );
      expect(mockedCompare).toHaveBeenCalledWith(
        'second-password',
        'unusable-hash'
      );
    });
  });

  describe('signToken', () => {
    const answerSign = (error: Error | null, token?: string): void => {
      mockedJwt.sign.mockImplementation(
        (
          _payload: UnknownRecord,
          _secret: string,
          callback: (err: Error | null, token?: string) => void
        ) => callback(error, token)
      );
    };

    it('should sign the claims with the given expiry in whole seconds', async () => {
      answerSign(null, 'signed-token');
      const expiresAt = new Date('2026-12-25T12:00:00.999Z');

      await expect(adapter.signToken({ sid: 'a' }, expiresAt)).resolves.toBe(
        'signed-token'
      );

      expect(mockedJwt.sign).toHaveBeenCalledWith(
        { sid: 'a', exp: Date.parse('2026-12-25T12:00:00.000Z') / 1000 },
        getEnvs().JWT_SECRET,
        expect.any(Function)
      );
    });

    it('should resolve null when the signature fails', async () => {
      answerSign(new Error('sign failed'));

      await expect(
        adapter.signToken({ sid: 'a' }, new Date())
      ).resolves.toBeNull();
    });
  });

  describe('verifyToken', () => {
    it('should resolve decoded payload when jwt verify succeeds', async () => {
      const decoded = { sub: 'user-id', role: 'admin' };

      mockedJwt.verify.mockImplementation(
        (
          _token: string,
          _secret: string,
          callback: (err: Error | null, decoded?: object) => void
        ) => callback(null, decoded)
      );

      const result = await adapter.verifyToken('valid-token');

      expect(result).toEqual(decoded);
      expect(mockedJwt.verify).toHaveBeenCalledWith(
        'valid-token',
        expect.any(String),
        expect.any(Function)
      );
    });

    it('should resolve null when jwt verify fails', async () => {
      mockedJwt.verify.mockImplementation(
        (
          _token: string,
          _secret: string,
          callback: (err: Error | null, decoded?: object) => void
        ) => callback(new Error('verify failed'))
      );

      const result = await adapter.verifyToken('invalid-token');

      expect(result).toBeNull();
    });

    it('should resolve null when jwt verify returns a string payload', async () => {
      mockedJwt.verify.mockImplementation(
        (
          _token: string,
          _secret: string,
          callback: (err: Error | null, decoded?: string) => void
        ) => callback(null, 'decoded-as-string')
      );

      const result = await adapter.verifyToken('valid-token');

      expect(result).toBeNull();
    });
  });
});
