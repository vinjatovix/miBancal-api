import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type {
  RequestAccountDeletion,
  UserSessionInfo
} from '../../../../Contexts/Auth/application/index.js';
import { HttpController } from '../../shared/HttpController.js';

export type RequestAccountDeletionControllerDependencies = {
  requestAccountDeletion: RequestAccountDeletion;
};

export class RequestAccountDeletionController extends HttpController {
  private readonly requestAccountDeletion: RequestAccountDeletion;

  constructor({
    requestAccountDeletion
  }: RequestAccountDeletionControllerDependencies) {
    super();
    this.requestAccountDeletion = requestAccountDeletion;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const user = res.locals.user as UserSessionInfo;
      await this.requestAccountDeletion.execute({ userId: user.id });
      res.status(this.status()).send();
    } catch (error) {
      next(error);
    }
  };

  protected status(): number {
    return httpStatus.ACCEPTED;
  }
}
