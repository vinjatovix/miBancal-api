import { type NextFunction, type Request, type Response } from 'express';
import type { RefreshToken } from '../../../../Contexts/Auth/application/index.js';
import { currentSession } from '../../shared/currentSession.js';
import { HttpController } from '../../shared/HttpController.js';

export type RefreshTokenControllerDependencies = {
  refreshToken: RefreshToken;
};

export class RefreshTokenController extends HttpController {
  protected readonly refreshToken: RefreshToken;
  constructor({ refreshToken }: RefreshTokenControllerDependencies) {
    super();
    this.refreshToken = refreshToken;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const refreshedToken = await this.refreshToken.run(currentSession(res));
      res.status(this.status()).json({ token: refreshedToken });
    } catch (error) {
      next(error);
    }
  };
}
