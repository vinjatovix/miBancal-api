import type { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';

import type { RecordCultivationLogEntry } from '../../../../Contexts/Agro/CultivationLogs/application/useCases/RecordCultivationLogEntry.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { toCultivationLogEntryResponse } from './cultivationLogEntryResponse.js';
import { recordCultivationLogEntryRequest } from './requestSchemas.js';
import { cultivationLogEntryResponseSchema } from './responseSchemas.js';

export type RecordCultivationLogEntryControllerDependencies = {
  recordCultivationLogEntry: RecordCultivationLogEntry;
  logger: AppLogger;
};

export class RecordCultivationLogEntryController extends HttpController {
  private readonly recordCultivationLogEntry: RecordCultivationLogEntry;
  private readonly logger: AppLogger;

  constructor({
    recordCultivationLogEntry,
    logger
  }: RecordCultivationLogEntryControllerDependencies) {
    super();
    this.recordCultivationLogEntry = recordCultivationLogEntry;
    this.logger = logger;
  }

  protected override status(): number {
    return httpStatus.CREATED;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidatedRequest(
        res,
        recordCultivationLogEntryRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const entry = await this.recordCultivationLogEntry.execute({
        ...body,
        userId: user.id,
        recordedBy: user.username
      });

      setVersionETag(res, entry.recordedAt.getTime(), entry.version);
      res.status(this.status()).json(
        checkResponse(
          cultivationLogEntryResponseSchema,
          toCultivationLogEntryResponse(entry.toPrimitives()),
          {
            resource: 'CultivationLogEntry',
            id: entry.id,
            logger: this.logger
          }
        )
      );
    } catch (error) {
      next(error);
    }
  };
}
