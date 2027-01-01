import type { Nullable } from '../../../shared/domain/types/Nullable.js';
import type { BedPrimitives } from '../../Agro/Beds/domain/entities/types/BedPrimitives.js';
import type { UserBookmarksPrimitives } from '../../Agro/Bookmarks/domain/entities/types/UserBookmarksPrimitives.js';
import type {
  CultivationLogDetailsByType,
  CultivationLogEntryPrimitives,
  CultivationLogType,
  LoggedProductPrimitives,
  MeasuredQuantity
} from '../../Agro/CultivationLogs/domain/entities/types/index.js';
import type { GreenhousePrimitives } from '../../Agro/Greenhouses/domain/entities/types/GreenhousePrimitives.js';
import type { LocationPrimitives } from '../../Agro/Locations/domain/entities/types/LocationPrimitives.js';
import type { TransplantRecordPrimitives } from '../../Agro/PlantInstances/domain/entities/TransplantRecord.js';
import type { PlantInstancePrimitives } from '../../Agro/PlantInstances/domain/entities/types/PlantInstancePrimitives.js';
import type { ArrivalPrimitives } from '../../Agro/PlantInstances/domain/value-objects/Arrival.js';
import type { BoughtSeedlingPrimitives } from '../../Agro/PlantInstances/domain/value-objects/BoughtSeedling.js';
import type { PlantLikePrimitives } from '../../Agro/PlantLikes/domain/entities/types/PlantLikePrimitives.js';
import type { ReminderPrimitives } from '../../Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import type { ReminderCausePrimitives } from '../../Agro/Reminders/domain/value-objects/ReminderCause.js';
import type { ReminderDeferralPrimitives } from '../../Agro/Reminders/domain/value-objects/ReminderDeferral.js';
import type { SeedLotPrimitives } from '../../Agro/SeedLots/domain/entities/types/index.js';
import type { UserPrimitives } from '../../Auth/domain/entities/types/UserPrimitives.js';
import type { TermsAcceptancePrimitives } from '../../Auth/domain/value-objects/types/TermsAcceptancePrimitives.js';
import { instant, sortedBy, type SortKeys } from './exportOrder.js';
import type { PlantNames } from './queries/index.js';
import type {
  CatalogPlantReference,
  ExportedAccount,
  ExportedBed,
  ExportedBedPosition,
  ExportedBookmark,
  ExportedCrop,
  ExportedCultivationLogEntry,
  ExportedGreenhouse,
  ExportedLocation,
  ExportedPlantLike,
  ExportedReminder,
  ExportedSeedLot,
  ExportedTermsAcceptance,
  ExportedSharedCultivationLogEntry,
  PersonalDataSections,
  SharedWorkSections
} from './types/index.js';

export type PlantNamesById = ReadonlyMap<string, PlantNames>;

export type OwnedRecords = {
  readonly locations: readonly LocationPrimitives[];
  readonly beds: readonly BedPrimitives[];
  readonly crops: readonly PlantInstancePrimitives[];
  readonly seedLots: readonly SeedLotPrimitives[];
  readonly greenhouses: readonly GreenhousePrimitives[];
  readonly reminders: readonly ReminderPrimitives[];
  readonly cultivationLogEntries: readonly CultivationLogEntryPrimitives[];
  readonly bookmarks: Nullable<UserBookmarksPrimitives>;
  readonly plantLikes: readonly PlantLikePrimitives[];
};

/** What the account did in the gardens of others. */
export type SharedWork = Pick<
  OwnedRecords,
  'reminders' | 'cultivationLogEntries'
>;

const optional = <K extends string, V>(
  key: K,
  value: V | null | undefined
): Partial<Record<K, V>> => {
  const entry: Partial<Record<K, V>> = {};
  if (value !== undefined && value !== null) {
    entry[key] = value;
  }
  return entry;
};

