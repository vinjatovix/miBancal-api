import type { NextFunction, Request, Response } from 'express';

import { GetForecastController } from '../../../../../src/apps/agroApi/controllers/Weather/GetForecastController.js';
import { GetHistoryController } from '../../../../../src/apps/agroApi/controllers/Weather/GetHistoryController.js';
import type { GetForecast } from '../../../../../src/Contexts/Weather/Forecast/application/useCases/GetForecast.js';
import type { QueryHistory } from '../../../../../src/Contexts/Weather/History/application/useCases/QueryHistory.js';
import {
  type FakeLogger,
  fakeLogger
} from '../../../../Contexts/shared/infrastructure/mailer/fakeLogger.js';

jest.mock(
  '../../../../../src/apps/agroApi/middlewares/validateRequest.js',
  () => ({ getValidatedRequest: () => ({ query: {} }) })
);

const CELL = 'ezjmgt';
const TRUNCATED_CELL = 'ezjmg';
const COORDINATES = { latitude: 42.6, longitude: -8.6 };
const BROKEN_COORDINATES = { latitude: Number.NaN, longitude: Number.NaN };

const useCaseAnswering = (result: object): unknown => ({
  execute: () => Promise.resolve(result)
});

const forecastController = (
  logger: FakeLogger,
  coordinates = BROKEN_COORDINATES
): GetForecastController =>
  new GetForecastController({
    logger,
    getForecast: useCaseAnswering({
      cell: CELL,
      coordinates,
      source: 'open-meteo',
      stale: false,
      generatedAt: '2026-12-14T00:00:00.000Z',
      expiresAt: '2026-12-14T02:00:00.000Z',
      days: []
    }) as GetForecast
  });

const historyController = (
  logger: FakeLogger,
  coordinates = BROKEN_COORDINATES
): GetHistoryController =>
  new GetHistoryController({
    logger,
    queryHistory: useCaseAnswering({
      cell: CELL,
      coordinates,
      range: { from: '2026-12-01', to: '2026-12-02' },
      records: [],
      uncovered: []
    }) as QueryHistory
  });

describe('a weather response that breaks its contract', () => {
  it.each([
    ['forecast', forecastController],
    ['history', historyController]
  ])(
    'should name the failing %s by its truncated cell',
    async (_name, build) => {
      const logger = fakeLogger();
      const next: NextFunction = jest.fn();

      await build(logger).run({} as Request, {} as Response, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(logger.error.mock.calls[0]?.[2]).toMatchObject({
        failures: [{ id: TRUNCATED_CELL }]
      });
    }
  );
});

describe('a weather response that meets its contract', () => {
  it.each([
    ['forecast', forecastController],
    ['history', historyController]
  ])('should answer the %s with the whole cell', async (_name, build) => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    await build(fakeLogger(), COORDINATES).run(
      {} as Request,
      res as unknown as Response,
      jest.fn()
    );

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ cell: CELL })
    );
  });
});
