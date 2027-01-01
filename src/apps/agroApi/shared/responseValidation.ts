import type { z } from 'zod';

import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import type { PaginatedResult } from '../../../shared/domain/query/interfaces/PaginatedResult.js';
import { createError } from '../../../shared/errors/index.js';

// Output check: every body built by a read path is checked against its
// response schema before it is sent. Unknown keys are stripped; a body that
// breaks the contract fails closed (500), and the failing ids are logged with
// the issue paths only, never the stored values.

export type CheckContext = {
  resource:
    | 'Plant'
    | 'Family'
    | 'Anomaly'
    | 'GardenInput'
    | 'PlantRelation'
    | 'CropHistory'
    | 'CultivationLogEntry'
    | 'EntryDeletionPreview'
    | 'CompletedReminder'
    | 'ReminderCompletion'
    | 'Weather'
    | 'SeedLot'
    | 'SeedLotGerminationRatio'
    | 'Greenhouse'
    | 'InvitedEmail'
    | 'LocationEditor'
    | 'LocationInvitation';
  logger: AppLogger;
};

type CheckFailure = {
  id: string;
  issues: string[];
};

const issuePaths = (error: z.ZodError): string[] =>
  error.issues.map(
    (issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.code}`
  );

const fail = (context: CheckContext, failures: CheckFailure[]): never => {
  context.logger.error('Response does not match the contract', undefined, {
    resource: context.resource,
    failures
  });

  throw createError.internal(
    `${context.resource} response does not match the contract`
  );
};

/** Checks one resource; returns the stripped body or throws a 500. */
export const checkResponse = <S extends z.ZodType>(
  schema: S,
  body: unknown,
  context: CheckContext & { id: string }
): z.output<S> => {
  const result = schema.safeParse(body);

  if (result.success) return result.data;

  return fail(context, [{ id: context.id, issues: issuePaths(result.error) }]);
};

/**
 * Checks every item of a list. Any failing item fails the whole list: all
 * failing items are logged in one entry, named by `idOf`, and nothing is
 * returned.
 */
export const checkItems = <S extends z.ZodType, T>(
  itemSchema: S,
  items: readonly T[],
  context: CheckContext,
  idOf: (item: T) => string
): z.output<S>[] => {
  const data: z.output<S>[] = [];
  const failures: CheckFailure[] = [];

  for (const item of items) {
    const result = itemSchema.safeParse(item);

    if (result.success) {
      data.push(result.data);
    } else {
      failures.push({ id: idOf(item), issues: issuePaths(result.error) });
    }
  }

  if (failures.length > 0) return fail(context, failures);

  return data;
};

/** `checkItems` for a page, whose pagination passes through. */
export const checkPageBy = <S extends z.ZodType, T>(
  itemSchema: S,
  page: PaginatedResult<T>,
  context: CheckContext,
  idOf: (item: T) => string
): PaginatedResult<z.output<S>> => ({
  data: checkItems(itemSchema, page.data, context, idOf),
  pagination: page.pagination
});

/** `checkPageBy` for items that carry their own `id`. */
export const checkPage = <S extends z.ZodType>(
  itemSchema: S,
  page: PaginatedResult<{ id: string }>,
  context: CheckContext
): PaginatedResult<z.output<S>> =>
  checkPageBy(itemSchema, page, context, (item) => item.id);