const mapDefined = <V, R>(
  value: V | null | undefined,
  map: (defined: V) => R
): R | undefined =>
  value === undefined || value === null ? undefined : map(value);

const nonEmpty = <T>(items: readonly T[]): T[] | undefined =>
  items.length === 0 ? undefined : [...items];

const creationThenId = (entry: { createdAt: string; id: string }): SortKeys => [
  entry.createdAt,
  entry.id
];

const dayThenRecordThenId = (entry: {
  date: string;
  recordedAt: string;
  id: string;
}): SortKeys => [entry.date, entry.recordedAt, entry.id];

const plantReference = (
  plantId: string,
  names: PlantNamesById
): CatalogPlantReference => {
  const known = names.get(plantId);

  return known === undefined
    ? { id: plantId }
    : { id: plantId, name: known.name, scientificName: known.scientificName };
};

const toTermsAcceptanceExport = ({
  version,
  acceptedAt
}: TermsAcceptancePrimitives): ExportedTermsAcceptance => ({
  version,
  acceptedAt: instant(acceptedAt)
});

const toPositionExport = ({
  x,
  y
}: {
  x: number;
  y: number;
}): ExportedBedPosition => ({ x, y });

const toArrivalExport = ({
  arrivedAt,
  sownAtEstimated
}: ArrivalPrimitives): ArrivalPrimitives => ({
  arrivedAt,
  ...optional('sownAtEstimated', sownAtEstimated)
});

const toBoughtSeedlingExport = ({
  plantedAt,
  sownAtEstimated,
  nursery
}: BoughtSeedlingPrimitives): BoughtSeedlingPrimitives => ({
  plantedAt,
  ...optional('sownAtEstimated', sownAtEstimated),
  ...optional('nursery', nursery)
});

const toTransplantExport = (
  record: TransplantRecordPrimitives
): TransplantRecordPrimitives => ({
  transplantedAt: record.transplantedAt,
  fromBedId: record.fromBedId,
  ...optional('fromLocationId', record.fromLocationId),
  toBedId: record.toBedId,
  ...optional('toLocationId', record.toLocationId)
});

const toCauseExport = (
  cause: ReminderCausePrimitives
): ReminderCausePrimitives =>
  cause.kind === 'anomalyRisk'
    ? { kind: cause.kind, outlookEntry: cause.outlookEntry }
    : { kind: cause.kind, previousReminderId: cause.previousReminderId };

const toDeferralExport = ({
  originalDate,
  reason
}: ReminderDeferralPrimitives): ReminderDeferralPrimitives => ({
  originalDate,
  reason
});

export const toAccountExport = (user: UserPrimitives): ExportedAccount => ({
  id: user.id,
  email: user.email,
  username: user.username,
  emailValidated: user.emailValidated,
  signInMethods: user.authMethods.map(({ provider, linkedAt }) => ({
    provider,
    linkedAt: instant(linkedAt)
  })),
  roles: [...user.roles],
  createdAt: instant(user.metadata.createdAt),
  updatedAt: instant(user.metadata.updatedAt),
  ...optional(
    'termsAcceptance',
    mapDefined(user.termsAcceptance, toTermsAcceptanceExport)
  )
});

const toLocationExport = (location: LocationPrimitives): ExportedLocation => ({
  id: location.id,
  name: location.name,
  ...optional('latitude', location.latitude),
  ...optional('longitude', location.longitude),
  ...optional('northAngle', location.northAngle),
  status: location.status,
  ...optional(
    'deletedAt',
    location.status === 'deleted' ? location.deletedAt : undefined
  ),
  createdAt: instant(location.metadata.createdAt),
  updatedAt: instant(location.metadata.updatedAt)
});

