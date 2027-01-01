import type { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';

import type { DeleteCultivationLogEntry } from '../../../../Contexts/Agro/CultivationLogs/application/useCases/DeleteCultivationLogEntry.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { deleteCultivationLogEntryRequest } from './requestSchemas.js';

export type DeleteCultivationLogEntryControllerDependencies = {
  deleteCultivationLogEntry: DeleteCultivationLogEntry;
};

export class DeleteCultivationLogEntryController extends HttpController {
  private readonly deleteCultivationLogEntry: DeleteCultivationLogEntry;

  constructor({
    deleteCultivationLogEntry
  }: DeleteCultivationLogEntryControllerDependencies) {
    super();
    this.deleteCultivationLogEntry = deleteCultivationLogEntry;
  }

  protected override status(): number {
    return httpStatus.NO_CONTENT;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, query } = getValidatedRequest(
        res,
        deleteCultivationLogEntryRequest
      );
      const user = res.locals.user as UserSessionInfo;

      await this.deleteCultivationLogEntry.execute({
        id: params.id,
        userId: user.id,
        username: user.username,
        ...query
      });

      res.status(this.status()).end();
    } catch (error) {
      next(error);
    }
  };
}
