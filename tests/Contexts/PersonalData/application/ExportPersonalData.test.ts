import { randomCultivationLogEntryId } from '../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { randomLocationId } from '../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import { CropEndReason } from '../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantId } from '../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomReminderId } from '../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import {
  createUserId,
  randomUserId,
  type UserId
} from '../../../../src/Contexts/Auth/domain/UserId.js';
import { UserAuthMethod } from '../../../../src/Contexts/Auth/domain/value-objects/index.js';
import {
  ExportPersonalData,
  type PersonalDataExport,
  type PlantNames
} from '../../../../src/Contexts/PersonalData/application/index.js';
import { DomainNotFoundException } from '../../../../src/Contexts/shared/domain/errors/index.js';
import { Metadata } from '../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { throughJson } from '../../../shared/utils/throughJson.js';
import { BedRepositoryMock } from '../../Agro/Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../Agro/Beds/domain/mothers/BedFactory.js';
import { UserBookmarksRepositoryMock } from '../../Agro/Bookmarks/__mocks__/UserBookmarksRepositoryMock.js';
import { UserBookmarksMother } from '../../Agro/Bookmarks/domain/entities/UserBookmarksMother.js';
import { CultivationLogEntryRepositoryMock } from '../../Agro/CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { GreenhouseRepositoryMock } from '../../Agro/Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { GreenhouseFactory } from '../../Agro/Greenhouses/domain/mothers/GreenhouseFactory.js';
import { LocationRepositoryMock } from '../../Agro/Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../Agro/Locations/domain/mothers/LocationFactory.js';
import { InvitedEmailRepositoryMock } from '../../Agro/LocationSharing/__mocks__/InvitedEmailRepositoryMock.js';
import { LocationAccessRepositoryMock } from '../../Agro/LocationSharing/__mocks__/LocationAccessRepositoryMock.js';
import { InvitedEmailMother } from '../../Agro/LocationSharing/domain/mothers/InvitedEmailMother.js';
import { LocationAccessMother } from '../../Agro/LocationSharing/domain/mothers/LocationAccessMother.js';
import { PlantInstanceRepositoryMock } from '../../Agro/PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../Agro/PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantLikeRepositoryMock } from '../../Agro/PlantLikes/__mocks__/PlantLikeRepositoryMock.js';
import { PlantLikeMother } from '../../Agro/PlantLikes/domain/PlantLikeMother.js';
import { ReminderRepositoryMock } from '../../Agro/Reminders/__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../Agro/Reminders/domain/mothers/ReminderMother.js';
import { SeedLotRepositoryMock } from '../../Agro/SeedLots/__mocks__/SeedLotRepositoryMock.js';
import { SeedLotFactory } from '../../Agro/SeedLots/domain/mothers/SeedLotFactory.js';
import { AccountNameReaderFake } from '../../Auth/__mocks__/AccountNameReaderFake.js';
import { AuthRepositoryMock } from '../../Auth/__mocks__/AuthRepositoryMock.js';
import { EmailTokenMother } from '../../Auth/domain/mothers/EmailTokenMother.js';
import { UserMother } from '../../Auth/domain/mothers/UserMother.js';
import { PlantNameReaderMock } from '../__mocks__/PlantNameReaderMock.js';
import { pathsNamedOutsideTermsVersion } from '../fixtures/exportKeyPaths.js';

const NOW = new Date('2026-12-10T09:30:00.000Z');
const BED_HARVEST = { type: 'harvest', scope: 'bed' } as const;

const namesOf = (id: string): PlantNames => ({
  id,
  name: 'Judía',
  scientificName: 'phaseolus vulgaris'
});

const SENSITIVE_KEYS = [
  'password',
  'emailTokens',
  'providerUserId',
  'version',
  'userId',
  'createdBy',
  'updatedBy',
  'recordedBy',
  'notesByOther'
];

const holdsNull = (value: unknown): boolean => {
  if (value === null) return true;
  if (typeof value !== 'object') return false;

  return Object.values(value).some(holdsNull);
};

const idsOf = (entries: readonly { id: string }[]): string[] =>
  entries.map(({ id }) => id);

const sorted = (ids: string[]): string[] =>
  [...ids].sort((a, b) => a.localeCompare(b));