const toBedExport = (bed: BedPrimitives): ExportedBed => ({
  id: bed.id,
  ...optional('locationId', bed.locationId),
  name: bed.name,
  width: bed.width,
  height: bed.height,
  depth: bed.depth,
  shape: bed.shape,
  ...optional('latitude', bed.latitude),
  ...optional('longitude', bed.longitude),
  ...optional('position', mapDefined(bed.position, toPositionExport)),
  ...optional('rotation', bed.rotation),
  ...optional('netOrientation', bed.netOrientation),
  ...optional('environment', bed.environment),
  ...optional('bedType', bed.bedType),
  status: bed.deleted ? 'deleted' : 'active',
  ...optional('deletedAt', bed.deleted ? bed.deletedAt : undefined),
  createdAt: instant(bed.metadata.createdAt),
  updatedAt: instant(bed.metadata.updatedAt)
});

const toCropExport = (
  crop: PlantInstancePrimitives,
  names: PlantNamesById
): ExportedCrop => ({
  id: crop.id,
  bedId: crop.bedId,
  plant: plantReference(crop.plantId, names),
  ...optional('position', mapDefined(crop.position, toPositionExport)),
  growthStatus: crop.growthStatus,
  instanceStatus: crop.instanceStatus,
  sownAt: crop.sownAt,
  ...optional(
    'boughtSeedling',
    mapDefined(crop.boughtSeedling, toBoughtSeedlingExport)
  ),
  ...optional('arrival', mapDefined(crop.arrival, toArrivalExport)),
  ...optional('transplantedAt', crop.transplantedAt),
  ...optional(
    'transplants',
    mapDefined(crop.transplants, (records) =>
      nonEmpty(records.map(toTransplantExport))
    )
  ),
  ...optional('removedAt', crop.removedAt),
  ...optional('endReason', crop.endReason),
  ...optional('endedAt', crop.endedAt),
  ...optional('sownHere', crop.sownHere),
  ...optional('seedLotId', crop.seedLotId),
  ...optional('holeId', crop.holeId),
  ...optional('germinatedAt', crop.germinatedAt),
  ...optional('variety', crop.variety),
  ...optional('notes', crop.notes),
  createdAt: instant(crop.metadata.createdAt),
  updatedAt: instant(crop.metadata.updatedAt)
});

const toSeedLotExport = (
  seedLot: SeedLotPrimitives,
  names: PlantNamesById
): ExportedSeedLot => ({
  id: seedLot.id,
  plant: plantReference(seedLot.plantId, names),
  ...optional('variety', seedLot.variety),
  origin: seedLot.origin,
  ...optional('supplier', seedLot.supplier),
  ...optional('purchasedAt', seedLot.purchasedAt),
  ...optional('harvestedAt', seedLot.harvestedAt),
  ...optional('expiresAt', seedLot.expiresAt),
  ...optional('season', seedLot.season),
  ...optional('notes', seedLot.notes),
  status: seedLot.status,
  ...optional('deletedAt', seedLot.deletedAt),
  createdAt: instant(seedLot.metadata.createdAt),
  updatedAt: instant(seedLot.metadata.updatedAt)
});

const toGreenhouseExport = (
  greenhouse: GreenhousePrimitives
): ExportedGreenhouse => ({
  id: greenhouse.id,
  locationId: greenhouse.locationId,
  name: greenhouse.name,
  width: greenhouse.width,
  height: greenhouse.height,
  shape: greenhouse.shape,
  ...optional('position', mapDefined(greenhouse.position, toPositionExport)),
  ...optional('rotation', greenhouse.rotation),
  status: greenhouse.status,
  ...optional('deletedAt', greenhouse.deletedAt),
  createdAt: instant(greenhouse.metadata.createdAt),
  updatedAt: instant(greenhouse.metadata.updatedAt)
});

