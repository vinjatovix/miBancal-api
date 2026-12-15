import { AnomalyNamedByPlantsException } from '../../domain/errors/index.js';
import type { AffectedPlantsReader } from '../queries/index.js';

export const ensureNoActivePlantNames = async (
  reader: AffectedPlantsReader,
  anomalySlug: string
): Promise<void> => {
  const plantCount = await reader.countActiveNaming(anomalySlug);

  if (plantCount > 0) {
    throw new AnomalyNamedByPlantsException(anomalySlug, plantCount);
  }
};
