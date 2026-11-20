import { describe, expect, it } from '@jest/globals';

import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  DEFAULT_FORECAST_DAYS,
  ForecastHorizon,
  OPEN_METEO_FORECAST_MAX_DAYS
} from '../../../../../src/Contexts/Weather/shared/domain/ForecastHorizon.js';

describe('ForecastHorizon', () => {
  it('defaults to the configured forecast horizon', () => {
    expect(ForecastHorizon.create().days).toBe(DEFAULT_FORECAST_DAYS);
  });

  it.each([1, 7, OPEN_METEO_FORECAST_MAX_DAYS])(
    'accepts a day count within the provider bound %p',
    (days) => {
      expect(ForecastHorizon.create(days).days).toBe(days);
    }
  );

  it.each([0, -1, OPEN_METEO_FORECAST_MAX_DAYS + 1, 2.5, Number.NaN])(
    'rejects a day count outside the provider bound %p',
    (days) => {
      expect(() => ForecastHorizon.create(days)).toThrow(
        InvalidArgumentException
      );
    }
  );
});