const toReminderExport = (reminder: ReminderPrimitives): ExportedReminder => ({
  id: reminder.id,
  scope: reminder.scope,
  bedId: reminder.bedId,
  ...optional(
    'plantInstanceIds',
    mapDefined(reminder.plantInstanceIds, nonEmpty)
  ),
  type: reminder.type,
  scheduledDate: reminder.scheduledDate,
  status: reminder.status,
  ...optional('resolvedAt', mapDefined(reminder.resolvedAt, instant)),
  ...optional('dismissedReason', reminder.dismissedReason),
  ...optional('resolutionCode', reminder.resolutionCode),
  ...optional('notes', reminder.notes),
  origin: reminder.origin,
  ...optional('anomalySlug', reminder.anomalySlug),
  ...optional('cause', mapDefined(reminder.cause, toCauseExport)),
  ...optional('deferral', mapDefined(reminder.deferral, toDeferralExport)),
  createdAt: instant(reminder.metadata.createdAt),
  updatedAt: instant(reminder.metadata.updatedAt)
});

const toQuantityExport = <TUnit extends string>({
  value,
  unit
}: MeasuredQuantity<TUnit>): MeasuredQuantity<TUnit> => ({ value, unit });

const toLoggedProductExport = (
  product: LoggedProductPrimitives
): LoggedProductPrimitives =>
  'name' in product
    ? { name: product.name }
    : { gardenInputSlug: product.gardenInputSlug };

const LOG_DETAILS_EXPORTS: {
  readonly [T in CultivationLogType]: (
    details: CultivationLogDetailsByType[T]
  ) => CultivationLogDetailsByType[T];
} = {
  watering: ({ amountLiters }) => optional('amountLiters', amountLiters),
  fertilization: ({ product, method, amount, concentration }) => ({
    product: toLoggedProductExport(product),
    method,
    ...optional('amount', mapDefined(amount, toQuantityExport)),
    ...optional('concentration', mapDefined(concentration, toQuantityExport))
  }),
  pruning: ({ kind, intensity }) => ({
    ...optional('kind', kind),
    ...optional('intensity', intensity)
  }),
  harvest: ({ yieldGrams }) => optional('yieldGrams', yieldGrams),
  treatment: ({ target, product, amount, concentration, anomalySlug }) => ({
    target,
    product: toLoggedProductExport(product),
    ...optional('amount', mapDefined(amount, toQuantityExport)),
    ...optional('concentration', mapDefined(concentration, toQuantityExport)),
    ...optional('anomalySlug', anomalySlug)
  }),
  transplant: ({ fromBedId, toBedId }) => ({ fromBedId, toBedId }),
  recovery: ({ anomalySlug }) => ({ anomalySlug }),
  handover: ({ direction }) => ({ direction }),
  weeding: () => ({}),
  mulching: ({ material }) => optional('material', material),
  staking: () => ({}),
  soilPreparation: ({ method }) => optional('method', method),
  thinning: () => ({}),
  prickingOut: ({ fromBedId, toBedId }) => ({ fromBedId, toBedId }),
  sowing: () => ({}),
  seedlingPlanting: ({ nursery }) => optional('nursery', nursery)
};

const toLogDetailsExport = <T extends CultivationLogType>(
  type: T,
  details: CultivationLogDetailsByType[T]
): CultivationLogDetailsByType[T] => LOG_DETAILS_EXPORTS[type](details);

const toSharedLogEntryExport = (
  entry: CultivationLogEntryPrimitives,
  names: PlantNamesById
): ExportedSharedCultivationLogEntry => ({
  id: entry.id,
  scope: entry.scope,
  bedId: entry.bedId,
  ...optional('plantInstanceId', entry.plantInstanceId),
  ...optional('plantInstanceIds', entry.plantInstanceIds),
  ...optional(
    'plant',
    mapDefined(entry.plantId, (plantId) => plantReference(plantId, names))
  ),
  type: entry.type,
  date: entry.date,
  ...optional(
    'details',
    mapDefined(entry.details, (details) =>
      toLogDetailsExport(entry.type, details)
    )
  ),
  ...optional('notes', entry.notes),
  recordedAt: instant(entry.recordedAt)
});

