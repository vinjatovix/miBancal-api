import { expect, jest } from '@jest/globals';
import { type Document, FindCursor } from 'mongodb';

export type PlanStage = { stage: string; indexName?: string };

const planStagesOf = (node: unknown): PlanStage[] => {
  if (!node || typeof node !== 'object') return [];
  const plan = node as Record<string, unknown>;
  const own: PlanStage[] =
    typeof plan.stage === 'string'
      ? [
          {
            stage: plan.stage,
            ...(typeof plan.indexName === 'string' && {
              indexName: plan.indexName
            })
          }
        ]
      : [];
  const children = [
    plan.inputStage,
    ...(Array.isArray(plan.inputStages) ? (plan.inputStages as unknown[]) : [])
  ];

  return [...own, ...children.flatMap(planStagesOf)];
};

export type FindExecution = {
  stages: PlanStage[];
  totalDocsExamined: number;
  totalKeysExamined: number;
};

// Explains the cursor the repository really builds (filter, sort, skip and
// limit), so the test fails when the repository query drifts from the index.
export const executionOfTheOnlyFind = async (
  collectionName: string,
  run: () => Promise<unknown>
): Promise<FindExecution> => {
  const toArray = jest.spyOn(FindCursor.prototype, 'toArray');
  let contexts: unknown[];

  try {
    await run();
  } finally {
    contexts = [...toArray.mock.contexts];
    toArray.mockRestore();
  }

  const captured = contexts.filter(
    (context): context is FindCursor<Document> =>
      context instanceof FindCursor &&
      context.namespace.collection === collectionName
  );

  expect(captured).toHaveLength(1);
  const [cursor] = captured;
  const explain = await cursor?.clone().explain('executionStats');
  const executionStats = explain?.executionStats as
    Record<string, unknown> | undefined;

  return {
    stages: planStagesOf(executionStats?.executionStages),
    totalDocsExamined: Number(executionStats?.totalDocsExamined ?? 0),
    totalKeysExamined: Number(executionStats?.totalKeysExamined ?? 0)
  };
};

export const planOfTheOnlyFind = async (
  collectionName: string,
  run: () => Promise<unknown>
): Promise<PlanStage[]> =>
  (await executionOfTheOnlyFind(collectionName, run)).stages;
