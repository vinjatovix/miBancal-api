import { UpdateBed } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/UpdateBed.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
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
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { BedRepositoryMock } from '../../__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../domain/mothers/BedFactory.js';

describe('UpdateBed changing the shape or the size', () => {
  let repository: BedRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let locationRepository: LocationRepositoryMock;
  let useCase: UpdateBed;

  const USER: UserSessionInfo = {
    username: 'reshaper',
    id: random.uuid(),
    email: random.email(),
    roles: ['user']
  };

  const ownedBed = (size: number, overrides = {}): Bed => {
    const bed = BedFactory.create({
      userId: createUserId(USER.id),
      width: PositiveNumber.create(size),
      height: PositiveNumber.create(size),
      ...overrides
    });
    repository.addToStorage(bed);
    return bed;
  };

  const cropAt = (bed: Bed, x: number, y: number, overrides = {}): void => {
    plantInstanceRepository.addToStorage(
      PlantInstanceMother.atPosition(x, y, {
        userId: createUserId(USER.id),
        bedId: bed.id,
        ...overrides
      })
    );
  };

  const update = (
    bed: Bed,
    changes: Record<string, unknown>
  ): ReturnType<UpdateBed['execute']> =>
    useCase.execute({ id: bed.id, ...changes }, USER, [bed.version]);

  const conflictOf = async (promise: Promise<unknown>) => {
    const error = await promise.then(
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

  describe('crops that stay inside', () => {
    it('turns a bed without crops into a circle', async () => {
      const bed = ownedBed(60);

      const { bed: updated } = await update(bed, { shape: { kind: 'circle' } });

      expect(updated.shape).toEqual({ kind: 'circle' });
      expect(updated.version).toBe(bed.version + 1);
    });

    it('turns a bed into a circle when its crops are inside the circle', async () => {
      const bed = ownedBed(60);
      cropAt(bed, 30, 30);
      cropAt(bed, 55, 30);

      const { bed: updated } = await update(bed, { shape: { kind: 'circle' } });

      expect(updated.shape).toEqual({ kind: 'circle' });
    });

    it('ignores crops that no longer stand in the bed', async () => {
      const bed = ownedBed(60);
      cropAt(bed, 2, 2, {
        instanceStatus: 'removed',
        removedAt: new Date('2026-09-16T08:00:00.000Z')
      });

      const { bed: updated } = await update(bed, { shape: { kind: 'circle' } });

      expect(updated.shape).toEqual({ kind: 'circle' });
    });

    it('does not look at the crops when the outline does not change', async () => {
      const bed = ownedBed(60);
      const lookup = jest.spyOn(plantInstanceRepository, 'findActiveByBedId');

      await update(bed, { name: 'Renamed', depth: 35 });

      expect(lookup).not.toHaveBeenCalled();
    });

    it('does not look at the crops when the shape and size sent are the current ones', async () => {
      const bed = ownedBed(60);
      const lookup = jest.spyOn(plantInstanceRepository, 'findActiveByBedId');

      await update(bed, { shape: { kind: 'rectangle' }, width: 60 });

      expect(lookup).not.toHaveBeenCalled();
    });
  });

  describe('crops that would fall outside', () => {
    it('refuses turning a bed into a circle when a crop is in its corner and leaves it as it was', async () => {
      const bed = ownedBed(60);
      cropAt(bed, 2, 2);

      const conflict = await conflictOf(
        update(bed, { shape: { kind: 'circle' } })
      );

      expect(conflict.errors).toMatchObject({
        conflictType: 'bounds',
        coordinates: '(2, 2)',
        bedBounds: '60x60'
      });
      expect(repository.getStored(bed.id)?.shape).toEqual({
        kind: 'rectangle'
      });
      expect(repository.getStored(bed.id)?.version).toBe(bed.version);
    });

    it('refuses shrinking a bed when a crop would be left outside', async () => {
      const bed = ownedBed(100);
      cropAt(bed, 90, 50);

      const conflict = await conflictOf(update(bed, { width: 60 }));

      expect(conflict.errors).toMatchObject({ conflictType: 'bounds' });
      expect(repository.getStored(bed.id)?.width.value).toBe(100);
    });

    it('still counts a crop marked dead that has not been removed', async () => {
      const bed = ownedBed(60);
      cropAt(bed, 2, 2, { growthStatus: 'dead' });

      await conflictOf(update(bed, { shape: { kind: 'circle' } }));
    });

    it('reports one of the crops that fall outside when several do', async () => {
      const bed = ownedBed(100);
      const crop1 = PlantInstanceMother.atPosition(90, 50, {
        userId: createUserId(USER.id),
        bedId: bed.id
      });
      const crop2 = PlantInstanceMother.atPosition(80, 50, {
        userId: createUserId(USER.id),
        bedId: bed.id
      });
      plantInstanceRepository.addToStorage(crop1);
      plantInstanceRepository.addToStorage(crop2);

      const conflict = await conflictOf(update(bed, { width: 60 }));

      expect(conflict.errors?.conflictType).toBe('bounds');
      expect([crop1.id, crop2.id]).toContain(conflict.errors?.cropId);
    });

    it('does not count crops without a position when resizing', async () => {
      const bed = ownedBed(100);
      const unplacedCrop = PlantInstanceMother.create({
        userId: createUserId(USER.id),
        bedId: bed.id,
        position: undefined
      });
      plantInstanceRepository.addToStorage(unplacedCrop);

      const { bed: updated } = await update(bed, { width: 60 });

      expect(updated.width.value).toBe(60);
    });

    it('accepts enlarging a bed with crops', async () => {
      const bed = ownedBed(60);
      cropAt(bed, 59, 59);

      const { bed: updated } = await update(bed, { width: 80, height: 80 });

      expect(updated.width.value).toBe(80);
    });
  });

  describe('size rules of a circle', () => {
    it('refuses a circle with unequal sides naming the shape', async () => {
      const bed = ownedBed(60, { height: PositiveNumber.create(40) });

      const error = await update(bed, { shape: { kind: 'circle' } }).catch(
        (rejection: unknown) => rejection
      );

      expect(error).toBeInstanceOf(InvalidArgumentException);
      expect((error as InvalidArgumentException).errors).toHaveProperty(
        'shape'
      );
      expect(repository.getStored(bed.id)?.version).toBe(bed.version);
    });

    it('turns a rectangle into a circle when the size is sent along', async () => {
      const bed = ownedBed(60, { height: PositiveNumber.create(40) });

      const { bed: updated } = await update(bed, {
        shape: { kind: 'circle' },
        width: 40
      });

      expect(updated.shape).toEqual({ kind: 'circle' });
      expect(updated.width.value).toBe(40);
      expect(updated.height.value).toBe(40);
    });

    it('does nothing when the shape sent is the one the bed has', async () => {
      const bed = ownedBed(60);

      const { bed: updated } = await update(bed, {
        shape: { kind: 'rectangle' }
      });

      expect(updated.version).toBe(bed.version);
    });
  });

  describe('beds beside it on the canvas', () => {
    const placedBedsBeside = (): { target: Bed; neighbour: Bed } => {
      const location = LocationFactory.domainBase({
        userId: createUserId(USER.id),
        northAngle: 20
      });
      locationRepository.addToStorage(location);
      const target = ownedBed(40, {
        locationId: location.id,
        position: { x: 0, y: 0 },
        rotation: 90,
        netOrientation: 110
      });
      const neighbour = ownedBed(40, {
        locationId: location.id,
        position: { x: -100, y: 0 },
        rotation: 0
      });
      return { target, neighbour };
    };

    it('refuses enlarging a placed bed into its neighbour', async () => {
      const { target, neighbour } = placedBedsBeside();

      const conflict = await conflictOf(update(target, { height: 80 }));

      expect(conflict.errors).toEqual({
        conflictType: 'bedOverlap',
        bedId: neighbour.id
      });
      expect(repository.getStored(target.id)?.height.value).toBe(40);
    });

    it('turns a placed bed into a circle without rotation when it still fits', async () => {
      const { target } = placedBedsBeside();

      const { bed: updated } = await update(target, {
        shape: { kind: 'circle' }
      });

      expect(updated.rotation).toBe(0);
      expect(updated.netOrientation).toBe(20);
    });

    it('accepts a rotation sent along with the circle and stores none', async () => {
      const { target } = placedBedsBeside();

      const { bed: updated } = await update(target, {
        shape: { kind: 'circle' },
        rotation: 45
      });

      expect(updated.rotation).toBe(0);
    });

    it('does not read the neighbours when the bed is not placed', async () => {
      const bed = ownedBed(60);
      const lookup = jest.spyOn(repository, 'findByUserId');

      await update(bed, { shape: { kind: 'circle' } });

      expect(lookup).not.toHaveBeenCalled();
    });

    it('raises the version of the location when a placed bed changes its outline', async () => {
      const { target } = placedBedsBeside();
      const locationId = target.locationId ?? '';
      const before = (
        await locationRepository.findOwnedActiveById(locationId, USER.id)
      )?.version;

      await update(target, { shape: { kind: 'circle' } });

      const after = (
        await locationRepository.findOwnedActiveById(locationId, USER.id)
      )?.version;
      expect(after).toBe((before ?? 0) + 1);
    });
  });
});
