import { MongoError } from 'mongodb';

export const MONGO_ERROR_CODES = {
  BAD_VALUE: 2,
  WRONG_TYPE: 5,
  FAILED_TO_PARSE: 9,
  OVERFLOW: 15,
  NAMESPACE_EXISTS: 48,
  DUPLICATE_INDEX: 65,
  IMMUTABLE_FIELD: 66,
  CANNOT_CREATE_INDEX: 67,
  INDEX_ALREADY_EXISTS: 68,
  INDEX_OPTIONS_CONFLICT: 85,
  INDEX_KEY_SPECS_CONFLICT: 86,
  WRITE_CONFLICT: 112,
  VALIDATION_ERROR: 121,
  CAPPED_POSITION_LOST: 136,
  INVALID_RESUME_TOKEN: 260,
  CHANGE_STREAM_FATAL_ERROR: 280,
  CHANGE_STREAM_HISTORY_LOST: 286,
  BSON_OBJECT_TOO_LARGE: 10334,
  DUPLICATE_KEY: 11000,
  PATH_COLLISION: 31249,
  MALFORMED_RESUME_TOKEN: 40647
} as const;

// Closed on purpose: a network, election or permission error must keep the
// saved position.
const UNRESUMABLE_CHANGE_STREAM_CODES: ReadonlySet<number> = new Set([
  MONGO_ERROR_CODES.FAILED_TO_PARSE,
  MONGO_ERROR_CODES.OVERFLOW,
  MONGO_ERROR_CODES.CAPPED_POSITION_LOST,
  MONGO_ERROR_CODES.INVALID_RESUME_TOKEN,
  MONGO_ERROR_CODES.CHANGE_STREAM_FATAL_ERROR,
  MONGO_ERROR_CODES.CHANGE_STREAM_HISTORY_LOST,
  MONGO_ERROR_CODES.MALFORMED_RESUME_TOKEN
]);

const NON_RESUMABLE_LABEL = 'NonResumableChangeStreamError';

const UNRESUMABLE_CHANGE_STREAM_CODE_NAMES: ReadonlySet<string> = new Set([
  'ChangeStreamHistoryLost',
  'CappedPositionLost'
]);

export const isUnresumableChangeStreamError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  if (error instanceof MongoError && error.hasErrorLabel(NON_RESUMABLE_LABEL)) {
    return true;
  }

  const candidate = error as { code?: unknown; codeName?: unknown };

  if (
    typeof candidate.code === 'number' &&
    UNRESUMABLE_CHANGE_STREAM_CODES.has(candidate.code)
  ) {
    return true;
  }

  return (
    typeof candidate.codeName === 'string' &&
    UNRESUMABLE_CHANGE_STREAM_CODE_NAMES.has(candidate.codeName)
  );
};
