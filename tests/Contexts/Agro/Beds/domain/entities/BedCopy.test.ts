import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { BedGeographicSnapshot } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedGeographicSnapshot.js';
import { bedDomainMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedFactory } from '../mothers/BedFactory.js';

describe('Bed.copyAs', () => {
  const actor = 'gardener';
  const now = new Date('2026-12-12T10:00:00.000Z');
  const targetPosition = { x: 150, y: 250 };
  const geoSnapshot: BedGeographicSnapshot = {
    latitude: 40.4168,
    longitude: -3.7038
  };

  it('keeps 90 degree rotation when copying a rotated rectangle', () => {
    const original = BedFactory.create({
      position: { x: 0, y: 0 },
      rotation: 90
    });

    const copy = original.copyAs(
      { id: randomBedId(), name: 'Copy 1', position: targetPosition },
      geoSnapshot,
      undefined,
      actor,
      now
    );

    expect(copy.rotation).toBe(90);
    expect(copy.position).toEqual(targetPosition);
  });

  it('forces 0 degree rotation when copying a circular bed', () => {
    const original = BedFactory.circle(50, {
      position: { x: 0, y: 0 },
      rotation: 90
    });

    const copy = original.copyAs(
      { id: randomBedId(), name: 'Copy 1', position: targetPosition },
      geoSnapshot,
      undefined,
      actor,
      now
    );

    expect(copy.rotation).toBe(0);
  });

  it('places an unplaced original at the requested position with 0 rotation', () => {
    const original = BedFactory.create({
      position: undefined,
      rotation: undefined
    });

    const copy = original.copyAs(
      { id: randomBedId(), name: 'Copy 1', position: targetPosition },
      geoSnapshot,
      undefined,
      actor,
      now
    );

    expect(copy.position).toEqual(targetPosition);
    expect(copy.rotation).toBe(0);
  });

  it.each([
    [45, 90, 135],
    [300, 90, 30],
    [undefined, 90, 90]
  ])(
    'computes netOrientation with canvas north angle %s and rotation %s as %s',
    (northAngle, rotation, expectedNetOrientation) => {
      const original = BedFactory.create({
        position: { x: 0, y: 0 },
        rotation
      });

      const copy = original.copyAs(
        { id: randomBedId(), name: 'Copy 1', position: targetPosition },
        geoSnapshot,
        northAngle,
        actor,
        now
      );

      expect(copy.netOrientation).toBe(expectedNetOrientation);
    }
  );

  it('inherits shape, dimensions, bedType, environment, and locationId without copying null for optional fields', () => {
    const original = BedFactory.create({
      environment: 'greenhouse',
      bedType: 'raised_bed'
    });

    const copy = original.copyAs(
      { id: randomBedId(), name: 'Copy 1', position: targetPosition },
      geoSnapshot,
      undefined,
      actor,
      now
    );

    const primitives = bedDomainMapper.toPrimitives(copy);

    expect(primitives.shape).toEqual(original.shape);
    expect(primitives.width).toBe(original.width.value);
    expect(primitives.height).toBe(original.height.value);
    expect(primitives.depth).toBe(original.depth.value);
    expect(primitives.bedType).toBe('raised_bed');
    expect(primitives.environment).toBe('greenhouse');
    expect(primitives.locationId).toBe(original.locationId);
  });

  it('leaves bedType and environment undefined when original does not have them', () => {
    const original = BedFactory.create();

    const copy = original.copyAs(
      { id: randomBedId(), name: 'Copy 1', position: targetPosition },
      geoSnapshot,
      undefined,
      actor,
      now
    );

    const primitives = bedDomainMapper.toPrimitives(copy);

    expect(primitives.bedType).toBeUndefined();
    expect(primitives.environment).toBeUndefined();
  });

  it('takes the geographic snapshot of the target location rather than the original bed', () => {
    const original = BedFactory.create({
      latitude: 10,
      longitude: 20
    });
    const newLocationGeo: BedGeographicSnapshot = {
      latitude: 48.8566,
      longitude: 2.3522
    };

    const copy = original.copyAs(
      { id: randomBedId(), name: 'Copy 1', position: targetPosition },
      newLocationGeo,
      undefined,
      actor,
      now
    );

    const primitives = bedDomainMapper.toPrimitives(copy);

    expect(primitives.latitude).toBe(48.8566);
    expect(primitives.longitude).toBe(2.3522);
  });

  it('starts at version 0 with fresh metadata, not deleted, and no reference to original', () => {
    const original = BedFactory.create({
      version: 5
    });

    const copyId = random.uuid();
    const copy = original.copyAs(
      { id: copyId, name: 'Copy 1', position: targetPosition },
      geoSnapshot,
      undefined,
      actor,
      now
    );

    const primitives = bedDomainMapper.toPrimitives(copy);

    expect(copy.id).toBe(copyId);
    expect(copy.version).toBe(0);
    expect(copy.isDeleted).toBe(false);
    expect(primitives.metadata.createdBy).toBe(actor);
    expect(primitives.metadata.createdAt).toEqual(now);
    expect(primitives.metadata.updatedBy).toBe(actor);
    expect(primitives.metadata.updatedAt).toEqual(now);
  });

  it('throws DomainConflictException when copying a deleted bed', () => {
    const original = BedFactory.create({
      deleted: true,
      deletedAt: new Date('2026-12-10T10:00:00.000Z')
    });

    expect(() =>
      original.copyAs(
        { id: randomBedId(), name: 'Copy 1', position: targetPosition },
        geoSnapshot,
        undefined,
        actor,
        now
      )
    ).toThrow(DomainConflictException);
  });
});
