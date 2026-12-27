import type { Nullable } from '../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../shared/domain/types/UnknownRecord.js';

export interface EncrypterTool {
  hash(value: string): Promise<string>;
  compare(value: string, encryptedValue: string): Promise<boolean>;
  /**
   * Costs as much as `compare` and matches nothing: for paths without a stored
   * hash, so they take as long as a wrong password.
   */
  simulateCompare(value: string): Promise<void>;
  /** Signs the claims with this expiry, in whole seconds. */
  signToken(claims: UnknownRecord, expiresAt: Date): Promise<Nullable<string>>;
  verifyToken(token: string): Promise<Nullable<UnknownRecord>>;
}
