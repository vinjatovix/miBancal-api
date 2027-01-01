import { deepFreeze } from '../../../../../shared/domain/utils/deepFreeze.js';
import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import type { AnomalyCategory } from '../../../Anomalies/domain/entities/types/AnomalyCategory.js';
import { type BedId, createBedId } from '../../../Beds/domain/BedId.js';
import { nurseryName } from '../../../PlantInstances/domain/value-objects/index.js';
import {
  type CultivationLogDetails,
  type CultivationLogDetailsByType,
  FERTILIZATION_METHODS,
  type FertilizationDetails,
  HANDOVER_DIRECTIONS,
  MULCH_MATERIALS,
  type NoDetails,
  PRUNING_INTENSITIES,
  PRUNING_KINDS,
  SOIL_PREPARATION_METHODS,
  type TransplantDetails,
  TREATMENT_TARGETS,
  type TreatmentTarget,
  type UncheckedDetails
} from '../entities/types/CultivationLogDetails.js';
import {
  CULTIVATION_LOG_TYPES,
  type CultivationLogType
} from '../entities/types/CultivationLogType.js';
import {
  choiceAt,
  identifierAt,
  rejectField,
  rejectUnknownKeys,
  slugAt,
  textAt
} from './fieldChecks.js';
import { productOf } from './loggedProduct.js';
import { amountOf, concentrationOf, positiveQuantity } from './quantities.js';

type DetailsSpec<TDetails> = {
  readonly keys: readonly (keyof TDetails & string)[];
  readonly parse: (given: UncheckedDetails) => TDetails;
};

const DETAILS = 'details';

const pathOf = (key: string): string => `${DETAILS}.${key}`;

const optionalDetail = <K extends string, V>(
  given: UncheckedDetails,
  key: K,
  parse: (value: unknown, path: string) => V
): Partial<Record<K, V>> => {
  const detail: Partial<Record<K, V>> = {};
  if (given[key] !== undefined) detail[key] = parse(given[key], pathOf(key));

  return detail;
};

const doseOf = (
  given: UncheckedDetails
): Pick<FertilizationDetails, 'amount' | 'concentration'> => ({
  ...optionalDetail(given, 'amount', amountOf),
  ...optionalDetail(given, 'concentration', concentrationOf)
});

const bedChangeOf = (given: UncheckedDetails): TransplantDetails => {
  const fromBedId = identifierAt(
    createBedId,
    given.fromBedId,
    pathOf('fromBedId')
  );
  const toBedId = identifierAt(createBedId, given.toBedId, pathOf('toBedId'));

  return fromBedId === toBedId
    ? rejectField(pathOf('toBedId'), 'must differ from fromBedId')
    : { fromBedId, toBedId };
};

const WITHOUT_DETAILS: DetailsSpec<NoDetails> = {
  keys: [],
  parse: () => ({})
};

const BED_CHANGE: DetailsSpec<TransplantDetails> = {
  keys: ['fromBedId', 'toBedId'],
  parse: bedChangeOf
};

