import { gunzipSync, gzipSync } from 'node:zlib';

import {
  IncompleteCopyException,
  InvalidCopyPackageException,
  InvalidManifestException
} from '../../../../src/Contexts/Backups/domain/index.js';
import { TarCopyPackage } from '../../../../src/Contexts/Backups/infrastructure/TarCopyPackage.js';
import {
  bsonDocument,
  copyContent,
  packagedCollection
} from '../__fixtures__/copies.js';
import {
  readTarFiles,
  type TarFile,
  writeTarFiles
} from '../__fixtures__/tarFiles.js';

const copyPackage = new TarCopyPackage();

const repack = async (
  change: (files: TarFile[]) => TarFile[]
): Promise<Uint8Array> =>
  writeTarFiles(
    change(await readTarFiles(await copyPackage.pack(copyContent())))
  );

const replaceContent =
  (name: string, content: Uint8Array | string) =>
  (files: TarFile[]): TarFile[] =>
    files.map((file) =>
      file.name === name ? { name, content: Buffer.from(content) } : file
    );

const add =
  (file: TarFile) =>
  (files: TarFile[]): TarFile[] => [...files, file];

const without =
  (name: string) =>
  (files: TarFile[]): TarFile[] =>
    files.filter((file) => file.name !== name);

describe('TarCopyPackage', () => {
  it('writes the layout of a dump directory, with the manifest first', async () => {
    const content = copyContent();

    const files = await readTarFiles(await copyPackage.pack(content));

    expect(files.map(({ name }) => name)).toEqual([
      'manifest.json',
      'agro/users.bson',
      'agro/users.metadata.json',
      'agro/empty.bson',
      'agro/empty.metadata.json'
    ]);
    expect(JSON.parse(Buffer.from(files[0]!.content).toString())).toEqual(
      content.manifest.toPrimitives()
    );
    expect(Buffer.from(files[1]!.content)).toEqual(
      Buffer.concat([bsonDocument(1), bsonDocument(2)])
    );
    expect(Buffer.from(files[2]!.content).toString()).toBe(
      packagedCollection().metadata
    );
  });

  it('opens what it packed', async () => {
    const content = copyContent();

    const opened = await copyPackage.open(await copyPackage.pack(content));

    expect(opened.manifest.toPrimitives()).toEqual(
      content.manifest.toPrimitives()
    );
    expect(
      opened.collections.map(({ name, documents, metadata }) => ({
        name,
        metadata,
        documents: documents.map((document) => new Uint8Array(document))
      }))
    ).toEqual(content.collections);
  });

  it('refuses to pack a collection whose name is a path', async () => {
    const content = copyContent([packagedCollection({ name: '../users' })]);

    await expect(copyPackage.pack(content)).rejects.toThrow(
      InvalidCopyPackageException
    );
  });

  it.each([
    ['documents', 'agro/users.bson'],
    ['metadata', 'agro/users.metadata.json'],
    ['documents of an empty collection', 'agro/empty.bson']
  ])('refuses a package without the %s', async (_case, name) => {
    await expect(copyPackage.open(await repack(without(name)))).rejects.toThrow(
      IncompleteCopyException
    );
  });

  it('refuses a package without a whole collection', async () => {
    const packed = await repack((files) =>
      files.filter(({ name }) => !name.startsWith('agro/empty'))
    );

    await expect(copyPackage.open(packed)).rejects.toThrow(
      IncompleteCopyException
    );
  });

  it('refuses a collection that the manifest does not list', async () => {
    const packed = await repack((files) => [
      ...files,
      { name: 'agro/extra.bson', content: bsonDocument(1) },
      {
        name: 'agro/extra.metadata.json',
        content: Buffer.from('{"indexes":[]}')
      }
    ]);

    await expect(copyPackage.open(packed)).rejects.toThrow(
      IncompleteCopyException
    );
  });

  it('refuses documents that changed', async () => {
    const packed = await repack(
      replaceContent(
        'agro/users.bson',
        Buffer.concat([bsonDocument(1), bsonDocument(3)])
      )
    );

    await expect(copyPackage.open(packed)).rejects.toThrow(
      IncompleteCopyException
    );
  });

  it.each([
    ['documents cut in the middle', bsonDocument(1).subarray(0, 9)],
    ['a document with an impossible size', Buffer.from([1, 0, 0, 0, 0])],
    ['a size cut in the middle', Buffer.from([5, 0])]
  ])('refuses %s', async (_case, content) => {
    const packed = await repack(replaceContent('agro/users.bson', content));

    await expect(copyPackage.open(packed)).rejects.toThrow(
      InvalidCopyPackageException
    );
  });

  it.each([
    'extra.bson',
    '../extra.bson',
    '/agro/extra.bson',
    'other/extra.bson',
    'agro/deep/extra.bson',
    'agro/..bson',
    'agro/notes.txt'
  ])('refuses the entry %s, outside the layout', async (name) => {
    const packed = await repack(add({ name, content: bsonDocument(1) }));

    await expect(copyPackage.open(packed)).rejects.toThrow(
      InvalidCopyPackageException
    );
  });

  it('refuses the same file twice', async () => {
    const packed = await repack(
      add({ name: 'agro/users.bson', content: bsonDocument(1) })
    );

    await expect(copyPackage.open(packed)).rejects.toThrow(
      InvalidCopyPackageException
    );
  });

  it('refuses a link', async () => {
    const packed = await repack(
      add({
        name: 'agro/link.bson',
        content: new Uint8Array(),
        type: 'symlink'
      })
    );

    await expect(copyPackage.open(packed)).rejects.toThrow(
      InvalidCopyPackageException
    );
  });

  it('refuses a package that does not start with its manifest', async () => {
    const packed = await repack((files) => [...files.slice(1), files[0]!]);

    await expect(copyPackage.open(packed)).rejects.toThrow(
      InvalidCopyPackageException
    );
  });

  it.each(['not json', '{"formatVersion":2}'])(
    'refuses the manifest %s',
    async (manifest) => {
      const packed = await repack(replaceContent('manifest.json', manifest));

      await expect(copyPackage.open(packed)).rejects.toThrow(
        InvalidManifestException
      );
    }
  );

  it('refuses compressed content that is cut', async () => {
    const packed = await copyPackage.pack(copyContent());

    await expect(
      copyPackage.open(packed.subarray(0, packed.length - 20))
    ).rejects.toThrow(InvalidCopyPackageException);
  });

  it('refuses files that are cut', async () => {
    const files = gunzipSync(await copyPackage.pack(copyContent()));

    await expect(
      copyPackage.open(gzipSync(files.subarray(0, 700)))
    ).rejects.toThrow(InvalidCopyPackageException);
  });
});
