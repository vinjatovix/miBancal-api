import type { BedPrimitives } from '../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedPrimitives.js';
import type { BedEnvironment } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { bedDomainMapper } from '../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { BedFactory } from '../domain/mothers/BedFactory.js';

describe('bedDomainMapper', () => {
  describe('toPrimitives', () => {
    it('should map Bed to primitives correctly', () => {
      const bed = BedFactory.create();

      const primitives = bedDomainMapper.toPrimitives(bed);

      expect(primitives.id).toBe(bed.id);
      expect(primitives.userId).toBe(bed.userId);
      expect(primitives.name).toBe(bed.name.value);
      expect(primitives.width).toBe(bed.width.value);
      expect(primitives.height).toBe(bed.height.value);
      expect(primitives.depth).toBe(bed.depth.value);
      expect(primitives.locationId).toBe(bed.locationId);

      expect(primitives.deleted).toBe(bed.isDeleted);

      expect(primitives.metadata).toEqual(bed.metadata.toPrimitives());
    });

    it('should include deletedAt when present', () => {
      const bed = BedFactory.randomDeleted();

      const primitives = bedDomainMapper.toPrimitives(bed);

      expect(primitives.deletedAt).toBeDefined();
      expect(primitives.deleted).toBe(true);
    });

    it('should omit deletedAt when not present', () => {
      const bed = BedFactory.create();

      const primitives = bedDomainMapper.toPrimitives(bed);

      expect(primitives.deletedAt).toBeUndefined();
    });
  });

  describe('fromPrimitives', () => {
    it('should map primitives to Bed domain entity correctly', () => {
      const original = BedFactory.create();

      const primitives = bedDomainMapper.toPrimitives(original);

      const bed = bedDomainMapper.fromPrimitives(primitives);

      expect(bed.id).toBe(primitives.id);
      expect(bed.userId).toBe(primitives.userId);
      expect(bed.name.value).toBe(primitives.name);

      expect(bed.width.value).toBe(primitives.width);
      expect(bed.height.value).toBe(primitives.height);
      expect(bed.depth.value).toBe(primitives.depth);
      expect(bed.locationId).toBe(primitives.locationId ?? null);

      expect(bed.isDeleted).toBe(primitives.deleted);
    });

    it('should default locationId to null when missing from legacy primitives', () => {
      const original = BedFactory.create();
      const primitives = bedDomainMapper.toPrimitives(original);
      const { locationId: _locationId, ...legacyPrimitives } = primitives;

      const bed = bedDomainMapper.fromPrimitives(
        legacyPrimitives as BedPrimitives
      );

      expect(bed.locationId).toBeNull();
    });

    it('should round-trip the version', () => {
      const original = BedFactory.create({ version: 3 });

      const bed = bedDomainMapper.fromPrimitives(
        bedDomainMapper.toPrimitives(original)
      );

      expect(bed.version).toBe(3);
    });

    it('should restore deletedAt correctly', () => {
      const original = BedFactory.randomDeleted();

      const primitives = bedDomainMapper.toPrimitives(original);

      const bed = bedDomainMapper.fromPrimitives(primitives);

      expect(bed.deletedAt).toBeDefined();
      expect(bed.isDeleted).toBe(true);
    });

    it('should be reversible', () => {
      const original = BedFactory.randomDeleted();

      const primitives = bedDomainMapper.toPrimitives(original);

      const restored = bedDomainMapper.fromPrimitives(primitives);

      const restoredPrimitives = bedDomainMapper.toPrimitives(restored);

      expect(restoredPrimitives).toMatchObject(primitives);
    });
  });

  describe('bed name', () => {
    it('should trim a padded name on load', () => {
      const primitives = {
        ...bedDomainMapper.toPrimitives(BedFactory.create()),
        name: '  Raised bed  '
      };

      const bed = bedDomainMapper.fromPrimitives(primitives);

      expect(bed.name.value).toBe('Raised bed');
    });

    it('should reject a blank name on load', () => {
      const primitives = {
        ...bedDomainMapper.toPrimitives(BedFactory.create()),
        name: '   '
      };

      const load = () => bedDomainMapper.fromPrimitives(primitives);

      expect(load).toThrow(InvalidArgumentException);
    });
  });

  describe('environment and bed type', () => {
    const unknownValue = <T>(value: string): T => value as unknown as T;

    it('should round-trip both attributes', () => {
      const original = BedFactory.create({
        environment: 'greenhouse',
        bedType: 'container'
      });

      const primitives = bedDomainMapper.toPrimitives(original);
      const restored = bedDomainMapper.fromPrimitives(primitives);

      expect(primitives).toMatchObject({
        environment: 'greenhouse',
        bedType: 'container'
      });
      expect(restored.environment).toBe('greenhouse');
      expect(restored.bedType).toBe('container');
    });

    it('should leave both keys out for a bed holding neither', () => {
      const primitives = bedDomainMapper.toPrimitives(BedFactory.create());

      expect(primitives).not.toHaveProperty('environment');
      expect(primitives).not.toHaveProperty('bedType');
      expect(
        bedDomainMapper.fromPrimitives(primitives).environment
      ).toBeUndefined();
    });

    it('should reject primitives holding an unknown environment', () => {
      const primitives = {
        ...bedDomainMapper.toPrimitives(BedFactory.create()),
        environment: unknownValue<BedEnvironment>('polytunnel')
      };

      const load = () => bedDomainMapper.fromPrimitives(primitives);

      expect(load).toThrow(InvalidArgumentException);
    });
  });
});
