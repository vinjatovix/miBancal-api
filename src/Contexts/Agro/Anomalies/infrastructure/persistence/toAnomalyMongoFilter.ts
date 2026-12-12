import { MongoQueryTranslator } from '../../../../shared/infrastructure/persistence/mongo/MongoQueryTranslator.js';
import type { AnomalyFilter } from '../../domain/entities/types/AnomalyFilter.js';

const REMEDY_INPUT_PATH = 'remedies.input';

export function toAnomalyMongoFilter(
  filter: AnomalyFilter = {}
): Record<string, unknown> {
  const { remedy, ...storedFields } = filter;

  return MongoQueryTranslator.toMongo({
    ...storedFields,
    [REMEDY_INPUT_PATH]: remedy
  });
}
