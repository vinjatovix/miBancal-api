import { CopyName, CopyNotFoundException } from '../../domain/index.js';
import type {
  CopyContent,
  CopyDecrypter,
  CopyPackage,
  CopyStorage
} from '../ports/index.js';

export type OpenDatabaseCopyDependencies = {
  copyStorage: Pick<CopyStorage, 'listNames' | 'download'>;
  copyDecrypter: CopyDecrypter;
  copyPackage: Pick<CopyPackage, 'open'>;
};

export type OpenedCopy = CopyContent & { name: string };

/** Downloads, decrypts and verifies a copy. It writes nothing. */
export class OpenDatabaseCopy {
  private readonly copyStorage: Pick<CopyStorage, 'listNames' | 'download'>;
  private readonly copyDecrypter: CopyDecrypter;
  private readonly copyPackage: Pick<CopyPackage, 'open'>;

  constructor({
    copyStorage,
    copyDecrypter,
    copyPackage
  }: OpenDatabaseCopyDependencies) {
    this.copyStorage = copyStorage;
    this.copyDecrypter = copyDecrypter;
    this.copyPackage = copyPackage;
  }

  /** Without a name, it opens the most recent copy. */
  async execute(requestedName?: string): Promise<OpenedCopy> {
    const name = await this.findName(requestedName);
    const encrypted = await this.copyStorage.download(name);
    const packed = await this.copyDecrypter.decrypt(encrypted);

    return { name, ...(await this.copyPackage.open(packed)) };
  }

  private async findName(requestedName?: string): Promise<string> {
    const names = await this.copyStorage.listNames(
      new AbortController().signal
    );
    if (requestedName === undefined) {
      const latest = CopyName.mostRecent(names);
      if (latest === undefined) {
        throw new CopyNotFoundException('the storage has none');
      }

      return latest.value;
    }

    const isCopy = CopyName.parse(requestedName) !== undefined;
    if (!isCopy || !names.includes(requestedName)) {
      throw new CopyNotFoundException(
        `the storage has none named ${requestedName}`
      );
    }

    return requestedName;
  }
}
