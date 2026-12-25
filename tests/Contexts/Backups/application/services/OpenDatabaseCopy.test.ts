import { OpenDatabaseCopy } from '../../../../../src/Contexts/Backups/application/services/OpenDatabaseCopy.js';
import { CopyNotFoundException } from '../../../../../src/Contexts/Backups/domain/index.js';
import { copyContent } from '../../__fixtures__/copies.js';

const OLDER = 'agro-20261224T031500Z-ffffffff.tar.gz.age';
const NEWER = 'agro-20261225T031500Z-00000000.tar.gz.age';
const ENCRYPTED = Buffer.from('encrypted');
const PACKED = Buffer.from('packed');

const buildHarness = (names: string[] = [NEWER, OLDER, 'notes.txt']) => {
  const content = copyContent();
  const download = jest.fn((_name: string) => Promise.resolve(ENCRYPTED));
  const decrypt = jest.fn((_encrypted: Uint8Array) => Promise.resolve(PACKED));
  const open = jest.fn((_packed: Uint8Array) => Promise.resolve(content));
  const service = new OpenDatabaseCopy({
    copyStorage: { listNames: () => Promise.resolve(names), download },
    copyDecrypter: { decrypt },
    copyPackage: { open }
  });

  return { service, content, download, decrypt, open };
};

describe('OpenDatabaseCopy', () => {
  it('opens the most recent copy when none is named', async () => {
    const { service, content, download, decrypt, open } = buildHarness();

    await expect(service.execute()).resolves.toEqual({
      name: NEWER,
      ...content
    });
    expect(download).toHaveBeenCalledWith(NEWER);
    expect(decrypt).toHaveBeenCalledWith(ENCRYPTED);
    expect(open).toHaveBeenCalledWith(PACKED);
  });

  it('opens the named copy, also when it is not the most recent one', async () => {
    const { service, download } = buildHarness();

    await expect(service.execute(OLDER)).resolves.toMatchObject({
      name: OLDER
    });
    expect(download).toHaveBeenCalledWith(OLDER);
  });

  it.each(['agro-20261223T031500Z-ffffffff.tar.gz.age', 'notes.txt', 'latest'])(
    'refuses %s, which is not a stored copy',
    async (name) => {
      const { service, download } = buildHarness();

      await expect(service.execute(name)).rejects.toBeInstanceOf(
        CopyNotFoundException
      );
      expect(download).not.toHaveBeenCalled();
    }
  );

  it('refuses a storage without copies', async () => {
    const { service } = buildHarness(['notes.txt']);

    await expect(service.execute()).rejects.toBeInstanceOf(
      CopyNotFoundException
    );
  });
});
