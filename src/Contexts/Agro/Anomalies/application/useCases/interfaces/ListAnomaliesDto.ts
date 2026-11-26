import type { QueryOptions } from '../../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { AnomalyFilter } from '../../../domain/entities/types/AnomalyFilter.js';
import type {
  AnomalyField,
  AnomalyRelation
} from '../../queries/AnomalyReadView.js';

export interface ListAnomaliesDto {
  query?: QueryOptions<AnomalyFilter, AnomalyField, AnomalyRelation>;
}
