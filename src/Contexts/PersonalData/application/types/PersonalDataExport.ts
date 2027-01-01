import type { BedEnvironment } from '../../../Agro/Beds/domain/valueObjects/BedEnvironment.js';
import type { BedShape } from '../../../Agro/Beds/domain/valueObjects/BedShape.js';
import type { BedType } from '../../../Agro/Beds/domain/valueObjects/BedType.js';
import type {
  CultivationLogDetails,
  CultivationLogScope,
  CultivationLogType
} from '../../../Agro/CultivationLogs/domain/entities/types/index.js';
import type { GreenhouseShape } from '../../../Agro/Greenhouses/domain/valueObjects/GreenhouseShape.js';
import type { LocationInvitation } from '../../../Agro/LocationSharing/domain/entities/InvitedEmail.js';
import type { SharedPermission } from '../../../Agro/LocationSharing/domain/entities/LocationAccess.js';
import type { TransplantRecordPrimitives } from '../../../Agro/PlantInstances/domain/entities/TransplantRecord.js';
import type {
  CropEndReason,
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../../Agro/PlantInstances/domain/entities/types/index.js';
import type { ArrivalPrimitives } from '../../../Agro/PlantInstances/domain/value-objects/Arrival.js';
import type { BoughtSeedlingPrimitives } from '../../../Agro/PlantInstances/domain/value-objects/BoughtSeedling.js';
import type { ReminderOrigin } from '../../../Agro/Reminders/domain/entities/types/ReminderOrigin.js';
import type { ReminderScope } from '../../../Agro/Reminders/domain/entities/types/ReminderScope.js';
import type { ReminderStatus } from '../../../Agro/Reminders/domain/entities/types/ReminderStatus.js';
import type { ReminderType } from '../../../Agro/Reminders/domain/entities/types/ReminderType.js';
import type { ResolutionCode } from '../../../Agro/Reminders/domain/entities/types/ResolutionCode.js';
import type { ReminderCausePrimitives } from '../../../Agro/Reminders/domain/value-objects/ReminderCause.js';
import type { ReminderDeferralPrimitives } from '../../../Agro/Reminders/domain/value-objects/ReminderDeferral.js';
import type { SeedLotOrigin } from '../../../Agro/SeedLots/domain/entities/types/index.js';
import type { AuthProvider } from '../../../Auth/domain/value-objects/types/AuthProvider.js';
import type { UserOwnedRecordKind } from '../../domain/index.js';

export const PERSONAL_DATA_EXPORT_FORMAT_VERSION = 1;

export type CatalogPlantReference = {
  readonly id: string;
  readonly name?: string;
  readonly scientificName?: string;
};

export type ExportedSignInMethod = {
  readonly provider: AuthProvider;
  readonly linkedAt: string;
};

export type ExportedTermsAcceptance = {
  readonly version: string;
  readonly acceptedAt: string;
};

export type ExportedAccount = {
  readonly id: string;
  readonly email: string;
  readonly username: string;
  readonly emailValidated: boolean;
  readonly signInMethods: readonly ExportedSignInMethod[];
  readonly roles: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly termsAcceptance?: ExportedTermsAcceptance;
};

export type ExportedRecordStatus = 'active' | 'deleted';

export type ExportedLocation = {
  readonly id: string;
  readonly name: string;
  readonly latitude?: number;
  readonly longitude?: number;
  readonly northAngle?: number;
  readonly status: ExportedRecordStatus;
  readonly deletedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type ExportedBedPosition = {
  readonly x: number;
  readonly y: number;
};

export type ExportedBed = {
  readonly id: string;
  readonly locationId?: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly shape: BedShape;
  readonly latitude?: number;
  readonly longitude?: number;
  readonly position?: ExportedBedPosition;
  readonly rotation?: number;
  readonly netOrientation?: number;
  readonly environment?: BedEnvironment;
  readonly bedType?: BedType;
  readonly status: ExportedRecordStatus;
  readonly deletedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type ExportedCrop = {
  readonly id: string;
  readonly bedId: string;
  readonly plant: CatalogPlantReference;
  readonly position?: ExportedBedPosition;
  readonly growthStatus: CropGrowthStatus;
  readonly instanceStatus: PlantInstanceLifecycleStatus;
  readonly sownAt: string;
  readonly boughtSeedling?: Readonly<BoughtSeedlingPrimitives>;
  readonly arrival?: Readonly<ArrivalPrimitives>;
  readonly transplantedAt?: string;
  readonly transplants?: readonly Readonly<TransplantRecordPrimitives>[];
  readonly removedAt?: string;
  readonly endReason?: CropEndReason;
  readonly endedAt?: string;
  readonly sownHere?: true;
  readonly seedLotId?: string;
  readonly holeId?: string;
  readonly germinatedAt?: string;
  readonly variety?: string;
  readonly notes?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type ExportedSeedLot = {
  readonly id: string;
  readonly plant: CatalogPlantReference;
  readonly variety?: string;
  readonly origin: SeedLotOrigin;
  readonly supplier?: string;
  readonly purchasedAt?: string;
  readonly harvestedAt?: string;
  readonly expiresAt?: string;
  readonly season?: string;
  readonly notes?: string;
  readonly status: ExportedRecordStatus;
  readonly deletedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type ExportedGreenhouse = {
  readonly id: string;
  readonly locationId: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly shape: GreenhouseShape;
  readonly position?: ExportedBedPosition;
  readonly rotation?: number;
  readonly status: ExportedRecordStatus;
  readonly deletedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type ExportedReminder = {
  readonly id: string;
  readonly scope: ReminderScope;
  readonly bedId: string;
  readonly plantInstanceIds?: readonly string[];
  readonly type: ReminderType;
  readonly scheduledDate: string;
  readonly status: ReminderStatus;
  readonly resolvedAt?: string;
  readonly dismissedReason?: string;
  readonly resolutionCode?: ResolutionCode;
  readonly notes?: string;
  readonly origin: ReminderOrigin;
  readonly anomalySlug?: string;
  readonly cause?: Readonly<ReminderCausePrimitives>;
  readonly deferral?: Readonly<ReminderDeferralPrimitives>;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type ExportedCultivationLogEntry = {
  readonly id: string;
  readonly scope: CultivationLogScope;
  readonly bedId: string;
  readonly bedName?: string;
  readonly locationId?: string;
  readonly locationName?: string;
  readonly originBedName?: string;
  readonly originLocationId?: string;
  readonly originLocationName?: string;
  readonly plantInstanceId?: string;
  readonly plantInstanceIds?: readonly string[];
  readonly plant?: CatalogPlantReference;
  readonly type: CultivationLogType;
  readonly date: string;
  readonly details?: Readonly<CultivationLogDetails>;
  readonly notes?: string;
  readonly recordedAt: string;
};

export type ExportedBookmark = {
  readonly plant: CatalogPlantReference;
  readonly bookmarkedAt: string;
};

export type ExportedPlantLike = {
  readonly plant: CatalogPlantReference;
  readonly likedAt: string;
};

type ExportedSectionEntry = {
  locations: ExportedLocation;
  beds: ExportedBed;
  crops: ExportedCrop;
  seedLots: ExportedSeedLot;
  greenhouses: ExportedGreenhouse;
  reminders: ExportedReminder;
  cultivationLogEntries: ExportedCultivationLogEntry;
  bookmarks: ExportedBookmark;
  plantLikes: ExportedPlantLike;
};

export type PersonalDataSections = {
  readonly [K in UserOwnedRecordKind]: readonly ExportedSectionEntry[K][];
};

/** A location of another person that the account can edit. */
export type ExportedSharedLocation = {
  readonly locationId: string;
  readonly name: string;
  readonly ownerUsername: string;
  readonly permission: SharedPermission;
  readonly since: string;
};

export type ExportedReceivedInvitation = {
  readonly id: string;
  readonly locationName: string;
  readonly invitedBy: string;
  readonly status: LocationInvitation['status'];
  readonly sentAt: string;
  readonly expiresAt: string;
};

/** Someone who can edit a location of the account. */
export type ExportedLocationEditor = {
  readonly locationId: string;
  readonly username: string;
  readonly permission: SharedPermission;
  readonly since: string;
};

/** Holds no sign of whether the email has an account. */
export type ExportedInvitedEmail = {
  readonly locationId: string;
  readonly email: string;
  readonly sentAt: string;
  readonly expiresAt: string;
};

export type SharingSections = {
  readonly sharedLocations: readonly ExportedSharedLocation[];
  readonly receivedInvitations: readonly ExportedReceivedInvitation[];
  readonly locationEditors: readonly ExportedLocationEditor[];
  readonly invitedEmails: readonly ExportedInvitedEmail[];
};

/** Work of the account in the garden of another person, which it does not name. */
export type ExportedSharedCultivationLogEntry = Omit<
  ExportedCultivationLogEntry,
  | 'bedName'
  | 'locationId'
  | 'locationName'
  | 'originBedName'
  | 'originLocationId'
  | 'originLocationName'
>;

export type SharedWorkSections = {
  readonly sharedCultivationLogEntries: readonly ExportedSharedCultivationLogEntry[];
  readonly sharedReminders: readonly ExportedReminder[];
};

export type PersonalDataExport = {
  readonly exportedAt: string;
  readonly formatVersion: typeof PERSONAL_DATA_EXPORT_FORMAT_VERSION;
  readonly account: ExportedAccount;
} & PersonalDataSections &
  SharingSections &
  SharedWorkSections;
