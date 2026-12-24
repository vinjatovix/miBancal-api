import httpStatus from 'http-status';

import type { ApiErrorResponse } from '../../shared/interfaces/ApiErrorResponse.js';

type BodyReadRefusal = {
  status: number;
  answer: ApiErrorResponse;
};

const malformedBody = (cause: string): BodyReadRefusal => ({
  status: httpStatus.BAD_REQUEST,
  answer: { message: 'Validation error', errors: { body: cause } }
});

const oversizedBody = (cause: string): BodyReadRefusal => ({
  status: httpStatus.REQUEST_ENTITY_TOO_LARGE,
  answer: { message: 'Request body too large', errors: { body: cause } }
});

const unsupportedBody = (cause: string): BodyReadRefusal => ({
  status: httpStatus.UNSUPPORTED_MEDIA_TYPE,
  answer: {
    message: 'Unsupported request body format',
    errors: { body: cause }
  }
});

const INVALID_JSON = malformedBody('Invalid JSON in request body');
const INCOMPLETE_BODY = malformedBody('Incomplete request body');
const UNREADABLE_COMPRESSED_BODY = malformedBody(
  'Compressed request body cannot be read'
);

const REFUSAL_BY_TYPE: ReadonlyMap<unknown, BodyReadRefusal> = new Map([
  ['request.aborted', INCOMPLETE_BODY],
  ['request.size.invalid', INCOMPLETE_BODY],
  [
    'querystring.parse.rangeError',
    malformedBody('Too many levels of nested fields')
  ],
  ['entity.too.large', oversizedBody('Exceeds the request body size limit')],
  ['parameters.too.many', oversizedBody('Exceeds the limit of form fields')],
  ['encoding.unsupported', unsupportedBody('Unsupported compression')],
  ['charset.unsupported', unsupportedBody('Unsupported character set')]
]);

const BROTLI_FORMAT_CODE_PREFIX = 'ERR__ERROR_FORMAT_';

const UNREADABLE_DATA_CODES: ReadonlySet<string> = new Set([
  'Z_DATA_ERROR',
  'Z_NEED_DICT',
  'Z_BUF_ERROR',
  'ZSTD_error_prefix_unknown',
  'ZSTD_error_version_unsupported',
  'ZSTD_error_frameParameter_unsupported',
  'ZSTD_error_frameParameter_windowTooLarge',
  'ZSTD_error_corruption_detected',
  'ZSTD_error_checksum_wrong',
  'ZSTD_error_literals_headerWrong',
  'ZSTD_error_dictionary_corrupted',
  'ZSTD_error_dictionary_wrong',
  'ZSTD_error_tableLog_tooLarge',
  'ZSTD_error_maxSymbolValue_tooLarge',
  'ZSTD_error_maxSymbolValue_tooSmall',
  'ZSTD_error_srcSize_wrong',
  'ZSTD_error_dstSize_tooSmall'
]);

const isUnreadableDataCode = (code: unknown): boolean =>
  typeof code === 'string' &&
  (UNREADABLE_DATA_CODES.has(code) ||
    code.startsWith(BROTLI_FORMAT_CODE_PREFIX));

// Node labels a decompression failure only with its code; the client status is
// what tells that the body reader met it and not another part of the API.
const isUnreadableCompressedBody = (err: object): boolean =>
  'status' in err &&
  err.status === httpStatus.BAD_REQUEST &&
  'code' in err &&
  isUnreadableDataCode(err.code);

export const bodyReadRefusal = (err: unknown): BodyReadRefusal | undefined => {
  if (typeof err !== 'object' || err === null) {
    return undefined;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    return INVALID_JSON;
  }

  if (isUnreadableCompressedBody(err)) {
    return UNREADABLE_COMPRESSED_BODY;
  }

  return 'type' in err ? REFUSAL_BY_TYPE.get(err.type) : undefined;
};
