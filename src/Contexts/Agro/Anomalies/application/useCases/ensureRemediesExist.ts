import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { AnomalyRemedyPrimitives } from '../../domain/entities/types/AnomalyRemedyPrimitives.js';
import type { RemedySummaryReader } from '../queries/index.js';

export const ensureRemediesExist = async (
  reader: RemedySummaryReader,
  remedies?: readonly AnomalyRemedyPrimitives[]
): Promise<void> => {
  if (remedies === undefined || remedies.length === 0) return;

  const inputs = remedies.map((remedy) => remedy.input);
  const existing = new Set(await reader.findExistingSlugs(inputs));
  const missing = inputs.filter((input) => !existing.has(input));

  if (missing.length > 0) {
    throw new InvalidArgumentException(
      `Unknown remedy inputs: ${missing.join(', ')}`,
      { remedies: `Unknown garden inputs: ${missing.join(', ')}` }
    );
  }
};
