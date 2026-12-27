import { type NextFunction, type Request, type Response } from 'express';
import type { UpdatePasswordLocal } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { currentSession } from '../../shared/currentSession.js';
import { HttpController } from '../../shared/HttpController.js';
import { updatePasswordRequest } from './requestSchemas.js';

export type UpdatePasswordLocalControllerDependencies = {
  updatePasswordLocal: UpdatePasswordLocal;
};

export class UpdatePasswordLocalController extends HttpController {
  protected readonly updatePasswordLocal: UpdatePasswordLocal;
  constructor({
    updatePasswordLocal
  }: UpdatePasswordLocalControllerDependencies) {
    super();
    this.updatePasswordLocal = updatePasswordLocal;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidatedRequest(res, updatePasswordRequest);
      const { userId, sessionId } = currentSession(res);

      await this.updatePasswordLocal.run(body, { userId, sessionId });

      res.status(this.status()).json({ message: 'User updated successfully' });
    } catch (error) {
      next(error);
    }
  };
}
