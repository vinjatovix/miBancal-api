import type { CopyManifest } from '../../domain/index.js';
import type { CopyLoader, LoadedCollection } from '../ports/index.js';
import type { OpenDatabaseCopy } from './OpenDatabaseCopy.js';

export type VerifiedCopy = { name: string; manifest: CopyManifest };

export type LoadDatabaseCopyRequest = {
  /** The most recent copy when it is absent. */
  copyName?: string | undefined;
  /** Runs once the whole copy is verified. If it fails, nothing is written. */
  beforeWrite?: (copy: VerifiedCopy) => Promise<void>;
};

export type LoadDatabaseCopyResult = VerifiedCopy & {
  loaded: readonly LoadedCollection[];
};

export type LoadDatabaseCopyDependencies = {
  openDatabaseCopy: Pick<OpenDatabaseCopy, 'execute'>;
  copyLoader: CopyLoader;
};

export class LoadDatabaseCopy {
  private readonly openDatabaseCopy: Pick<OpenDatabaseCopy, 'execute'>;
  private readonly copyLoader: CopyLoader;

  constructor({ openDatabaseCopy, copyLoader }: LoadDatabaseCopyDependencies) {
    this.openDatabaseCopy = openDatabaseCopy;
    this.copyLoader = copyLoader;
  }

  async execute({
    copyName,
    beforeWrite
  }: LoadDatabaseCopyRequest = {}): Promise<LoadDatabaseCopyResult> {
    const { name, manifest, collections } =
      await this.openDatabaseCopy.execute(copyName);
    await beforeWrite?.({ name, manifest });
    await this.copyLoader.assertTargetIsEmpty();

    return { name, manifest, loaded: await this.copyLoader.load(collections) };
  }
}
