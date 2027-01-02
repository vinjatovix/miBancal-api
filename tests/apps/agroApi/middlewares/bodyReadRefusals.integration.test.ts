import type { Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import path from 'node:path';
import {
  brotliCompressSync,
  deflateSync,
  gzipSync,
  zstdCompressSync
} from 'node:zlib';

import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response
} from 'express';
import { assertResponseMatchesOpenApi } from 'pure-openapi-assert';
import request from 'supertest';
import type { Mock } from 'vitest';

import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import { mountRequestIntake } from '../../../../src/apps/agroApi/requestIntake.js';
import type { ApiErrorResponse } from '../../../../src/apps/agroApi/shared/interfaces/ApiErrorResponse.js';
import { closeServer, listenOnLoopback } from './fixtures/loopbackServer.js';
import {
  SECURITY_HEADERS,
  securityHeadersOf
} from './fixtures/refusalHeaders.js';
import {
  buildRecordingLogger,
  type RecordingLogger
} from './fixtures/requestLoggerFakes.js';

const ROUTE = '/api/v1/auth/login';
const OPENAPI_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);
const BODY_LIMIT_BYTES = 8 * 1024;
const SENT_VALUE = 'canary7';
const JSON_TYPE = 'application/json';
const FORM_TYPE = 'application/x-www-form-urlencoded';

const COMPRESSIONS = [
  { name: 'gzip', compress: gzipSync },
  { name: 'deflate', compress: deflateSync },
  { name: 'br', compress: brotliCompressSync },
  { name: 'zstd', compress: zstdCompressSync }
] as const;

const malformed = (cause: string): ApiErrorResponse => ({
  message: 'Validation error',
  errors: { body: cause }
});

const tooLarge = (cause: string): ApiErrorResponse => ({
  message: 'Request body too large',
  errors: { body: cause }
});

const unsupported = (cause: string): ApiErrorResponse => ({
  message: 'Unsupported request body format',
  errors: { body: cause }
});

const UNREADABLE = malformed('Compressed request body cannot be read');
const OVER_SIZE_LIMIT = tooLarge('Exceeds the request body size limit');
const UNKNOWN_COMPRESSION = unsupported('Unsupported compression');
const UNKNOWN_CHARACTER_SET = unsupported('Unsupported character set');

type SentBody = {
  type?: string;
  encoding?: string;
  body: string | Buffer;
};

type RefusalCase = SentBody & {
  fault: string;
  status: number;
  answer: ApiErrorResponse;
};

const jsonHolding = (value: string): Buffer =>
  Buffer.from(JSON.stringify({ notes: value }));

const oversizedJson = jsonHolding(
  SENT_VALUE + 'x'.repeat(BODY_LIMIT_BYTES * 2)
);

const damaged = (compressed: Buffer): Buffer =>
  Buffer.concat([
    Buffer.from(SENT_VALUE),
    compressed.subarray(SENT_VALUE.length)
  ]);

const cut = (compressed: Buffer): Buffer =>
  compressed.subarray(0, Math.floor(compressed.length / 2));

const formWithFields = (count: number): string =>
  [`${SENT_VALUE}=1`, ...new Array<string>(count - 1).fill('a=1')].join('&');

const formWithNestedLevels = (levels: number): string =>
  `${SENT_VALUE}${'[b]'.repeat(levels)}=1`;

