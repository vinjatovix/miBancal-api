import { UpdateLocationLayout } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/UpdateLocationLayout.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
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

describe('UpdateLocationLayout', () => {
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

  it.each([
    [
      'positive coordinates',
      { x: 100, y: 100 },
      { x: 400, y: 100 },
      { x: 100, y: 100 },
      { x: 400, y: 100 }
    ],
    [
      'negative coordinates across multiple quadrants',
      { x: -261.58, y: 90.5 },
      { x: -150.0, y: -300.0 },
      { x: -261.58, y: 90.5 },
      { x: -150, y: -300 }
    ]
  ])(
    'updates positions and rotations for multiple beds with %s and increments location version',
    async (_desc, posA, posB, expectedPosA, expectedPosB) => {
      const location = LocationFactory.domainBase({
        userId: createUserId(USER.id),
        northAngle: 45
      });
      locationRepository.addToStorage(location);

      const bedA = BedFactory.create({
        userId: createUserId(USER.id),
        locationId: location.id,
        width: PositiveNumber.create(100),
        height: PositiveNumber.create(200)
      });
      const bedB = BedFactory.create({
        userId: createUserId(USER.id),
        locationId: location.id,
        width: PositiveNumber.create(100),
        height: PositiveNumber.create(200)
      });
      bedRepository.addToStorage(bedA);
      bedRepository.addToStorage(bedB);

      const { layout: updated } = await useCase.execute(
        {
          locationId: location.id,
          userId: USER.id,
          greenhouses: [],
          beds: [
            { id: bedA.id, position: posA, rotation: 0 },
            { id: bedB.id, position: posB, rotation: 90 }
          ]
        },
        USER,
        [CURRENT_VERSION]
      );

      expect(updated.location.version).toBe(CURRENT_VERSION + 1);
      expect(bedRepository.getStored(bedA.id)?.position).toEqual(expectedPosA);
      expect(bedRepository.getStored(bedA.id)?.rotation).toBe(0);
      expect(bedRepository.getStored(bedA.id)?.netOrientation).toBe(45);
      expect(bedRepository.getStored(bedB.id)?.position).toEqual(expectedPosB);
      expect(bedRepository.getStored(bedB.id)?.rotation).toBe(90);
      expect(bedRepository.getStored(bedB.id)?.netOrientation).toBe(135);
    }
  );

  it('preserves coordinates and rotation for beds omitted from the layout update', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const omittedBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100),
      position: { x: 50, y: 50 },
      rotation: 0
    });
    const targetBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(omittedBed);
    bedRepository.addToStorage(targetBed);

    await useCase.execute(
      {
        locationId: location.id,
        userId: USER.id,
        greenhouses: [],
        beds: [{ id: targetBed.id, position: { x: 300, y: 300 }, rotation: 0 }]
      },
      USER,
      [CURRENT_VERSION]
    );

    expect(bedRepository.getStored(omittedBed.id)?.position).toEqual({
      x: 50,
      y: 50
    });
    expect(bedRepository.getStored(omittedBed.id)?.rotation).toBe(0);
    expect(bedRepository.getStored(targetBed.id)?.position).toEqual({
      x: 300,
      y: 300
    });
    expect(bedRepository.getStored(targetBed.id)?.rotation).toBe(0);
    expect(bedRepository.getStored(targetBed.id)?.netOrientation).toBe(0);
  });

  it('unplaces a placed bed when position is explicitly provided as null', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const placedBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      position: { x: 100, y: 100 },
      rotation: 90
    });
    bedRepository.addToStorage(placedBed);

    const { layout: updated } = await useCase.execute(
      {
        locationId: location.id,
        userId: USER.id,
        greenhouses: [],
        beds: [{ id: placedBed.id, position: null }]
      },
      USER,
      [CURRENT_VERSION]
    );

    expect(updated.location.version).toBe(CURRENT_VERSION + 1);
    expect(bedRepository.getStored(placedBed.id)?.position).toBeUndefined();
    expect(bedRepository.getStored(placedBed.id)?.rotation).toBeUndefined();
    expect(
      bedRepository.getStored(placedBed.id)?.netOrientation
    ).toBeUndefined();
  });

  it('throws not found exception when location does not exist', async () => {
    const execution = useCase.execute(
      {
        locationId: random.uuid(),
        userId: USER.id,
        greenhouses: [],
        beds: [{ id: random.uuid(), position: { x: 10, y: 10 }, rotation: 0 }]
      },
      USER,
      [CURRENT_VERSION]
    );

    await expect(execution).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  it('throws stale version exception when expected location version does not match', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id),
      version: 5
    });
    locationRepository.addToStorage(location);

    const execution = useCase.execute(
      {
        locationId: location.id,
        userId: USER.id,
        greenhouses: [],
        beds: []
      },
      USER,
      [2]
    );

    await expect(execution).rejects.toBeInstanceOf(DomainStaleVersionException);
  });

  it('throws not found exception when a specified bed does not belong to the target location', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const externalBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: random.uuid()
    });
    bedRepository.addToStorage(externalBed);
    const execution = useCase.execute(
      {
        locationId: location.id,
        userId: USER.id,
        greenhouses: [],
        beds: [{ id: externalBed.id, position: { x: 10, y: 10 }, rotation: 0 }]
      },
      USER,
      [CURRENT_VERSION]
    );
    await expect(execution).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  it('throws conflict exception when two beds in the batch overlap', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const bedA = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    const bedB = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(bedA);
    bedRepository.addToStorage(bedB);

    const execution = useCase.execute(
      {
        locationId: location.id,
        userId: USER.id,
        greenhouses: [],
        beds: [
          { id: bedA.id, position: { x: 100, y: 100 }, rotation: 0 },
          { id: bedB.id, position: { x: 120, y: 120 }, rotation: 0 }
        ]
      },
      USER,
      [CURRENT_VERSION]
    );

    await expect(execution).rejects.toBeInstanceOf(DomainConflictException);
  });

  it('throws conflict exception when a batch bed overlaps an existing omitted placed bed', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const existingPlacedBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100),
      position: { x: 100, y: 100 },
      rotation: 0
    });
    const batchBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(existingPlacedBed);
    bedRepository.addToStorage(batchBed);

    const execution = useCase.execute(
      {
        locationId: location.id,
        userId: USER.id,
        greenhouses: [],
        beds: [{ id: batchBed.id, position: { x: 120, y: 120 }, rotation: 0 }]
      },
      USER,
      [CURRENT_VERSION]
    );

    await expect(execution).rejects.toBeInstanceOf(DomainConflictException);
  });

  it('places 50 beds well within the 150ms latency budget', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const layouts = [];

    for (let i = 0; i < 50; i += 1) {
      const bed = BedFactory.create({
        userId: createUserId(USER.id),
        locationId: location.id,
        width: PositiveNumber.create(100),
        height: PositiveNumber.create(100)
      });
      bedRepository.addToStorage(bed);

      const col = i % 10;
      const row = Math.floor(i / 10);
      layouts.push({
        id: bed.id,
        position: { x: col * 150, y: row * 150 },
        rotation: 0
      });
    }

    const start = performance.now();
    const { layout: updated } = await useCase.execute(
      {
        locationId: location.id,
        userId: USER.id,
        greenhouses: [],
        beds: layouts
      },
      USER,
      [CURRENT_VERSION]
    );
    const duration = performance.now() - start;

    expect(duration).toBeLessThan(150);
    expect(updated.location.version).toBe(CURRENT_VERSION + 1);
    for (let i = 0; i < 50; i += 1) {
      const layout = layouts[i];
      if (!layout) {
        throw new Error(`Missing layout at index ${i}`);
      }
      const col = i % 10;
      const row = Math.floor(i / 10);
      const bed = bedRepository.getStored(layout.id);
      expect(bed?.position).toEqual({ x: col * 150, y: row * 150 });
      expect(bed?.rotation).toBe(0);
    }
  });

  it('throws invalid argument exception when layout input contains duplicate bed ids', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const bed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(bed);

    const execution = useCase.execute(
      {
        locationId: location.id,
        userId: USER.id,
        greenhouses: [],
        beds: [
          { id: bed.id, position: { x: 10, y: 10 }, rotation: 0 },
          { id: bed.id, position: { x: 200, y: 200 }, rotation: 0 }
        ]
      },
      USER,
      [CURRENT_VERSION]
    );

    await expect(execution).rejects.toBeInstanceOf(InvalidArgumentException);
  });
});
