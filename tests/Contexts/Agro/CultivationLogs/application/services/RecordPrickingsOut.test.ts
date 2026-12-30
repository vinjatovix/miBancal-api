import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { RecordPrickingsOut } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/RecordPrickingsOut.js';
import { CultivationLogEntryRecorded } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/events/CultivationLogEntryRecorded.js';
import type {
  PrickedOutCrop,
  PrickingOutReport
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/PrickingOutLog.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';

const AT = new Date('2026-12-08T18:00:00.000Z');
const DAY = '2026-12-07';
const OTHER_DAY = '2026-12-06';

describe('RecordPrickingsOut', () => {
  let garden: SharedGarden;
  let entries: CultivationLogEntryRepositoryMock;
  let prickingOutLog: RecordPrickingsOut;
  let originBed: Bed;
  let destinationBed: Bed;
  let unitOfWork: UnitOfWorkMock;
  let publishedEvents: DomainEvent[];

  beforeEach(() => {
    garden = new SharedGarden();
    entries = new CultivationLogEntryRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    publishedEvents = [];
    originBed = garden.addBed(garden.shared);
    destinationBed = garden.addBed(garden.unshared);

    const eventBus = {
      publish: unitOfWork.trace(
        'publish',
        (events: DomainEvent[]): Promise<void> => {
          publishedEvents.push(...events);
          return Promise.resolve();
        }
      ),
      subscribe: jest.fn()
    };

    prickingOutLog = new RecordPrickingsOut({
      cultivationLogEntryRepository: entries,
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository,
      eventBus,
      unitOfWork
    });
  });

  const crop = (
    from: Bed = originBed,
    to: Bed = destinationBed,
    onDay?: string
  ): PrickedOutCrop => ({
    id: randomPlantInstanceId(),
    plantId: randomPlantId(),
    fromBedId: from.id,
    toBedId: to.id,
    ...(onDay !== undefined && { on: CalendarDate.parse(onDay, 'on') })
  });

  const report = (
    crops: readonly PrickedOutCrop[],
    day = DAY
  ): PrickingOutReport => ({
    ownerId: garden.owner.id,
    actor: garden.editor.username,
    at: AT,
    on: CalendarDate.parse(day, 'on'),
    crops
  });

  const written = () => entries.stored().map((entry) => entry.toPrimitives());

  it('writes in the log of the owner what the acting person pricked out', async () => {
    const moved = crop();

    await prickingOutLog.record(report([moved]));

    const [entry] = written();
    expect(written()).toStrictEqual([
      {
        id: entry?.id,
        userId: garden.owner.id,
        scope: 'crops',
        type: 'prickingOut',
        bedId: destinationBed.id,
        bedName: destinationBed.name.value,
        locationId: garden.unshared.id,
        locationName: garden.unshared.name,
        originBedName: originBed.name.value,
        originLocationId: garden.shared.id,
        originLocationName: garden.shared.name,
        details: {
          fromBedId: originBed.id,
          toBedId: destinationBed.id
        },
        plantInstanceIds: [moved.id],
        cropsSnapshot: [{ plantInstanceId: moved.id, plantId: moved.plantId }],
        date: DAY,
        recordedAt: AT,
        recordedBy: garden.editor.username
      }
    ]);
  });

  it('preserves the order of crops from the request', async () => {
    const first = crop();
    const second = crop();
    const third = crop();

    await prickingOutLog.record(report([first, second, third]));

    const [entry] = written();
    expect(entry?.plantInstanceIds).toEqual([first.id, second.id, third.id]);
    expect(entry?.cropsSnapshot).toEqual([
      { plantInstanceId: first.id, plantId: first.plantId },
      { plantInstanceId: second.id, plantId: second.plantId },
      { plantInstanceId: third.id, plantId: third.plantId }
    ]);
  });

  it('creates separate entries for each origin and destination bed', async () => {
    const otherOrigin = garden.addBed(garden.shared);
    const otherDestination = garden.addBed(garden.unshared);
    const firstMove = crop(originBed, destinationBed);
    const differentOrigin = crop(otherOrigin, destinationBed);
    const differentDestination = crop(originBed, otherDestination);

    await prickingOutLog.record(
      report([firstMove, differentOrigin, differentDestination])
    );

    expect(
      written().map(({ bedId, details, plantInstanceIds }) => ({
        bedId,
        details,
        plantInstanceIds
      }))
    ).toEqual([
      {
        bedId: destinationBed.id,
        details: { fromBedId: originBed.id, toBedId: destinationBed.id },
        plantInstanceIds: [firstMove.id]
      },
      {
        bedId: destinationBed.id,
        details: { fromBedId: otherOrigin.id, toBedId: destinationBed.id },
        plantInstanceIds: [differentOrigin.id]
      },
      {
        bedId: otherDestination.id,
        details: { fromBedId: originBed.id, toBedId: otherDestination.id },
        plantInstanceIds: [differentDestination.id]
      }
    ]);
  });

  it('creates separate entries for each day', async () => {
    const onFirstDay = crop(originBed, destinationBed, DAY);
    const onSecondDay = crop(originBed, destinationBed, OTHER_DAY);

    await prickingOutLog.record(report([onFirstDay, onSecondDay]));

    expect(
      written().map(({ date, plantInstanceIds }) => ({
        date,
        plantInstanceIds
      }))
    ).toEqual([
      { date: DAY, plantInstanceIds: [onFirstDay.id] },
      { date: OTHER_DAY, plantInstanceIds: [onSecondDay.id] }
    ]);
  });

  it('leaves the log untouched when the report carries no crops', async () => {
    await prickingOutLog.record(report([]));

    expect(written()).toEqual([]);
    expect(publishedEvents).toEqual([]);
    expect(unitOfWork.runCount).toBe(0);
  });

  it('publishes one cultivation-log-entry.recorded for each entry, inside the unit of work', async () => {
    const moved = crop();
    const originalCreateMany = entries.createMany.bind(entries);
    jest
      .spyOn(entries, 'createMany')
      .mockImplementation(unitOfWork.trace('createMany', originalCreateMany));

    await prickingOutLog.record(report([moved]));

    const [entry] = written();
    expect(unitOfWork.runCount).toBe(1);
    expect(
      unitOfWork.tracedCalls.map(({ name, insideUnit }) => [name, insideUnit])
    ).toEqual([
      ['createMany', true],
      ['publish', true]
    ]);
    expect(publishedEvents).toHaveLength(1);
    expect(publishedEvents[0]).toBeInstanceOf(CultivationLogEntryRecorded);
    expect(publishedEvents[0]?.aggregateId).toBe(entry?.id);
    expect(publishedEvents[0]?.payload).toEqual({
      cultivationLogEntryId: entry?.id,
      ownerId: garden.owner.id,
      bedId: destinationBed.id,
      type: 'prickingOut',
      date: DAY
    });
  });
});
