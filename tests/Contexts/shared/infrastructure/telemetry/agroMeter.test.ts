import { metrics } from '@opentelemetry/api';
import express from 'express';
import httpStatus from 'http-status';
import request from 'supertest';

import { createHttpServerMetricsMiddleware } from '../../../../../src/apps/agroApi/middlewares/httpServerMetrics.js';
import { agroMeter } from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import { buildInMemoryMeter } from './__fixtures__/inMemoryMetrics.js';

describe('agroMeter', () => {
  afterEach(() => {
    metrics.disable();
  });

  it('should report to the provider registered before it is asked for', async () => {
    const inMemory = buildInMemoryMeter();
    metrics.setGlobalMeterProvider(inMemory.provider);

    agroMeter().createCounter('agro.test.messages').add(2);

    const collected = await inMemory.collectMetric('agro.test.messages');
    expect(collected?.points).toEqual([{ attributes: {}, value: 2 }]);
  });

  it('should leave the API answers unchanged when the HTTP metrics use it with no provider registered', async () => {
    const buildApp = (measured: boolean): express.Express => {
      const app = express();
      if (measured) app.use(createHttpServerMetricsMiddleware(agroMeter()));
      app.get('/things/:id', (req, res) => {
        res.status(httpStatus.OK).json({ id: req.params.id });
      });
      return app;
    };

    const plain = await request(buildApp(false)).get('/things/42');
    const measured = await request(buildApp(true)).get('/things/42');

    expect(measured.status).toBe(plain.status);
    expect(measured.body).toEqual(plain.body);
  });
});
