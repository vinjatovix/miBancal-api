import type { RemedySummaryView } from '../../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import { random } from '../../../../shared/fixtures/random.js';

export const RemedySummaryViewMother = {
  of: (slug: string): RemedySummaryView => ({
    id: random.uuid(),
    slug,
    name: `${slug} input`,
    category: 'defense',
    actions: ['fungicide']
  })
};
