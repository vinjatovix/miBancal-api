import { type NextFunction, type Request, type Response } from 'express';

import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { truncateCell } from '../../../../Contexts/shared/plugins/masking/fieldRules.js';
import type { QueryHistory } from '../../../../Contexts/Weather/History/application/useCases/QueryHistory.js';
import { toWeatherHistoryResponse } from '../../../../Contexts/Weather/History/mappers/weatherHistoryResponseMapper.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import { getWeatherHistoryRequest } from './requestSchemas.js';
import { weatherHistoryResponseSchema } from './responseSchemas.js';

export type GetHistoryControllerDependencies = {
  queryHistory: QueryHistory;
  logger: AppLogger;
};

export class GetHistoryController extends HttpController {
  private readonly queryHistory: QueryHistory;
  private readonly logger: AppLogger;

  constructor({ queryHistory, logger }: GetHistoryControllerDependencies) {
    super();
    this.queryHistory = queryHistory;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidatedRequest(res, getWeatherHistoryRequest);

      const result = await this.queryHistory.execute(query);
      const body = checkResponse(
        weatherHistoryResponseSchema,
        toWeatherHistoryResponse(result),
        {
          resource: 'Weather',
          id: truncateCell(result.cell),
          logger: this.logger
        }
      );

      res.status(this.status()).json(body);
    } catch (error) {
      next(error);
    }
  };
}
