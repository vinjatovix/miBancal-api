import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { SignOutAll } from '../../../../Contexts/Auth/application/index.js';
import { currentSession } from '../../shared/currentSession.js';
import { HttpController } from '../../shared/HttpController.js';

export type SignOutAllControllerDependencies = {
  signOutAll: SignOutAll;
};

export class SignOutAllController extends HttpController {
  private readonly signOutAll: SignOutAll;

  constructor({ signOutAll }: SignOutAllControllerDependencies) {
    super();
    this.signOutAll = signOutAll;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { userId } = currentSession(res);
      await this.signOutAll.execute({ userId });
      res.status(this.status()).send();
    } catch (error) {
      next(error);
    }
  };

  protected status(): number {
    return httpStatus.NO_CONTENT;
  }
}
