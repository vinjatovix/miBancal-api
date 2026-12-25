import type { AppLogger } from '../../../shared/plugins/logger.plugin.js';
import {
  assertDatabaseHasContent,
  CopyManifest,
  CopyName,
  CopyRunFailedException,
  type CopyRunStage,
  type RecordCounts
} from '../../domain/index.js';
import type {
  CopyContent,
  CopyEncrypter,
  CopyPackage,
  CopyStorage,
  DatabaseSnapshot,
  SnapshotReader
} from '../ports/index.js';
import { countRecords } from './countRecords.js';
import { limitTo } from './limitTo.js';
import { summarizeCollection } from './summarizeCollection.js';
import { untilAborted } from './untilAborted.js';

export const COPY_STORED = 'Database backup stored';
export const DRY_RUN_ENDED = 'Database backup dry run ended';
export const NO_EARLIER_COPY = 'Database backup had no earlier copy to compare';
export const RECORDS_LOST = 'Database backup lost records';
export const NOT_COMPARED = 'Database backup could not be compared';

const MS_PER_SECOND = 1000;
const PREVIOUS_COUNTS_TIMEOUT_MS = 30_000;

export type MakeDatabaseCopyDependencies = {
  snapshotReader: SnapshotReader;
  copyPackage: CopyPackage;
  copyEncrypter: CopyEncrypter;
  copyStorage: CopyStorage;
  logger: AppLogger;
  now: () => Date;
  /** Eight hexadecimal digits. */
  randomPart: () => string;
  appVersion: string;
  /** Takes the credentials out of an error before it is logged. */
  safeError: (error: unknown) => Error;
};

export type MakeDatabaseCopyRequest = {
  dryRun: boolean;
  signal: AbortSignal;
};

type PreparedCopy = {
  createdAt: Date;
  manifest: CopyManifest;
  counts: RecordCounts;
  encrypted: Uint8Array;
};

type PreviousCounts =
  { counts: RecordCounts | undefined } | { failure: unknown };

type RunStage = <T>(
  stage: CopyRunStage,
  work: () => T | Promise<T>
) => Promise<T>;

export class MakeDatabaseCopy {
  private readonly snapshotReader: SnapshotReader;
  private readonly copyPackage: CopyPackage;
  private readonly copyEncrypter: CopyEncrypter;
  private readonly copyStorage: CopyStorage;
  private readonly logger: AppLogger;
  private readonly now: () => Date;
  private readonly randomPart: () => string;
  private readonly appVersion: string;
  private readonly safeError: (error: unknown) => Error;

  constructor({
    snapshotReader,
    copyPackage,
    copyEncrypter,
    copyStorage,
    logger,
    now,
    randomPart,
    appVersion,
    safeError
  }: MakeDatabaseCopyDependencies) {
    this.snapshotReader = snapshotReader;
    this.copyPackage = copyPackage;
    this.copyEncrypter = copyEncrypter;
    this.copyStorage = copyStorage;
    this.logger = logger;
    this.now = now;
    this.randomPart = randomPart;
    this.appVersion = appVersion;
    this.safeError = safeError;
  }

  async execute({ dryRun, signal }: MakeDatabaseCopyRequest): Promise<void> {
    const runStage = this.stagesUntil(signal);
    const copy = await this.prepare(runStage, signal);

    if (dryRun) {
      this.logger.info(DRY_RUN_ENDED, this.resultOf(copy));
      return;
    }

    const name = CopyName.create(copy.createdAt, this.randomPart()).value;
    // Before the upload: after it, the most recent copy is this one.
    const previous = await runStage('store', () =>
      this.readPreviousCounts(signal)
    );
    await runStage('store', () =>
      this.copyStorage.store(
        { name, content: copy.encrypted, counts: copy.counts },
        signal
      )
    );
    this.logger.info(COPY_STORED, { copyName: name, ...this.resultOf(copy) });
    this.reportLosses(name, copy.counts, previous);
  }

  /**
   * A copy without a comparison is better than a day without a copy, so a
   * storage that fails or does not answer here does not stop the run.
   */
  private async readPreviousCounts(
    signal: AbortSignal
  ): Promise<PreviousCounts> {
    try {
      const counts = await limitTo(
        PREVIOUS_COUNTS_TIMEOUT_MS,
        signal,
        async (limited) => {
          const latest = CopyName.mostRecent(
            await this.copyStorage.listNames(limited)
          );

          return latest === undefined
            ? undefined
            : this.copyStorage.readCounts(latest.value, limited);
        }
      );
      return { counts };
    } catch (error: unknown) {
      signal.throwIfAborted();
      return { failure: error };
    }
  }

  private reportLosses(
    copyName: string,
    current: RecordCounts,
    previous: PreviousCounts
  ): void {
    if ('failure' in previous) {
      this.logger.error(NOT_COMPARED, this.safeError(previous.failure), {
        copyName
      });
      return;
    }
    if (previous.counts === undefined) {
      this.logger.info(NO_EARLIER_COPY, { copyName });
      return;
    }
    for (const loss of current.lossesSince(previous.counts)) {
      this.logger.warn(RECORDS_LOST, undefined, { copyName, ...loss });
    }
  }

  private async prepare(
    runStage: RunStage,
    signal: AbortSignal
  ): Promise<PreparedCopy> {
    const createdAt = this.now();
    const snapshot = await runStage('read', () =>
      this.snapshotReader.read(signal)
    );
    const { content, counts } = await runStage('check', () =>
      this.describe(snapshot, createdAt)
    );
    const packed = await runStage('pack', () => this.copyPackage.pack(content));
    const encrypted = await runStage('encrypt', () =>
      this.copyEncrypter.encrypt(packed)
    );

    return { createdAt, manifest: content.manifest, counts, encrypted };
  }

  private describe(
    { database, serverVersion, collections }: DatabaseSnapshot,
    createdAt: Date
  ): { content: CopyContent; counts: RecordCounts } {
    const packaged = collections.map(({ name, metadata, documents }) => ({
      name,
      metadata,
      documents: documents.map(({ bytes }) => bytes)
    }));
    const manifest = CopyManifest.create({
      createdAt,
      database,
      serverVersion,
      appVersion: this.appVersion,
      collections: packaged.map(summarizeCollection)
    });
    assertDatabaseHasContent(manifest.collections);

    return {
      content: { manifest, collections: packaged },
      counts: countRecords(collections)
    };
  }

  private stagesUntil(signal: AbortSignal): RunStage {
    return async (stage, work) => {
      try {
        return await untilAborted(signal, async () => work());
      } catch (error: unknown) {
        // An aborted operation only says that it was aborted, not why.
        throw new CopyRunFailedException(
          stage,
          signal.aborted ? signal.reason : error
        );
      }
    };
  }

  private resultOf({
    createdAt,
    manifest,
    encrypted
  }: PreparedCopy): Record<string, number> {
    return {
      sizeBytes: encrypted.length,
      collections: manifest.collections.length,
      documents: manifest.totalDocuments,
      durationSeconds: Number(
        ((this.now().getTime() - createdAt.getTime()) / MS_PER_SECOND).toFixed(
          1
        )
      )
    };
  }
}