const REFUSALS: RefusalCase[] = [
  {
    fault: 'a body that is not valid JSON',
    body: `{"password":${SENT_VALUE}}`,
    status: 400,
    answer: malformed('Invalid JSON in request body')
  },
  ...COMPRESSIONS.flatMap(({ name, compress }) => [
    {
      fault: `a damaged ${name} body`,
      encoding: name,
      body: damaged(compress(jsonHolding(SENT_VALUE.repeat(5)))),
      status: 400,
      answer: UNREADABLE
    },
    {
      fault: `a cut ${name} body`,
      encoding: name,
      body: cut(compress(jsonHolding(SENT_VALUE.repeat(5)))),
      status: 400,
      answer: UNREADABLE
    },
    {
      fault: `an empty body announced as ${name}`,
      encoding: name,
      body: '',
      status: 400,
      answer: UNREADABLE
    }
  ]),
  {
    fault: 'a form with more than 1000 fields',
    type: FORM_TYPE,
    body: formWithFields(1001),
    status: 413,
    answer: tooLarge('Exceeds the limit of form fields')
  },
  {
    fault: 'a form with more than 32 levels of nested fields',
    type: FORM_TYPE,
    body: formWithNestedLevels(33),
    status: 400,
    answer: malformed('Too many levels of nested fields')
  },
  {
    fault: 'a JSON body over the size limit',
    body: oversizedJson,
    status: 413,
    answer: OVER_SIZE_LIMIT
  },
  {
    fault: 'a form over the size limit',
    type: FORM_TYPE,
    body: `${SENT_VALUE}=${'x'.repeat(BODY_LIMIT_BYTES)}`,
    status: 413,
    answer: OVER_SIZE_LIMIT
  },
  {
    fault: 'a small compressed body that grows over the size limit',
    encoding: 'gzip',
    body: gzipSync(oversizedJson),
    status: 413,
    answer: OVER_SIZE_LIMIT
  },
  {
    fault: 'an unknown compression',
    encoding: SENT_VALUE,
    body: '{}',
    status: 415,
    answer: UNKNOWN_COMPRESSION
  },
  {
    fault: 'an unknown compression with an empty body',
    encoding: SENT_VALUE,
    body: '',
    status: 415,
    answer: UNKNOWN_COMPRESSION
  },
  {
    fault: 'an unknown compression with an oversized body',
    encoding: SENT_VALUE,
    body: oversizedJson,
    status: 415,
    answer: UNKNOWN_COMPRESSION
  },
  {
    fault: 'an unknown character set',
    type: `${JSON_TYPE}; charset=${SENT_VALUE}`,
    body: '{}',
    status: 415,
    answer: UNKNOWN_CHARACTER_SET
  },
  {
    fault: 'an unknown character set of the UTF family',
    type: `${JSON_TYPE}; charset=utf-${SENT_VALUE}`,
    body: '{}',
    status: 415,
    answer: UNKNOWN_CHARACTER_SET
  }
];

type ReaderError = Error & { type?: string; code?: string };

type Recorder = {
  logger: RecordingLogger;
  errorHandled: Promise<void>;
  markErrorHandled: () => void;
  reachedRoute: Mock<(...args: [unknown]) => void>;
  readerErrors: ReaderError[];
};

const buildRecorder = (): Recorder => {
  let markErrorHandled = (): void => undefined;
  const errorHandled = new Promise<void>((resolve) => {
    markErrorHandled = resolve;
  });

  return {
    logger: buildRecordingLogger(),
    errorHandled,
    markErrorHandled,
    reachedRoute: vi.fn<(...args: [unknown]) => void>(),
    readerErrors: []
  };
};

const buildApp = (
  { logger, markErrorHandled, reachedRoute, readerErrors }: Recorder,
  mountBodyReader: (app: Express) => void
): Express => {
  const app = express();
  mountBodyReader(app);
  app.all(ROUTE, (req, res) => {
    reachedRoute(req.body);
    res.json({ accepted: true });
  });
  app.use(
    (error: ReaderError, _req: Request, _res: Response, next: NextFunction) => {
      readerErrors.push(error);
      next(error);
    }
  );
  const handleError = errorHandler({ logger });
  app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
    handleError(error, req, res, next);
    markErrorHandled();
  });

  return app;
};

const mountRealIntake = (app: Express): void =>
  mountRequestIntake(app, {
    allowedOrigins: [],
    jsonBodyLimit: BODY_LIMIT_BYTES,
    formBodyLimit: BODY_LIMIT_BYTES,
    refuseSweeper: (_req, _res, next) => next(),
    limiter: (_req, _res, next) => next()
  });

