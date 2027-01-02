import type { NextFunction, Request, Response } from 'express';

import type { PreviewEntryDeletion } from '../../../../Contexts/Agro/Reminders/application/useCases/PreviewEntryDeletion.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkResponse } from '../../shared/responseValidation.js';
import {
  entryDeletionPreviewResponseSchema,
  toEntryDeletionPreviewResponse
} from './entryDeletionPreviewResponse.js';
import { previewEntryDeletionRequest } from './requestSchemas.js';

export type PreviewEntryDeletionControllerDependencies = {
  previewEntryDeletion: PreviewEntryDeletion;
  logger: AppLogger;
};

export class PreviewEntryDeletionController extends HttpController {
  private readonly previewEntryDeletion: PreviewEntryDeletion;
  private readonly logger: AppLogger;

  constructor({
    previewEntryDeletion,
    logger
  }: PreviewEntryDeletionControllerDependencies) {
    super();
    this.previewEntryDeletion = previewEntryDeletion;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, previewEntryDeletionRequest);
      const user = res.locals.user as UserSessionInfo;

      const reopenable = await this.previewEntryDeletion.execute({
        id: params.id,
        userId: user.id,
        username: user.username
      });

      res.status(this.status()).json(
        checkResponse(
          entryDeletionPreviewResponseSchema,
          toEntryDeletionPreviewResponse(reopenable),
          {
            resource: 'EntryDeletionPreview',
            id: params.id,
            logger: this.logger
          }
        )
      );
    } catch (error) {
      next(error);
    }
  };
}
