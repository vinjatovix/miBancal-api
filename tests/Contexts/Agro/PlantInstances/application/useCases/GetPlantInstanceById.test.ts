import { ComputeThermalProgress } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/ComputeThermalProgress.js';
import { GetPlantInstanceById } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/GetPlantInstanceById.js';
import type { CropRead } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/interfaces/CropRead.js';
import { PlantInstanceLifecycleStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantLifecycleStatus.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  createUserId,
  randomUserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';
import { ThermalProgressWorld } from './ThermalProgressWorld.js';

describe('GetPlantInstanceById', () => {
  let world: ThermalProgressWorld;
  let useCase: GetPlantInstanceById;

  beforeEach(() => {
    world = new ThermalProgressWorld();
    useCase = new GetPlantInstanceById({
      gardenAccess: gardenAccessOver({
        plantInstanceRepository: world.plantInstanceRepository
      }),
      computeThermalProgress: world.computeThermalProgress()
    });
  });

  it('returns an owned active plant instance', async () => {
    const crop = world.cropIn(world.bed(world.site()), world.plant());

    const result = await useCase.execute(crop.id, world.user);

    expect(result.crop.id).toBe(crop.id);
    expect(result.crop.userId).toBe(world.user.id);
  });

  it('reads no progress, plant, bed, location or weather without the option', async () => {
    const crop = world.cropIn(world.bed(world.site()), world.plant());
    const findPlants = jest.spyOn(world.plantRepository, 'findByIds');

    const result = await useCase.execute(crop.id, world.user);

    expect(result).not.toHaveProperty('thermalProgress');
    expect(findPlants).not.toHaveBeenCalled();
    expect(world.bedRepository.findOwnedByIdsCalls()).toEqual([]);
    expect(world.locationRepository.findOwnedByIdsCalls()).toEqual([]);
    expect(world.siteWeatherReader.readCount).toBe(0);
  });

  it('adds the thermal progress when it is asked', async () => {
    const crop = world.cropIn(world.bed(world.site()), world.plant());

    const result = await useCase.execute(crop.id, world.user, {
      includeThermalProgress: true
    });

    expect(result.thermalProgress).toMatchObject({ status: 'tracked' });
    expect(world.siteWeatherReader.readCount).toBe(1);
  });

  it('fails as not found before reading any progress', async () => {
    const findPlants = jest.spyOn(world.plantRepository, 'findByIds');

    await expect(
      useCase.execute(random.uuid(), world.user, {
        includeThermalProgress: true
      })
    ).rejects.toThrow(DomainNotFoundException);
    expect(findPlants).not.toHaveBeenCalled();
    expect(world.siteWeatherReader.readCount).toBe(0);
  });

  it('throws DomainNotFoundException when crop belongs to another user', async () => {
    const crop = PlantInstanceMother.create({
      userId: randomUserId(),
      instanceStatus: PlantInstanceLifecycleStatus.ACTIVE
    });
    world.plantInstanceRepository.addToStorage(crop);

    await expect(useCase.execute(crop.id, world.user)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('throws DomainNotFoundException when crop is marked as removed', async () => {
    const crop = PlantInstanceMother.create({
      userId: createUserId(world.user.id),
      instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
      removedAt: new Date()
    });
    world.plantInstanceRepository.addToStorage(crop);

    await expect(useCase.execute(crop.id, world.user)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('gives an editor the thermal progress that the owner reads', async () => {
    const world = new ThermalProgressWorld();
    const garden = new SharedGarden();
    const crop = garden.addCrop(garden.addBed(garden.shared), {
      plantId: world.plant().id
    });
    const read = (user: UserSessionInfo): Promise<CropRead> =>
      new GetPlantInstanceById({
        gardenAccess: garden.gardenAccess,
        computeThermalProgress: new ComputeThermalProgress({
          ...garden,
          plantRepository: world.plantRepository,
          siteWeatherReader: world.siteWeatherReader
        })
      }).execute(crop.id, user, { includeThermalProgress: true });

    const forEditor = await read(garden.editor);

    expect(forEditor.thermalProgress).toBeDefined();
    expect(forEditor).toEqual(await read(garden.owner));
    await expect(read(garden.stranger)).rejects.toThrow(
      DomainNotFoundException
    );
  });
});
