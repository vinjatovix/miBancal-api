import { bodyReadRefusal } from '../../../../../src/apps/agroApi/middlewares/helpers/index.js';

const LIBRARY_MESSAGE = 'internal detail of the library';

const readerError = (labels: Record<string, unknown>): Error =>
  Object.assign(new Error(LIBRARY_MESSAGE), labels);

const UNREADABLE_COMPRESSED_BODY_CODES = [
  'Z_DATA_ERROR',
  'Z_NEED_DICT',
  'Z_BUF_ERROR',
  'ERR__ERROR_FORMAT_PADDING_1',
  'ERR__ERROR_FORMAT_WINDOW_BITS',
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
];

const SERVER_FAILURE_CODES = [
  'Z_MEM_ERROR',
  'ERR__ERROR_ALLOC_CONTEXT_MODES',
  'ZSTD_error_memory_allocation'
];

describe('bodyReadRefusal', () => {
  it('should refuse a body that is not valid JSON with a fixed answer', () => {
    const error = Object.assign(new SyntaxError(LIBRARY_MESSAGE), {
      body: '{"password":hunter2}',
      type: 'entity.parse.failed',
      status: 400
    });

    expect(bodyReadRefusal(error)).toEqual({
      status: 400,
      answer: {
        message: 'Validation error',
        errors: { body: 'Invalid JSON in request body' }
      }
    });
  });

  it.each([
    {
      type: 'request.aborted',
      status: 400,
      message: 'Validation error',
      body: 'Incomplete request body'
    },
    {
      type: 'request.size.invalid',
      status: 400,
      message: 'Validation error',
      body: 'Incomplete request body'
    },
    {
      type: 'querystring.parse.rangeError',
      status: 400,
      message: 'Validation error',
      body: 'Too many levels of nested fields'
    },
    {
      type: 'entity.too.large',
      status: 413,
      message: 'Request body too large',
      body: 'Exceeds the request body size limit'
    },
    {
      type: 'parameters.too.many',
      status: 413,
      message: 'Request body too large',
      body: 'Exceeds the limit of form fields'
    },
    {
      type: 'encoding.unsupported',
      status: 415,
      message: 'Unsupported request body format',
      body: 'Unsupported compression'
    },
    {
      type: 'charset.unsupported',
      status: 415,
      message: 'Unsupported request body format',
      body: 'Unsupported character set'
    }
  ])(
    'should refuse a reader error of type $type with $status and a fixed answer',
    ({ type, status, message, body }) => {
      expect(bodyReadRefusal(readerError({ type }))).toEqual({
        status,
        answer: { message, errors: { body } }
      });
    }
  );

  it.each(UNREADABLE_COMPRESSED_BODY_CODES)(
    'should refuse a compressed body that fails with the code %s',
    (code) => {
      expect(bodyReadRefusal(readerError({ code, status: 400 }))).toEqual({
        status: 400,
        answer: {
          message: 'Validation error',
          errors: { body: 'Compressed request body cannot be read' }
        }
      });
    }
  );

  it.each(UNREADABLE_COMPRESSED_BODY_CODES)(
    'should not refuse a failure with the code %s that does not come from the body reader',
    (code) => {
      expect(bodyReadRefusal(readerError({ code }))).toBeUndefined();
      expect(
        bodyReadRefusal(readerError({ code, status: 500 }))
      ).toBeUndefined();
    }
  );

  it.each(SERVER_FAILURE_CODES)(
    'should not blame the client for a decompression failure with the code %s',
    (code) => {
      expect(
        bodyReadRefusal(readerError({ code, status: 400 }))
      ).toBeUndefined();
    }
  );

  it.each([
    'entity.parse.failed',
    'entity.verify.failed',
    'constructor',
    'stream.encoding.set',
    'stream.not.readable'
  ])(
    'should not blame the client for an error of type %s, even with a client status',
    (type) => {
      expect(
        bodyReadRefusal(readerError({ type, status: 400 }))
      ).toBeUndefined();
    }
  );

  it.each([
    { failure: 'a syntax error without a body', error: new SyntaxError('x') },
    { failure: 'an error without labels', error: new Error('x') },
    { failure: 'a thrown text', error: 'request.aborted' },
    { failure: 'a missing error', error: undefined },
    { failure: 'a null error', error: null }
  ])('should not refuse $failure', ({ error }) => {
    expect(bodyReadRefusal(error)).toBeUndefined();
  });
});
