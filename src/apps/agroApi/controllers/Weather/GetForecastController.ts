import { type NextFunction, type Request, type Response } from 'express';

import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { truncateCell } from '../../../../Contexts/shared/plugins/masking/fieldRules.js';
import type { GetForecast } from '../../../../Contexts/Weather/Forecast/application/useCases/GetForecast.js';
import { toWeatherForecastResponse } from '../../../../Contexts/Weather/Forecast/mappers/weatherForecastResponseMapper.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import { getWeatherForecastRequest } from './requestSchemas.js';
import { weatherForecastResponseSchema } from './responseSchemas.js';

export type GetForecastControllerDependencies = {
  getForecast: GetForecast;
  logger: AppLogger;
};

export class GetForecastController extends HttpController {
  private readonly getForecast: GetForecast;
  private readonly logger: AppLogger;

  constructor({ getForecast, logger }: GetForecastControllerDependencies) {
    super();
    this.getForecast = getForecast;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidatedRequest(res, getWeatherForecastRequest);

      const forecast = await this.getForecast.execute(query);
      const body = checkResponse(
        weatherForecastResponseSchema,
        toWeatherForecastResponse(forecast),
        {
          resource: 'Weather',
          id: truncateCell(forecast.cell),
          logger: this.logger
        }
      );

      res.status(this.status()).json(body);
    } catch (error) {
      next(error);
    }
  };
}
