import type { PlantLikesCounterRepository } from '../../../Agro/Plants/domain/repositories/interfaces/PlantLikesCounterRepository.js';
import type { AuthRepository } from '../../../Auth/domain/repositories/interfaces/AuthRepository.js';
import type { UnitOfWork } from '../../../shared/application/interfaces/index.js';
import type { AppLogger } from '../../../shared/plugins/index.js';
import {
  AUDITED_RECORD_KINDS,
  type AuthorEraser,
  ERASABLE_RECORD_KINDS,
  type ErasableRecordKind,
  type OwnedRecordsEraser
} from '../../domain/index.js';

const BATCH_SIZE = 100;
const ACCOUNTS_PER_RUN = 100;
// Covers a refresh signed a few milliseconds after the request was stored,
// and any clock difference between the API and the worker.
const SAFETY_MARGIN_MS = 60 * 1000;

export type AccountErasureOutcome = {
  erasedAccounts: number;
  deletedRecords: number;
  keptAccounts: number;
  failedAccounts: number;
};

type AccountOutcome = { erased: boolean; deletedRecords: number };

type DeletedByKind = Partial<Record<ErasableRecordKind, number>>;

export type EraseDueAccountsDependencies = {
  authRepository: AuthRepository;
  ownedRecordsEraser: OwnedRecordsEraser;
  authorEraser: AuthorEraser;
  plantLikesCounterRepository: PlantLikesCounterRepository;
  unitOfWork: UnitOfWork;
  clock: () => Date;
  logger: AppLogger;
  sessionLifetimeMs: number;
};

/**
 * Erases the accounts whose every session has expired since their owner asked
 * for the deletion, with everything they hold, and replaces their name in what
 * they did in the gardens of others. Keeps no state: each run starts from what
 * the data still holds, so a stopped run is finished by the next. An account
 * whose editors just lost their access waits for the next run, because one of
 * their requests could still be writing.
 * Publishes no event.
 */
export class EraseDueAccounts {
  private readonly authRepository: AuthRepository;
  private readonly ownedRecordsEraser: OwnedRecordsEraser;
  private readonly authorEraser: AuthorEraser;
  private readonly plantLikesCounterRepository: PlantLikesCounterRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;
  private readonly logger: AppLogger;
  private readonly sessionLifetimeMs: number;

  constructor({
    authRepository,
    ownedRecordsEraser,
    authorEraser,
    plantLikesCounterRepository,
    unitOfWork,
    clock,
    logger,
    sessionLifetimeMs
  }: EraseDueAccountsDependencies) {
    this.authRepository = authRepository;
    this.ownedRecordsEraser = ownedRecordsEraser;
    this.authorEraser = authorEraser;
    this.plantLikesCounterRepository = plantLikesCounterRepository;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
    this.logger = logger;
    this.sessionLifetimeMs = sessionLifetimeMs;
  }

  async execute(): Promise<AccountErasureOutcome> {
    const cutoff = new Date(
      this.clock().getTime() - this.sessionLifetimeMs - SAFETY_MARGIN_MS
    );
    const dueIds = await this.authRepository.findIdsDueForErasure(
      cutoff,
      ACCOUNTS_PER_RUN
    );
    if (dueIds.length === ACCOUNTS_PER_RUN) {
      this.logger.warn(
        'More accounts due for erasure than one run takes; the rest wait for the next run',
        undefined,
        { accountsPerRun: ACCOUNTS_PER_RUN }
      );
    }

    const outcome: AccountErasureOutcome = {
      erasedAccounts: 0,
      deletedRecords: 0,
      keptAccounts: 0,
      failedAccounts: 0
    };

    for (const userId of dueIds) {
      try {
        const account = await this.eraseAccount(userId, cutoff); // NOSONAR: one account at a time keeps the erasure's write load on Mongo gentle
        outcome.deletedRecords += account.deletedRecords;
        if (account.erased) {
          outcome.erasedAccounts += 1;
        } else {
          outcome.keptAccounts += 1;
        }
      } catch (error: unknown) {
        outcome.failedAccounts += 1;
        this.logger.error('Account could not be erased', error, { userId });
      }
    }

    return outcome;
  }

