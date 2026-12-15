import { UpdateBed } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/UpdateBed.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { random } from '../../../../shared/fixtures/random.js';
import {
  canvasFixture,
  type CanvasFixture
} from '../../../Greenhouses/application/canvasFixture.js';
import { GreenhouseFactory } from '../../../Greenhouses/domain/mothers/GreenhouseFactory.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { BedFactory } from '../../domain/mothers/BedFactory.js';

describe('UpdateBed next to greenhouses', () => {
  let canvas: CanvasFixture;
  let useCase: UpdateBed;

  beforeEach(() => {
    canvas = canvasFixture();
    canvas.greenhouseAt({ x: 0, y: 0 });
    useCase = new UpdateBed({
      ...canvas.dependencies,
      plantInstanceRepository: new PlantInstanceRepositoryMock(),
      cropSpatialService: new CropSpatialService()
    });
  });

  const move = (
    id: string,
    changes: {
      name?: string;
      locationId?: string;
      position?: { x: number; y: number };
      environment?: 'outdoor' | 'greenhouse' | null;
    }
  ) =>
    useCase.execute(
      { id, ...changes },
      {
        id: canvas.userId,
        username: 'grower',
        email: random.email(),
        roles: ['user']
      },
      [0]
    );

  it('turns a bed moved inside into a greenhouse bed', async () => {
    const bed = canvas.bedAt({ x: 1000, y: 1000 });

    const { bed: updated } = await move(bed.id, { position: { x: 50, y: 50 } });

    expect(updated.environment).toBe('greenhouse');
  });

  it('refuses a move across a greenhouse wall', async () => {
    const bed = canvas.bedAt({ x: 1000, y: 1000 });

    await expect(
      move(bed.id, { position: { x: 550, y: 50 } })
    ).rejects.toMatchObject({ errors: { conflictType: 'structureBoundary' } });
  });

  it('refuses another environment for a bed inside', async () => {
    const bed = canvas.bedAt({ x: 50, y: 50 });

    await expect(
      move(bed.id, { environment: 'outdoor' })
    ).rejects.toMatchObject({
      errors: { conflictType: 'greenhouseEnvironment' }
    });
  });

  it('refuses clearing the environment of a bed inside', async () => {
    const bed = canvas.bedAt({ x: 50, y: 50 });

    await expect(move(bed.id, { environment: null })).rejects.toMatchObject({
      errors: { conflictType: 'greenhouseEnvironment' }
    });
  });

  it('refuses another environment sent with a move that enters', async () => {
    const bed = canvas.bedAt({ x: 1000, y: 1000 });

    await expect(
      move(bed.id, { position: { x: 50, y: 50 }, environment: 'outdoor' })
    ).rejects.toMatchObject({
      errors: { conflictType: 'greenhouseEnvironment' }
    });
  });

  it('accepts another environment sent with a move that leaves', async () => {
    const bed = canvas.bedAt({ x: 50, y: 50 });

    const { bed: updated } = await move(bed.id, {
      position: { x: 1000, y: 1000 },
      environment: 'outdoor'
    });

    expect(updated.environment).toBe('outdoor');
  });

  it('does not read the greenhouses for a rename', async () => {
    const bed = canvas.bedAt({ x: 1000, y: 1000 });
    const read = jest.spyOn(
      canvas.dependencies.greenhouseRepository,
      'findActiveByLocation'
    );

    await move(bed.id, { name: 'Renamed' });

    expect(read).not.toHaveBeenCalled();
  });

  it('raises the location version when a placed bed changes only its environment', async () => {
    const bed = canvas.bedAt({ x: 1000, y: 1000 });
    const before = await canvas.locationVersion();

    await move(bed.id, { environment: 'outdoor' });

    expect(await canvas.locationVersion()).toBe(before! + 1);
  });

  it('keeps the location version when the environment of an unplaced bed changes', async () => {
    const bed = canvas.bedAt();
    const before = await canvas.locationVersion();

    await move(bed.id, { environment: 'outdoor' });

    expect(await canvas.locationVersion()).toBe(before);
  });

  describe('moved to another location', () => {
    let target: Location;

    beforeEach(() => {
      target = LocationFactory.domainBase({ userId: canvas.userId });
      canvas.dependencies.locationRepository.addToStorage(target);
      canvas.dependencies.greenhouseRepository.addToStorage(
        GreenhouseFactory.create({
          userId: canvas.userId,
          locationId: target.id,
          position: { x: 2000, y: 0 },
          rotation: 0
        })
      );
    });

    it('becomes a greenhouse bed when it lands inside and raises that version', async () => {
      const bed = canvas.bedAt({ x: 2050, y: 50 });

      const { bed: updated } = await move(bed.id, { locationId: target.id });

      const stored =
        await canvas.dependencies.locationRepository.findOwnedActiveById(
          target.id,
          canvas.userId
        );
      expect(updated.environment).toBe('greenhouse');
      expect(stored?.version).toBe(target.version + 1);
    });

    it('is refused across a wall of the target canvas', async () => {
      const bed = canvas.bedAt({ x: 2550, y: 50 });

      await expect(
        move(bed.id, { locationId: target.id })
      ).rejects.toMatchObject({
        errors: { conflictType: 'structureBoundary' }
      });
    });

    it('is refused over a bed of the target canvas', async () => {
      const bed = canvas.bedAt({ x: 1000, y: 1000 });
      canvas.dependencies.bedRepository.addToStorage(
        BedFactory.create({
          userId: canvas.userId,
          locationId: target.id,
          width: PositiveNumber.create(100),
          height: PositiveNumber.create(100),
          position: { x: 1000, y: 1000 },
          rotation: 0
        })
      );

      await expect(
        move(bed.id, { locationId: target.id })
      ).rejects.toMatchObject({ errors: { conflictType: 'bedOverlap' } });
    });
  });
});
