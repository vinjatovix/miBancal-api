import { type NextFunction, type Request, type Response } from 'express';

import type {
  CropHistoryEntry,
  CropHistoryQuery,
  ListCropHistory
} from '../../../../Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import {
  getValidatedRequest,
  type ValidatedRequest
} from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { checkPageBy } from '../../shared/responseValidation.js';
import { listCropHistoryRequest } from './requestSchemas.js';
import { cropHistoryEntryResponseSchema } from './responseSchemas.js';

export type ListCropHistoryControllerDependencies = {
  listCropHistory: ListCropHistory;
  logger: AppLogger;
};

type ValidatedHistoryQuery = ValidatedRequest<
  typeof listCropHistoryRequest
>['query'];

type ListFilter<T> = { eq?: T | undefined; in?: readonly T[] | undefined };

const valuesOf = <T>(filter: ListFilter<T> | undefined): T[] | undefined => {
  if (filter?.in !== undefined) return [...filter.in];
  return filter?.eq === undefined ? undefined : [filter.eq];
};

const toHistoryQuery = ({
  filter,
  sort,
  pagination
}: ValidatedHistoryQuery): CropHistoryQuery => ({
  bedIds: valuesOf(filter?.bedId) ?? [],
  ...(filter?.occupiedOn !== undefined && { occupiedOn: filter.occupiedOn }),
  ...(filter?.endReason !== undefined && {
    endReasons: valuesOf(filter.endReason)
  }),
  order: sort?.endedAt ?? 'desc',
  pagination
});

const entryName = (entry: CropHistoryEntry): string =>
  `${entry.plantInstanceId} in ${entry.bedId} from ${entry.enteredAt}`;

export class ListCropHistoryController extends HttpController {
  private readonly listCropHistory: ListCropHistory;
  private readonly logger: AppLogger;

  constructor({
    listCropHistory,
    logger
  }: ListCropHistoryControllerDependencies) {
    super();
    this.listCropHistory = listCropHistory;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidatedRequest(res, listCropHistoryRequest);
      const user = res.locals.user as UserSessionInfo;
      const page = await this.listCropHistory.execute(
        toHistoryQuery(query),
        user.id
      );

      res
        .status(this.status())
        .json(
          checkPageBy(
            cropHistoryEntryResponseSchema,
            page,
            { resource: 'CropHistory', logger: this.logger },
            entryName
          )
        );
    } catch (error) {
      next(error);
    }
  };
}