  private async eraseAccount(
    userId: string,
    cutoff: Date
  ): Promise<AccountOutcome> {
    const user = await this.authRepository.searchById(userId);
    if (user === null) return this.keepAsNoLongerDue(userId, 0);

    // Read before anything is deleted: only the account knows its username.
    const { username } = user.toPrimitives();
    const deletedByKind = await this.eraseRecords(userId);
    const detachedInvitations = await this.inBatches(() =>
      this.ownedRecordsEraser.detachInvitations(userId, BATCH_SIZE)
    );
    const markedRecords = await this.eraseAuthor(username);
    const deletedRecords = Object.values(deletedByKind).reduce(
      (total, deleted) => total + deleted,
      0
    );

    if ((deletedByKind.grantedAccesses ?? 0) > 0) {
      this.logger.info('Account kept: access of editors just ended', {
        userId
      });
      return { erased: false, deletedRecords };
    }

    if (await this.leavesAnyTrace(userId, username)) {
      this.logger.warn(
        'Account kept: records written during the erasure',
        undefined,
        { userId }
      );
      return { erased: false, deletedRecords };
    }

    const deleted = await this.authRepository.deleteIfDueForErasure(
      userId,
      cutoff
    );
    if (!deleted) return this.keepAsNoLongerDue(userId, deletedRecords);

    this.logger.info('Account erased', {
      userId,
      deletedByKind,
      detachedInvitations,
      markedRecords
    });
    return { erased: true, deletedRecords };
  }

  private keepAsNoLongerDue(
    userId: string,
    deletedRecords: number
  ): AccountOutcome {
    this.logger.info('Account kept: no longer due for erasure', { userId });

    return { erased: false, deletedRecords };
  }

  private async eraseRecords(userId: string): Promise<DeletedByKind> {
    const deletedByKind: DeletedByKind = {};

    for (const kind of ERASABLE_RECORD_KINDS) {
      const runBatch = (): Promise<number> => this.eraseBatch(kind, userId);
      deletedByKind[kind] = await this.inBatches(runBatch); // NOSONAR: kinds in turn, so an account never holds concurrent transactions
    }

    return deletedByKind;
  }

  private async eraseAuthor(username: string): Promise<number> {
    let marked = 0;

    for (const kind of AUDITED_RECORD_KINDS) {
      const runBatch = (): Promise<number> =>
        this.authorEraser.eraseBatch(kind, username, BATCH_SIZE);
      marked += await this.inBatches(runBatch); // NOSONAR: kinds in turn, so an account never holds concurrent transactions
    }

    return marked;
  }

  private async leavesAnyTrace(
    userId: string,
    username: string
  ): Promise<boolean> {
    return (
      (await this.ownedRecordsEraser.holdsAny(userId)) ||
      (await this.authorEraser.namesAny(username))
    );
  }

  /** Each batch only writes, so a retried unit of work repeats it safely. */
  private async inBatches(runBatch: () => Promise<number>): Promise<number> {
    let total = 0;
    let changed: number;

    do {
      changed = await this.unitOfWork.run(runBatch); // NOSONAR: each batch depends on how many the previous one changed
      total += changed;
    } while (changed >= BATCH_SIZE);

    return total;
  }

  private async eraseBatch(
    kind: ErasableRecordKind,
    userId: string
  ): Promise<number> {
    const { deleted, likedPlantIds } = await this.ownedRecordsEraser.eraseBatch(
      kind,
      userId,
      BATCH_SIZE
    );
    if (likedPlantIds.length > 0) {
      await this.plantLikesCounterRepository.decrementMany(likedPlantIds);
    }

    return deleted;
  }
}
