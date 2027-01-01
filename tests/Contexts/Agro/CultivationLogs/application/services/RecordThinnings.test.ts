import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { RecordThinnings } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/RecordThinnings.js';
import type {
  ThinnedCrop,
  ThinningReport
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/ThinningLog.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';

const AT = new Date('2026-12-08T18:00:00.000Z');
const DAY = '2026-12-07';
const OTHER_DAY = '2026-12-06';

describe('RecordThinnings', () => {
  let garden: SharedGarden;
  let entries: CultivationLogEntryRepositoryMock;
  let thinningLog: RecordThinnings;
  let bed: Bed;

  beforeEach(() => {
    garden = new SharedGarden();
    entries = new CultivationLogEntryRepositoryMock();
    bed = garden.addBed(garden.shared);
    thinningLog = new RecordThinnings({
      cultivationLogEntryRepository: entries,
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository
    });
  });

  const thinned = (day = DAY, targetBed: Bed = bed): ThinnedCrop => ({
    id: randomPlantInstanceId(),
    plantId: randomPlantId(),
    endedAt: CalendarDate.parse(day, 'endedAt'),
    bedId: targetBed.id
  });

  const report = (
    crops: readonly ThinnedCrop[],
    targetBed: Bed = bed
  ): ThinningReport => ({
    ownerId: garden.owner.id,
    actor: garden.editor.username,
    at: AT,
    bedId: targetBed.id,
    crops
  });

  const written = () => entries.stored().map((entry) => entry.toPrimitives());

  it('writes in the log of the owner what the acting person thinned', async () => {
    const crop = thinned();

    await thinningLog.record(report([crop]));

    const [entry] = written();
    expect(written()).toStrictEqual([
      {
        id: entry?.id,
        userId: garden.owner.id,
        scope: 'crops',
        type: 'thinning',
        bedId: bed.id,
        bedName: bed.name.value,
        locationId: garden.shared.id,
        locationName: garden.shared.name,
        plantInstanceIds: [crop.id],
        cropsSnapshot: [{ plantInstanceId: crop.id, plantId: crop.plantId }],
        date: DAY,
        recordedAt: AT,
        recordedBy: garden.editor.username
      }
    ]);
  });

  it('preserves the order of crops from the request', async () => {
    const first = thinned();
    const second = thinned();
    const third = thinned();

    await thinningLog.record(report([first, second, third]));

    const [entry] = written();
    expect(entry?.plantInstanceIds).toEqual([first.id, second.id, third.id]);
    expect(entry?.cropsSnapshot).toEqual([
      { plantInstanceId: first.id, plantId: first.plantId },
      { plantInstanceId: second.id, plantId: second.plantId },
      { plantInstanceId: third.id, plantId: third.plantId }
    ]);
  });

  it('creates separate entries for each day in the same bed', async () => {
    const firstDayCrop = thinned(DAY);
    const secondDayCrop = thinned(OTHER_DAY);

    await thinningLog.record(report([firstDayCrop, secondDayCrop]));

    expect(
      written().map(({ date, plantInstanceIds }) => ({
        date,
        plantInstanceIds
      }))
    ).toEqual([
      { date: DAY, plantInstanceIds: [firstDayCrop.id] },
      { date: OTHER_DAY, plantInstanceIds: [secondDayCrop.id] }
    ]);
  });

  it('creates separate entries for each bed', async () => {
    const otherBed = garden.addBed(garden.shared);
    const cropInFirstBed = thinned(DAY, bed);
    const cropInOtherBed = thinned(DAY, otherBed);

    await thinningLog.record(report([cropInFirstBed, cropInOtherBed]));

    expect(
      written().map(({ bedId, plantInstanceIds }) => ({
        bedId,
        plantInstanceIds
      }))
    ).toEqual([
      { bedId: bed.id, plantInstanceIds: [cropInFirstBed.id] },
      { bedId: otherBed.id, plantInstanceIds: [cropInOtherBed.id] }
    ]);
  });

  it('leaves the log untouched when the report carries no crops', async () => {
    await thinningLog.record(report([]));

    expect(written()).toEqual([]);
  });

  it('publishes no domain events', async () => {
    const crop = thinned();

    await thinningLog.record(report([crop]));

    const [entry] = entries.stored();
    expect(entry?.pullDomainEvents()).toEqual([]);
  });
});
