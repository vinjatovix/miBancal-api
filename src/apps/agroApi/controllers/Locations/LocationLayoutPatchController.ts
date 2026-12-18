import type { NextFunction, Request, Response } from 'express';

import type { UpdateLocationLayout } from '../../../../Contexts/Agro/Locations/application/useCases/UpdateLocationLayout.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import {
  getExpectedVersions,
  setVersionETag
} from '../../shared/versionTags.js';
import { updateLocationLayoutRequest } from './requestSchemas.js';

export type LocationLayoutPatchControllerDependencies = {
  updateLocationLayout: UpdateLocationLayout;
};

export class LocationLayoutPatchController extends HttpController {
  private readonly updateLocationLayout: UpdateLocationLayout;

  constructor({
    updateLocationLayout
  }: LocationLayoutPatchControllerDependencies) {
    super();
    this.updateLocationLayout = updateLocationLayout;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidatedRequest(
        res,
        updateLocationLayoutRequest
      );
      const user = res.locals.user as UserSessionInfo;

      const { layout, digest } = await this.updateLocationLayout.execute(
        {
          locationId: params.id,
          userId: user.id,
          beds: body.beds ?? [],
          greenhouses: body.greenhouses ?? []
        },
        user,
        getExpectedVersions(res)
      );

      setVersionETag(res, layout.location.version, digest);
      res.status(this.status()).json(layout);
    } catch (error) {
      next(error);
    }
  };
}
