import { plantDomainMapper } from '../../../../../src/Contexts/Agro/Plants/mappers/plantDomainMapper.js';
import { PlantFactory } from '../domain/mothers/PlantFactory.js';
import { PlantPhenologyBuilder } from '../domain/mothers/PlantPhenologyBuilder.js';
import { PlantThermalBuilder } from '../domain/mothers/PlantThermalBuilder.js';
import { PlantTraitsBuilder } from '../domain/mothers/PlantTraitsBuilder.js';

describe('PlantDomainMapper', () => {
  it('should map plant to primitives correctly (base)', () => {
    const plant = PlantFactory.tomato();

    const p = plantDomainMapper.toPrimitives(plant);

    expect(p.id).toBe(plant.id);
    expect(p.identity.name.primary).toBe(plant.identity.name.primary);
    expect(p.traits.lifecycle).toBe(plant.traits.lifecycle.getValue());
  });

  it('should preserve nested structures (phenology + sowing)', () => {
    const plant = PlantFactory.tomato();

    const p = plantDomainMapper.toPrimitives(plant);

    expect(p.traits.size.height).toEqual(
      plant.traits.size.height.toPrimitives()
    );

    expect(p.traits.spacingCm).toEqual(plant.traits.spacingCm.toPrimitives());

    expect(p.phenology.sowing?.seedsPerHole).toEqual(
      plant.phenology.sowing?.seedsPerHole
    );

    expect(p.phenology.sowing?.germinationDays).toEqual(
      plant.phenology.sowing?.germinationDays
    );

    expect(p.phenology.sowing?.methods.direct.depthCm).toEqual(
      plant.phenology.sowing?.methods.direct.depthCm
    );
  });

  it('should keep the thermal profile both ways', () => {
    const plant = PlantFactory.tomato({
      phenology: PlantPhenologyBuilder.withThermal(
        PlantThermalBuilder.tomato().build()
      )
    });

    const primitives = plantDomainMapper.toPrimitives(plant);

    expect(primitives.phenology.thermal).toEqual(
      PlantThermalBuilder.tomato().buildPrimitives()
    );
    expect(
      plantDomainMapper.toPrimitives(
        plantDomainMapper.fromPrimitives(primitives)
      )
    ).toEqual(primitives);
  });

  it('should omit the thermal profile when the plant has none', () => {
    const primitives = plantDomainMapper.toPrimitives(PlantFactory.tomato());

    expect(primitives.phenology).not.toHaveProperty('thermal');
  });

  it('should include pollination when present', () => {
    const plant = PlantFactory.full();

    const p = plantDomainMapper.toPrimitives(plant);

    expect(p.phenology.flowering.pollination).toBeDefined();
    expect(p.phenology.flowering.pollination?.types).toEqual(
      plant.phenology.flowering.pollination?.types
    );
  });

  it('should omit pollination when not present', () => {
    const plant = PlantFactory.create();

    const p = plantDomainMapper.toPrimitives(plant);

    expect(p.phenology.flowering.pollination).toBeUndefined();
  });

  it('should include harvest description when present', () => {
    const plant = PlantFactory.full();

    const p = plantDomainMapper.toPrimitives(plant);

    expect(p.phenology.harvest.description).toBe(
      plant.phenology.harvest.description
    );
  });

  it('should handle knowledge empty fallback', () => {
    const plant = PlantFactory.create();

    const p = plantDomainMapper.toPrimitives(plant);

    expect(p.knowledge).toBeDefined();
  });

  it('should preserve deletedAt when present', () => {
    const plant = PlantFactory.tomato();
    plant.markAsDeleted('test-user');

    const p = plantDomainMapper.toPrimitives(plant);

    expect(p.deletedAt).toBeDefined();
  });

  it('should keep ecological traits both ways', () => {
    const plant = PlantFactory.create({ traits: PlantTraitsBuilder.potato() });

    const primitives = plantDomainMapper.toPrimitives(plant);
    const restored = plantDomainMapper.fromPrimitives(primitives);

    expect(primitives.traits.ecological).toEqual({ edible: true, toxic: true });
    expect(restored.traits.ecological).toEqual({ edible: true, toxic: true });
  });

  it('should omit ecological traits without data', () => {
    const primitives = plantDomainMapper.toPrimitives(PlantFactory.create());

    expect(primitives.traits).not.toHaveProperty('ecological');
  });

  it('should be reversible (full structure)', () => {
    const plant = PlantFactory.full();

    const primitives = plantDomainMapper.toPrimitives(plant);
    const restored = plantDomainMapper.fromPrimitives(primitives);
    const restoredP = plantDomainMapper.toPrimitives(restored);

    expect(restoredP).toMatchObject(primitives);
  });
});
