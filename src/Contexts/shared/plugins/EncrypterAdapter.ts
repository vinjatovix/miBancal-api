import { randomBytes } from 'node:crypto';
import { compare as bcryptCompare, hash as bcryptHash } from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { getEnvs } from '../../../apps/agroApi/config/plugins/envs.plugin.js';
import type { Nullable } from '../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../shared/domain/types/UnknownRecord.js';
import { isRecord } from '../../../shared/domain/utils/isRecord.js';
import type { EncrypterTool } from './EncrypterTool.js';

const { sign, verify } = jwt;

/**
 * Built on first use with the configured cost; nobody knows its value. Kept as
 * a promise so concurrent first calls share one hash.
 */
let unusableHash: Promise<string> | undefined;

export class EncrypterAdapter implements EncrypterTool {
  async hash(password: string): Promise<string> {
    return bcryptHash(password, getEnvs().BCRYPT_SALT_ROUNDS);
  }

  async compare(password: string, hash: string): Promise<boolean> {
    return bcryptCompare(password, hash);
  }

  async simulateCompare(password: string): Promise<void> {
    unusableHash ??= this.hash(randomBytes(32).toString('base64url'));
    await bcryptCompare(password, await unusableHash);
  }

  async signToken(
    claims: UnknownRecord,
    expiresAt: Date
  ): Promise<Nullable<string>> {
    return new Promise((resolve) => {
      sign(
        { ...claims, exp: Math.floor(expiresAt.getTime() / 1000) },
        getEnvs().JWT_SECRET,
        (err: Error | null, token?: string) =>
          resolve(err ? null : (token ?? null))
      );
    });
  }

  async verifyToken(token: string): Promise<Nullable<UnknownRecord>> {
    return new Promise((resolve) => {
      verify(token, getEnvs().JWT_SECRET, (err, decoded) => {
        if (err || !isRecord(decoded)) {
          resolve(null);
          return;
        }

        resolve(decoded);
      });
    });
  }
}
