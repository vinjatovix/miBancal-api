import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { SignOut } from '../../../../Contexts/Auth/application/index.js';
import { currentSession } from '../../shared/currentSession.js';
import { HttpController } from '../../shared/HttpController.js';

export type SignOutControllerDependencies = {
  signOut: SignOut;
};

export class SignOutController extends HttpController {
  private readonly signOut: SignOut;

  constructor({ signOut }: SignOutControllerDependencies) {
    super();
    this.signOut = signOut;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { userId, sessionId } = currentSession(res);
      await this.signOut.execute({ userId, sessionId });
      res.status(this.status()).send();
    } catch (error) {
      next(error);
    }
  };

  protected status(): number {
    return httpStatus.NO_CONTENT;
  }
}
