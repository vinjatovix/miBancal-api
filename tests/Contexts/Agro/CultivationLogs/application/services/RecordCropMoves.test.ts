import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { RecordCropMoves } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/RecordCropMoves.js';
import { CultivationLogEntryRecorded } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/events/CultivationLogEntryRecorded.js';
import type {
  CropMoveReport,
  LoggedCropMove
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/CropMoveLog.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';

const AT = new Date('2026-12-08T18:00:00.000Z');
const DAY = '2026-12-07';
const LETTUCE = randomPlantId();
const TOMATO = randomPlantId();

describe('RecordCropMoves', () => {
  let garden: SharedGarden;
  let entries: CultivationLogEntryRepositoryMock;
  let cropMoveLog: RecordCropMoves;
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

    cropMoveLog = new RecordCropMoves({
      cultivationLogEntryRepository: entries,
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository,
      eventBus,
      unitOfWork
    });
  });

  const prickedOut = (
    overrides: Partial<LoggedCropMove> = {}
  ): LoggedCropMove => ({
    id: randomPlantInstanceId(),
    plantId: LETTUCE,
    fromBedId: originBed.id,
    toBedId: destinationBed.id,
    toSeedbed: true,
    ...overrides
  });

  const transplanted = (
    overrides: Partial<LoggedCropMove> = {}
  ): LoggedCropMove => prickedOut({ toSeedbed: false, ...overrides });

  const several = (
    count: number,
    build: (overrides?: Partial<LoggedCropMove>) => LoggedCropMove,
    overrides: Partial<LoggedCropMove> = {}
  ): LoggedCropMove[] => Array.from({ length: count }, () => build(overrides));

  const idsOf = (crops: readonly LoggedCropMove[]): string[] =>
    crops.map(({ id }) => id);

  const writtenGroups = () =>
    written().map(
      ({ type, scope, details, plantInstanceId, plantInstanceIds }) => ({
        type,
        scope,
        details,
        crops: plantInstanceIds ?? [plantInstanceId]
      })
    );

  const report = (
    crops: readonly LoggedCropMove[],
    day = DAY
  ): CropMoveReport => ({
    ownerId: garden.owner.id,
    actor: garden.editor.username,
    at: AT,
    on: CalendarDate.parse(day, 'on'),
    crops
  });

  const written = () => entries.stored().map((entry) => entry.toPrimitives());

  it('writes in the log of the owner what the acting person pricked out', async () => {
    const moved = prickedOut();

    await cropMoveLog.record(report([moved]));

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
    const first = prickedOut();
    const second = prickedOut();
    const third = prickedOut();

    await cropMoveLog.record(report([first, second, third]));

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
    const firstMove = prickedOut();
    const differentOrigin = prickedOut({ fromBedId: otherOrigin.id });
    const differentDestination = prickedOut({ toBedId: otherDestination.id });

    await cropMoveLog.record(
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

  it('writes one transplant for the crops of one species that move together to a garden bed', async () => {
    const moved = several(20, transplanted);

    await cropMoveLog.record(report(moved));

    const [entry] = written();
    expect(written()).toStrictEqual([
      {
        id: entry?.id,
        userId: garden.owner.id,
        scope: 'crops',
        type: 'transplant',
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
        plantInstanceIds: idsOf(moved),
        cropsSnapshot: moved.map(({ id, plantId }) => ({
          plantInstanceId: id,
          plantId
        })),
        date: DAY,
        recordedAt: AT,
        recordedBy: garden.editor.username
      }
    ]);
  });

  it('writes the transplant of a single crop in the form that names it', async () => {
    const moved = transplanted();

    await cropMoveLog.record(report([moved]));

    const [entry] = written();
    expect(written()).toStrictEqual([
      {
        id: entry?.id,
        userId: garden.owner.id,
        scope: 'instance',
        type: 'transplant',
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
        plantInstanceId: moved.id,
        cropsSnapshot: [{ plantInstanceId: moved.id, plantId: moved.plantId }],
        date: DAY,
        recordedAt: AT,
        recordedBy: garden.editor.username
      }
    ]);
  });

  it.each([
    ['transplant', 6, 'crops'],
    ['transplant', 1, 'instance'],
    ['prickingOut', 6, 'crops'],
    ['prickingOut', 1, 'crops']
  ] as const)(
    'separates by species a %s of 12 lettuces and %i tomatoes',
    async (type, count, scope) => {
      const build = type === 'transplant' ? transplanted : prickedOut;
      const lettuces = several(12, build);
      const tomatoes = several(count, build, { plantId: TOMATO });

      await cropMoveLog.record(report([...tomatoes, ...lettuces].reverse()));

      const details = { fromBedId: originBed.id, toBedId: destinationBed.id };
      expect(writtenGroups()).toEqual([
        { type, scope: 'crops', details, crops: idsOf(lettuces).reverse() },
        { type, scope, details, crops: idsOf(tomatoes).reverse() }
      ]);
      expect(publishedEvents.map(({ aggregateId }) => aggregateId)).toEqual(
        written().map(({ id }) => id)
      );
    }
  );

  it('writes one transplant for each pair of beds', async () => {
    const otherOrigin = garden.addBed(garden.shared);
    const otherDestination = garden.addBed(garden.unshared);
    const first = several(2, transplanted);
    const fromAnother = several(2, transplanted, { fromBedId: otherOrigin.id });
    const toAnother = several(2, transplanted, {
      toBedId: otherDestination.id
    });

    await cropMoveLog.record(report([...first, ...fromAnother, ...toAnother]));

    expect(writtenGroups()).toEqual([
      {
        type: 'transplant',
        scope: 'crops',
        details: { fromBedId: originBed.id, toBedId: destinationBed.id },
        crops: idsOf(first)
      },
      {
        type: 'transplant',
        scope: 'crops',
        details: { fromBedId: otherOrigin.id, toBedId: destinationBed.id },
        crops: idsOf(fromAnother)
      },
      {
        type: 'transplant',
        scope: 'crops',
        details: { fromBedId: originBed.id, toBedId: otherDestination.id },
        crops: idsOf(toAnother)
      }
    ]);
  });

  it('writes a pricking out and a transplant when a part goes to a seedbed', async () => {
    const seedbed = garden.addBed(garden.shared);
    const toSeedbed = several(2, prickedOut, { toBedId: seedbed.id });
    const toGarden = several(2, transplanted);

    await cropMoveLog.record(report([...toSeedbed, ...toGarden]));

    expect(writtenGroups().map(({ type, crops }) => ({ type, crops }))).toEqual(
      [
        { type: 'prickingOut', crops: idsOf(toSeedbed) },
        { type: 'transplant', crops: idsOf(toGarden) }
      ]
    );
  });

  it('leaves the log untouched when the report carries no crops', async () => {
    await cropMoveLog.record(report([]));

    expect(written()).toEqual([]);
    expect(publishedEvents).toEqual([]);
    expect(unitOfWork.runCount).toBe(0);
  });

  it('stores and announces all the entries of a move at once', async () => {
    const createMany = jest.spyOn(entries, 'createMany');

    await cropMoveLog.record(
      report([transplanted(), transplanted({ plantId: TOMATO })])
    );

    expect(createMany).toHaveBeenCalledTimes(1);
    expect(written()).toHaveLength(2);
    expect(unitOfWork.tracedCalls.map(({ name }) => name)).toEqual(['publish']);
    expect(publishedEvents).toHaveLength(2);
  });

  it('publishes one cultivation-log-entry.recorded for each entry, inside the unit of work', async () => {
    const moved = prickedOut();
    const originalCreateMany = entries.createMany.bind(entries);
    jest
      .spyOn(entries, 'createMany')
      .mockImplementation(unitOfWork.trace('createMany', originalCreateMany));

    await cropMoveLog.record(report([moved]));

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
