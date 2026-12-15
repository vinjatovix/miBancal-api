import { randomUUID } from 'node:crypto';

import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { CropResidence } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';

type Site = { bedId: BedId; locationId: string };

const site = (): Site => ({ bedId: randomBedId(), locationId: randomUUID() });

const move = (from: Site, to: Site, day: string) =>
  TransplantRecordMother.between(from.bedId, to.bedId, day, {
    fromLocationId: from.locationId,
    toLocationId: to.locationId
  });

const readable = (residences: CropResidence[]) =>
  residences.map(({ bedId, locationId, from }) => ({
    bedId,
    locationId,
    from: from.toString()
  }));

describe('PlantInstance residences', () => {
  it('places a crop that never moved in its bed from the sowing day', () => {
    const bedId = randomBedId();
    const crop = PlantInstanceMother.create({
      bedId,
      sownAt: PlantInstanceMother.sownOn('2026-03-01')
    });

    const residences = crop.residences();

    expect(readable(residences)).toEqual([
      { bedId, locationId: undefined, from: '2026-03-01' }
    ]);
    expect('locationId' in (residences[0] ?? {})).toBe(false);
  });

  it('follows a crop from a seedbed at home to a garden bed', () => {
    const seedbed = site();
    const garden = site();
    const crop = PlantInstanceMother.create({
      bedId: garden.bedId,
      sownAt: PlantInstanceMother.sownOn('2026-03-01'),
      transplants: [move(seedbed, garden, '2026-04-15')]
    });

    expect(readable(crop.residences())).toEqual([
      { ...seedbed, from: '2026-03-01' },
      { ...garden, from: '2026-04-15' }
    ]);
  });

  it('follows a crop through a tray, a seedbed and a garden bed', () => {
    const tray = site();
    const seedbed = site();
    const garden = site();
    const crop = PlantInstanceMother.create({
      bedId: garden.bedId,
      sownAt: PlantInstanceMother.sownOn('2026-03-01'),
      transplants: [
        move(tray, seedbed, '2026-04-01'),
        move(seedbed, garden, '2026-04-20')
      ]
    });

    expect(readable(crop.residences())).toEqual([
      { ...tray, from: '2026-03-01' },
      { ...seedbed, from: '2026-04-01' },
      { ...garden, from: '2026-04-20' }
    ]);
  });

  it('keeps only the last move of a day when a move was fixed the same day', () => {
    const seedbed = site();
    const wrongBed = site();
    const rightBed = site();
    const crop = PlantInstanceMother.create({
      bedId: rightBed.bedId,
      sownAt: PlantInstanceMother.sownOn('2026-03-01'),
      transplants: [
        move(seedbed, wrongBed, '2026-04-15'),
        move(wrongBed, rightBed, '2026-04-15')
      ]
    });

    expect(readable(crop.residences())).toEqual([
      { ...seedbed, from: '2026-03-01' },
      { ...rightBed, from: '2026-04-15' }
    ]);
  });

  it('starts in the target bed when the crop moved on its sowing day', () => {
    const seedbed = site();
    const garden = site();
    const crop = PlantInstanceMother.create({
      bedId: garden.bedId,
      sownAt: PlantInstanceMother.sownOn('2026-04-15'),
      transplants: [move(seedbed, garden, '2026-04-15')]
    });

    expect(readable(crop.residences())).toEqual([
      { ...garden, from: '2026-04-15' }
    ]);
  });

  describe('a bought seedling', () => {
    const days = { plantedAt: '2026-05-10', sownAt: '2026-03-25' };

    it('places a seedling that never moved in its bed from the planting day', () => {
      const bedId = randomBedId();
      const crop = PlantInstanceMother.boughtSeedling(days, { bedId });

      expect(readable(crop.residences())).toEqual([
        { bedId, locationId: undefined, from: '2026-05-10' }
      ]);
    });

    it('starts its first bed on the planting day when it moved later', () => {
      const seedbed = site();
      const garden = site();
      const crop = PlantInstanceMother.boughtSeedling(days, {
        bedId: garden.bedId,
        transplants: [move(seedbed, garden, '2026-06-01')]
      });

      expect(readable(crop.residences())).toEqual([
        { ...seedbed, from: '2026-05-10' },
        { ...garden, from: '2026-06-01' }
      ]);
    });

    it('starts in the target bed when it moved on its planting day', () => {
      const seedbed = site();
      const garden = site();
      const crop = PlantInstanceMother.boughtSeedling(days, {
        bedId: garden.bedId,
        transplants: [move(seedbed, garden, '2026-05-10')]
      });

      expect(readable(crop.residences())).toEqual([
        { ...garden, from: '2026-05-10' }
      ]);
    });
  });
});
