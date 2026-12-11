import type { PlantLikesCounterRepository } from '../../../Agro/Plants/domain/repositories/interfaces/PlantLikesCounterRepository.js';
import type { AuthRepository } from '../../../Auth/domain/repositories/interfaces/AuthRepository.js';
import type { UnitOfWork } from '../../../shared/application/interfaces/index.js';
import type { AppLogger } from '../../../shared/plugins/index.js';
import {
  type ErasedBatch,
  type OwnedRecordsEraser,
  USER_OWNED_RECORD_KINDS,
  type UserOwnedRecordKind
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

export type EraseDueAccountsDependencies = {
  authRepository: AuthRepository;
  ownedRecordsEraser: OwnedRecordsEraser;
  plantLikesCounterRepository: PlantLikesCounterRepository;
  unitOfWork: UnitOfWork;
  clock: () => Date;
  logger: AppLogger;
  sessionLifetimeMs: number;
};

/**
 * Erases the accounts whose every session has expired since their owner asked
 * for the deletion, with everything they own. Keeps no state: each run starts
 * from what the data still holds, so a stopped run is finished by the next.
 * Publishes no event.
 */
export class EraseDueAccounts {
  private readonly authRepository: AuthRepository;
  private readonly ownedRecordsEraser: OwnedRecordsEraser;
  private readonly plantLikesCounterRepository: PlantLikesCounterRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;
  private readonly logger: AppLogger;
  private readonly sessionLifetimeMs: number;

  constructor({
    authRepository,
    ownedRecordsEraser,
    plantLikesCounterRepository,
    unitOfWork,
    clock,
    logger,
    sessionLifetimeMs
  }: EraseDueAccountsDependencies) {
    this.authRepository = authRepository;
    this.ownedRecordsEraser = ownedRecordsEraser;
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
    const deletedByKind: Partial<Record<UserOwnedRecordKind, number>> = {};
    let deletedRecords = 0;

    for (const kind of USER_OWNED_RECORD_KINDS) {
      const deleted = await this.eraseKind(kind, userId); // NOSONAR: kinds in turn, so an account never holds concurrent transactions
      deletedByKind[kind] = deleted;
      deletedRecords += deleted;
    }

    if (await this.ownedRecordsEraser.holdsAny(userId)) {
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
    if (!deleted) {
      this.logger.info('Account kept: no longer due for erasure', { userId });
      return { erased: false, deletedRecords };
    }

    this.logger.info('Account erased', { userId, deletedByKind });
    return { erased: true, deletedRecords };
  }

  private async eraseKind(
    kind: UserOwnedRecordKind,
    userId: string
  ): Promise<number> {
    let deleted = 0;
    let batch: ErasedBatch;

    do {
      batch = await this.unitOfWork.run(() => this.eraseBatch(kind, userId)); // NOSONAR: each batch depends on how many the previous one deleted
      deleted += batch.deleted;
    } while (batch.deleted >= BATCH_SIZE);

    return deleted;
  }

  /** Only writes, so a retried unit of work repeats it safely. */
  private async eraseBatch(
    kind: UserOwnedRecordKind,
    userId: string
  ): Promise<ErasedBatch> {
    const batch = await this.ownedRecordsEraser.eraseBatch(
      kind,
      userId,
      BATCH_SIZE
    );
    if (batch.likedPlantIds.length > 0) {
      await this.plantLikesCounterRepository.decrementMany(batch.likedPlantIds);
    }

    return batch;
  }
}
