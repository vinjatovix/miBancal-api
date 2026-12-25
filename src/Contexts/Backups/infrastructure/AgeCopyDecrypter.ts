import { Decrypter } from 'age-encryption';

import type { CopyDecrypter } from '../application/index.js';
import {
  CopyNotDecryptedException,
  InvalidCopyKeyException
} from '../domain/index.js';

const PRIVATE_KEY_LINE = /^AGE-SECRET-KEY-\S+$/;

export type AgeCopyDecrypterDependencies = {
  /** The content of a key file, with the comments that `age-keygen` writes. */
  identityFile: string;
};

const privateKeyIn = (identityFile: string): string => {
  const keys = identityFile
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => PRIVATE_KEY_LINE.test(line));
  const [key] = keys;
  if (key === undefined || keys.length > 1) throw new InvalidCopyKeyException();

  return key;
};

export class AgeCopyDecrypter implements CopyDecrypter {
  private readonly decrypter = new Decrypter();

  constructor({ identityFile }: AgeCopyDecrypterDependencies) {
    const key = privateKeyIn(identityFile);
    try {
      this.decrypter.addIdentity(key);
    } catch {
      // The text of the library can hold the key, so it is not kept.
      throw new InvalidCopyKeyException();
    }
  }

  async decrypt(encrypted: Uint8Array): Promise<Uint8Array> {
    try {
      return await this.decrypter.decrypt(encrypted);
    } catch {
      throw new CopyNotDecryptedException();
    }
  }
}