describe('ExportPersonalData', () => {
  let authRepository: AuthRepositoryMock;
  let locationRepository: LocationRepositoryMock;
  let bedRepository: BedRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let seedLotRepository: SeedLotRepositoryMock;
  let greenhouseRepository: GreenhouseRepositoryMock;
  let reminderRepository: ReminderRepositoryMock;
  let cultivationLogEntryRepository: CultivationLogEntryRepositoryMock;
  let userBookmarksRepository: UserBookmarksRepositoryMock;
  let plantLikeRepository: PlantLikeRepositoryMock;
  let plantNameReader: PlantNameReaderMock;
  let locationAccessRepository: LocationAccessRepositoryMock;
  let invitedEmailRepository: InvitedEmailRepositoryMock;
  let accountNameReader: AccountNameReaderFake;
  let useCase: ExportPersonalData;

  const account = (user = UserMother.withTermsAcceptance()) => {
    authRepository.setSearchByIdResult(user);
    return user;
  };

  const exportFor = (userId: string): Promise<PersonalDataExport> =>
    useCase.execute({ userId });

  beforeEach(() => {
    authRepository = new AuthRepositoryMock();
    locationRepository = new LocationRepositoryMock();
    bedRepository = new BedRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    seedLotRepository = new SeedLotRepositoryMock();
    greenhouseRepository = new GreenhouseRepositoryMock();
    reminderRepository = new ReminderRepositoryMock();
    cultivationLogEntryRepository = new CultivationLogEntryRepositoryMock();
    userBookmarksRepository = new UserBookmarksRepositoryMock();
    plantLikeRepository = new PlantLikeRepositoryMock();
    plantNameReader = new PlantNameReaderMock();
    locationAccessRepository = new LocationAccessRepositoryMock();
    invitedEmailRepository = new InvitedEmailRepositoryMock();
    accountNameReader = new AccountNameReaderFake();
    useCase = new ExportPersonalData({
      authRepository,
      locationRepository,
      bedRepository,
      plantInstanceRepository,
      greenhouseRepository,
      seedLotRepository,
      reminderRepository,
      cultivationLogEntryRepository,
      userBookmarksRepository,
      plantLikeRepository,
      plantNameReader,
      locationAccessRepository,
      invitedEmailRepository,
      accountNameReader,
      clock: () => NOW
    });
  });

  describe('sections', () => {
    it('exports the greenhouses of the user, deleted ones included', async () => {
      const { id: userId } = account();
      const placed = GreenhouseFactory.placed({ userId: createUserId(userId) });
      const deleted = GreenhouseFactory.deleted({
        userId: createUserId(userId)
      });
      greenhouseRepository.addToStorage(placed);
      greenhouseRepository.addToStorage(deleted);
      greenhouseRepository.addToStorage(GreenhouseFactory.create());

      const { greenhouses } = await exportFor(userId);

      expect(sorted(idsOf(greenhouses))).toEqual(
        sorted([placed.id, deleted.id])
      );
      expect(greenhouses).toContainEqual(
        expect.objectContaining({
          id: placed.id,
          position: { x: 0, y: 0 },
          status: 'active'
        })
      );
    });

    it('exports the shape of every bed', async () => {
      const { id: userId } = account();
      const rectangle = BedFactory.create({ userId: createUserId(userId) });
      const round = BedFactory.circle(40, { userId: createUserId(userId) });
      bedRepository.addToStorage(rectangle);
      bedRepository.addToStorage(round);

      const document = await exportFor(userId);

      expect(document.beds).toContainEqual(
        expect.objectContaining({
          id: rectangle.id,
          shape: { kind: 'rectangle' }
        })
      );
      expect(document.beds).toContainEqual(
        expect.objectContaining({ id: round.id, shape: { kind: 'circle' } })
      );
    });

    it('exports gardens and beds in every state, marking the deleted ones with their deletion time', async () => {
      const { id: userId } = account();
      const garden = LocationFactory.domainBase({
        userId: createUserId(userId)
      });
      const deletedGarden = LocationFactory.deleted({
        userId: createUserId(userId)
      });
      const bed = BedFactory.create({ userId: createUserId(userId) });
      const deletedBed = BedFactory.create({
        userId: createUserId(userId),
        deleted: true,
        deletedAt: NOW
      });
      locationRepository.addToStorage(garden);
      locationRepository.addToStorage(deletedGarden);
      bedRepository.addToStorage(bed);
      bedRepository.addToStorage(deletedBed);

      const document = await exportFor(userId);

      expect(document.locations).toHaveLength(2);
      expect(document.locations).toContainEqual(
        expect.objectContaining({ id: garden.id, status: 'active' })
      );
      expect(document.locations).toContainEqual(
        expect.objectContaining({
          id: deletedGarden.id,
          status: 'deleted',
          deletedAt: deletedGarden.deletedAt?.toISOString()
        })
      );
      expect(
        document.locations.find(({ id }) => id === garden.id)
      ).not.toHaveProperty('deletedAt');
      expect(document.beds).toContainEqual(
        expect.objectContaining({ id: bed.id, status: 'active' })
      );
      expect(document.beds).toContainEqual(
        expect.objectContaining({
          id: deletedBed.id,
          status: 'deleted',
          deletedAt: NOW.toISOString()
        })
      );
    });

    it('exports active and ended crops, keeping how and when each one ended', async () => {
      const { id: userId } = account();
      const growing = PlantInstanceMother.create({
        userId: createUserId(userId)
      });
      const harvested = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        PlantInstanceMother.DEFAULT_ENDED_AT,
        { userId: createUserId(userId) }
      );
      plantInstanceRepository.addToStorage(growing);
      plantInstanceRepository.addToStorage(harvested);

      const { crops } = await exportFor(userId);

      expect(sorted(idsOf(crops))).toEqual(sorted([growing.id, harvested.id]));
      expect(crops.find(({ id }) => id === harvested.id)).toMatchObject({
        instanceStatus: 'removed',
        endReason: CropEndReason.HARVESTED,
        endedAt: PlantInstanceMother.DEFAULT_ENDED_AT,
        removedAt: PlantInstanceMother.DEFAULT_REMOVED_AT
      });
      expect(crops.find(({ id }) => id === growing.id)).toMatchObject({
        instanceStatus: 'active',
        bedId: growing.bedId,
        sownAt: PlantInstanceMother.DEFAULT_SOWN_AT
      });
    });

    it('exports the confirmed sowing of a crop, and nothing without it', async () => {
      const { id } = account();
      const userId = createUserId(id);
      const confirmed = PlantInstanceMother.sownHere({ userId });
      const other = PlantInstanceMother.create({ userId });
      plantInstanceRepository.addToStorage(confirmed);
      plantInstanceRepository.addToStorage(other);

      const { crops } = await exportFor(id);
      const exported = (cropId: string) =>
        crops.find((crop) => crop.id === cropId);

      expect(exported(confirmed.id)?.sownHere).toBe(true);
      expect(exported(other.id)).not.toHaveProperty('sownHere');
    });

    it.each([
      [
        'with its nursery',
        'Vivero del barrio',
        { plantedAt: '2026-05-10', nursery: 'Vivero del barrio' }
      ],
      ['without a nursery', undefined, { plantedAt: '2026-05-10' }]
    ])(
      'exports the planting of a bought seedling %s',
      async (_case, nursery, expected) => {
        const { id } = account();
        plantInstanceRepository.addToStorage(
          PlantInstanceMother.create({
            userId: createUserId(id),
            sownAt: PlantInstanceMother.sownOn('2026-03-25'),
            boughtSeedling: PlantInstanceMother.seedlingRecord(
              '2026-05-10',
              false,
              nursery
            )
          })
        );

        const { crops } = await exportFor(id);

        expect(crops[0]?.boughtSeedling).toStrictEqual(expected);
      }
    );

    it('exports the lot, hole and germination day of a crop sown from a lot', async () => {
      const { id: userId } = account();
      const sown = PlantInstanceMother.sownFromLot({
        userId: createUserId(userId),
        germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09')
      });
      plantInstanceRepository.addToStorage(sown);

      const { crops } = await exportFor(userId);

      expect(crops[0]).toMatchObject({
        seedLotId: sown.seedLotId,
        holeId: sown.holeId,
        germinatedAt: '2026-03-09'
      });
    });

    it.each([
      [false, { arrivedAt: '2026-05-12' }],
      [true, { arrivedAt: '2026-05-12', sownAtEstimated: true }]
    ])(
      'exports when a crop handed over arrived, with the mark of a guessed sowing day at %s',
      async (sownAtEstimated, expected) => {
        const { id: userId } = account();
        plantInstanceRepository.addToStorage(
          PlantInstanceMother.arrived(
            { sownAt: '2026-03-10', arrivedAt: '2026-05-12', sownAtEstimated },
            { userId: createUserId(userId) }
          )
        );

        const { formatVersion, crops } = await exportFor(userId);

        expect(formatVersion).toBe(1);
        expect(crops[0]).toMatchObject({ sownAt: '2026-03-10' });
        expect(crops[0]?.arrival).toStrictEqual(expected);
      }
    );

    it('exports a crop given away as an ended one, without an arrival', async () => {
      const { id: userId } = account();
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.removedWith(
          CropEndReason.HANDED_OVER,
          '2026-05-12',
          { userId: createUserId(userId) }
        )
      );

      const { crops } = await exportFor(userId);

      expect(crops[0]).toMatchObject({
        instanceStatus: 'removed',
        endReason: 'handed_over',
        endedAt: '2026-05-12'
      });
      expect(crops[0]).not.toHaveProperty('arrival');
    });

    it('exports live and deleted seed lots with their plant, marking the deleted ones', async () => {
      const { id: userId } = account();
      const live = SeedLotFactory.full({ userId: createUserId(userId) });
      const deleted = SeedLotFactory.deleted({ userId: createUserId(userId) });
      seedLotRepository.addToStorage(live);
      seedLotRepository.addToStorage(deleted);
      plantNameReader.whenFindNamesByIdsKnows({
        id: live.plantId,
        name: 'Lettuce',
        scientificName: 'Lactuca sativa'
      });

      const { seedLots } = await exportFor(userId);

      expect(sorted(idsOf(seedLots))).toEqual(sorted([live.id, deleted.id]));
      expect(seedLots.find(({ id }) => id === live.id)).toMatchObject({
        plant: { id: live.plantId, name: 'Lettuce' },
        origin: live.origin,
        status: 'active'
      });
      expect(seedLots.find(({ id }) => id === deleted.id)).toMatchObject({
        status: 'deleted',
        deletedAt: deleted.toPrimitives().deletedAt
      });
    });

    it('exports pending, completed and dismissed reminders with their resolution', async () => {
      const { id: userId } = account();
      const pending = ReminderMother.pendingForBed({ userId });
      const completed = ReminderMother.completed({ userId });
      const dismissed = ReminderMother.dismissedWithReason('Too much rain', {
        userId
      });
      for (const reminder of [pending, completed, dismissed]) {
        reminderRepository.addToStorage(reminder);
      }

      const { reminders } = await exportFor(userId);

      expect(reminders.find(({ id }) => id === pending.id)).toMatchObject({
        status: 'pending'
      });
      expect(reminders.find(({ id }) => id === pending.id)).not.toHaveProperty(
        'resolvedAt'
      );
      expect(reminders.find(({ id }) => id === completed.id)).toMatchObject({
        status: 'completed',
        resolvedAt: ReminderMother.RESOLVED_AT.toISOString()
      });
      expect(reminders.find(({ id }) => id === dismissed.id)).toMatchObject({
        status: 'dismissed',
        dismissedReason: 'Too much rain'
      });
    });

    it('exports a completed reminder without the link to its log entries', async () => {
      const { id: userId } = account();
      reminderRepository.addToStorage(
        ReminderMother.completed({
          userId,
          recordedEntryIds: [randomCultivationLogEntryId()]
        })
      );

      const { reminders } = await exportFor(userId);

      expect(reminders).toHaveLength(1);
      expect(reminders[0]).not.toHaveProperty('recordedEntryIds');
    });

    it('exports a plan of the system without telling that a person changed it', async () => {
      const { id: userId } = account();
      const reminder = ReminderMother.systemFollowUp(randomReminderId(), {
        userId
      });
      reminder.complete(ReminderMother.ACTOR, ReminderMother.RESOLVED_AT);
      reminderRepository.addToStorage(reminder);

      const { reminders } = await exportFor(userId);

      expect(reminders).toHaveLength(1);
      expect(reminders[0]).not.toHaveProperty('changedByPerson');
    });

    it('exports a completed reminder without the entry that closed it', async () => {
      const { id: userId } = account();
      const reminder = ReminderMother.pendingForBed({ userId });
      reminder.completeBySystem(ReminderMother.SYSTEM_AT, {
        id: randomCultivationLogEntryId(),
        recordedAt: ReminderMother.RESOLVED_AT
      });
      reminderRepository.addToStorage(reminder);

      const { reminders } = await exportFor(userId);

      expect(reminders).toHaveLength(1);
      expect(reminders[0]).not.toHaveProperty('resolvedByEntry');
    });

    it.each(CultivationLogEntryMother.KINDS)(
      'exports every field of a $type logged with scope $scope but its owner and its author',
      async (kind) => {
        const { id: userId } = account();
        const entry = CultivationLogEntryMother.of(kind, { userId });
        cultivationLogEntryRepository.addToStorage(entry);
        cultivationLogEntryRepository.addToStorage(
          CultivationLogEntryMother.of(kind)
        );
        const {
          userId: _userId,
          recordedBy: _author,
          cropsSnapshot: _cropsSnapshot,
          plantId,
          ...fields
        } = entry.toPrimitives();
        const plant = plantId === undefined ? undefined : namesOf(plantId);
        if (plant !== undefined) plantNameReader.whenFindNamesByIdsKnows(plant);

        const { cultivationLogEntries } = await exportFor(userId);

        expect(cultivationLogEntries).toStrictEqual([
          {
            ...fields,
            ...(plant !== undefined && { plant }),
            recordedAt: fields.recordedAt.toISOString()
          }
        ]);
      }
    );

    it('exports a logged product that is not in the catalog by its name', async () => {
      const { id: userId } = account();
      const details = CultivationLogEntryMother.detailsOf(
        'fertilization',
        'minimum'
      );
      cultivationLogEntryRepository.addToStorage(
        CultivationLogEntryMother.of(
          { type: 'fertilization', scope: 'bed' },
          { userId, details }
        )
      );

      const { cultivationLogEntries } = await exportFor(userId);

      expect(cultivationLogEntries[0]?.details).toStrictEqual(details);
    });

    it('leaves no key for what a cultivation log entry does not hold', async () => {
      const { id: userId } = account();
      const entry = CultivationLogEntryMother.withoutOptionalFields({ userId });
      cultivationLogEntryRepository.addToStorage(entry);

      const { cultivationLogEntries } = await exportFor(userId);

      for (const field of ['plantInstanceId', 'plant', 'details', 'notes']) {
        expect(cultivationLogEntries[0]).not.toHaveProperty(field);
      }
    });

    it('includes snapshots in exported cultivation log entries', async () => {
      const { id: userId } = account();
      const entry = CultivationLogEntryMother.of(
        { type: 'transplant', scope: 'instance' },
        {
          userId,
          bedName: 'Bancal Destino',
          locationId: '01a29fc8-f176-7689-9023-517d214ebdf3',
          locationName: 'Huerto Principal',
          originBedName: 'Bancal Origen',
          originLocationId: '01a29fc8-f176-7689-9023-517d214ebdf4',
          originLocationName: 'Huerto Viejo'
        }
      );
      cultivationLogEntryRepository.addToStorage(entry);

      const { cultivationLogEntries } = await exportFor(userId);

      expect(cultivationLogEntries[0]?.bedName).toBe('Bancal Destino');
      expect(cultivationLogEntries[0]?.locationId).toBe(
        '01a29fc8-f176-7689-9023-517d214ebdf3'
      );
      expect(cultivationLogEntries[0]?.locationName).toBe('Huerto Principal');
      expect(cultivationLogEntries[0]).toMatchObject({
        originBedName: 'Bancal Origen',
        originLocationId: '01a29fc8-f176-7689-9023-517d214ebdf4',
        originLocationName: 'Huerto Viejo'
      });
    });

    it('flattens bookmarks and exports likes with the moment they were made', async () => {
      const { id: userId } = account();
      const bookmarkedPlant = randomPlantId();
      const likedPlant = randomPlantId();
      const likedAt = new Date('2026-11-20T10:00:00.000Z');
      const bookmarks = UserBookmarksMother.ofPlants(userId, [bookmarkedPlant]);
      userBookmarksRepository.addToStorage(bookmarks);
      plantLikeRepository.whenFindAllOwnedByReturn(
        PlantLikeMother.of(userId, likedPlant, likedAt)
      );

      const document = await exportFor(userId);

      expect(document.bookmarks).toEqual([
        {
          plant: { id: bookmarkedPlant },
          bookmarkedAt: bookmarks.toPrimitives().plants[0]?.bookmarkedAt
        }
      ]);
      expect(document.plantLikes).toEqual([
        { plant: { id: likedPlant }, likedAt: likedAt.toISOString() }
      ]);
    });

    it('gives every section empty for a user who owns nothing', async () => {
      const { id: userId } = account();

      const document = await exportFor(userId);

      expect(document).toMatchObject({
        locations: [],
        beds: [],
        crops: [],
        seedLots: [],
        reminders: [],
        cultivationLogEntries: [],
        bookmarks: [],
        plantLikes: [],
        sharedLocations: [],
        receivedInvitations: [],
        locationEditors: [],
        invitedEmails: [],
        sharedCultivationLogEntries: [],
        sharedReminders: []
      });
    });
  });

  describe('work in the gardens of others', () => {
    const OWNER = 'garden-owner';

    const editorWithName = (): { userId: string; username: string } => {
      const { id: userId, username } = account().toPrimitives();

      return { userId, username };
    };

    const plannedBy = (
      {
        createdBy,
        updatedBy = createdBy
      }: { createdBy: string; updatedBy?: string },
      fields: Parameters<typeof ReminderMother.bedPrimitives>[0] = {}
    ) => {
      const reminder = ReminderMother.writtenBy(
        { createdBy, updatedBy },
        ReminderMother.bedPrimitives({ userId: randomUserId(), ...fields })
      );
      reminderRepository.addToStorage(reminder);

      return reminder;
    };

    it('exports the entries that the person recorded, without the names and the locations of the garden', async () => {
      const { userId, username } = editorWithName();
      const plantId = randomPlantId();
      plantNameReader.whenFindNamesByIdsKnows(namesOf(plantId));
      const harvest = CultivationLogEntryMother.of(BED_HARVEST, {
        recordedBy: username,
        plantId,
        date: '2026-11-02',
        notes: 'Three crates'
      });
      const move = CultivationLogEntryMother.betweenLocations({
        recordedBy: username,
        date: '2026-11-01'
      });
      for (const entry of [
        harvest,
        move,
        CultivationLogEntryMother.of(BED_HARVEST, { recordedBy: OWNER }),
        CultivationLogEntryMother.of(BED_HARVEST, {
          recordedBy: `${username}a`
        })
      ]) {
        cultivationLogEntryRepository.addToStorage(entry);
      }

      const document = await exportFor(userId);

      expect(document.cultivationLogEntries).toEqual([]);
      expect(idsOf(document.sharedCultivationLogEntries)).toEqual([
        move.id,
        harvest.id
      ]);
      expect(document.sharedCultivationLogEntries[1]).toMatchObject({
        bedId: harvest.bedId,
        plant: namesOf(plantId),
        notes: 'Three crates',
        date: '2026-11-02'
      });
      for (const field of [
        'bedName',
        'locationId',
        'locationName',
        'originBedName',
        'originLocationId',
        'originLocationName',
        'recordedBy'
      ]) {
        expect(document.sharedCultivationLogEntries[0]).not.toHaveProperty(
          field
        );
      }
    });

    it('exports a set of crops that an editor recorded, with its crops and without the names of the garden', async () => {
      const { userId, username } = editorWithName();
      const entry = CultivationLogEntryMother.forCrops({
        recordedBy: username,
        bedName: 'Bancal 3',
        locationId: randomLocationId(),
        locationName: 'Huerta'
      });
      const { type, scope, date, details, notes, plantInstanceIds } =
        entry.toPrimitives();
      cultivationLogEntryRepository.addToStorage(entry);

      const document = await exportFor(userId);

      expect(document.cultivationLogEntries).toEqual([]);
      expect(document.sharedCultivationLogEntries).toStrictEqual([
        {
          id: entry.id,
          type,
          scope,
          bedId: entry.bedId,
          plantInstanceIds,
          date,
          details,
          notes,
          recordedAt: entry.recordedAt.toISOString()
        }
      ]);
    });

    it('exports both sides of a handover without the names of the other garden nor the crops', async () => {
      const { userId, username } = editorWithName();
      const departure = CultivationLogEntryMother.handover('departure', {
        userId,
        recordedBy: username
      });
      const arrival = CultivationLogEntryMother.handover('arrival', {
        recordedBy: username
      });
      cultivationLogEntryRepository.addToStorage(departure);
      cultivationLogEntryRepository.addToStorage(arrival);

      const document = await exportFor(userId);
      const [given] = document.cultivationLogEntries;
      const [received] = document.sharedCultivationLogEntries;

      expect(given).toMatchObject({
        id: departure.id,
        details: { direction: 'departure' },
        locationName: departure.locationName
      });
      expect(received).toMatchObject({
        id: arrival.id,
        details: { direction: 'arrival' }
      });
      expect(given).not.toHaveProperty('cropsSnapshot');
      for (const field of [
        'cropsSnapshot',
        'bedName',
        'locationId',
        'locationName'
      ]) {
        expect(received).not.toHaveProperty(field);
      }
    });

    it('keeps apart what the person recorded in their own garden', async () => {
      const { userId, username } = editorWithName();
      const own = CultivationLogEntryMother.of(BED_HARVEST, {
        userId,
        recordedBy: username
      });
      cultivationLogEntryRepository.addToStorage(own);
      const reminder = plannedBy({ createdBy: username }, { userId });

      const document = await exportFor(userId);

      expect(idsOf(document.cultivationLogEntries)).toEqual([own.id]);
      expect(idsOf(document.reminders)).toEqual([reminder.id]);
      expect(document.sharedCultivationLogEntries).toEqual([]);
      expect(document.sharedReminders).toEqual([]);
    });

    it('exports the reminders that the person created, not those of others nor of the system', async () => {
      const { userId, username } = editorWithName();
      const planned = plannedBy(
        { createdBy: username },
        { notes: 'Use rain water' }
      );
      plannedBy({ createdBy: OWNER, updatedBy: username });
      reminderRepository.addToStorage(
        ReminderMother.systemFollowUp(randomReminderId())
      );

      const { sharedReminders } = await exportFor(userId);

      expect(sharedReminders).toEqual([
        expect.objectContaining({ id: planned.id, notes: 'Use rain water' })
      ]);
    });

    it('orders the reminders that the person created by creation time, then by id', async () => {
      const { userId, username } = editorWithName();
      const plannedAt = (createdAt: string, id: string) =>
        plannedBy(
          { createdBy: username },
          { id, createdAt: new Date(createdAt) }
        );
      const last = plannedAt(
        '2026-11-02T08:00:00.000Z',
        '0193d1a0-0000-7000-8000-000000000002'
      );
      const middle = plannedAt(
        '2026-11-02T08:00:00.000Z',
        '0193d1a0-0000-7000-8000-000000000001'
      );
      const first = plannedAt(
        '2026-11-01T08:00:00.000Z',
        '0193d1a0-0000-7000-8000-000000000003'
      );

      const { sharedReminders } = await exportFor(userId);

      expect(idsOf(sharedReminders)).toEqual([first.id, middle.id, last.id]);
    });

    it('leaves out the notes that someone else rewrote, keeping the current day', async () => {
      const { userId, username } = editorWithName();
      plannedBy(
        { createdBy: username, updatedBy: OWNER },
        {
          notes: 'Words of the owner',
          notesByOther: true,
          scheduledDate: '2026-12-24'
        }
      );

      const { sharedReminders } = await exportFor(userId);

      expect(sharedReminders).toEqual([
        expect.objectContaining({ scheduledDate: '2026-12-24' })
      ]);
      expect(sharedReminders[0]).not.toHaveProperty('notes');
      expect(sharedReminders[0]).not.toHaveProperty('notesByOther');
    });

    it.each([
      ['keeps the reason that the person gave', true],
      ['leaves out a reason when another person made the last change', false]
    ])('%s', async (_case, isOwnChange) => {
      const { userId, username } = editorWithName();
      plannedBy(
        { createdBy: username, updatedBy: isOwnChange ? username : OWNER },
        {
          status: 'dismissed',
          resolvedAt: ReminderMother.RESOLVED_AT,
          dismissedReason: 'It rained'
        }
      );

      const { sharedReminders } = await exportFor(userId);

      expect(sharedReminders).toEqual([
        expect.objectContaining({ status: 'dismissed' })
      ]);
      expect(sharedReminders[0]?.dismissedReason).toBe(
        isOwnChange ? 'It rained' : undefined
      );
    });
  });

  describe('shared locations', () => {
    const FIRST = new Date('2026-12-05T10:00:00.000Z');
    const SECOND = new Date('2026-12-06T10:00:00.000Z');
    const LATER = new Date('2026-12-12T10:00:00.000Z');

    const knownPerson = (username: string): UserId => {
      const id = randomUserId();
      accountNameReader.know({ id, username, email: `${username}@aa.com` });
      return id;
    };

    const gardenOf = (ownerId: UserId, name: string) => {
      const garden = LocationFactory.domainBase({ userId: ownerId, name });
      locationRepository.addToStorage(garden);
      return garden;
    };

    it('exports the locations of others that the user can edit, by date and then by location, without their content', async () => {
      const editorId = createUserId(account().id);
      const ownerId = knownPerson('lucia');
      const gardens = ['Huerta', 'Terraza', 'Balcon']
        .map((name) => gardenOf(ownerId, name))
        .sort((a, b) => a.id.localeCompare(b.id));
      gardens.forEach((garden, index) => {
        bedRepository.addToStorage(
          BedFactory.create({ userId: ownerId, locationId: garden.id })
        );
        locationAccessRepository.addToStorage(
          LocationAccessMother.create({
            locationId: garden.id,
            ownerId,
            editorId,
            since: index === 0 ? SECOND : FIRST
          })
        );
      });
      locationAccessRepository.addToStorage(LocationAccessMother.create());

      const document = await exportFor(editorId);

      const expected = (index: number, since: Date) => ({
        locationId: gardens[index]?.id,
        name: gardens[index]?.name,
        ownerUsername: 'lucia',
        permission: 'editor',
        since: since.toISOString()
      });
      expect(document.sharedLocations).toStrictEqual([
        expected(1, FIRST),
        expected(2, FIRST),
        expected(0, SECOND)
      ]);
      expect(document).toMatchObject({
        locations: [],
        beds: [],
        locationEditors: []
      });
      expect(locationRepository.findOwnedByIdsCalls()).toEqual([
        [expect.arrayContaining(idsOf(gardens)), ownerId]
      ]);
    });

    it('exports the unexpired invitations received, declined ones included, oldest first', async () => {
      const accountId = createUserId(account().id);
      const ownerId = knownPerson('lucia');
      const garden = gardenOf(ownerId, 'Huerta');
      const place = { locationId: garden.id, ownerId, expiresAt: LATER };
      const pending = InvitedEmailMother.pending(accountId, {
        ...place,
        sentAt: SECOND
      });
      const declined = InvitedEmailMother.declined(accountId, {
        ...place,
        sentAt: FIRST
      });
      const expired = InvitedEmailMother.pending(accountId, {
        ...place,
        sentAt: FIRST,
        expiresAt: NOW
      });
      for (const entry of [pending, declined, expired]) {
        invitedEmailRepository.addToStorage(entry);
      }

      const { receivedInvitations } = await exportFor(accountId);

      expect(receivedInvitations).toStrictEqual([
        {
          id: declined.invitation?.id,
          locationName: 'Huerta',
          invitedBy: 'lucia',
          status: 'declined',
          sentAt: FIRST.toISOString(),
          expiresAt: LATER.toISOString()
        },
        {
          id: pending.invitation?.id,
          locationName: 'Huerta',
          invitedBy: 'lucia',
          status: 'pending',
          sentAt: SECOND.toISOString(),
          expiresAt: LATER.toISOString()
        }
      ]);
    });

    it('exports the editors of every location of the user, by date and then by name', async () => {
      const ownerId = createUserId(account().id);
      const garden = gardenOf(ownerId, 'Huerta');
      const people: ReadonlyArray<[string, Date]> = [
        ['zoe', FIRST],
        ['ana', FIRST],
        ['bea', SECOND]
      ];
      for (const [username, since] of people) {
        locationAccessRepository.addToStorage(
          LocationAccessMother.create({
            locationId: garden.id,
            ownerId,
            editorId: knownPerson(username),
            since
          })
        );
      }

      const { locationEditors, sharedLocations } = await exportFor(ownerId);

      const editor = (username: string, since: Date) => ({
        locationId: garden.id,
        username,
        permission: 'editor',
        since: since.toISOString()
      });
      expect(locationEditors).toStrictEqual([
        editor('ana', FIRST),
        editor('zoe', FIRST),
        editor('bea', SECOND)
      ]);
      expect(sharedLocations).toEqual([]);
    });

    it('exports the invited emails with the same fields whether or not they have an account', async () => {
      const ownerId = createUserId(account().id);
      const garden = gardenOf(ownerId, 'Huerta');
      const entryOf = (email: string) => ({
        locationId: garden.id,
        ownerId,
        email,
        sentAt: FIRST,
        expiresAt: LATER
      });
      for (const entry of [
        InvitedEmailMother.withoutInvitation(entryOf('c@aa.com')),
        InvitedEmailMother.declined(randomUserId(), entryOf('b@aa.com')),
        InvitedEmailMother.pending(randomUserId(), entryOf('a@aa.com')),
        InvitedEmailMother.pending(randomUserId(), {
          ...entryOf('expired@aa.com'),
          expiresAt: NOW
        })
      ]) {
        invitedEmailRepository.addToStorage(entry);
      }

      const { invitedEmails, receivedInvitations } = await exportFor(ownerId);

      expect(invitedEmails).toStrictEqual(
        ['a@aa.com', 'b@aa.com', 'c@aa.com'].map((email) => ({
          locationId: garden.id,
          email,
          sentAt: FIRST.toISOString(),
          expiresAt: LATER.toISOString()
        }))
      );
      expect(receivedInvitations).toEqual([]);
    });
  });

  describe('account', () => {
    it('exports the account details, its sign-in methods and the accepted terms', async () => {
      const user = account();
      const primitives = user.toPrimitives();

      const document = await exportFor(user.id);

      expect(document.account).toEqual({
        id: user.id,
        email: primitives.email,
        username: primitives.username,
        emailValidated: primitives.emailValidated,
        signInMethods: primitives.authMethods.map(({ provider, linkedAt }) => ({
          provider,
          linkedAt: linkedAt.toISOString()
        })),
        roles: primitives.roles,
        createdAt: primitives.metadata.createdAt.toISOString(),
        updatedAt: primitives.metadata.updatedAt.toISOString(),
        termsAcceptance: {
          version: primitives.termsAcceptance?.version,
          acceptedAt: primitives.termsAcceptance?.acceptedAt.toISOString()
        }
      });
    });

    it('leaves out the terms acceptance of an account created before it was recorded', async () => {
      const user = account(UserMother.withoutTermsAcceptance());

      const document = await exportFor(user.id);

      expect(document.account).not.toHaveProperty('termsAcceptance');
    });

    it('never tells when the owner asked for the account to be deleted', async () => {
      const user = account(UserMother.pendingDeletion());

      const document = await exportFor(user.id);

      expect(document.account).not.toHaveProperty('deletionRequestedAt');
    });

    it('fails with not found when the account no longer exists', async () => {
      authRepository.setSearchByIdResult(null);

      await expect(exportFor(UserMother.active().id)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
    });
  });

  describe('document', () => {
    it('takes the export time from the clock and states the format version', async () => {
      const { id: userId } = account();

      const document = await exportFor(userId);

      expect(document.exportedAt).toBe(NOW.toISOString());
      expect(document.formatVersion).toBe(1);
    });

    it('leaves out the optional values a record does not hold and never writes null', async () => {
      const { id: userId } = account(UserMother.withoutTermsAcceptance());
      const garden = LocationFactory.withoutCoordinates({
        userId: createUserId(userId)
      });
      const unplacedBed = BedFactory.create({
        userId: createUserId(userId),
        locationId: null
      });
      locationRepository.addToStorage(garden);
      bedRepository.addToStorage(unplacedBed);

      const document = await exportFor(userId);

      expect(document.locations[0]).not.toHaveProperty('latitude');
      expect(document.locations[0]).not.toHaveProperty('longitude');
      expect(document.beds[0]).not.toHaveProperty('locationId');
      expect(holdsNull(throughJson(document))).toBe(false);
    });

    it('orders each section by creation time, then by id, whatever order storage gives them', async () => {
      const { id: userId } = account();
      const latest = ReminderMother.pendingForBed({
        userId,
        createdAt: new Date('2026-11-03T08:00:00.000Z')
      });
      const earliest = ReminderMother.pendingForBed({
        userId,
        createdAt: new Date('2026-11-01T08:00:00.000Z')
      });
      const sameDay = [
        ReminderMother.pendingForBed({
          userId,
          createdAt: new Date('2026-11-02T08:00:00.000Z')
        }),
        ReminderMother.pendingForBed({
          userId,
          createdAt: new Date('2026-11-02T08:00:00.000Z')
        })
      ];
      const sameDayInReverseIdOrder = [...sameDay].sort((a, b) =>
        b.id.localeCompare(a.id)
      );
      for (const reminder of [latest, ...sameDayInReverseIdOrder, earliest]) {
        reminderRepository.addToStorage(reminder);
      }

      const { reminders } = await exportFor(userId);

      expect(idsOf(reminders)).toEqual([
        earliest.id,
        ...sorted(idsOf(sameDay)),
        latest.id
      ]);
    });

    it('orders the cultivation log by day, then by when it was recorded, then by id', async () => {
      const { id: userId } = account();
      const logged = (date: string, recordedAt: string, id: string) =>
        CultivationLogEntryMother.forBed({
          userId,
          date,
          recordedAt: new Date(recordedAt),
          id
        });
      const inOrder = [
        logged(
          '2026-11-01',
          '2026-12-09T08:00:00.000Z',
          '0193d1a0-0000-7000-8000-000000000004'
        ),
        logged(
          '2026-11-02',
          '2026-11-02T08:00:00.000Z',
          '0193d1a0-0000-7000-8000-000000000003'
        ),
        logged(
          '2026-11-02',
          '2026-11-03T08:00:00.000Z',
          '0193d1a0-0000-7000-8000-000000000001'
        ),
        logged(
          '2026-11-02',
          '2026-11-03T08:00:00.000Z',
          '0193d1a0-0000-7000-8000-000000000002'
        )
      ];
      vi.spyOn(
        cultivationLogEntryRepository,
        'findAllOwnedBy'
      ).mockResolvedValue([...inOrder].reverse());

      const { cultivationLogEntries } = await exportFor(userId);

      expect(idsOf(cultivationLogEntries)).toEqual(idsOf(inOrder));
    });

    it('orders gardens by creation time whatever order storage gives them', async () => {
      const { id: userId } = account();
      const older = LocationFactory.domainBase({
        userId: createUserId(userId),
        metadata: Metadata.create('grower', new Date('2026-01-01T00:00:00Z'))
      });
      const newer = LocationFactory.domainBase({
        userId: createUserId(userId),
        metadata: Metadata.create('grower', new Date('2026-06-01T00:00:00Z'))
      });
      locationRepository.addToStorage(newer);
      locationRepository.addToStorage(older);

      const { locations } = await exportFor(userId);

      expect(idsOf(locations)).toEqual([older.id, newer.id]);
    });
  });

  describe('fields never exported', () => {
    it('leaves out credentials, email tokens, provider account ids, versions and owner ids at any depth', async () => {
      const password = UserMother.randomPasswordHash();
      const user = account(
        UserMother.withTermsAcceptance(
          UserMother.create({
            password,
            emailValidated: true,
            authMethods: [
              UserAuthMethod.local(password, NOW),
              UserMother.randomProviderMethod('google'),
              UserMother.randomProviderMethod('github')
            ],
            emailTokens: [
              EmailTokenMother.activation(),
              EmailTokenMother.passwordReset()
            ],
            version: 7
          })
        )
      );
      const userId = createUserId(user.id);
      const plantId = randomPlantId();
      locationRepository.addToStorage(LocationFactory.domainBase({ userId }));
      bedRepository.addToStorage(BedFactory.create({ userId }));
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.create({ userId, plantId })
      );
      reminderRepository.addToStorage(ReminderMother.completed({ userId }));
      cultivationLogEntryRepository.addToStorage(
        CultivationLogEntryMother.forCrop({ userId })
      );
      const { username } = user.toPrimitives();
      cultivationLogEntryRepository.addToStorage(
        CultivationLogEntryMother.forBed({ recordedBy: username })
      );
      reminderRepository.addToStorage(
        ReminderMother.writtenBy(
          { createdBy: username, updatedBy: username },
          ReminderMother.bedPrimitives({ notes: 'x', notesByOther: true })
        )
      );
      userBookmarksRepository.addToStorage(
        UserBookmarksMother.ofPlants(userId, [plantId])
      );
      plantLikeRepository.whenFindAllOwnedByReturn(
        PlantLikeMother.of(userId, plantId)
      );

      const document = await exportFor(userId);

      expect(
        pathsNamedOutsideTermsVersion(throughJson(document), SENSITIVE_KEYS)
      ).toEqual([]);
      expect(document.sharedCultivationLogEntries).toHaveLength(1);
      expect(document.sharedReminders).toHaveLength(1);
      expect(document.account.signInMethods).toHaveLength(3);
      expect(document.account.termsAcceptance?.version).toBeDefined();
    });
  });

  describe('catalog plants', () => {
    it('names the plant of every crop, bookmark and like', async () => {
      const { id: userId } = account();
      const tomato = {
        id: randomPlantId(),
        name: 'Tomate',
        scientificName: 'solanum lycopersicum'
      };
      plantNameReader.whenFindNamesByIdsKnows(tomato);
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.create({
          userId: createUserId(userId),
          plantId: tomato.id
        })
      );
      userBookmarksRepository.addToStorage(
        UserBookmarksMother.ofPlants(userId, [tomato.id])
      );
      plantLikeRepository.whenFindAllOwnedByReturn(
        PlantLikeMother.of(userId, tomato.id)
      );

      const document = await exportFor(userId);

      expect(document.crops[0]?.plant).toEqual(tomato);
      expect(document.bookmarks[0]?.plant).toEqual(tomato);
      expect(document.plantLikes[0]?.plant).toEqual(tomato);
    });

    it('keeps only the id of a plant the catalog no longer holds', async () => {
      const { id: userId } = account();
      const unknownPlant = randomPlantId();
      plantLikeRepository.whenFindAllOwnedByReturn(
        PlantLikeMother.of(userId, unknownPlant)
      );

      const { plantLikes } = await exportFor(userId);

      expect(plantLikes[0]?.plant).toEqual({ id: unknownPlant });
    });

    it('asks the catalog once, with each plant named by the records only once', async () => {
      const { id: userId } = account();
      const shared = randomPlantId();
      const likedOnly = randomPlantId();
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.create({
          userId: createUserId(userId),
          plantId: shared
        })
      );
      userBookmarksRepository.addToStorage(
        UserBookmarksMother.ofPlants(userId, [shared])
      );
      plantLikeRepository.whenFindAllOwnedByReturn(
        PlantLikeMother.of(userId, shared),
        PlantLikeMother.of(userId, likedOnly)
      );

      await exportFor(userId);

      plantNameReader.assertFindNamesByIdsCalledOnceWith([shared, likedOnly]);
    });

    it('names the plant of a bed harvest with both catalog names', async () => {
      const { id: userId } = account();
      const bean = namesOf(randomPlantId());
      plantNameReader.whenFindNamesByIdsKnows(bean);
      cultivationLogEntryRepository.addToStorage(
        CultivationLogEntryMother.of(BED_HARVEST, { userId, plantId: bean.id })
      );

      const { cultivationLogEntries } = await exportFor(userId);

      expect(cultivationLogEntries[0]?.plant).toEqual(bean);
      expect(cultivationLogEntries[0]).not.toHaveProperty('plantId');
    });

    it('keeps only the id of the plant of a bed harvest the catalog no longer holds', async () => {
      const { id: userId } = account();
      const unknownPlant = randomPlantId();
      cultivationLogEntryRepository.addToStorage(
        CultivationLogEntryMother.of(BED_HARVEST, {
          userId,
          plantId: unknownPlant
        })
      );

      const { cultivationLogEntries } = await exportFor(userId);

      expect(cultivationLogEntries[0]?.plant).toEqual({ id: unknownPlant });
    });

    it('asks the catalog once for the plants of crops, likes and log entries, each named once', async () => {
      const { id: userId } = account();
      const shared = randomPlantId();
      const harvestedOnly = randomPlantId();
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.create({
          userId: createUserId(userId),
          plantId: shared
        })
      );
      plantLikeRepository.whenFindAllOwnedByReturn(
        PlantLikeMother.of(userId, shared)
      );
      cultivationLogEntryRepository.addToStorage(
        CultivationLogEntryMother.of(BED_HARVEST, { userId, plantId: shared })
      );
      cultivationLogEntryRepository.addToStorage(
        CultivationLogEntryMother.of(BED_HARVEST, {
          userId,
          plantId: harvestedOnly
        })
      );

      await exportFor(userId);

      plantNameReader.assertFindNamesByIdsCalledOnceWith([
        shared,
        harvestedOnly
      ]);
    });

    it('names no plant for a log entry without a species', async () => {
      const { id: userId } = account();
      cultivationLogEntryRepository.addToStorage(
        CultivationLogEntryMother.forBed({ userId })
      );

      const { cultivationLogEntries } = await exportFor(userId);

      expect(cultivationLogEntries[0]).not.toHaveProperty('plant');
      plantNameReader.assertFindNamesByIdsNotCalled();
    });

    it('does not ask the catalog when no record names a plant', async () => {
      const { id: userId } = account();

      await exportFor(userId);

      plantNameReader.assertFindNamesByIdsNotCalled();
    });
  });
});
