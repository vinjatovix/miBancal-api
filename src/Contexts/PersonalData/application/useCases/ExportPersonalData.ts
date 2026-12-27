import type { BedRepository } from '../../../Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { bedDomainMapper } from '../../../Agro/Beds/mappers/bedDomainMapper.js';
import type { UserBookmarksRepository } from '../../../Agro/Bookmarks/domain/repositories/interfaces/UserBookmarksRepository.js';
import type { CultivationLogEntryRepository } from '../../../Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { GreenhouseRepository } from '../../../Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import type { LocationRepository } from '../../../Agro/Locations/domain/repositories/interfaces/LocationRepository.js';
import { locationDomainMapper } from '../../../Agro/Locations/mappers/locationDomainMapper.js';
import type { InvitedEmailRepository } from '../../../Agro/LocationSharing/domain/repositories/interfaces/InvitedEmailRepository.js';
import type { LocationAccessRepository } from '../../../Agro/LocationSharing/domain/repositories/interfaces/LocationAccessRepository.js';
import type { PlantInstanceRepository } from '../../../Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { PlantLikeRepository } from '../../../Agro/PlantLikes/domain/repositories/interfaces/PlantLikeRepository.js';
import type { ReminderRepository } from '../../../Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import type { SeedLotRepository } from '../../../Agro/SeedLots/domain/repositories/interfaces/SeedLotRepository.js';
import type { GardenAuthor } from '../../../Agro/shared/domain/GardenAuthor.js';
import type { AccountNameReader } from '../../../Auth/application/queries/AccountNameReader.js';
import type { AuthRepository } from '../../../Auth/domain/repositories/interfaces/AuthRepository.js';
import { createUserId } from '../../../Auth/domain/UserId.js';
import { ensureFound } from '../../../shared/application/utils/ensureFound.js';
import {
  referencedPlantIds,
  toAccountExport,
  toPersonalDataSections,
  toSharedWorkSections,
  type OwnedRecords,
  type PlantNamesById,
  type SharedWork
} from '../exportSections.js';
import type { PlantNameReader } from '../queries/index.js';
import {
  readSharingSections,
  type SharingSources
} from '../sharingSections.js';
import {
  PERSONAL_DATA_EXPORT_FORMAT_VERSION,
  type PersonalDataExport
} from '../types/index.js';

export type ExportPersonalDataRequest = {
  userId: string;
};

export type ExportPersonalDataDependencies = {
  authRepository: AuthRepository;
  locationRepository: LocationRepository;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  seedLotRepository: SeedLotRepository;
  greenhouseRepository: GreenhouseRepository;
  reminderRepository: ReminderRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  userBookmarksRepository: UserBookmarksRepository;
  plantLikeRepository: PlantLikeRepository;
  plantNameReader: PlantNameReader;
  locationAccessRepository: LocationAccessRepository;
  invitedEmailRepository: InvitedEmailRepository;
  accountNameReader: AccountNameReader;
  clock: () => Date;
};

export class ExportPersonalData {
  private readonly authRepository: AuthRepository;
  private readonly locationRepository: LocationRepository;
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly seedLotRepository: SeedLotRepository;
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly userBookmarksRepository: UserBookmarksRepository;
  private readonly plantLikeRepository: PlantLikeRepository;
  private readonly plantNameReader: PlantNameReader;
  private readonly sharingSources: SharingSources;
  private readonly clock: () => Date;

  constructor({
    authRepository,
    locationRepository,
    bedRepository,
    plantInstanceRepository,
    seedLotRepository,
    greenhouseRepository,
    reminderRepository,
    cultivationLogEntryRepository,
    userBookmarksRepository,
    plantLikeRepository,
    plantNameReader,
    locationAccessRepository,
    invitedEmailRepository,
    accountNameReader,
    clock
  }: ExportPersonalDataDependencies) {
    this.authRepository = authRepository;
    this.locationRepository = locationRepository;
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.seedLotRepository = seedLotRepository;
    this.greenhouseRepository = greenhouseRepository;
    this.reminderRepository = reminderRepository;
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.userBookmarksRepository = userBookmarksRepository;
    this.plantLikeRepository = plantLikeRepository;
    this.plantNameReader = plantNameReader;
    this.sharingSources = {
      locationAccessRepository,
      invitedEmailRepository,
      locationRepository,
      accountNameReader
    };
    this.clock = clock;
  }

  async execute({
    userId
  }: ExportPersonalDataRequest): Promise<PersonalDataExport> {
    const now = this.clock();
    const [user, records, sharing] = await Promise.all([
      this.authRepository.searchById(userId),
      this.ownedRecords(userId),
      readSharingSections(userId, now, this.sharingSources)
    ]);
    const account = ensureFound(user, 'User', userId).toPrimitives();
    const { username } = account;
    const shared = await this.sharedWorkOf({ userId, username });
    const names = await this.namesOf(referencedPlantIds(records, shared));

    return {
      exportedAt: now.toISOString(),
      formatVersion: PERSONAL_DATA_EXPORT_FORMAT_VERSION,
      account: toAccountExport(account),
      ...toPersonalDataSections(records, names),
      ...sharing,
      ...toSharedWorkSections(shared, names, username)
    };
  }

  private async ownedRecords(userId: string): Promise<OwnedRecords> {
    const [
      locations,
      beds,
      crops,
      seedLots,
      greenhouses,
      reminders,
      cultivationLogEntries,
      bookmarks,
      plantLikes
    ] = await Promise.all([
      this.locationRepository.findAllOwnedBy(userId),
      this.bedRepository.findAllOwnedBy(userId),
      this.plantInstanceRepository.findAllOwnedBy(userId),
      this.seedLotRepository.findAllOwnedBy(userId),
      this.greenhouseRepository.findAllOwnedBy(userId),
      this.reminderRepository.findAllOwnedBy(userId),
      this.cultivationLogEntryRepository.findAllOwnedBy(userId),
      this.userBookmarksRepository.findByUserId(createUserId(userId)),
      this.plantLikeRepository.findAllOwnedBy(userId)
    ]);

    return {
      locations: locations.map((location) =>
        locationDomainMapper.toPrimitives(location)
      ),
      beds: beds.map((bed) => bedDomainMapper.toPrimitives(bed)),
      crops: crops.map((crop) => crop.toPrimitives()),
      seedLots: seedLots.map((seedLot) => seedLot.toPrimitives()),
      greenhouses: greenhouses.map((greenhouse) => greenhouse.toPrimitives()),
      reminders: reminders.map((reminder) => reminder.toPrimitives()),
      cultivationLogEntries: cultivationLogEntries.map((entry) =>
        entry.toPrimitives()
      ),
      bookmarks: bookmarks?.toPrimitives() ?? null,
      plantLikes: plantLikes.map((like) => like.toPrimitives())
    };
  }

  private async sharedWorkOf(author: GardenAuthor): Promise<SharedWork> {
    const [reminders, cultivationLogEntries] = await Promise.all([
      this.reminderRepository.findAllPlannedForOthersBy(author),
      this.cultivationLogEntryRepository.findAllRecordedForOthersBy(author)
    ]);

    return {
      reminders: reminders.map((reminder) => reminder.toPrimitives()),
      cultivationLogEntries: cultivationLogEntries.map((entry) =>
        entry.toPrimitives()
      )
    };
  }

  private async namesOf(plantIds: readonly string[]): Promise<PlantNamesById> {
    if (plantIds.length === 0) return new Map();

    const names = await this.plantNameReader.findNamesByIds(plantIds);

    return new Map(names.map((entry) => [entry.id, entry]));
  }
}
