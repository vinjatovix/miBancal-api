import type { NextFunction, Request, Response } from 'express';

import type { ListCultivationLogEntries } from '../../../../Contexts/Agro/CultivationLogs/application/useCases/ListCultivationLogEntries.js';
import type { CultivationLogPosition } from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import type { UserSessionInfo } from '../../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import { getValidatedRequest } from '../../middlewares/validateRequest.js';
import { HttpController } from '../../shared/HttpController.js';
import { splitPermission } from '../../shared/permissionFilter.js';
import { checkItems } from '../../shared/responseValidation.js';
import { toListedCultivationLogEntryResponse } from './cultivationLogEntryResponse.js';
import { encodeLogCursor, type LogCursor } from './logCursor.js';
import { listCultivationLogEntriesRequest } from './requestSchemas.js';
import { listedCultivationLogEntryResponseSchema } from './responseSchemas.js';

export type ListCultivationLogEntriesControllerDependencies = {
  listCultivationLogEntries: ListCultivationLogEntries;
  logger: AppLogger;
};

const positionOf = ({
  date,
  recordedAt,
  id
}: LogCursor): CultivationLogPosition => ({ date, recordedAt, id });

export class ListCultivationLogEntriesController extends HttpController {
  private readonly listCultivationLogEntries: ListCultivationLogEntries;
  private readonly logger: AppLogger;

  constructor({
    listCultivationLogEntries,
    logger
  }: ListCultivationLogEntriesControllerDependencies) {
    super();
    this.listCultivationLogEntries = listCultivationLogEntries;
    this.logger = logger;
  }

  run = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidatedRequest(
        res,
        listCultivationLogEntriesRequest
      );
      const user = res.locals.user as UserSessionInfo;
      const { limit, cursor } = query.pagination;

      const {
        views,
        next: position,
        direction
      } = await this.listCultivationLogEntries.execute(user.id, {
        ...splitPermission(query.filter),
        ...(query.sort?.date && { direction: query.sort.date }),
        ...(cursor && { after: positionOf(cursor) }),
        limit
      });

      res.status(this.status()).json({
        data: checkItems(
          listedCultivationLogEntryResponseSchema,
          views.map(toListedCultivationLogEntryResponse),
          { resource: 'CultivationLogEntry', logger: this.logger },
          (item) => item.id
        ),
        pagination: {
          limit,
          ...(position && {
            nextCursor: encodeLogCursor({ ...position, direction })
          })
        }
      });
    } catch (error) {
      next(error);
    }
  };
}
