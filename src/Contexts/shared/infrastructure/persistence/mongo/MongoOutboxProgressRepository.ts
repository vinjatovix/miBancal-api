import type {
  Binary,
  CollectionInfo,
  Db,
  Document,
  ResumeToken
} from 'mongodb';

import type {
  LoadedOutboxProgress,
  OutboxProgress,
  OutboxProgressRepository
} from '../../../application/outbox/index.js';
import { MongoRepository } from './MongoRepository.js';

const SINGLETON_ID = 'singleton';
const OUTBOX_COLLECTION = 'outbox';

type OutboxProgressDocument = Document & {
  _id: string;
  resumeToken?: ResumeToken;
  /** Of the outbox that gave the position. A restore creates another one. */
  collectionUuid?: Binary;
  lastForwardedId?: string;
  updatedAt: Date;
};

export type MongoOutboxProgressRepositoryDependencies = {
  db: Db;
};

export class MongoOutboxProgressRepository
  extends MongoRepository
  implements OutboxProgressRepository
{
  /**
   * Read once per load: a read in each save would cost one operation per event,
   * and could give an old position the identity of a new collection.
   */
  private outboxUuid: Binary | undefined;

  constructor({ db }: MongoOutboxProgressRepositoryDependencies) {
    super(db);
  }

  protected entityName(): string {
    return 'OutboxProgress';
  }

  protected collectionName(): string {
    return 'outbox_progress';
  }

  public async load(): Promise<LoadedOutboxProgress> {
    this.outboxUuid = await this.readOutboxUuid();
    const document = await this.handleMongoError(() =>
      this.collection().findOne({ _id: SINGLETON_ID })
    );

    if (document === null) {
      return {};
    }

    return this.toProgress(document as OutboxProgressDocument);
  }

  public async save(progress: OutboxProgress): Promise<void> {
    const { set, unset } = this.buildUpdate(progress);
    const update: Document = { $set: set };

    if (Object.keys(unset).length > 0) {
      update.$unset = unset;
    }

    await this.handleMongoError(() =>
      this.collection().updateOne({ _id: SINGLETON_ID }, update, {
        upsert: true
      })
    );
  }

  public async discard(): Promise<void> {
    await this.handleMongoError(() =>
      this.collection().updateOne(
        { _id: SINGLETON_ID },
        {
          $set: { updatedAt: new Date() },
          $unset: { resumeToken: '', collectionUuid: '' }
        }
      )
    );
  }

  private async readOutboxUuid(): Promise<Binary | undefined> {
    const outbox = await this.handleMongoError(() =>
      this.db
        .listCollections<CollectionInfo>({ name: OUTBOX_COLLECTION })
        .next()
    );

    return outbox?.info?.uuid;
  }

  private isOfOtherCollection({
    resumeToken,
    collectionUuid
  }: OutboxProgressDocument): boolean {
    return (
      resumeToken !== undefined &&
      collectionUuid !== undefined &&
      this.outboxUuid !== undefined &&
      collectionUuid.toString('hex') !== this.outboxUuid.toString('hex')
    );
  }

  private toProgress(document: OutboxProgressDocument): LoadedOutboxProgress {
    const progress: LoadedOutboxProgress = {};

    if (this.isOfOtherCollection(document)) {
      progress.isPositionOfOtherCollection = true;
    } else if (document.resumeToken !== undefined) {
      progress.resumeToken = document.resumeToken;
    }
    if (document.lastForwardedId !== undefined) {
      progress.lastForwardedId = document.lastForwardedId;
    }

    return progress;
  }

  private buildUpdate(progress: OutboxProgress): {
    set: Document;
    unset: Record<string, ''>;
  } {
    const set: Document = { updatedAt: new Date() };
    const unset: Record<string, ''> = {};

    this.applyField(set, unset, 'resumeToken', progress.resumeToken);
    this.applyField(
      set,
      unset,
      'collectionUuid',
      progress.resumeToken === undefined ? undefined : this.outboxUuid
    );
    this.applyField(set, unset, 'lastForwardedId', progress.lastForwardedId);

    return { set, unset };
  }

  private applyField(
    set: Document,
    unset: Record<string, ''>,
    key: string,
    value: unknown
  ): void {
    if (value === undefined) {
      unset[key] = '';
      return;
    }

    set[key] = value;
  }
}
