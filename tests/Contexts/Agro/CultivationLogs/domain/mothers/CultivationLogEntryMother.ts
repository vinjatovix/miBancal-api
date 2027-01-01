import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { RecordCultivationLogEntryInput } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/interfaces/RecordCultivationLogEntryInput.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import {
  AUTOMATIC_CROP_SET_LOG_TYPES,
  CULTIVATION_LOG_TYPES,
  type CropSnapshot,
  type CultivationLogDetailsByType,
  type CultivationLogEntryPrimitives,
  type CultivationLogScope,
  type CultivationLogType,
  type HandoverDirection,
  isAutomaticCropSetType,
  MULCH_MATERIALS,
  REPORTABLE_LOG_TYPES,
  SOIL_PREPARATION_METHODS
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { randomLocationId } from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';

export type DetailLevel = 'minimum' | 'full';

export type EntryOverrides = Partial<
  Pick<
    CultivationLogEntryPrimitives,
    | 'id'
    | 'userId'
    | 'bedId'
    | 'plantInstanceId'
    | 'plantInstanceIds'
    | 'plantId'
    | 'date'
    | 'details'
    | 'notes'
    | 'recordedAt'
    | 'bedName'
    | 'locationId'
    | 'locationName'
    | 'originBedName'
    | 'cropsSnapshot'
    | 'recordedBy'
    | 'originLocationId'
    | 'originLocationName'
    | 'version'
  >
>;

export type EntryKind = {
  type: CultivationLogType;
  scope: CultivationLogScope;
};

type DetailsOfEveryType = {
  [T in CultivationLogType]: CultivationLogDetailsByType[T];
};

const minimumDetails = (): DetailsOfEveryType => ({
  watering: {},
  fertilization: {
    product: { name: 'Nettle slurry' },
    method: 'soil'
  },
  pruning: {},
  harvest: {},
  treatment: { target: 'fungus', product: { name: 'Horsetail tea' } },
  transplant: { fromBedId: randomBedId(), toBedId: randomBedId() },
  recovery: { anomalySlug: CultivationLogEntryMother.ANOMALY_SLUG },
  weeding: {},
  mulching: {},
  staking: {},
  soilPreparation: {},
  thinning: {},
  prickingOut: { fromBedId: randomBedId(), toBedId: randomBedId() },
  sowing: {},
  seedlingPlanting: {},
  handover: { direction: 'arrival' }
});

const fullDetails = (): DetailsOfEveryType => ({
  ...minimumDetails(),
  watering: { amountLiters: 10 },
  fertilization: {
    product: {
      gardenInputSlug: CultivationLogEntryMother.GARDEN_INPUT_SLUG
    },
    method: 'fertigation',
    amount: { value: 250, unit: 'g' },
    concentration: { value: 2.5, unit: 'g/l' }
  },
  pruning: { kind: 'maintenance', intensity: 'low' },
  harvest: { yieldGrams: 1250.5 },
  mulching: { material: 'straw' },
  soilPreparation: { method: 'loosening' },
  seedlingPlanting: { nursery: CultivationLogEntryMother.NURSERY },
  treatment: {
    target: 'pest',
    product: {
      gardenInputSlug: CultivationLogEntryMother.GARDEN_INPUT_SLUG
    },
    amount: { value: 2, unit: 'l' },
    concentration: { value: 5, unit: 'ml/l' },
    anomalySlug: CultivationLogEntryMother.ANOMALY_SLUG
  }
});

const scopesOf = (type: CultivationLogType): CultivationLogScope[] => {
  if (isAutomaticCropSetType(type)) return ['crops'];

  switch (type) {
    case 'transplant':
      return ['instance'];
    case 'handover':
      return ['bed', 'instance'];
    default:
      return ['bed', 'instance', 'crops'];
  }
};

const cropsOfOneSpecies = (
  plantInstanceIds: readonly string[]
): CropSnapshot[] => {
  const plantId = randomPlantId();

  return plantInstanceIds.map((plantInstanceId) => ({
    plantInstanceId,
    plantId
  }));
};

const cropFieldsOf = (
  scope: CultivationLogScope,
  plantInstanceIds: string[] = [
    randomPlantInstanceId(),
    randomPlantInstanceId()
  ]
): Pick<
  CultivationLogEntryPrimitives,
  'plantInstanceId' | 'plantInstanceIds' | 'cropsSnapshot'
> => {
  switch (scope) {
    case 'bed':
      return {};
    case 'instance':
      return { plantInstanceId: randomPlantInstanceId() };
    case 'crops':
      return {
        plantInstanceIds,
        cropsSnapshot: cropsOfOneSpecies(plantInstanceIds)
      };
  }
};

const namingItsCrops = (overrides: EntryOverrides): EntryOverrides => ({
  ...(overrides.cropsSnapshot && {
    plantInstanceIds: overrides.cropsSnapshot.map(
      ({ plantInstanceId }) => plantInstanceId
    )
  }),
  ...overrides
});

const namesASpecies = (
  { type, scope }: EntryKind,
  level: DetailLevel
): boolean =>
  scope === 'bed' &&
  (type === 'harvest' || (type === 'pruning' && level === 'full'));

const holdsNotes = (type: CultivationLogType): boolean =>
  type !== 'handover' && !isAutomaticCropSetType(type);

const kindsOf = <T extends CultivationLogType>(
  types: readonly T[]
): { type: T; scope: CultivationLogScope }[] =>
  types.flatMap((type) => scopesOf(type).map((scope) => ({ type, scope })));

export class CultivationLogEntryMother {
  static readonly DEFAULT_DAY = '2026-12-10';
  static readonly RECORDED_AT = new Date('2026-12-10T18:20:00.000Z');
  static readonly GARDEN_INPUT_SLUG = 'neem-oil';
  static readonly ANOMALY_SLUG = 'aphids';
  static readonly NURSERY = 'Vivero del barrio';
  static readonly AUTHOR = 'logging-gardener';

  static readonly KINDS: readonly EntryKind[] = [
    ...kindsOf(CULTIVATION_LOG_TYPES),
    { type: 'transplant', scope: 'crops' }
  ];
  static readonly REPORTABLE_KINDS = kindsOf(REPORTABLE_LOG_TYPES);
  static readonly AUTOMATIC_KINDS = kindsOf(AUTOMATIC_CROP_SET_LOG_TYPES);

  static readonly DETAIL_CHOICES = [
    { type: 'fertilization', key: 'method', value: 'soil' },
    { type: 'fertilization', key: 'method', value: 'foliar' },
    { type: 'fertilization', key: 'method', value: 'fertigation' },
    { type: 'pruning', key: 'kind', value: 'formation' },
    { type: 'pruning', key: 'kind', value: 'maintenance' },
    { type: 'pruning', key: 'kind', value: 'rejuvenation' },
    { type: 'pruning', key: 'intensity', value: 'low' },
    { type: 'pruning', key: 'intensity', value: 'moderate' },
    { type: 'pruning', key: 'intensity', value: 'high' },
    { type: 'treatment', key: 'target', value: 'pest' },
    { type: 'treatment', key: 'target', value: 'fungus' },
    { type: 'treatment', key: 'target', value: 'disease' },
    ...MULCH_MATERIALS.map(
      (value) => ({ type: 'mulching', key: 'material', value }) as const
    ),
    ...SOIL_PREPARATION_METHODS.map(
      (value) => ({ type: 'soilPreparation', key: 'method', value }) as const
    )
  ] as const;

  static detailsOf<T extends CultivationLogType>(
    type: T,
    level: DetailLevel = 'full'
  ): CultivationLogDetailsByType[T] {
    return (level === 'full' ? fullDetails() : minimumDetails())[type];
  }

  static primitives(
    kind: EntryKind,
    overrides: EntryOverrides = {},
    level: DetailLevel = 'full'
  ): CultivationLogEntryPrimitives {
    const { type, scope } = kind;
    const details =
      overrides.details ?? CultivationLogEntryMother.detailsOf(type, level);

    return {
      id: randomCultivationLogEntryId(),
      userId: randomUserId(),
      scope,
      bedId: 'toBedId' in details ? details.toBedId : randomBedId(),
      ...cropFieldsOf(scope, overrides.plantInstanceIds),
      ...(namesASpecies(kind, level) && { plantId: randomPlantId() }),
      type,
      date: CultivationLogEntryMother.DEFAULT_DAY,
      ...(level === 'full' && {
        ...(holdsNotes(type) && { notes: 'Under the leaves' }),
        recordedBy: CultivationLogEntryMother.AUTHOR
      }),
      recordedAt: CultivationLogEntryMother.RECORDED_AT,
      ...overrides,
      ...(Object.keys(details).length > 0 && { details })
    };
  }

  static of(
    kind: EntryKind,
    overrides: EntryOverrides = {},
    level: DetailLevel = 'full'
  ): CultivationLogEntry {
    return CultivationLogEntry.fromPrimitives(
      CultivationLogEntryMother.primitives(kind, overrides, level)
    );
  }

  static input(
    kind: EntryKind,
    overrides: Partial<RecordCultivationLogEntryInput> = {},
    level: DetailLevel = 'full'
  ): RecordCultivationLogEntryInput {
    const {
      recordedAt: _recordedAt,
      cropsSnapshot: _cropsSnapshot,
      bedId,
      ...given
    } = CultivationLogEntryMother.primitives(kind, {}, level);

    return {
      ...given,
      recordedBy: CultivationLogEntryMother.AUTHOR,
      ...(kind.scope !== 'instance' && { bedId }),
      ...overrides
    };
  }

  static withEveryDetailChoice(
    overrides: EntryOverrides = {}
  ): CultivationLogEntry[] {
    return CultivationLogEntryMother.DETAIL_CHOICES.map(
      ({ type, key, value }) =>
        CultivationLogEntryMother.of(
          { type, scope: 'bed' },
          {
            ...overrides,
            details: {
              ...CultivationLogEntryMother.detailsOf(type),
              [key]: value
            }
          }
        )
    );
  }

  static forBed(overrides: EntryOverrides = {}): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      { type: 'watering', scope: 'bed' },
      overrides
    );
  }

  static forCrop(overrides: EntryOverrides = {}): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      { type: 'pruning', scope: 'instance' },
      overrides
    );
  }

  static forCrops(overrides: EntryOverrides = {}): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      { type: 'watering', scope: 'crops' },
      overrides
    );
  }

  static betweenLocations(overrides: EntryOverrides = {}): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      {
        type: 'transplant',
        scope: overrides.plantInstanceIds ? 'crops' : 'instance'
      },
      {
        bedName: 'Bancal de destino',
        locationId: randomLocationId(),
        locationName: 'Huerta de destino',
        originBedName: 'Semillero',
        originLocationId: randomLocationId(),
        originLocationName: 'Huerta de origen',
        ...overrides
      }
    );
  }

  static sowing(overrides: EntryOverrides = {}): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      { type: 'sowing', scope: 'crops' },
      namingItsCrops(overrides)
    );
  }

  static seedlingPlanting({
    nursery,
    ...overrides
  }: EntryOverrides & { nursery?: string } = {}): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      { type: 'seedlingPlanting', scope: 'crops' },
      {
        ...(nursery !== undefined && { details: { nursery } }),
        ...namingItsCrops(overrides)
      },
      'minimum'
    );
  }

  static prickingOut(overrides: EntryOverrides = {}): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      { type: 'prickingOut', scope: 'crops' },
      {
        bedName: 'Bandeja 2',
        locationId: randomLocationId(),
        locationName: 'Huerta de destino',
        originBedName: 'Bandeja 1',
        originLocationId: randomLocationId(),
        originLocationName: 'Huerta de origen',
        ...overrides
      }
    );
  }

  static handover(
    direction: HandoverDirection,
    overrides: EntryOverrides = {}
  ): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      { type: 'handover', scope: 'bed' },
      {
        bedName: 'Large pot',
        locationId: randomLocationId(),
        locationName: 'Shared garden',
        cropsSnapshot: [
          { plantInstanceId: randomPlantInstanceId(), plantId: randomPlantId() }
        ],
        ...overrides,
        details: { direction }
      }
    );
  }

  static withoutOptionalFields(
    overrides: EntryOverrides = {}
  ): CultivationLogEntry {
    return CultivationLogEntryMother.of(
      { type: 'watering', scope: 'bed' },
      overrides,
      'minimum'
    );
  }
}
