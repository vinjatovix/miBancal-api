import { once } from 'node:events';
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type ServerResponse
} from 'node:http';
import type { AddressInfo } from 'node:net';

export type S3Operation = 'list' | 'head' | 'get' | 'put';

export type StoredObject = {
  body: Buffer;
  metadata: Record<string, string>;
};

export type S3Request = {
  operation: S3Operation;
  headers: IncomingHttpHeaders;
};

/** What happens to the next uploads. */
export type UploadFault =
  | 'refuse'
  | 'cut'
  | 'shorten'
  /** Stores the object, but the client gets an error and sends it again. */
  | 'losesFirstAnswer';

export type S3StubServer = {
  endpoint: string;
  objects: Map<string, StoredObject>;
  requests: S3Request[];
  uploadFault: UploadFault | undefined;
  /** These operations never get an answer. */
  silent: Set<S3Operation>;
  delayMs: number;
  pageSize: number;
  close(): Promise<void>;
};

const METADATA_PREFIX = 'x-amz-meta-';

const operationOf = (request: IncomingMessage, key: string): S3Operation => {
  if (request.method === 'PUT') return 'put';
  if (request.method === 'HEAD') return 'head';
  return key === '' ? 'list' : 'get';
};

const metadataOf = (headers: IncomingHttpHeaders): Record<string, string> =>
  Object.fromEntries(
    Object.entries(headers)
      .filter(([name]) => name.startsWith(METADATA_PREFIX))
      .map(([name, value]) => [
        name.slice(METADATA_PREFIX.length),
        String(value)
      ])
  );

const sendError = (
  response: ServerResponse,
  status: number,
  code: string
): void => {
  response.writeHead(status, { 'content-type': 'application/xml' });
  response.end(`<Error><Code>${code}</Code><Message>${code}</Message></Error>`);
};

/** The list, head, get and put of R2, in memory, for one bucket. */
export const startS3StubServer = async (): Promise<S3StubServer> => {
  const objects = new Map<string, StoredObject>();
  const requests: S3Request[] = [];

  const list = (url: URL, response: ServerResponse): void => {
    const start = Number(url.searchParams.get('continuation-token') ?? 0);
    const end = start + stub.pageSize;
    const page = [...objects.keys()].slice(start, end);
    const isTruncated = objects.size > end;
    const contents = page
      .map((name) => `<Contents><Key>${name}</Key></Contents>`)
      .join('');
    const next = isTruncated
      ? `<NextContinuationToken>${end}</NextContinuationToken>`
      : '';
    response.writeHead(200, { 'content-type': 'application/xml' });
    response.end(
      `<ListBucketResult><IsTruncated>${isTruncated}</IsTruncated>${contents}${next}</ListBucketResult>`
    );
  };

  const read = (
    key: string,
    withBody: boolean,
    response: ServerResponse
  ): void => {
    const object = objects.get(key);
    if (object === undefined) {
      sendError(response, 404, 'NoSuchKey');
      return;
    }
    response.writeHead(200, {
      'content-length': object.body.length,
      ...Object.fromEntries(
        Object.entries(object.metadata).map(([name, value]) => [
          `${METADATA_PREFIX}${name}`,
          value
        ])
      )
    });
    response.end(withBody ? object.body : undefined);
  };

  const put = async (
    key: string,
    request: IncomingMessage,
    response: ServerResponse
  ): Promise<void> => {
    const fault = stub.uploadFault;
    if (fault === 'cut') {
      request.socket.destroy();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);

    if (fault === 'refuse') {
      sendError(response, 403, 'AccessDenied');
      return;
    }
    if (request.headers['if-none-match'] === '*' && objects.has(key)) {
      sendError(response, 412, 'PreconditionFailed');
      return;
    }
    objects.set(key, {
      body: fault === 'shorten' ? body.subarray(0, -1) : body,
      metadata: metadataOf(request.headers)
    });
    if (fault === 'losesFirstAnswer') {
      request.socket.destroy();
      return;
    }
    response.writeHead(200, { etag: '"stub"' });
    response.end();
  };

  const answer = async (
    request: IncomingMessage,
    response: ServerResponse
  ): Promise<void> => {
    const url = new URL(request.url ?? '', 'https://stub');
    const key = decodeURIComponent(url.pathname.split('/').slice(2).join('/'));
    const operation = operationOf(request, key);
    requests.push({ operation, headers: request.headers });
    if (stub.silent.has(operation)) return;
    if (stub.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, stub.delayMs));
    }

    if (operation === 'put') await put(key, request, response);
    else if (operation === 'list') list(url, response);
    else read(key, operation === 'get', response);
  };

  const server = createServer((request, response) => {
    answer(request, response).catch(() => response.destroy());
  });
  const stub: S3StubServer = {
    endpoint: '',
    objects,
    requests,
    uploadFault: undefined,
    silent: new Set(),
    delayMs: 0,
    pageSize: 1000,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, 'close');
    }
  };
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  stub.endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return stub;
};
