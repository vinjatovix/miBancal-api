import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { RecordHandover } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/RecordHandover.js';
import type { CultivationLogEntryPrimitives } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type {
  HandedCrop,
  Handover,
  HandoverItem
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/HandoverLog.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { LocationRepositoryMock } from '../../../Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { CultivationLogEntryRepositoryMock } from '../../__mocks__/CultivationLogEntryRepositoryMock.js';

const AT = new Date('2026-05-15T18:00:00.000Z');
const DAY = '2026-05-12';
const GIVER = 'ana';

describe('RecordHandover', () => {
  const giverId = randomUserId();
  const receiverId = randomUserId();
  let entries: CultivationLogEntryRepositoryMock;
  let locations: LocationRepositoryMock;
  let handoverLog: RecordHandover;
  let garden: Location;
  let shared: Location;

  beforeEach(() => {
    entries = new CultivationLogEntryRepositoryMock();
    locations = new LocationRepositoryMock();
    garden = LocationFactory.domainBase({ userId: giverId, name: 'Balcony' });
    shared = LocationFactory.domainBase({
      userId: receiverId,
      name: 'Orchard'
    });
    locations.addToStorage(garden);
    locations.addToStorage(shared);
    handoverLog = new RecordHandover({
      cultivationLogEntryRepository: entries,
      locationRepository: locations
    });
  });

  const handedCrop = (): HandedCrop => ({
    plantId: randomPlantId(),
    leftAs: randomPlantInstanceId(),
    arrivedAs: randomPlantInstanceId()
  });

  const potWith = (crops: HandedCrop[]): HandoverItem => ({
    scope: 'bed',
    from: { id: randomBedId(), name: 'Large pot', locationId: garden.id },
    to: { id: randomBedId(), name: 'Large pot', locationId: shared.id },
    crops
  });

  const looseCrop = (): Extract<HandoverItem, { scope: 'instance' }> => ({
    scope: 'instance',
    from: { id: randomBedId(), name: 'Tray', locationId: garden.id },
    to: { id: randomBedId(), name: 'North', locationId: shared.id },
    crop: handedCrop()
  });

  const record = (...items: HandoverItem[]): Promise<void> => {
    const handover: Handover = {
      giverId,
      giverName: GIVER,
      receiverId,
      on: CalendarDate.parse(DAY, 'handedOverAt'),
      at: AT,
      items
    };

    return handoverLog.record(handover);
  };

  const logOf = async (
    ownerId: string
  ): Promise<Omit<CultivationLogEntryPrimitives, 'id'>[]> =>
    (await entries.findAllOwnedBy(ownerId)).map((entry) => {
      const { id: _id, ...fields } = entry.toPrimitives();

      return fields;
    });

  const common = {
    type: 'handover',
    date: DAY,
    recordedAt: AT,
    recordedBy: GIVER
  };

  it.each([
    ['with crops', 2],
    ['without crops', 0]
  ])('writes a container %s in the log of each person', async (_case, size) => {
    const crops = Array.from({ length: size }, handedCrop);
    const pot = potWith(crops);

    await record(pot);

    expect(await logOf(giverId)).toStrictEqual([
      {
        ...common,
        userId: giverId,
        scope: 'bed',
        bedId: pot.from.id,
        bedName: 'Large pot',
        locationId: garden.id,
        locationName: 'Balcony',
        details: { direction: 'departure' },
        cropsSnapshot: crops.map(({ leftAs, plantId }) => ({
          plantInstanceId: leftAs,
          plantId
        }))
      }
    ]);
    expect(await logOf(receiverId)).toStrictEqual([
      {
        ...common,
        userId: receiverId,
        scope: 'bed',
        bedId: pot.to.id,
        bedName: 'Large pot',
        locationId: shared.id,
        locationName: 'Orchard',
        details: { direction: 'arrival' },
        cropsSnapshot: crops.map(({ arrivedAs, plantId }) => ({
          plantInstanceId: arrivedAs,
          plantId
        }))
      }
    ]);
  });

  it('writes one entry per loose crop in each log', async () => {
    const [first, second] = [looseCrop(), looseCrop()];
    const createMany = jest.spyOn(entries, 'createMany');

    await record(first, second);

    expect(await logOf(giverId)).toStrictEqual(
      [first, second].map(({ from, crop }) => ({
        ...common,
        userId: giverId,
        scope: 'instance',
        bedId: from.id,
        bedName: 'Tray',
        locationId: garden.id,
        locationName: 'Balcony',
        plantInstanceId: crop.leftAs,
        details: { direction: 'departure' },
        cropsSnapshot: [{ plantInstanceId: crop.leftAs, plantId: crop.plantId }]
      }))
    );
    expect(await logOf(receiverId)).toStrictEqual(
      [first, second].map(({ to, crop }) => ({
        ...common,
        userId: receiverId,
        scope: 'instance',
        bedId: to.id,
        bedName: 'North',
        locationId: shared.id,
        locationName: 'Orchard',
        plantInstanceId: crop.arrivedAs,
        details: { direction: 'arrival' },
        cropsSnapshot: [
          { plantInstanceId: crop.arrivedAs, plantId: crop.plantId }
        ]
      }))
    );
    expect(createMany).toHaveBeenCalledTimes(1);
  });

  it('names the location of each bed when the crops left two of them', async () => {
    const balcony = looseCrop();
    const yard = LocationFactory.domainBase({ userId: giverId, name: 'Yard' });
    locations.addToStorage(yard);
    const other = looseCrop();

    await record(balcony, {
      ...other,
      from: { ...other.from, locationId: yard.id }
    });

    expect(
      (await logOf(giverId)).map(({ locationId, locationName }) => [
        locationId,
        locationName
      ])
    ).toEqual([
      [garden.id, 'Balcony'],
      [yard.id, 'Yard']
    ]);
  });

  it('names no location for a bed that was in none', async () => {
    const pot = potWith([]);

    await record({ ...pot, from: { ...pot.from, locationId: null } });

    const [departure] = await logOf(giverId);
    expect(departure).toMatchObject({ bedName: 'Large pot' });
    expect(departure).not.toHaveProperty('locationId');
    expect(departure).not.toHaveProperty('locationName');
  });

  it('tells neither person where the other side is', async () => {
    const pot = potWith([handedCrop()]);
    const loose = looseCrop();

    await record(pot, loose);

    const departures = JSON.stringify(await logOf(giverId));
    const arrivals = JSON.stringify(await logOf(receiverId));
    for (const { to } of [pot, loose]) {
      expect(departures).not.toContain(to.id);
    }
    for (const { from } of [pot, loose]) {
      expect(arrivals).not.toContain(from.id);
    }
    for (const secret of [receiverId, shared.id, 'Orchard', 'North']) {
      expect(departures).not.toContain(secret);
    }
    for (const secret of [giverId, garden.id, 'Balcony', 'Tray']) {
      expect(arrivals).not.toContain(secret);
    }
  });

  it('announces nothing', async () => {
    await record(potWith([handedCrop()]));

    const stored = [
      ...(await entries.findAllOwnedBy(giverId)),
      ...(await entries.findAllOwnedBy(receiverId))
    ];
    expect(stored).toHaveLength(2);
    expect(stored.flatMap((entry) => entry.pullDomainEvents())).toEqual([]);
  });
});