const toCultivationLogEntryExport = (
  entry: CultivationLogEntryPrimitives,
  names: PlantNamesById
): ExportedCultivationLogEntry => ({
  ...toSharedLogEntryExport(entry, names),
  ...optional('bedName', entry.bedName),
  ...optional('locationId', entry.locationId),
  ...optional('locationName', entry.locationName),
  ...optional('originBedName', entry.originBedName),
  ...optional('originLocationId', entry.originLocationId),
  ...optional('originLocationName', entry.originLocationName)
});

/** The owner can rewrite a reminder, and their words are not of its creator. */
const withoutWordsOfOthers = (
  { notesByOther, notes, dismissedReason, ...reminder }: ReminderPrimitives,
  username: string
): ReminderPrimitives => ({
  ...reminder,
  ...optional('notes', notesByOther ? undefined : notes),
  ...optional(
    'dismissedReason',
    reminder.metadata.updatedBy === username ? dismissedReason : undefined
  )
});

const toBookmarkExports = (
  bookmarks: Nullable<UserBookmarksPrimitives>,
  names: PlantNamesById
): ExportedBookmark[] =>
  (bookmarks?.plants ?? []).map(({ plantId, bookmarkedAt }) => ({
    plant: plantReference(plantId, names),
    bookmarkedAt
  }));

const toPlantLikeExport = (
  like: PlantLikePrimitives,
  names: PlantNamesById
): ExportedPlantLike => ({
  plant: plantReference(like.plantId, names),
  likedAt: like.likedAt
});

export const referencedPlantIds = (
  records: OwnedRecords,
  shared: SharedWork
): string[] => [
  ...new Set([
    ...records.crops.map(({ plantId }) => plantId),
    ...records.seedLots.map(({ plantId }) => plantId),
    ...(records.bookmarks?.plants ?? []).map(({ plantId }) => plantId),
    ...records.plantLikes.map(({ plantId }) => plantId),
    ...[
      ...records.cultivationLogEntries,
      ...shared.cultivationLogEntries
    ].flatMap(({ plantId }) => (plantId === undefined ? [] : [plantId]))
  ])
];

export const toPersonalDataSections = (
  records: OwnedRecords,
  names: PlantNamesById
): PersonalDataSections => ({
  locations: sortedBy(records.locations.map(toLocationExport), creationThenId),
  beds: sortedBy(records.beds.map(toBedExport), creationThenId),
  crops: sortedBy(
    records.crops.map((crop) => toCropExport(crop, names)),
    creationThenId
  ),
  seedLots: sortedBy(
    records.seedLots.map((seedLot) => toSeedLotExport(seedLot, names)),
    creationThenId
  ),
  greenhouses: sortedBy(
    records.greenhouses.map(toGreenhouseExport),
    creationThenId
  ),
  reminders: sortedBy(records.reminders.map(toReminderExport), creationThenId),
  cultivationLogEntries: sortedBy(
    records.cultivationLogEntries.map((entry) =>
      toCultivationLogEntryExport(entry, names)
    ),
    dayThenRecordThenId
  ),
  bookmarks: sortedBy(
    toBookmarkExports(records.bookmarks, names),
    ({ bookmarkedAt, plant }) => [bookmarkedAt, plant.id]
  ),
  plantLikes: sortedBy(
    records.plantLikes.map((like) => toPlantLikeExport(like, names)),
    ({ likedAt, plant }) => [likedAt, plant.id]
  )
});

export const toSharedWorkSections = (
  { reminders, cultivationLogEntries }: SharedWork,
  names: PlantNamesById,
  username: string
): SharedWorkSections => ({
  sharedCultivationLogEntries: sortedBy(
    cultivationLogEntries.map((entry) => toSharedLogEntryExport(entry, names)),
    dayThenRecordThenId
  ),
  sharedReminders: sortedBy(
    reminders.map((reminder) =>
      toReminderExport(withoutWordsOfOthers(reminder, username))
    ),
    creationThenId
  )
});
