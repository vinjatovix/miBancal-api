import { Encrypter } from 'age-encryption';

import type { CopyEncrypter } from '../application/index.js';

const POST_QUANTUM_PREFIX = 'age1pq1';

export type AgeCopyEncrypterDependencies = {
  /** The public key; it cannot open what it encrypts. */
  recipient: string;
};

export const isPostQuantumRecipient = (text: string): boolean => {
  if (!text.startsWith(POST_QUANTUM_PREFIX)) return false;
  try {
    new Encrypter().addRecipient(text);
    return true;
  } catch {
    return false;
  }
};

export class AgeCopyEncrypter implements CopyEncrypter {
  private readonly encrypter = new Encrypter();

  constructor({ recipient }: AgeCopyEncrypterDependencies) {
    this.encrypter.addRecipient(recipient);
  }

  encrypt(content: Uint8Array): Promise<Uint8Array> {
    return this.encrypter.encrypt(content);
  }
}
