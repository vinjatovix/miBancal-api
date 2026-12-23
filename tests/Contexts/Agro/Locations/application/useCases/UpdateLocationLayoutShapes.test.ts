import { UpdateLocationLayout } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/UpdateLocationLayout.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { GreenhouseRepositoryMock } from '../../../Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { LocationRepositoryMock } from '../../__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

describe('UpdateLocationLayout with round beds', () => {
  const CURRENT_VERSION = 0;
  let locationRepository: LocationRepositoryMock;
  let bedRepository: BedRepositoryMock;
  let useCase: UpdateLocationLayout;

  const USER: UserSessionInfo = {
    username: 'layout-designer',
    id: random.uuid(),
    email: random.email(),
    roles: ['user']
  };

  const locationOf = (northAngle?: number): { id: string } => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id),
      ...(northAngle !== undefined && { northAngle })
    });
    locationRepository.addToStorage(location);
    return location;
  };

  const roundBed = (locationId: string, diameter: number) => {
    const bed = BedFactory.circle(diameter, {
      userId: createUserId(USER.id),
      locationId
    });
    bedRepository.addToStorage(bed);
    return bed;
  };

  const rectangularBed = (
    locationId: string,
    width: number,
    height: number
  ) => {
    const bed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId,
      width: PositiveNumber.create(width),
      height: PositiveNumber.create(height)
    });
    bedRepository.addToStorage(bed);
    return bed;
  };

  const place = (
    locationId: string,
    layouts: {
      id: string;
      position: { x: number; y: number };
      rotation?: number;
    }[]
  ) =>
    useCase.execute(
      { locationId, userId: USER.id, beds: layouts, greenhouses: [] },
      USER,
      [CURRENT_VERSION]
    );

  beforeEach(() => {
    locationRepository = new LocationRepositoryMock();
    bedRepository = new BedRepositoryMock();
    useCase = new UpdateLocationLayout({
      gardenAccess: gardenAccessOver({ locationRepository }),
      locationRepository,
      bedRepository,
      greenhouseRepository: new GreenhouseRepositoryMock(),
      plantInstanceRepository: new PlantInstanceRepositoryMock(),
      unitOfWork: new UnitOfWorkMock()
    });
  });

  it('accepts two round beds that only touch', async () => {
    const { id } = locationOf();
    const first = roundBed(id, 40);
    const second = roundBed(id, 40);

    await expect(
      place(id, [
        { id: first.id, position: { x: 0, y: 0 } },
        { id: second.id, position: { x: 40, y: 0 } }
      ])
    ).resolves.toBeDefined();
  });

  it('refuses two round beds whose circles overlap', async () => {
    const { id } = locationOf();
    const first = roundBed(id, 40);
    const second = roundBed(id, 40);

    await expect(
      place(id, [
        { id: first.id, position: { x: 0, y: 0 } },
        { id: second.id, position: { x: 30, y: 0 } }
      ])
    ).rejects.toBeInstanceOf(DomainConflictException);
  });

  it('accepts a round bed in the empty corner of a rotated rectangle bounding box', async () => {
    const { id } = locationOf();
    const rectangle = rectangularBed(id, 50, 50);
    const pot = roundBed(id, 10);

    await expect(
      place(id, [
        { id: rectangle.id, position: { x: 50, y: 0 }, rotation: 45 },
        { id: pot.id, position: { x: 17, y: 1 } }
      ])
    ).resolves.toBeDefined();
  });

  it('refuses a round bed that crosses the side of a rectangle', async () => {
    const { id } = locationOf();
    const rectangle = rectangularBed(id, 50, 50);
    const pot = roundBed(id, 20);

    await expect(
      place(id, [
        { id: rectangle.id, position: { x: 0, y: 0 } },
        { id: pot.id, position: { x: 40, y: 10 } }
      ])
    ).rejects.toBeInstanceOf(DomainConflictException);
  });

  it('refuses a round bed placed wholly inside a rectangle', async () => {
    const { id } = locationOf();
    const rectangle = rectangularBed(id, 100, 100);
    const pot = roundBed(id, 10);

    await expect(
      place(id, [
        { id: rectangle.id, position: { x: 0, y: 0 } },
        { id: pot.id, position: { x: 45, y: 45 } }
      ])
    ).rejects.toBeInstanceOf(DomainConflictException);
  });

  it('stores a round bed without rotation whatever rotation was sent', async () => {
    const { id } = locationOf(10);
    const pot = roundBed(id, 40);

    await place(id, [{ id: pot.id, position: { x: 5, y: 5 }, rotation: 30 }]);

    const stored = bedRepository.getStored(pot.id);
    expect(stored?.rotation).toBe(0);
    expect(stored?.netOrientation).toBe(10);
  });

  it('accepts two round beds whose bounding squares overlap but whose circles do not', async () => {
    const { id } = locationOf();
    const first = roundBed(id, 40);
    const second = roundBed(id, 40);

    await expect(
      place(id, [
        { id: first.id, position: { x: 0, y: 0 } },
        { id: second.id, position: { x: 30, y: 30 } }
      ])
    ).resolves.toBeDefined();
  });
});
