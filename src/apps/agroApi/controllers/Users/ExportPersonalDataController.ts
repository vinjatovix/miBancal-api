import { type NextFunction, type Request, type Response } from 'express';

import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { ExportPersonalData } from '../../../../Contexts/PersonalData/application/index.js';
import { HttpController } from '../../shared/HttpController.js';
import { personalDataExportFileName } from './personalDataExportFileName.js';

export type ExportPersonalDataControllerDependencies = {
  exportPersonalData: ExportPersonalData;
};

export class ExportPersonalDataController extends HttpController {
  private readonly exportPersonalData: ExportPersonalData;

  constructor({
    exportPersonalData
  }: ExportPersonalDataControllerDependencies) {
    super();
    this.exportPersonalData = exportPersonalData;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const user = res.locals.user as UserSessionInfo;
      const document = await this.exportPersonalData.execute({
        userId: user.id
      });

      res.set('Cache-Control', 'no-store');
      // Set by hand so the contract's quoted filename does not hinge on how
      // the content-disposition library decides to quote it.
      res.set(
        'Content-Disposition',
        `attachment; filename="${personalDataExportFileName(document.exportedAt)}"`
      );
      res.status(this.status()).json(document);
    } catch (error) {
      next(error);
    }
  };
}
