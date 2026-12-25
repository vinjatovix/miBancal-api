import { Decrypter } from 'age-encryption';

import {
  AgeCopyEncrypter,
  isPostQuantumRecipient
} from '../../../../src/Contexts/Backups/infrastructure/AgeCopyEncrypter.js';
import { ageKeyPair, type AgeKeyPair } from '../__fixtures__/ageKeyPair.js';

// The example of the age documentation.
const X25519_RECIPIENT =
  'age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p';
const CONTENT = Buffer.from('grower@example.com grows tomatoes');

describe('AgeCopyEncrypter', () => {
  let keyPair: AgeKeyPair;

  beforeAll(async () => {
    keyPair = await ageKeyPair();
  });

  it('gives content that nobody can read without the key', async () => {
    const encrypted = await new AgeCopyEncrypter({
      recipient: keyPair.recipient
    }).encrypt(CONTENT);

    const text = Buffer.from(encrypted).toString('latin1');
    expect(text.startsWith('age-encryption.org/v1')).toBe(true);
    expect(text).not.toMatch(/grower|example|tomatoes/);
  });

  it('gives content that its key opens', async () => {
    const encrypted = await new AgeCopyEncrypter({
      recipient: keyPair.recipient
    }).encrypt(CONTENT);
    const decrypter = new Decrypter();
    decrypter.addIdentity(keyPair.identity);

    expect(Buffer.from(await decrypter.decrypt(encrypted))).toEqual(CONTENT);
  });

  describe('recognising a public key', () => {
    it('accepts a post-quantum one', () => {
      expect(isPostQuantumRecipient(keyPair.recipient)).toBe(true);
    });

    it('refuses a private key', () => {
      expect(isPostQuantumRecipient(keyPair.identity)).toBe(false);
    });

    it('refuses one that is cut or has a changed character', () => {
      const { recipient } = keyPair;
      const last = recipient.endsWith('q') ? 'p' : 'q';

      expect(isPostQuantumRecipient(recipient.slice(0, -1))).toBe(false);
      expect(isPostQuantumRecipient(`${recipient.slice(0, -1)}${last}`)).toBe(
        false
      );
    });

    it('refuses the older type of key', () => {
      expect(isPostQuantumRecipient(X25519_RECIPIENT)).toBe(false);
    });
  });
});
