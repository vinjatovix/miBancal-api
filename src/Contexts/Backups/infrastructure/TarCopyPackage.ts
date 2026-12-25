import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';

import { extract, pack } from 'tar-stream';

import {
  type CopyContent,
  type CopyPackage,
  type PackagedCollection,
  summarizeCollection
} from '../application/index.js';
import {
  CopyManifest,
  IncompleteCopyException,
  InvalidCopyPackageException,
  InvalidManifestException
} from '../domain/index.js';

type File = { path: string; content: Buffer };

type CollectionFiles = { documents?: Buffer; metadata?: Buffer };

const MANIFEST_PATH = 'manifest.json';
const COLLECTION_PATH =
  /^(?<folder>[^/]+)\/(?<name>[^/]+)\.(?<kind>bson|metadata\.json)$/;
const RELATIVE_NAMES: ReadonlySet<string> = new Set(['.', '..']);

const SIZE_BYTES = 4;
const MIN_DOCUMENT_BYTES = 5;

const compress = promisify(gzip);
const decompress = promisify(gunzip);

const collect = async (stream: AsyncIterable<unknown>): Promise<Buffer> => {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk as Uint8Array);

  return Buffer.concat(chunks);
};

const splitDocuments = (name: string, content: Buffer): Buffer[] => {
  const documents: Buffer[] = [];
  let start = 0;
  while (start < content.length) {
    const hasSize = content.length - start >= SIZE_BYTES;
    const size = hasSize ? content.readInt32LE(start) : 0;
    const end = start + size;
    if (size < MIN_DOCUMENT_BYTES || end > content.length) {
      throw new InvalidCopyPackageException(`${name} has a cut document`);
    }
    documents.push(content.subarray(start, end));
    start = end;
  }

  return documents;
};

/** The layout of a `mongodump` directory. Everything stays in memory. */
export class TarCopyPackage implements CopyPackage {
  async pack({ manifest, collections }: CopyContent): Promise<Uint8Array> {
    const writer = pack();
    const add = (path: string, content: Buffer): void => {
      writer.entry({ name: path, mtime: manifest.createdAt }, content);
    };

    add(
      MANIFEST_PATH,
      Buffer.from(JSON.stringify(manifest.toPrimitives(), undefined, 2))
    );
    for (const { name, documents, metadata } of collections) {
      const path = `${manifest.database}/${name}`;
      this.collectionOf(`${path}.bson`, manifest.database);
      add(`${path}.bson`, Buffer.concat(documents));
      add(`${path}.metadata.json`, Buffer.from(metadata));
    }
    writer.finalize();

    return compress(await collect(writer));
  }

  async open(packed: Uint8Array): Promise<CopyContent> {
    const [first, ...others] = await this.readFiles(packed);
    if (first?.path !== MANIFEST_PATH) {
      throw new InvalidCopyPackageException('its first file is not a manifest');
    }

    const manifest = this.readManifest(first.content);
    const collections = this.readCollections(others, manifest.database);
    manifest.assertComplete(collections.map(summarizeCollection));

    return { manifest, collections };
  }

  private async readFiles(packed: Uint8Array): Promise<File[]> {
    const files: File[] = [];
    try {
      const reader = extract();
      reader.end(await decompress(packed));
      for await (const entry of reader) {
        const { name, type } = entry.header;
        files.push({
          path: type === 'file' ? name : `${name} (${type ?? 'unknown'})`,
          content: await collect(entry)
        });
      }
    } catch {
      throw new InvalidCopyPackageException('it is cut or damaged');
    }

    return files;
  }

  private readManifest(content: Buffer): CopyManifest {
    let manifest: unknown;
    try {
      manifest = JSON.parse(content.toString('utf8'));
    } catch {
      throw new InvalidManifestException('it is not JSON');
    }

    return CopyManifest.fromPrimitives(manifest);
  }

  private readCollections(
    files: readonly File[],
    database: string
  ): PackagedCollection[] {
    const found = new Map<string, CollectionFiles>();
    for (const { path, content } of files) {
      const { name, kind } = this.collectionOf(path, database);
      const collection = found.get(name) ?? {};
      if (collection[kind] !== undefined) {
        throw new InvalidCopyPackageException(`${path} is repeated`);
      }
      found.set(name, { ...collection, [kind]: content });
    }

    return [...found].map(([name, { documents, metadata }]) => {
      if (documents === undefined || metadata === undefined) {
        throw new IncompleteCopyException(`a file of ${name} is missing`);
      }

      return {
        name,
        documents: splitDocuments(name, documents),
        metadata: metadata.toString('utf8')
      };
    });
  }

  private collectionOf(
    path: string,
    database: string
  ): { name: string; kind: keyof CollectionFiles } {
    const { folder, name, kind } = COLLECTION_PATH.exec(path)?.groups ?? {};
    if (folder !== database || name === undefined || RELATIVE_NAMES.has(name)) {
      throw new InvalidCopyPackageException(`${path} is not one of its files`);
    }

    return { name, kind: kind === 'bson' ? 'documents' : 'metadata' };
  }
}
