import type { MongoClient } from 'mongodb';

import {
  DomainConcurrentModificationException,
  DomainConflictException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { MONGO_ERROR_CODES } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/mongoErrorCodes.js';
import { currentSession } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoSessionContext.js';
import { MongoUnitOfWork } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import {
  mongoServerError,
  transientTransactionError,
  TRANSIENT_TRANSACTION_LABEL,
  unknownCommitResultError,
  UNKNOWN_COMMIT_RESULT_LABEL
} from '../../../../../shared/infrastructure/persistence/mongo/mongoDriverErrors.js';

type FakeSession = {
  startTransaction: jest.Mock;
  commitTransaction: jest.Mock;
  abortTransaction: jest.Mock;
  endSession: jest.Mock;
};

type Fixture = {
  unitOfWork: MongoUnitOfWork;
  session: FakeSession;
  startSession: jest.Mock;
  logger: { [K in keyof AppLogger]: jest.Mock };
};

function createFixture(): Fixture {
  const session: FakeSession = {
    startTransaction: jest.fn(),
    commitTransaction: jest.fn().mockResolvedValue(undefined),
    abortTransaction: jest.fn().mockResolvedValue(undefined),
    endSession: jest.fn().mockResolvedValue(undefined)
  };
  const startSession = jest.fn().mockReturnValue(session);
  const logger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };
  const client = { startSession } as unknown as MongoClient;

  return {
    unitOfWork: new MongoUnitOfWork({ DBClient: client, logger }),
    session,
    startSession,
    logger
  };
}

