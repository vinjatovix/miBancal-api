import { MongoServerError } from 'mongodb';

const SHUTDOWN_IN_PROGRESS = 91;
const INTERNAL_ERROR = 1;

export const TRANSIENT_TRANSACTION_LABEL = 'TransientTransactionError';
export const UNKNOWN_COMMIT_RESULT_LABEL = 'UnknownTransactionCommitResult';

export function mongoServerError(
  code: number = INTERNAL_ERROR,
  message = 'mongo server error'
): MongoServerError {
  return new MongoServerError({ message, code });
}

export function labelledMongoServerError(
  label: string,
  code: number = SHUTDOWN_IN_PROGRESS
): MongoServerError {
  const error = mongoServerError(code, label);
  error.addErrorLabel(label);

  return error;
}

export function transientTransactionError(
  code: number = SHUTDOWN_IN_PROGRESS
): MongoServerError {
  return labelledMongoServerError(TRANSIENT_TRANSACTION_LABEL, code);
}

export function unknownCommitResultError(): MongoServerError {
  return labelledMongoServerError(UNKNOWN_COMMIT_RESULT_LABEL);
}
