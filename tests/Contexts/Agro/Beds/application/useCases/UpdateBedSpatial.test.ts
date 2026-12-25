import { UpdateBed } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/UpdateBed.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { GreenhouseRepositoryMock } from '../../../Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { LocationRepositoryMock } from '../../../Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { BedRepositoryMock } from '../../__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../domain/mothers/BedFactory.js';

describe('UpdateBed Spatial Placement', () => {
  const CURRENT_VERSION = 0;
  let repository: BedRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let locationRepository: LocationRepositoryMock;
  let useCase: UpdateBed;

  const USER: UserSessionInfo = {
    username: 'spatial-gardener',
    id: random.uuid(),
    email: random.email(),
    roles: ['user']
  };

  const conflictOf = async (
    execution: Promise<unknown>
  ): Promise<DomainConflictException> => {
    const error = await execution.then(
      () => undefined,
      (rejection: unknown) => rejection
    );
    expect(error).toBeInstanceOf(DomainConflictException);
    return error as DomainConflictException;
  };

  beforeEach(() => {
    repository = new BedRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    locationRepository = new LocationRepositoryMock();
    useCase = new UpdateBed({
      gardenAccess: gardenAccessOver({
        bedRepository: repository,
        locationRepository
      }),
      bedRepository: repository,
      plantInstanceRepository,
      locationRepository,
      cropSpatialService: new CropSpatialService(),
      greenhouseRepository: new GreenhouseRepositoryMock(),
      unitOfWork: new UnitOfWorkMock()
    });
  });

  it.each([
    [{ x: 300, y: 150 }, 'positive'],
    [{ x: -261.58, y: -90.5 }, 'negative']
  ])(
    'places a bed at %s coordinates and calculates net orientation',
    async (position) => {
      const location = LocationFactory.domainBase({
        userId: createUserId(USER.id),
        northAngle: 45
      });
      locationRepository.addToStorage(location);

      const bed = BedFactory.create({
        userId: createUserId(USER.id),
        locationId: location.id,
        width: PositiveNumber.create(100),
        height: PositiveNumber.create(200)
      });
      repository.addToStorage(bed);

      const { bed: updated } = await useCase.execute(
        {
          id: bed.id,
          position,
          rotation: 90
        },
        USER,
        [CURRENT_VERSION]
      );

      expect(updated.position).toEqual(position);
      expect(updated.rotation).toBe(90);
      expect(updated.netOrientation).toBe(135);
    }
  );

  it('increments parent location version when bed is placed', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const bed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(200)
    });
    repository.addToStorage(bed);

    await useCase.execute(
      {
        id: bed.id,
        position: { x: 100, y: 100 },
        rotation: 0
      },
      USER,
      [CURRENT_VERSION]
    );

    const savedLocation = await locationRepository.findOwnedActiveById(
      location.id,
      USER.id
    );
    expect(savedLocation?.version).toBe(location.version + 1);
  });

  it('unplaces a placed bed when position is explicitly set to null', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const bed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      position: { x: 100, y: 100 },
      rotation: 0
    });
    repository.addToStorage(bed);

    const { bed: updated } = await useCase.execute(
      {
        id: bed.id,
        position: null
      },
      USER,
      [CURRENT_VERSION]
    );

    expect(updated.position).toBeUndefined();
    expect(updated.rotation).toBeUndefined();
    expect(updated.netOrientation).toBeUndefined();

    const savedLocation = await locationRepository.findOwnedActiveById(
      location.id,
      USER.id
    );
    expect(savedLocation?.version).toBe(location.version + 1);
  });

  it('throws an invalid argument exception when setting rotation on an unplaced bed without providing position', async () => {
    const bed = BedFactory.create({
      userId: createUserId(USER.id),
      position: undefined,
      rotation: undefined
    });
    repository.addToStorage(bed);

    const execution = useCase.execute(
      {
        id: bed.id,
        rotation: 90
      },
      USER,
      [CURRENT_VERSION]
    );

    await expect(execution).rejects.toBeInstanceOf(InvalidArgumentException);
  });

  it('throws a domain conflict exception when bed collides with an existing placed bed in the same location', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const existingBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(200),
      height: PositiveNumber.create(100),
      position: { x: 100, y: 100 },
      rotation: 0
    });
    repository.addToStorage(existingBed);

    const newBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(200),
      height: PositiveNumber.create(100)
    });
    repository.addToStorage(newBed);

    const execution = useCase.execute(
      {
        id: newBed.id,
        position: { x: 150, y: 120 },
        rotation: 0
      },
      USER,
      [CURRENT_VERSION]
    );

    const conflict = await conflictOf(execution);
    expect(conflict.errors).toEqual({
      conflictType: 'bedOverlap',
      bedId: existingBed.id
    });
  });

  it('throws a domain conflict exception with bedOverlap when rotating a placed bed into a collision', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const existingBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100),
      position: { x: -20, y: 100 },
      rotation: 0
    });
    repository.addToStorage(existingBed);

    const targetBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(200),
      height: PositiveNumber.create(50),
      position: { x: 0, y: 0 },
      rotation: 0
    });
    repository.addToStorage(targetBed);

    const execution = useCase.execute(
      {
        id: targetBed.id,
        rotation: 90
      },
      USER,
      [CURRENT_VERSION]
    );

    const conflict = await conflictOf(execution);
    expect(conflict.errors).toEqual({
      conflictType: 'bedOverlap',
      bedId: existingBed.id
    });
  });

  it('throws a domain conflict exception with bedOverlap when resizing a placed bed into a collision', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const existingBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100),
      position: { x: 150, y: 0 },
      rotation: 0
    });
    repository.addToStorage(existingBed);

    const targetBed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100),
      position: { x: 0, y: 0 },
      rotation: 0
    });
    repository.addToStorage(targetBed);

    const execution = useCase.execute(
      {
        id: targetBed.id,
        width: 200
      },
      USER,
      [CURRENT_VERSION]
    );

    const conflict = await conflictOf(execution);
    expect(conflict.errors).toEqual({
      conflictType: 'bedOverlap',
      bedId: existingBed.id
    });
  });

  it('does not detect collision with itself when re-positioning an already placed bed', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const bed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100),
      position: { x: 100, y: 100 },
      rotation: 0
    });
    repository.addToStorage(bed);

    const { bed: updated } = await useCase.execute(
      {
        id: bed.id,
        position: { x: 120, y: 120 },
        rotation: 0
      },
      USER,
      [CURRENT_VERSION]
    );

    expect(updated.position).toEqual({ x: 120, y: 120 });
  });

  it('throws not found exception when bed location does not exist', async () => {
    const nonExistentLocationId = random.uuid();
    const bed = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: nonExistentLocationId,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    repository.addToStorage(bed);

    const execution = useCase.execute(
      {
        id: bed.id,
        position: { x: 100, y: 100 },
        rotation: 0
      },
      USER,
      [CURRENT_VERSION]
    );

    await expect(execution).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  it('accepts rotating a placed round bed beside a bed that its turned bounding square would reach', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER.id)
    });
    locationRepository.addToStorage(location);

    const circleBed = BedFactory.circle(100, {
      userId: createUserId(USER.id),
      locationId: location.id,
      position: { x: 0, y: 0 },
      rotation: 0
    });
    repository.addToStorage(circleBed);

    const neighbour = BedFactory.create({
      userId: createUserId(USER.id),
      locationId: location.id,
      width: PositiveNumber.create(50),
      height: PositiveNumber.create(50),
      position: { x: -55, y: 60 },
      rotation: 0
    });
    repository.addToStorage(neighbour);

    const { bed: updated } = await useCase.execute(
      {
        id: circleBed.id,
        rotation: 45
      },
      USER,
      [CURRENT_VERSION]
    );

    expect(updated.rotation).toBe(0);
  });
});
