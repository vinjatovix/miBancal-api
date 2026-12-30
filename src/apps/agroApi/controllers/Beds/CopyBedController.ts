import { type NextFunction, type Request, type Response } from 'express';
import httpStatus from 'http-status';

import type { CopyBed } from '../../../../Contexts/Agro/Beds/application/useCases/CopyBed.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { setVersionETag } from '../../shared/versionTags.js';
import { toBedResponse } from './bedResponse.js';
import { copyBedRequest } from './requestSchemas.js';

export type CopyBedControllerDependencies = {
  copyBed: CopyBed;
};

export class CopyBedController extends HttpController {
  protected readonly copyBed: CopyBed;

  constructor({ copyBed }: CopyBedControllerDependencies) {
    super();
    this.copyBed = copyBed;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidatedRequest(res, copyBedRequest);
      const user = res.locals.user as UserSessionInfo;

      const { copies, layoutTag } = await this.copyBed.execute(
        {
          bedId: params.id,
          includeCrops: body.includeCrops,
          sownHere: body.sownHere,
          copies: body.copies
        },
        user
      );

      const response = copies.map((copy) => toBedResponse(copy));

      setVersionETag(res, layoutTag.version, layoutTag.digest);
      res.status(httpStatus.CREATED).json(response);
    } catch (error) {
      next(error);
    }
  };
}
