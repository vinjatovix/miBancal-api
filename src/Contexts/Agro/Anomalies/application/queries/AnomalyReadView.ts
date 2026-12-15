import type { MetadataPrimitives } from '../../../../shared/domain/MetadataPrimitives.js';
import type { SupportResourcePrimitives } from '../../../shared/domain/supportResource/index.js';
import type { PestEmergencePrimitives } from '../../domain/emergence/index.js';
import type {
  AnomalyCategory,
  AnomalyStatus,
  RemedyPurpose
} from '../../domain/entities/types/index.js';
import type {
  InfectionCriteriaPrimitives,
  RiskSeasonPrimitives
} from '../../domain/weatherRisk/index.js';
import type { RemedySummaryView } from './RemedySummaryReader.js';

export type { PestEmergenceView } from '../../domain/emergence/index.js';
export type { WeatherRiskView } from '../../domain/weatherRisk/index.js';

export type RemedyInputView = string | RemedySummaryView;

export type AnomalyRemedyView = {
  readonly input: RemedyInputView;
  readonly purposes?: RemedyPurpose[];
  readonly resources?: SupportResourcePrimitives[];
};

/**
 * An anomaly as the catalog read path returns it: plain stored data shaped like
 * the public `Anomaly` response. Never an `Anomaly` aggregate, so no business
 * rule is checked when it is built.
 */
export type AnomalyReadView = {
  readonly id: string;
  readonly version: number;
  readonly slug: string;
  readonly name: string;
  /** Omitted when the anomaly has no scientific name. */
  readonly scientificName?: string;
  readonly category: AnomalyCategory;
  /** Omitted when the anomaly has no description. */
  readonly description?: string;
  readonly symptoms?: string[];
  readonly damage?: string[];
  readonly causes?: string[];
  readonly affectedCrops?: string[];
  readonly prevention?: string[];
  readonly treatment?: string[];
  readonly naturalEnemies?: string[];
  /** Support materials (image, article, video); omitted when the anomaly has none. */
  readonly resources?: SupportResourcePrimitives[];
  /** Slugs of look-alike anomalies (differential diagnosis); omitted when none. */
  readonly confusedWith?: string[];
  readonly remedies?: AnomalyRemedyView[];
  readonly emergence?: PestEmergencePrimitives;
  readonly riskSeason?: RiskSeasonPrimitives;
  readonly infectionCriteria?: InfectionCriteriaPrimitives;
  /** `ACTIVE` or `DELETED`. */
  readonly status: `${AnomalyStatus}`;
  /** Present only while `DELETED`; omitted for an active anomaly. */
  readonly deletedAt?: string;
  readonly metadata: MetadataPrimitives;
};

/** Fields of an anomaly that `fields[anomalies]` can select; declared order is canonical. */
export const ANOMALY_FIELDS = [
  'id',
  'slug',
  'name',
  'scientificName',
  'category',
  'description',
  'symptoms',
  'damage',
  'causes',
  'affectedCrops',
  'prevention',
  'treatment',
  'naturalEnemies',
  'resources',
  'confusedWith',
  'remedies',
  'emergence',
  'riskSeason',
  'infectionCriteria',
  'status',
  'deletedAt',
  'metadata',
  'version'
] as const satisfies readonly (keyof AnomalyReadView)[];

export type AnomalyField = (typeof ANOMALY_FIELDS)[number];

export const ANOMALY_RELATIONS = ['remedies'] as const;

export type AnomalyRelation = (typeof ANOMALY_RELATIONS)[number];

/** What a read with a fieldset returns: `id` plus any subset of the fields. */
export type AnomalySparseView = Pick<AnomalyReadView, 'id'> &
  Partial<Omit<AnomalyReadView, 'id'>>;
