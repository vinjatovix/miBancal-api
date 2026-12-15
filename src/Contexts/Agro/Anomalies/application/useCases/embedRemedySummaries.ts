import type { ReadOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type {
  AnomalyField,
  AnomalyRelation,
  AnomalyRemedyView,
  AnomalySparseView,
  RemedySummaryReader,
  RemedySummaryView
} from '../queries/index.js';

type RemedySummaries = ReadonlyMap<string, RemedySummaryView>;

export const embedsRemedies = ({
  include
}: ReadOptions<AnomalyField, AnomalyRelation>): boolean =>
  include?.includes('remedies') ?? false;

const remedyInputsOf = (view: AnomalySparseView): string[] =>
  (view.remedies ?? []).flatMap(({ input }) =>
    typeof input === 'string' ? [input] : []
  );

const withSummary = (
  remedy: AnomalyRemedyView,
  summaries: RemedySummaries
): AnomalyRemedyView => {
  const summary =
    typeof remedy.input === 'string' ? summaries.get(remedy.input) : undefined;

  return summary === undefined ? remedy : { ...remedy, input: summary };
};

const withSummaries = (
  view: AnomalySparseView,
  summaries: RemedySummaries
): AnomalySparseView =>
  view.remedies === undefined
    ? view
    : {
        ...view,
        remedies: view.remedies.map((remedy) => withSummary(remedy, summaries))
      };

export const embedRemedySummaries = async (
  views: readonly AnomalySparseView[],
  reader: RemedySummaryReader
): Promise<AnomalySparseView[]> => {
  const inputs = [...new Set(views.flatMap(remedyInputsOf))];

  if (inputs.length === 0) return [...views];

  const summaries = new Map(
    (await reader.findActiveSummariesBySlugs(inputs)).map((summary) => [
      summary.slug,
      summary
    ])
  );

  return views.map((view) => withSummaries(view, summaries));
};
