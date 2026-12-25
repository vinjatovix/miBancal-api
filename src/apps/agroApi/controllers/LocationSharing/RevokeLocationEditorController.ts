import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { RevokeLocationEditor } from '../../../../Contexts/Agro/LocationSharing/application/useCases/RevokeLocationEditor.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { revokeLocationEditorRequest } from './requestSchemas.js';

export type RevokeLocationEditorControllerDependencies = {
  revokeLocationEditor: RevokeLocationEditor;
};

export class RevokeLocationEditorController extends HttpController {
  private readonly revokeLocationEditor: RevokeLocationEditor;

  constructor({
    revokeLocationEditor
  }: RevokeLocationEditorControllerDependencies) {
    super();
    this.revokeLocationEditor = revokeLocationEditor;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidatedRequest(res, revokeLocationEditorRequest);
      const user = res.locals.user as UserSessionInfo;

      await this.revokeLocationEditor.execute(
        params.id,
        params.editorId,
        user.id
      );

      res.status(httpStatus.NO_CONTENT).end();
    } catch (error) {
      next(error);
    }
  };
}
