import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { RecordSowings } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/RecordSowings.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { SowingReport } from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/SowingLog.js';
import type {
  CropSowing,
  CropSowingChange
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';

const AT = new Date('2026-12-08T18:00:00.000Z');
const DAY = '2026-12-07';

describe('RecordSowings', () => {
  let garden: SharedGarden;
  let entries: CultivationLogEntryRepositoryMock;
  let sowingLog: RecordSowings;
  let bed: Bed;

  beforeEach(() => {
    garden = new SharedGarden();
    entries = new CultivationLogEntryRepositoryMock();
    bed = garden.addBed(garden.shared);
    sowingLog = new RecordSowings({
      cultivationLogEntryRepository: entries,
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository
    });
  });

  const sowingIn = ({ id: bedId }: Bed): CropSowing => ({
    bedId,
    sownAt: CalendarDate.parse(DAY, 'sownAt')
  });

  const confirmed = (after = sowingIn(bed)): CropSowingChange => ({
    cropId: randomPlantInstanceId(),
    plantId: randomPlantId(),
    before: undefined,
    after
  });

  const report = (...crops: CropSowingChange[]): SowingReport => ({
    ownerId: garden.owner.id,
    actor: garden.editor.username,
    at: AT,
    crops
  });

  const snapshotOf = ({ cropId, plantId }: CropSowingChange) => ({
    plantInstanceId: cropId,
    plantId
  });

  const written = () => entries.stored().map((entry) => entry.toPrimitives());

  it('writes in the log of the owner what the acting person confirmed', async () => {
    const crop = confirmed();

    await sowingLog.follow(report(crop));

    const [entry] = written();
    expect(written()).toStrictEqual([
      {
        id: entry?.id,
        userId: garden.owner.id,
        scope: 'crops',
        type: 'sowing',
        bedId: bed.id,
        bedName: bed.name.value,
        locationId: garden.shared.id,
        locationName: garden.shared.name,
        plantInstanceIds: [crop.cropId],
        cropsSnapshot: [snapshotOf(crop)],
        date: DAY,
        recordedAt: AT,
        recordedBy: garden.editor.username
      }
    ]);
  });

  it.each<[string, (location: Location) => Bed, boolean]>([
    [
      'deleted',
      (location) => garden.addBed(location, { deleted: true, deletedAt: AT }),
      true
    ],
    [
      'without a location',
      (location) => garden.addBed(location, { locationId: null }),
      false
    ]
  ])('names a bed %s as it is now', async (_case, addBed, inLocation) => {
    const place = addBed(garden.shared);

    await sowingLog.follow(report(confirmed(sowingIn(place))));

    expect(written()).toMatchObject([
      {
        bedId: place.id,
        bedName: place.name.value,
        ...(inLocation && { locationName: garden.shared.name })
      }
    ]);
    if (!inLocation) {
      expect(written()[0]).not.toHaveProperty('locationName');
    }
  });

  it('raises the counter of every bed before it reads the sowings', async () => {
    const other = garden.addBed(garden.shared);
    const raise = jest.spyOn(garden.bedRepository, 'raiseSowingsRevision');
    const read = jest.spyOn(entries, 'findSowings');

    await sowingLog.follow(
      report({ ...confirmed(), before: sowingIn(other) }, confirmed())
    );

    expect(garden.bedRepository.raisedSowingsRevisions).toEqual([
      { ids: [other.id, bed.id], userId: garden.owner.id }
    ]);
    expect(raise.mock.invocationCallOrder[0]).toBeLessThan(
      read.mock.invocationCallOrder[0] ?? 0
    );
    expect(entries.sowingsQueries).toHaveLength(1);
  });

  it('computes everything again on each attempt', async () => {
    const [crop, other] = [confirmed(), confirmed()];
    const sameSpecies = { ...other, plantId: crop.plantId };
    await sowingLog.follow(report(crop));

    await sowingLog.follow(report(sameSpecies));

    expect(garden.bedRepository.raisedSowingsRevisions).toHaveLength(2);
    expect(written()).toMatchObject([
      { cropsSnapshot: [snapshotOf(crop), snapshotOf(sameSpecies)], version: 1 }
    ]);
  });

  it('touches neither the counter nor the log when no sowing changes', async () => {
    const same = { ...confirmed(), before: sowingIn(bed) };

    await sowingLog.follow(report(same));
    await sowingLog.follow(report());

    expect(garden.bedRepository.raisedSowingsRevisions).toEqual([]);
    expect(entries.sowingsQueries).toEqual([]);
    expect(entries.sowingWrites).toEqual([]);
  });

  it('announces nothing', async () => {
    await sowingLog.follow(report(confirmed()));

    expect(
      entries.stored().flatMap((entry) => entry.pullDomainEvents())
    ).toEqual([]);
  });
});