describe('refusals while the body is read', () => {
  let recorder: Recorder;
  let server: Server;

  const send = ({ type = JSON_TYPE, encoding, body }: SentBody) => {
    const pending = request(server)
      .post(ROUTE)
      .set('Content-Type', type)
      .set('Content-Length', String(Buffer.byteLength(body)))
      .serialize((sent: unknown) => sent as string);

    if (encoding !== undefined) {
      pending.set('Content-Encoding', encoding);
    }

    return body.length === 0 ? pending : pending.send(body);
  };

  beforeEach(async () => {
    recorder = buildRecorder();
    server = await listenOnLoopback(buildApp(recorder, mountRealIntake));
  });

  afterEach(async () => {
    await closeServer(server);
  });

  it.each(REFUSALS)(
    'should answer $status with a fixed text to $fault',
    async ({ status, answer, ...sent }) => {
      const response = await send(sent);

      expect(response.status).toBe(status);
      expect(response.body).toEqual(answer);
      expect(recorder.reachedRoute).not.toHaveBeenCalled();
      expect(recorder.logger.error).not.toHaveBeenCalled();
    }
  );

  it.each(REFUSALS)(
    'should repeat no sent value and no detail of the library to $fault',
    async (sent) => {
      const text = (await send(sent)).text.toLowerCase();
      const [readerError] = recorder.readerErrors;

      expect(readerError).toBeDefined();
      expect(text).not.toContain(SENT_VALUE);
      expect(text).not.toContain(readerError?.message.toLowerCase());
      expect(text).not.toContain(
        String(readerError?.code ?? readerError?.type).toLowerCase()
      );
    }
  );

  it.each(REFUSALS)(
    'should send the security headers of an accepted request to $fault',
    async (sent) => {
      const accepted = await send({ body: '{}' });
      const refused = await send(sent);
      const expected = securityHeadersOf(accepted.headers);

      expect(Object.values(expected).filter(Boolean)).toHaveLength(
        SECURITY_HEADERS.length
      );
      expect(securityHeadersOf(refused.headers)).toEqual(expected);
      expect(refused.headers).not.toHaveProperty('x-powered-by');
    }
  );

  it.each(REFUSALS)(
    'should answer as the contract declares to $fault',
    async ({ status, ...sent }) => {
      const response = await send(sent);

      expect(response.status).toBe(status);
      await assertResponseMatchesOpenApi({
        specPath: OPENAPI_SPEC_PATH,
        path: ROUTE,
        method: 'POST',
        status: response.status,
        body: response.body,
        headers: response.headers
      });
    }
  );

  it.each(COMPRESSIONS)(
    'should pass a valid $name body to the route',
    async ({ name, compress }) => {
      const response = await send({
        encoding: name,
        body: compress(jsonHolding(SENT_VALUE))
      });

      expect(response.status).toBe(200);
      expect(recorder.reachedRoute).toHaveBeenCalledWith({ notes: SENT_VALUE });
    }
  );

  it('should pass a deletion without a body to the route', async () => {
    const response = await request(server).delete(ROUTE);

    expect(response.status).toBe(200);
    expect(recorder.reachedRoute).toHaveBeenCalledTimes(1);
  });

  it('should record no internal error when the connection is cut while a body is sent', async () => {
    const { port } = server.address() as AddressInfo;
    const socket = connect(port, '127.0.0.1');
    const bodyStarted = new Promise<void>((resolve) => {
      server.once('request', () => resolve());
    });

    socket.write(
      [
        `POST ${ROUTE} HTTP/1.1`,
        'Host: localhost',
        `Content-Type: ${JSON_TYPE}`,
        'Content-Length: 500',
        '',
        '{"notes":'
      ].join('\r\n')
    );
    await bodyStarted;
    socket.destroy();
    await recorder.errorHandled;

    expect(recorder.readerErrors.map(({ type }) => type)).toEqual([
      'request.aborted'
    ]);
    expect(recorder.reachedRoute).not.toHaveBeenCalled();
    expect(recorder.logger.error).not.toHaveBeenCalled();
  });
});

describe('unknown failures while the body is read', () => {
  const failingWith = (message: string) => (): never => {
    throw new TypeError(message);
  };

  it.each([
    {
      failure: 'the check of the received bytes',
      label: 'entity.verify.failed',
      clientStatus: 403,
      reader: () => express.json({ verify: failingWith('check failed') })
    },
    {
      failure: 'the conversion of a read value',
      label: 'entity.parse.failed',
      clientStatus: 400,
      reader: () => express.json({ reviver: failingWith('conversion failed') })
    }
  ])(
    'should answer 500 and record one internal error when $failure fails',
    async ({ label, clientStatus, reader }) => {
      const recorder = buildRecorder();
      const server = await listenOnLoopback(
        buildApp(recorder, (app) => app.use(reader()))
      );

      try {
        const response = await request(server).post(ROUTE).send({ notes: 'x' });

        expect(recorder.readerErrors).toEqual([
          expect.objectContaining({ type: label, status: clientStatus })
        ]);
        expect(response.status).toBe(500);
        expect(response.body).toEqual({ message: 'Internal server error' });
        expect(recorder.logger.error).toHaveBeenCalledTimes(1);
      } finally {
        await closeServer(server);
      }
    }
  );
});