describe('MongoUnitOfWork (retry policy, fake driver)', () => {
  it('commits once and resolves with the value of work', async () => {
    const { unitOfWork, session } = createFixture();
    const work = jest.fn().mockResolvedValue('done');

    await expect(unitOfWork.run(work)).resolves.toBe('done');

    expect(work).toHaveBeenCalledTimes(1);
    expect(session.startTransaction).toHaveBeenCalledWith({
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
      readPreference: 'primary'
    });
    expect(session.commitTransaction).toHaveBeenCalledTimes(1);
    expect(session.abortTransaction).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it('exposes the session to repositories only while work runs', async () => {
    const { unitOfWork, session } = createFixture();
    let seen: unknown;

    await unitOfWork.run(() => {
      seen = currentSession();

      return Promise.resolve();
    });

    expect(seen).toBe(session);
    expect(currentSession()).toBeUndefined();
  });

  it('aborts, rethrows unchanged and never retries a non-labelled error', async () => {
    const { unitOfWork, session } = createFixture();
    const failure = mongoServerError(2);
    const work = jest.fn().mockRejectedValue(failure);

    await expect(unitOfWork.run(work)).rejects.toBe(failure);

    expect(work).toHaveBeenCalledTimes(1);
    expect(session.abortTransaction).toHaveBeenCalledTimes(1);
    expect(session.commitTransaction).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it('aborts and rethrows a domain exception without retrying it', async () => {
    const { unitOfWork, session } = createFixture();
    const failure = new DomainConflictException();
    const work = jest.fn().mockRejectedValue(failure);

    await expect(unitOfWork.run(work)).rejects.toBe(failure);

    expect(work).toHaveBeenCalledTimes(1);
    expect(session.startTransaction).toHaveBeenCalledTimes(1);
    expect(session.abortTransaction).toHaveBeenCalledTimes(1);
  });

  it('keeps the original error when the abort itself fails', async () => {
    const { unitOfWork, session } = createFixture();
    const failure = new DomainConflictException();
    session.abortTransaction.mockRejectedValue(new Error('abort failed'));

    await expect(unitOfWork.run(() => Promise.reject(failure))).rejects.toBe(
      failure
    );
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it('retries the whole unit after a transient error and logs the retry', async () => {
    const { unitOfWork, session, logger } = createFixture();
    const transient = transientTransactionError();
    const work = jest
      .fn()
      .mockRejectedValueOnce(transient)
      .mockResolvedValue('done');

    await expect(unitOfWork.run(work)).resolves.toBe('done');

    expect(work).toHaveBeenCalledTimes(2);
    expect(session.startTransaction).toHaveBeenCalledTimes(2);
    expect(session.abortTransaction).toHaveBeenCalledTimes(1);
    expect(session.commitTransaction).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), transient, {
      attempt: 1,
      errorLabel: TRANSIENT_TRANSACTION_LABEL
    });
  });

  it('gives up after 3 attempts and rethrows the last transient driver error', async () => {
    const { unitOfWork, session, logger } = createFixture();
    const last = transientTransactionError();
    const work = jest
      .fn()
      .mockRejectedValueOnce(transientTransactionError())
      .mockRejectedValueOnce(transientTransactionError())
      .mockRejectedValueOnce(last);

    await expect(unitOfWork.run(work)).rejects.toBe(last);

    expect(work).toHaveBeenCalledTimes(3);
    expect(session.abortTransaction).toHaveBeenCalledTimes(3);
    expect(session.commitTransaction).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(3);
    expect(logger.warn).toHaveBeenLastCalledWith(expect.any(String), last, {
      attempts: 3,
      errorLabel: TRANSIENT_TRANSACTION_LABEL
    });
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it('maps a write conflict that outlasts the budget to a domain conflict and logs its cause', async () => {
    const { unitOfWork, logger } = createFixture();
    const conflict = transientTransactionError(
      MONGO_ERROR_CODES.WRITE_CONFLICT
    );
    const work = jest.fn().mockRejectedValue(conflict);

    let thrownError: unknown;
    try {
      await unitOfWork.run(work);
    } catch (error: unknown) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(DomainConcurrentModificationException);
    expect(thrownError).toBeInstanceOf(DomainConflictException);
    expect(thrownError).toMatchObject({
      message: 'The resource was modified concurrently, try again',
      errors: { conflictType: 'concurrentModification' }
    });
    expect(work).toHaveBeenCalledTimes(3);
    expect(logger.warn).toHaveBeenLastCalledWith(
      expect.any(String),
      conflict,
      expect.objectContaining({ attempts: 3 })
    );
  });

  it('retries only the commit when its result is unknown', async () => {
    const { unitOfWork, session, logger } = createFixture();
    const work = jest.fn().mockResolvedValue('done');
    const unknownCommit = unknownCommitResultError();
    session.commitTransaction
      .mockRejectedValueOnce(unknownCommit)
      .mockResolvedValue(undefined);

    await expect(unitOfWork.run(work)).resolves.toBe('done');

    expect(work).toHaveBeenCalledTimes(1);
    expect(session.commitTransaction).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      unknownCommit,
      {
        attempt: 1,
        errorLabel: UNKNOWN_COMMIT_RESULT_LABEL
      }
    );
  });

  it('gives up on an unknown commit result after 3 attempts', async () => {
    const { unitOfWork, session } = createFixture();
    const failure = unknownCommitResultError();
    session.commitTransaction.mockRejectedValue(failure);

    await expect(unitOfWork.run(() => Promise.resolve())).rejects.toBe(failure);

    expect(session.commitTransaction).toHaveBeenCalledTimes(3);
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it('shares one budget between unit retries and commit retries', async () => {
    const { unitOfWork, session } = createFixture();
    const failure = unknownCommitResultError();
    const work = jest
      .fn()
      .mockRejectedValueOnce(transientTransactionError())
      .mockResolvedValue('done');
    session.commitTransaction.mockRejectedValue(failure);

    await expect(unitOfWork.run(work)).rejects.toBe(failure);

    expect(work).toHaveBeenCalledTimes(2);
    expect(session.commitTransaction).toHaveBeenCalledTimes(2);
  });

  it('retries the whole unit when the commit fails with a transient error', async () => {
    const { unitOfWork, session } = createFixture();
    const work = jest.fn().mockResolvedValue('done');
    session.commitTransaction
      .mockRejectedValueOnce(transientTransactionError())
      .mockResolvedValue(undefined);

    await expect(unitOfWork.run(work)).resolves.toBe('done');

    expect(work).toHaveBeenCalledTimes(2);
    expect(session.startTransaction).toHaveBeenCalledTimes(2);
    expect(session.commitTransaction).toHaveBeenCalledTimes(2);
  });

  it('joins an active unit when run is nested, without own transaction or retries', async () => {
    const { unitOfWork, session, startSession } = createFixture();
    const inner = jest
      .fn()
      .mockRejectedValueOnce(transientTransactionError())
      .mockResolvedValue('inner');
    const outer = jest.fn(() => unitOfWork.run(inner));

    await expect(unitOfWork.run(outer)).resolves.toBe('inner');

    expect(startSession).toHaveBeenCalledTimes(1);
    expect(outer).toHaveBeenCalledTimes(2);
    expect(inner).toHaveBeenCalledTimes(2);
    expect(session.startTransaction).toHaveBeenCalledTimes(2);
    expect(session.commitTransaction).toHaveBeenCalledTimes(1);
  });
});