const DETAILS_BY_TYPE: {
  readonly [T in CultivationLogType]: DetailsSpec<
    CultivationLogDetailsByType[T]
  >;
} = {
  watering: {
    keys: ['amountLiters'],
    parse: (given) => optionalDetail(given, 'amountLiters', positiveQuantity)
  },
  fertilization: {
    keys: ['product', 'method', 'amount', 'concentration'],
    parse: (given) => ({
      product: productOf(given.product, pathOf('product')),
      method: choiceAt(FERTILIZATION_METHODS, given.method, pathOf('method')),
      ...doseOf(given)
    })
  },
  pruning: {
    keys: ['kind', 'intensity'],
    parse: (given) => ({
      ...optionalDetail(given, 'kind', (value, path) =>
        choiceAt(PRUNING_KINDS, value, path)
      ),
      ...optionalDetail(given, 'intensity', (value, path) =>
        choiceAt(PRUNING_INTENSITIES, value, path)
      )
    })
  },
  harvest: {
    keys: ['yieldGrams'],
    parse: (given) => optionalDetail(given, 'yieldGrams', positiveQuantity)
  },
  treatment: {
    keys: ['target', 'product', 'amount', 'concentration', 'anomalySlug'],
    parse: (given) => ({
      target: choiceAt(TREATMENT_TARGETS, given.target, pathOf('target')),
      product: productOf(given.product, pathOf('product')),
      ...doseOf(given),
      ...optionalDetail(given, 'anomalySlug', slugAt)
    })
  },
  transplant: BED_CHANGE,
  recovery: {
    keys: ['anomalySlug'],
    parse: (given) => ({
      anomalySlug: slugAt(given.anomalySlug, pathOf('anomalySlug'))
    })
  },
  handover: {
    keys: ['direction'],
    parse: (given) => ({
      direction: choiceAt(
        HANDOVER_DIRECTIONS,
        given.direction,
        pathOf('direction')
      )
    })
  },
  weeding: WITHOUT_DETAILS,
  mulching: {
    keys: ['material'],
    parse: (given) =>
      optionalDetail(given, 'material', (value, path) =>
        choiceAt(MULCH_MATERIALS, value, path)
      )
  },
  staking: WITHOUT_DETAILS,
  soilPreparation: {
    keys: ['method'],
    parse: (given) =>
      optionalDetail(given, 'method', (value, path) =>
        choiceAt(SOIL_PREPARATION_METHODS, value, path)
      )
  },
  thinning: WITHOUT_DETAILS,
  prickingOut: BED_CHANGE,
  sowing: WITHOUT_DETAILS,
  seedlingPlanting: {
    keys: ['nursery'],
    parse: (given) =>
      optionalDetail(given, 'nursery', (value, path) =>
        nurseryName(textAt(value, path), path)
      )
  }
};

// No target describes a disorder, so a treatment against one keeps whichever
// the grower chose.
const TARGETS_BY_CATEGORY: Readonly<
  Record<AnomalyCategory, readonly TreatmentTarget[]>
> = {
  pest: ['pest'],
  disease: ['fungus', 'disease'],
  disorder: TREATMENT_TARGETS
};

export class LoggedWork {
  private constructor(
    readonly type: CultivationLogType,
    private readonly parsedDetails: CultivationLogDetails
  ) {}

  static create(type: string, details: UncheckedDetails = {}): LoggedWork {
    const knownType = requireOneOf(CULTIVATION_LOG_TYPES, type, 'type');
    const { keys, parse } = DETAILS_BY_TYPE[knownType];
    rejectUnknownKeys(details, keys, DETAILS);

    return new LoggedWork(knownType, deepFreeze(parse(details)));
  }

  get details(): CultivationLogDetails | undefined {
    return Object.keys(this.parsedDetails).length === 0
      ? undefined
      : this.parsedDetails;
  }

  get gardenInputSlug(): string | undefined {
    const details = this.parsedDetails;

    return 'product' in details && 'gardenInputSlug' in details.product
      ? details.product.gardenInputSlug
      : undefined;
  }

  get anomalySlug(): string | undefined {
    const details = this.parsedDetails;

    return 'anomalySlug' in details ? details.anomalySlug : undefined;
  }

  get nursery(): string | undefined {
    const details = this.parsedDetails;

    return 'nursery' in details ? details.nursery : undefined;
  }

  get bedChange(): { fromBedId: BedId; toBedId: BedId } | undefined {
    const details = this.parsedDetails;

    return 'toBedId' in details
      ? {
          fromBedId: createBedId(details.fromBedId),
          toBedId: createBedId(details.toBedId)
        }
      : undefined;
  }

  assertFightsA(category: AnomalyCategory): void {
    const details = this.parsedDetails;
    if (!('target' in details)) return;

    const accepted = TARGETS_BY_CATEGORY[category];
    if (!accepted.includes(details.target)) {
      rejectField(
        pathOf('target'),
        `must be one of: ${accepted.join(', ')} for an anomaly of category ${category}`
      );
    }
  }
}
