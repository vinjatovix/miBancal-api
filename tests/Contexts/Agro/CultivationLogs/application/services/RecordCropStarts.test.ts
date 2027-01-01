import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { RecordCropStarts } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/RecordCropStarts.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { CropStartReport } from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/CropStartLog.js';
import type {
  CropStart,
  CropStartChange
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';

const AT = new Date('2026-12-08T18:00:00.000Z');
const DAY = '2026-12-07';

describe('RecordCropStarts', () => {
  let garden: SharedGarden;
  let entries: CultivationLogEntryRepositoryMock;
  let cropStartLog: RecordCropStarts;
  let bed: Bed;

  beforeEach(() => {
    garden = new SharedGarden();
    entries = new CultivationLogEntryRepositoryMock();
    bed = garden.addBed(garden.shared);
    cropStartLog = new RecordCropStarts({
      cultivationLogEntryRepository: entries,
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository
    });
  });

  const sowingIn = ({ id: bedId }: Bed): CropStart => ({
    type: 'sowing',
    bedId,
    day: CalendarDate.parse(DAY, 'sownAt')
  });

  const confirmed = (after = sowingIn(bed)): CropStartChange => ({
    cropId: randomPlantInstanceId(),
    plantId: randomPlantId(),
    before: undefined,
    after
  });

  const report = (...crops: CropStartChange[]): CropStartReport => ({
    ownerId: garden.owner.id,
    actor: garden.editor.username,
    at: AT,
    crops
  });

  const snapshotOf = ({ cropId, plantId }: CropStartChange) => ({
    plantInstanceId: cropId,
    plantId
  });

  const written = () => entries.stored().map((entry) => entry.toPrimitives());

  it('writes in the log of the owner what the acting person confirmed', async () => {
    const crop = confirmed();

    await cropStartLog.follow(report(crop));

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

    await cropStartLog.follow(report(confirmed(sowingIn(place))));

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
    const read = jest.spyOn(entries, 'findCropStarts');

    await cropStartLog.follow(
      report({ ...confirmed(), before: sowingIn(other) }, confirmed())
    );

    expect(garden.bedRepository.raisedSowingsRevisions).toEqual([
      { ids: [other.id, bed.id], userId: garden.owner.id }
    ]);
    expect(raise.mock.invocationCallOrder[0]).toBeLessThan(
      read.mock.invocationCallOrder[0] ?? 0
    );
    expect(entries.cropStartsQueries).toHaveLength(1);
  });

  it('computes everything again on each attempt', async () => {
    const [crop, other] = [confirmed(), confirmed()];
    const sameSpecies = { ...other, plantId: crop.plantId };
    await cropStartLog.follow(report(crop));

    await cropStartLog.follow(report(sameSpecies));

    expect(garden.bedRepository.raisedSowingsRevisions).toHaveLength(2);
    expect(written()).toMatchObject([
      { cropsSnapshot: [snapshotOf(crop), snapshotOf(sameSpecies)], version: 1 }
    ]);
  });

  it('touches neither the counter nor the log when no sowing changes', async () => {
    const same = { ...confirmed(), before: sowingIn(bed) };

    await cropStartLog.follow(report(same));
    await cropStartLog.follow(report());

    expect(garden.bedRepository.raisedSowingsRevisions).toEqual([]);
    expect(entries.cropStartsQueries).toEqual([]);
    expect(entries.cropStartWrites).toEqual([]);
  });

  describe('of a planting', () => {
    const plantingIn = ({ id: bedId }: Bed, nursery?: string): CropStart => ({
      type: 'seedlingPlanting',
      bedId,
      day: CalendarDate.parse(DAY, 'plantedAt'),
      ...(nursery !== undefined && { nursery })
    });

    it('writes the type and the nursery', async () => {
      const crop = confirmed(plantingIn(bed, 'Vivero del barrio'));

      await cropStartLog.follow(report(crop));

      expect(written()).toMatchObject([
        {
          type: 'seedlingPlanting',
          scope: 'crops',
          bedId: bed.id,
          date: DAY,
          plantInstanceIds: [crop.cropId],
          details: { nursery: 'Vivero del barrio' },
          recordedBy: garden.editor.username
        }
      ]);
    });

    it('writes the missing entry of a planting saved again, and only once', async () => {
      const again = {
        ...confirmed(plantingIn(bed)),
        before: plantingIn(bed)
      };

      await cropStartLog.follow(report(again));
      const first = written();
      await cropStartLog.follow(report(again));

      expect(first).toMatchObject([{ plantInstanceIds: [again.cropId] }]);
      expect(first[0]).not.toHaveProperty('details');
      expect(written()).toEqual(first);
    });
  });

  it('announces nothing', async () => {
    await cropStartLog.follow(report(confirmed()));

    expect(
      entries.stored().flatMap((entry) => entry.pullDomainEvents())
    ).toEqual([]);
  });
});
