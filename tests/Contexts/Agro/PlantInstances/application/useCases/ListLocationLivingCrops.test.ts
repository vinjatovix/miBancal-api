import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { random } from '../../../../shared/fixtures/random.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';
import { LivingCropsSetup } from './LivingCropsSetup.js';

describe('ListLocationLivingCrops', () => {
  const owner = createUserId(random.uuid());
  const locationId = random.uuid();

  let setup: LivingCropsSetup;

  beforeEach(() => {
    setup = new LivingCropsSetup(owner);
  });

  const list = () => setup.useCase().execute(locationId, owner);

  it('reads the beds of the location for the owner', async () => {
    const readBeds = jest.spyOn(setup.beds, 'findByUserId');

    await list();

    expect(readBeds).toHaveBeenCalledTimes(1);
    expect(readBeds).toHaveBeenCalledWith(owner, { locationId });
  });

  it('reads the active crops of those beds once', async () => {
    const first = setup.bed(locationId);
    const second = setup.bed(locationId);
    const readCrops = jest.spyOn(setup.crops, 'findActiveByBedIds');

    await list();

    expect(readCrops).toHaveBeenCalledTimes(1);
    expect(readCrops).toHaveBeenCalledWith([first.id, second.id], owner);
  });

  it('leaves out harvested and dead crops', async () => {
    const bed = setup.bed(locationId);
    const carrot = setup.plant('zanahoria', ['mosca-de-la-zanahoria']);
    const living = setup.crop(bed, carrot);
    setup.crop(bed, carrot, { growthStatus: CropGrowthStatus.HARVESTED });
    setup.crop(bed, carrot, { growthStatus: CropGrowthStatus.DEAD });

    const crops = await list();

    expect(crops.map(({ plantInstanceId }) => plantInstanceId)).toEqual([
      living.id
    ]);
  });

  it('reads the plants once with their distinct ids', async () => {
    const bed = setup.bed(locationId);
    const carrot = setup.plant('zanahoria', ['mosca-de-la-zanahoria']);
    const tomato = setup.plant('tomate', ['mildiu-de-la-tomatera']);
    setup.crop(bed, carrot);
    setup.crop(bed, carrot);
    setup.crop(bed, tomato);

    await list();

    setup.plants.assertCalledOnceWith([carrot.id, tomato.id]);
  });

  it('carries the crop, its bed, its plant slug, the bed environment and the plant list', async () => {
    const greenhouse = setup.bed(locationId, { environment: 'greenhouse' });
    const unstated = setup.bed(locationId);
    const tomato = setup.plant('tomate', ['mildiu-de-la-tomatera']);
    const lettuce = setup.plant('lechuga');
    const inGreenhouse = setup.crop(greenhouse, tomato);
    const outside = setup.crop(unstated, lettuce);

    await expect(list()).resolves.toStrictEqual([
      {
        plantInstanceId: inGreenhouse.id,
        bedId: greenhouse.id,
        plantId: tomato.id,
        plantSlug: 'tomate',
        environment: 'greenhouse',
        anomalies: ['mildiu-de-la-tomatera']
      },
      {
        plantInstanceId: outside.id,
        bedId: unstated.id,
        plantId: lettuce.id,
        plantSlug: 'lechuga'
      }
    ]);
  });

  it('leaves out a crop whose plant is not found', async () => {
    const bed = setup.bed(locationId);
    const carrot = setup.plant('zanahoria');
    const known = setup.crop(bed, carrot);
    setup.crops.addToStorage(
      PlantInstanceMother.create({ userId: owner, bedId: bed.id })
    );

    const crops = await list();

    expect(crops.map(({ plantInstanceId }) => plantInstanceId)).toEqual([
      known.id
    ]);
  });

  it('reads neither crops nor plants for a location without beds', async () => {
    const readCrops = jest.spyOn(setup.crops, 'findActiveByBedIds');

    await expect(list()).resolves.toEqual([]);
    expect(readCrops).not.toHaveBeenCalled();
    setup.plants.assertNotCalled();
  });

  it('reads no plant when no crop of the location is living', async () => {
    const bed = setup.bed(locationId);
    setup.crop(bed, setup.plant('zanahoria'), {
      growthStatus: CropGrowthStatus.HARVESTED
    });

    await expect(list()).resolves.toEqual([]);
    setup.plants.assertNotCalled();
  });
});
