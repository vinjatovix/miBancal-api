import { type NextFunction, type Request, type Response } from 'express';

import type { ListLocationEditors } from '../../../../Contexts/Agro/LocationSharing/application/useCases/ListLocationEditors.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkPage } from '../../shared/responseValidation.js';
import { listLocationEditorsRequest } from './requestSchemas.js';
import { locationEditorResponseSchema } from './responseSchemas.js';

export type ListLocationEditorsControllerDependencies = {
  listLocationEditors: ListLocationEditors;
  logger: AppLogger;
};

export class ListLocationEditorsController extends HttpController {
  private readonly listLocationEditors: ListLocationEditors;
  private readonly logger: AppLogger;

  constructor({
    listLocationEditors,
    logger
  }: ListLocationEditorsControllerDependencies) {
    super();
    this.listLocationEditors = listLocationEditors;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, query } = getValidatedRequest(
        res,
        listLocationEditorsRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const page = await this.listLocationEditors.execute(
        params.id,
        user.id,
        query.pagination
      );

      res.status(this.status()).json(
        checkPage(locationEditorResponseSchema, page, {
          resource: 'LocationEditor',
          logger: this.logger
        })
      );
    } catch (error) {
      next(error);
    }
  };
}
