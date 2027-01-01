import type { Server } from 'node:http';
import express, { type Express } from 'express';
import request from 'supertest';

import { errorHandler } from '../../../../src/apps/agroApi/middlewares/errorHandler.js';
import { answerUnknownPath } from '../../../../src/apps/agroApi/middlewares/index.js';
import { createDocumentationRouter } from '../../../../src/apps/agroApi/openapi/documentationRouter.js';
import {
  closeServer,
  listenOnLoopback
} from '../middlewares/fixtures/loopbackServer.js';
import { buildRecordingLogger } from '../middlewares/fixtures/requestLoggerFakes.js';
import { expectUnknownPathAnswer } from '../middlewares/fixtures/unknownPathAnswer.js';

const PAGE_PATH = '/docs/';
const SPEC_TITLE = 'Contract of the test garden';
const HTML = /^text\/html/;
const RELOADS = 20;

const buildApp = (): Express => {
  const app = express();
  app.use(
    '/docs',
    createDocumentationRouter({
      openapi: '3.0.3',
      info: { title: SPEC_TITLE, version: '1.0.0' },
      paths: {}
    })
  );
  app.use(answerUnknownPath);
  app.use(errorHandler({ logger: buildRecordingLogger() }));

  return app;
};

const filesNamedBy = (page: string): string[] =>
  [...page.matchAll(/(?:src|href)="([^"#][^"]*)"/g)].map(
    ([, reference = '']) =>
      new URL(reference, `http://api.example${PAGE_PATH}`).pathname
  );

describe('documentation of the API', () => {
  let server: Server;

  beforeEach(async () => {
    server = await listenOnLoopback(buildApp());
  });

  afterEach(async () => {
    await closeServer(server);
  });

  it('should send the address without the final slash to the page', async () => {
    const response = await request(server).get('/docs');

    expect(response.status).toBe(301);
    expect(response.headers.location).toBe(PAGE_PATH);
  });

  it('should serve the page', async () => {
    const read = await request(server).get(PAGE_PATH);
    const headersOnly = await request(server).head(PAGE_PATH);

    expect(read.status).toBe(200);
    expect(read.headers['content-type']).toMatch(HTML);
    expect(headersOnly.status).toBe(200);
  });

  it('should serve every file that the page names', async () => {
    const { text } = await request(server).get(PAGE_PATH);
    const files = filesNamedBy(text);

    expect(files).toContain('/docs/swagger-ui-bundle.js');
    for (const file of files) {
      const { status, headers } = await request(server).get(file);

      expect({ file, status }).toEqual({ file, status: 200 });
      expect(headers['content-type']).not.toMatch(HTML);
    }
  });

  it('should serve the source map that the stylesheet names', async () => {
    const { status, headers } = await request(server).get(
      '/docs/swagger-ui.css.map'
    );

    expect(status).toBe(200);
    expect(headers['content-type']).not.toMatch(HTML);
  });

  it('should show the contract that it receives', async () => {
    const { text } = await request(server).get('/docs/swagger-ui-init.js');

    expect(text).toContain(SPEC_TITLE);
  });

  it('should serve the page each time that it is loaded again', async () => {
    for (let load = 0; load < RELOADS; load += 1) {
      const { status } = await request(server).get(PAGE_PATH);

      expect(status).toBe(200);
    }
  });

  it.each([
    '/docs/.env',
    '/docs/phpinfo.php',
    '/docs/package.json',
    '/docs/x/package.json',
    '/docs/README.md',
    '/docs/index.html',
    '/docs/x/swagger-ui-init.js'
  ])(
    'should answer %s with the JSON not found error of the API',
    async (path) => {
      expectUnknownPathAnswer(await request(server).get(path));
    }
  );

  it('should answer a write to the page with the JSON not found error of the API', async () => {
    expectUnknownPathAnswer(await request(server).post(PAGE_PATH));
  });
});
