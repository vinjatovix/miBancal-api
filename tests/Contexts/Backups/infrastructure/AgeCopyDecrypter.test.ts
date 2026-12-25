import {
  CopyNotDecryptedException,
  InvalidCopyKeyException
} from '../../../../src/Contexts/Backups/domain/index.js';
import { AgeCopyDecrypter } from '../../../../src/Contexts/Backups/infrastructure/AgeCopyDecrypter.js';
import { AgeCopyEncrypter } from '../../../../src/Contexts/Backups/infrastructure/AgeCopyEncrypter.js';
import { ageKeyPair, type AgeKeyPair } from '../__fixtures__/ageKeyPair.js';

const CONTENT = Buffer.from('grower@example.com grows tomatoes');

const keygenFile = ({ identity, recipient }: AgeKeyPair): string =>
  [
    '# created: 2026-12-25T10:00:00+01:00',
    `# public key: ${recipient}`,
    identity,
    ''
  ].join('\n');

const errorOf = async (work: () => unknown): Promise<Error> => {
  try {
    await work();
  } catch (error: unknown) {
    if (error instanceof Error) return error;
  }
  throw new TypeError('Nothing was refused');
};

describe('AgeCopyDecrypter', () => {
  let keyPair: AgeKeyPair;
  let encrypted: Uint8Array;

  beforeAll(async () => {
    keyPair = await ageKeyPair();
    encrypted = await new AgeCopyEncrypter({
      recipient: keyPair.recipient
    }).encrypt(CONTENT);
  });

  const decrypterWith = (identityFile: string): AgeCopyDecrypter =>
    new AgeCopyDecrypter({ identityFile });

  it('opens a copy with the file that age-keygen writes', async () => {
    const opened = await decrypterWith(keygenFile(keyPair)).decrypt(encrypted);

    expect(Buffer.from(opened)).toEqual(CONTENT);
  });

  it('opens a copy with a file that has only the key', async () => {
    const opened = await decrypterWith(keyPair.identity).decrypt(encrypted);

    expect(Buffer.from(opened)).toEqual(CONTENT);
  });

  it('refuses a copy made for another key', async () => {
    const other = await ageKeyPair();

    const error = await errorOf(() =>
      decrypterWith(other.identity).decrypt(encrypted)
    );

    expect(error).toBeInstanceOf(CopyNotDecryptedException);
    expect(`${error.message}${error.stack}`).not.toContain(other.identity);
  });

  it('refuses a cut copy', async () => {
    await expect(
      decrypterWith(keyPair.identity).decrypt(encrypted.subarray(0, -1))
    ).rejects.toBeInstanceOf(CopyNotDecryptedException);
  });

  it('refuses a copy with one changed byte', async () => {
    const changed = Uint8Array.from(encrypted);
    changed[changed.length - 1] = (changed.at(-1) ?? 0) ^ 1;

    await expect(
      decrypterWith(keyPair.identity).decrypt(changed)
    ).rejects.toBeInstanceOf(CopyNotDecryptedException);
  });

  it.each([
    ['nothing', () => ''],
    ['only the public key', () => keyPair.recipient],
    ['a cut key', () => keyPair.identity.slice(0, -1)],
    ['two keys', () => `${keyPair.identity}\n${keyPair.identity}`]
  ])('refuses a file with %s, without showing it', async (_case, file) => {
    const error = await errorOf(() => decrypterWith(file()));

    expect(error).toBeInstanceOf(InvalidCopyKeyException);
    expect(`${error.message}${error.stack}`).not.toContain(
      keyPair.identity.slice(0, 40)
    );
  });
});
