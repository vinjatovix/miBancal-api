import type { NextFunction, Request, Response } from 'express';

import type { GetCultivationLogEntryById } from '../../../../Contexts/Agro/CultivationLogs/application/useCases/GetCultivationLogEntryById.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { toCultivationLogEntryResponse } from './cultivationLogEntryResponse.js';
import { getCultivationLogEntryByIdRequest } from './requestSchemas.js';
import { cultivationLogEntryResponseSchema } from './responseSchemas.js';

export type GetCultivationLogEntryByIdControllerDependencies = {
  getCultivationLogEntryById: GetCultivationLogEntryById;
  logger: AppLogger;
};

export class GetCultivationLogEntryByIdController extends HttpController {
  private readonly getCultivationLogEntryById: GetCultivationLogEntryById;
  private readonly logger: AppLogger;

  constructor({
    getCultivationLogEntryById,
    logger
  }: GetCultivationLogEntryByIdControllerDependencies) {
    super();
    this.getCultivationLogEntryById = getCultivationLogEntryById;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(
        res,
        getCultivationLogEntryByIdRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const { kind, fields } = await this.getCultivationLogEntryById.execute(
        params.id,
        user.id
      );

      if (kind === 'complete') {
        setVersionETag(res, fields.recordedAt.getTime(), fields.version);
      }
      res.status(this.status()).json(
        checkResponse(
          cultivationLogEntryResponseSchema,
          toCultivationLogEntryResponse(fields),
          {
            resource: 'CultivationLogEntry',
            id: fields.id,
            logger: this.logger
          }
        )
      );
    } catch (error) {
      next(error);
    }
  };
}
